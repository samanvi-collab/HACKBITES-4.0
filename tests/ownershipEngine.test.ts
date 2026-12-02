import http from 'node:http';
import {beforeEach, describe, expect, it} from 'vitest';
import {normalizeVercelRequestUrl} from '../api/index.ts';
import {createApiApp} from '../server/app.ts';
import {explainIncidentWithGemini} from '../server/engine/assistant.ts';
import {runComparativeEvaluation} from '../server/engine/evaluator.ts';
import {EngineError, OwnershipEngine} from '../server/engine/ownershipEngine.ts';
import {TRANSLATIONS} from '../src/i18n/translations.ts';

describe('OwnershipEngine', () => {
  let engine: OwnershipEngine;

  beforeEach(() => {
    engine = new OwnershipEngine();
  });

  it('commits ownership immediately when coordinator is connected', () => {
    const response = engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
    });

    expect(response.mode).toBe('DELIVERED');
    expect(response.result?.outcome).toBe('COMMITTED');

    const incident = response.state.incidents.find((i) => i.id === 'INC-101')!;
    expect(incident.committedOwner).toBe('resp-alpha');
    expect(incident.ownershipVersion).toBe(1);
    expect(incident.status).toBe('assigned');
    expect(incident.eventHistory).toHaveLength(1);
  });

  it('keeps offline claims local-only without falsely confirming global ownership', () => {
    engine.setCoordinatorConnectivity('coordinator_b', false);

    const response = engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_b',
      responderId: 'resp-bravo',
    });

    expect(response.mode).toBe('QUEUED_OFFLINE');

    const incident = response.state.incidents.find((i) => i.id === 'INC-101')!;
    expect(incident.committedOwner).toBeNull();
    expect(incident.ownershipVersion).toBe(0);
    expect(incident.status).toBe('open');

    const localClaim =
      response.state.coordinators.coordinator_b.localClaimsByIncident['INC-101'];
    expect(localClaim?.localStatus).toBe('LOCAL_UNCONFIRMED');
    expect(response.state.coordinators.coordinator_b.outbox).toHaveLength(1);
  });

  it('detects competing ownership claims and preserves both after reconnection', () => {
    // Coordinator A accepts Alpha online (v0 -> v1)
    engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
      baseOwnershipVersion: 0,
    });

    // Coordinator B is disconnected and independently accepts Bravo based on v0
    engine.setCoordinatorConnectivity('coordinator_b', false);
    engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_b',
      responderId: 'resp-bravo',
      baseOwnershipVersion: 0,
    });

    // Reconnect and deliver pending messages
    engine.setCoordinatorConnectivity('coordinator_b', true);
    const sync = engine.deliverPendingMessages('coordinator_b');

    expect(sync.delivered).toHaveLength(1);
    expect(sync.delivered[0].outcome).toBe('CONFLICTED');

    const incident = sync.state.incidents.find((i) => i.id === 'INC-101')!;
    expect(incident.status).toBe('conflicted');
    expect(incident.activeClaims).toHaveLength(2);
    const responders = incident.activeClaims.map((c) => c.responderId).sort();
    expect(responders).toEqual(['resp-alpha', 'resp-bravo']);
  });

  it('ignores duplicate events without applying them twice', () => {
    const first = engine.deliverEventToServer({
      eventId: 'EVT-DUP-1',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      coordinatorId: 'coordinator_a',
      baseOwnershipVersion: 0,
      localSequence: 1,
      logicalTime: 1,
    });
    expect(first.outcome).toBe('COMMITTED');

    const second = engine.deliverEventToServer({
      eventId: 'EVT-DUP-1',
      incidentId: 'INC-101',
      responderId: 'resp-alpha',
      coordinatorId: 'coordinator_a',
      baseOwnershipVersion: 0,
      localSequence: 1,
      logicalTime: 1,
    });
    expect(second.outcome).toBe('DUPLICATE');
    expect(second.incident.ownershipVersion).toBe(1);
    expect(second.incident.eventHistory.map((e) => e.eventType)).toEqual([
      'OWNERSHIP_COMMITTED',
      'DUPLICATE_IGNORED',
    ]);
  });

  it('rejects stale events after an administrator resolves a conflict', () => {
    engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
      baseOwnershipVersion: 0,
    });
    engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_b',
      responderId: 'resp-bravo',
      baseOwnershipVersion: 0,
    });

    const resolved = engine.resolveConflict({
      incidentId: 'INC-101',
      actorRole: 'administrator',
      winningResponderId: 'resp-alpha',
      resolutionNote: 'Alpha boat is closest to the bridge.',
    });
    expect(resolved.incident.status).toBe('resolved');
    expect(resolved.incident.ownershipVersion).toBe(2);

    const stale = engine.deliverEventToServer({
      eventId: 'EVT-STALE-99',
      incidentId: 'INC-101',
      responderId: 'resp-charlie',
      coordinatorId: 'coordinator_b',
      baseOwnershipVersion: 0,
      localSequence: 9,
      logicalTime: 9,
    });

    expect(stale.outcome).toBe('STALE');
    expect(stale.incident.committedOwner).toBe('resp-alpha');
    expect(stale.incident.status).toBe('resolved');
  });

  it('blocks non-administrator roles from resolving conflicts', () => {
    engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
      baseOwnershipVersion: 0,
    });
    engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_b',
      responderId: 'resp-bravo',
      baseOwnershipVersion: 0,
    });

    expect(() =>
      engine.resolveConflict({
        incidentId: 'INC-101',
        actorRole: 'coordinator_a',
        winningResponderId: 'resp-alpha',
        resolutionNote: 'Attempting unauthorised resolution',
      })
    ).toThrow(EngineError);
  });

  it('creates an incident with an uploaded image reference and supports handover and release', () => {
    const created = engine.createIncident({
      title: 'Submerged Substation Access',
      description: 'Water entered the road leading to Ward 9 substation.',
      location: 'Ward 9 Substation',
      priority: 'high',
      imageRef: '/uploads/example-photo.jpg',
    });

    expect(created.imageRef).toBe('/uploads/example-photo.jpg');
    expect(created.status).toBe('open');

    // Accept incident
    const accepted = engine.submitCoordinatorClaim({
      incidentId: created.id,
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
      action: 'ACCEPT',
    });
    expect(accepted.result?.outcome).toBe('COMMITTED');
    expect(
      accepted.state.incidents.find((i) => i.id === created.id)?.committedOwner
    ).toBe('resp-alpha');

    // Hand over incident to Responder Charlie
    const handedOver = engine.submitCoordinatorClaim({
      incidentId: created.id,
      coordinatorId: 'coordinator_a',
      responderId: 'resp-charlie',
      action: 'HANDOVER',
    });
    expect(handedOver.result?.outcome).toBe('COMMITTED');
    const afterHandover = handedOver.state.incidents.find(
      (i) => i.id === created.id
    )!;
    expect(afterHandover.committedOwner).toBe('resp-charlie');
    expect(afterHandover.ownershipVersion).toBe(2);

    // Release incident back to open/unassigned
    const released = engine.submitCoordinatorClaim({
      incidentId: created.id,
      coordinatorId: 'coordinator_a',
      action: 'RELEASE',
    });
    expect(released.result?.outcome).toBe('COMMITTED');
    const afterRelease = released.state.incidents.find(
      (i) => i.id === created.id
    )!;
    expect(afterRelease.committedOwner).toBeNull();
    expect(afterRelease.status).toBe('open');
    expect(afterRelease.ownershipVersion).toBe(3);
  });

  it('keeps offline handover and release provisional until reconnected', () => {
    engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
      action: 'ACCEPT',
    });

    engine.setCoordinatorConnectivity('coordinator_a', false);
    const offlineHandover = engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-charlie',
      action: 'HANDOVER',
      baseOwnershipVersion: 1,
    });

    expect(offlineHandover.mode).toBe('QUEUED_OFFLINE');
    const incBeforeSync = offlineHandover.state.incidents.find(
      (i) => i.id === 'INC-101'
    )!;
    expect(incBeforeSync.committedOwner).toBe('resp-alpha');

    engine.setCoordinatorConnectivity('coordinator_a', true);
    const synced = engine.deliverPendingMessages('coordinator_a');
    expect(synced.delivered[0].outcome).toBe('COMMITTED');
    expect(
      synced.state.incidents.find((i) => i.id === 'INC-101')?.committedOwner
    ).toBe('resp-charlie');
  });

  it('replays the INC-101 Flood Emergency at North Sector conflict scenario deterministically', () => {
    const replay = engine.replayMainScenario();
    const inc = replay.state.incidents.find((i) => i.id === 'INC-101')!;

    expect(inc.title).toBe('Flood Emergency at North Sector');
    expect(inc.status).toBe('conflicted');
    expect(inc.activeClaims).toHaveLength(2);
    expect(replay.state.network.messages).toHaveLength(2);
    expect(
      replay.state.network.messages.every((m) => m.messageStatus === 'DELIVERED')
    ).toBe(true);
  });

  it('supports delayed delivery via Advance Simulation and deterministic drop/duplicate simulation', () => {
    // 1. Delayed delivery across ticks
    engine.updateNetworkSettings({
      seed: 20260401,
      delayTicks: 2,
      dropRatePercent: 0,
      duplicateRatePercent: 0,
      outOfOrderEnabled: false,
    });

    const delayed = engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
    });
    expect(delayed.mode).toBe('QUEUED_IN_TRANSIT');
    expect(delayed.state.network.messages[0].messageStatus).toBe('DELAYED');

    const tick1 = engine.advanceSimulation();
    expect(tick1.delivered).toHaveLength(0);

    const tick2 = engine.advanceSimulation();
    expect(tick2.delivered).toHaveLength(1);
    expect(
      tick2.state.incidents.find((i) => i.id === 'INC-101')?.committedOwner
    ).toBe('resp-alpha');

    // 2. Duplicate simulation triggers DUPLICATE_IGNORED cleanly
    engine.reset();
    engine.updateNetworkSettings({
      seed: 20260401,
      delayTicks: 0,
      dropRatePercent: 0,
      duplicateRatePercent: 100,
      outOfOrderEnabled: false,
    });

    const dupRun = engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
    });
    expect(dupRun.state.evaluation.duplicateEventsIgnored).toBe(1);

    // 3. Dropped message can be retried once connected
    engine.reset();
    engine.updateNetworkSettings({
      seed: 20260401,
      delayTicks: 0,
      dropRatePercent: 100,
      duplicateRatePercent: 0,
      outOfOrderEnabled: false,
    });

    const droppedRun = engine.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
    });
    const droppedMsg = droppedRun.state.network.messages[0];
    expect(droppedMsg.messageStatus).toBe('DROPPED');

    const retried = engine.retryDroppedMessage(droppedMsg.messageId);
    expect(retried.result.outcome).toBe('COMMITTED');
    expect(
      retried.state.incidents.find((i) => i.id === 'INC-101')?.committedOwner
    ).toBe('resp-alpha');
  });

  it('classifies events and preserves conflicting claims and resolution audit records after Administrator confirmation', () => {
    const replay = engine.replayMainScenario();
    const conflicted = replay.state.incidents.find((i) => i.id === 'INC-101')!;
    expect(conflicted.eventHistory.map((e) => e.classification)).toEqual([
      'VALID',
      'UNRESOLVED',
      'CONFLICT',
    ]);

    const resolved = engine.resolveConflict({
      incidentId: 'INC-101',
      actorRole: 'administrator',
      winningResponderId: 'resp-alpha',
      resolutionNote: 'Alpha swiftwater boat is closest to North Sector Bridge.',
    });

    expect(resolved.incident.status).toBe('resolved');
    expect(resolved.incident.committedOwner).toBe('resp-alpha');
    expect(resolved.incident.resolutionHistory).toHaveLength(1);
    expect(resolved.incident.resolutionHistory[0].resolvedBy).toBe('administrator');
    expect(resolved.incident.resolutionHistory[0].resolutionNote).toContain(
      'North Sector Bridge'
    );
    expect(resolved.incident.resolutionHistory[0].preservedClaims).toHaveLength(2);
    expect(resolved.incident.eventHistory.at(-1)?.classification).toBe('VALID');
  });

  it('records a chronological activity timeline and tracks activeIncidents accurately', () => {
    const replay = engine.replayMainScenario();
    expect(replay.state.evaluation.activeIncidents).toBe(2);

    const resolved = engine.resolveConflict({
      incidentId: 'INC-101',
      actorRole: 'administrator',
      winningResponderId: 'resp-alpha',
      resolutionNote: 'Alpha confirmed for North Sector.',
    });

    expect(resolved.state.evaluation.activeIncidents).toBe(1);
    const kinds = resolved.state.timeline.map((t) => t.kind);
    expect(kinds).toContain('INCIDENT_CREATED');
    expect(kinds).toContain('OWNERSHIP_CONFIRMED');
    expect(kinds).toContain('NETWORK_DISCONNECTED');
    expect(kinds).toContain('COORDINATOR_ACTION');
    expect(kinds).toContain('NETWORK_RECONNECTED');
    expect(kinds).toContain('CONFLICT_DETECTED');
    expect(kinds.at(-1)).toBe('CONFLICT_RESOLVED');
  });

  it('runs deterministic Approach A vs Approach B evaluation across identical scenarios', () => {
    const first = runComparativeEvaluation({
      scenarioId: 'flood_partition',
      seed: 20260401,
      trialCount: 12,
    });
    const second = runComparativeEvaluation({
      scenarioId: 'flood_partition',
      seed: 20260401,
      trialCount: 12,
    });

    expect(first.approachA).toEqual(second.approachA);
    expect(first.approachB).toEqual(second.approachB);
    expect(first.approachA.isBaseline).toBe(true);
    expect(first.approachB.isBaseline).toBe(false);

    // Honest trade-offs: Approach A skips review (0 unresolved, faster convergence)
    expect(first.approachA.unresolvedConflictCount).toBe(0);
    expect(first.approachA.convergenceTimeTicks).toBeLessThanOrEqual(
      first.approachB.convergenceTimeTicks
    );

    // Approach B eliminates stale, duplicate, silent valid-rejection, and simultaneous violations
    expect(first.approachB.staleAcceptanceErrorRate).toBe(0);
    expect(first.approachB.duplicateTransitionRate).toBe(0);
    expect(first.approachB.validAcceptanceRejectionRate).toBe(0);
    expect(first.approachB.simultaneousOwnershipViolations).toBe(0);
    expect(first.approachB.unresolvedConflictCount).toBeGreaterThan(0);
  });

  it('maintains identical translation key coverage across English, Kannada, and Hindi', () => {
    function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
      return Object.entries(obj).flatMap(([key, val]) => {
        const next = prefix ? `${prefix}.${key}` : key;
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          return collectKeys(val as Record<string, unknown>, next);
        }
        return [next];
      });
    }

    const enKeys = collectKeys(TRANSLATIONS.en).sort();
    const knKeys = collectKeys(TRANSLATIONS.kn).sort();
    const hiKeys = collectKeys(TRANSLATIONS.hi).sort();

    expect(knKeys).toEqual(enKeys);
    expect(hiKeys).toEqual(enKeys);
  });

  it('returns an explicit configuration error instead of fake output when GEMINI_API_KEY is missing', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      await expect(
        explainIncidentWithGemini({
          state: engine.getState(),
          incidentId: 'INC-101',
          language: 'kn',
          topic: 'incident_overview',
        })
      ).rejects.toMatchObject({statusCode: 503});
    } finally {
      if (prevKey !== undefined) {
        process.env.GEMINI_API_KEY = prevKey;
      }
    }
  });

  it('normalizes rewritten Vercel serverless API and uploads URLs', () => {
    expect(normalizeVercelRequestUrl('/api/index?__path=state')).toBe('/api/state');
    expect(normalizeVercelRequestUrl('/api/index?__path=evaluation/default')).toBe(
      '/api/evaluation/default'
    );
    expect(normalizeVercelRequestUrl('/api/index?__path=incidents&filter=open')).toBe(
      '/api/incidents?filter=open'
    );
    expect(normalizeVercelRequestUrl('/api/index?__uploads=photo.png')).toBe(
      '/uploads/photo.png'
    );
    expect(normalizeVercelRequestUrl('/api/state')).toBe('/api/state');
  });

  it('serves /api/state, /api/incidents, and /api/evaluation/default with JSON and CORS headers', async () => {
    const app = createApiApp(engine);
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') {
      server.close();
      throw new Error('Failed to bind test HTTP server');
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      const [stateRes, incidentsRes, evalRes] = await Promise.all([
        fetch(`${baseUrl}/api/state`),
        fetch(`${baseUrl}/api/incidents`),
        fetch(`${baseUrl}/api/evaluation/default`),
      ]);

      expect(stateRes.status).toBe(200);
      expect(stateRes.headers.get('access-control-allow-origin')).toBe('*');
      const stateJson = (await stateRes.json()) as {incidents: unknown[]};
      expect(stateJson.incidents).toHaveLength(2);

      expect(incidentsRes.status).toBe(200);
      const incidentsJson = (await incidentsRes.json()) as {incidents: unknown[]};
      expect(incidentsJson.incidents).toHaveLength(2);

      expect(evalRes.status).toBe(200);
      const evalJson = (await evalRes.json()) as {scenarioId: string};
      expect(evalJson.scenarioId).toBe('flood_partition');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
