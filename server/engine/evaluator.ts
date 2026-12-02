import type {
  ApproachMetrics,
  CoordinatorActionType,
  CoordinatorId,
  EvaluationComparisonResult,
  ExperimentScenarioId,
} from '../../shared/types.ts';
import {OwnershipEngine} from './ownershipEngine.ts';

interface SimulatedPacket {
  eventId: string;
  trialIndex: number;
  coordinatorId: CoordinatorId;
  responderId: string;
  action: CoordinatorActionType;
  baseOwnershipVersion: number;
  localSequence: number;
  logicalTime: number;
  createdTick: number;
  arrivalTick: number;
  isDuplicateCopy: boolean;
  isExpectedStale: boolean;
  isConcurrentPartitionClaim: boolean;
}

interface ScenarioMetadata {
  title: string;
  summary: string;
  partitionRate: number;
  duplicateRate: number;
  staleRate: number;
  outOfOrderJitterTicks: number;
  adminReviewTicks: number;
}

const SCENARIOS: Record<ExperimentScenarioId, ScenarioMetadata> = {
  flood_partition: {
    title: 'Flood Partition (Disconnected Coordinators)',
    summary:
      'Coordinators A and B lose connectivity during active flood dispatch and independently accept responders before reconnecting.',
    partitionRate: 0.65,
    duplicateRate: 0.25,
    staleRate: 0.25,
    outOfOrderJitterTicks: 2,
    adminReviewTicks: 2,
  },
  loss_and_duplicates: {
    title: 'Packet Loss & Duplicate Retries',
    summary:
      'Unstable field radios retransmit duplicate messages and deliver packets out of order around releases and handovers.',
    partitionRate: 0.4,
    duplicateRate: 0.75,
    staleRate: 0.35,
    outOfOrderJitterTicks: 3,
    adminReviewTicks: 2,
  },
  handover_and_stale: {
    title: 'Handover & Delayed Stale Messages',
    summary:
      'Responders hand over or release incidents while delayed messages carrying older ownership versions arrive later.',
    partitionRate: 0.35,
    duplicateRate: 0.3,
    staleRate: 0.8,
    outOfOrderJitterTicks: 4,
    adminReviewTicks: 2,
  },
};

function createRng(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function generateTrialPackets(
  trialIndex: number,
  scenario: ScenarioMetadata,
  rand: () => number
): {
  packets: SimulatedPacket[];
  hasConcurrentPartition: boolean;
  reconnectionTick: number;
} {
  const packets: SimulatedPacket[] = [];
  let logicalTime = 1;
  let seqA = 1;
  let seqB = 1;

  const isPartitioned = rand() < scenario.partitionRate;
  const includeStale = rand() < scenario.staleRate;
  const includeDuplicate = rand() < scenario.duplicateRate;

  // Event 1: Coordinator A accepts Responder Alpha at v0
  const acceptATick = 1;
  const jitterA = Math.floor(rand() * scenario.outOfOrderJitterTicks);
  const evtAId = `SIM-T${trialIndex}-A1`;
  packets.push({
    eventId: evtAId,
    trialIndex,
    coordinatorId: 'coordinator_a',
    responderId: 'resp-alpha',
    action: 'ACCEPT',
    baseOwnershipVersion: 0,
    localSequence: seqA++,
    logicalTime: logicalTime++,
    createdTick: acceptATick,
    arrivalTick: acceptATick + jitterA,
    isDuplicateCopy: false,
    isExpectedStale: false,
    isConcurrentPartitionClaim: isPartitioned,
  });

  if (includeDuplicate) {
    packets.push({
      eventId: evtAId,
      trialIndex,
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
      action: 'ACCEPT',
      baseOwnershipVersion: 0,
      localSequence: 1,
      logicalTime: 1,
      createdTick: acceptATick,
      arrivalTick: acceptATick + jitterA + 1,
      isDuplicateCopy: true,
      isExpectedStale: false,
      isConcurrentPartitionClaim: false,
    });
  }

  let reconnectionTick = acceptATick + jitterA;

  if (isPartitioned) {
    // Coordinator B independently accepts Responder Bravo based on stale/disconnected v0
    const reconnectDelay = 2 + Math.floor(rand() * 2);
    const arriveBTick = acceptATick + reconnectDelay + Math.floor(rand() * 2);
    const evtBId = `SIM-T${trialIndex}-B1`;
    packets.push({
      eventId: evtBId,
      trialIndex,
      coordinatorId: 'coordinator_b',
      responderId: 'resp-bravo',
      action: 'ACCEPT',
      baseOwnershipVersion: 0,
      localSequence: seqB++,
      logicalTime: logicalTime++,
      createdTick: acceptATick + 1,
      arrivalTick: arriveBTick,
      isDuplicateCopy: false,
      isExpectedStale: false,
      isConcurrentPartitionClaim: true,
    });
    reconnectionTick = Math.max(reconnectionTick, arriveBTick);

    if (includeDuplicate) {
      packets.push({
        eventId: evtBId,
        trialIndex,
        coordinatorId: 'coordinator_b',
        responderId: 'resp-bravo',
        action: 'ACCEPT',
        baseOwnershipVersion: 0,
        localSequence: seqB - 1,
        logicalTime: logicalTime - 1,
        createdTick: acceptATick + 1,
        arrivalTick: arriveBTick + 1,
        isDuplicateCopy: true,
        isExpectedStale: false,
        isConcurrentPartitionClaim: false,
      });
    }
  } else {
    // Normal handover by Coordinator A after initial commit (v1 -> v2)
    const handoverTick = acceptATick + jitterA + 2;
    const handoverId = `SIM-T${trialIndex}-A2`;
    packets.push({
      eventId: handoverId,
      trialIndex,
      coordinatorId: 'coordinator_a',
      responderId: 'resp-charlie',
      action: 'HANDOVER',
      baseOwnershipVersion: 1,
      localSequence: seqA++,
      logicalTime: logicalTime++,
      createdTick: handoverTick,
      arrivalTick: handoverTick,
      isDuplicateCopy: false,
      isExpectedStale: false,
      isConcurrentPartitionClaim: false,
    });
    reconnectionTick = Math.max(reconnectionTick, handoverTick);

    if (includeDuplicate) {
      // Simulate duplicate delivery of release/handover or accept
      packets.push({
        eventId: handoverId,
        trialIndex,
        coordinatorId: 'coordinator_a',
        responderId: 'resp-charlie',
        action: 'HANDOVER',
        baseOwnershipVersion: 1,
        localSequence: seqA - 1,
        logicalTime: logicalTime - 1,
        createdTick: handoverTick,
        arrivalTick: handoverTick + 1,
        isDuplicateCopy: true,
        isExpectedStale: false,
        isConcurrentPartitionClaim: false,
      });
    }

    if (includeStale) {
      // A delayed message built at v0 arrives after v1/v2 transition
      const staleArrival = handoverTick + 2 + Math.floor(rand() * 2);
      packets.push({
        eventId: `SIM-T${trialIndex}-STALE`,
        trialIndex,
        coordinatorId: 'coordinator_b',
        responderId: 'resp-delta',
        action: 'ACCEPT',
        baseOwnershipVersion: 0,
        localSequence: seqB++,
        logicalTime: 1,
        createdTick: acceptATick,
        arrivalTick: staleArrival,
        isDuplicateCopy: false,
        isExpectedStale: true,
        isConcurrentPartitionClaim: false,
      });
      reconnectionTick = Math.max(reconnectionTick, staleArrival);
    }
  }

  // Sort packets by simulated wire arrival tick
  packets.sort((a, b) => a.arrivalTick - b.arrivalTick || a.logicalTime - b.logicalTime);

  return {
    packets,
    hasConcurrentPartition: isPartitioned,
    reconnectionTick,
  };
}

/**
 * Approach A: Simplified first-arrival-wins baseline.
 * Keeps only a single owner slot per incident without version tracking,
 * duplicate event ID filtering, or conflict preservation.
 */
function simulateApproachA(
  trials: Array<{
    packets: SimulatedPacket[];
    hasConcurrentPartition: boolean;
    reconnectionTick: number;
  }>
): ApproachMetrics {
  let conflictingTrials = 0;
  let staleAccepted = 0;
  let duplicateTransitions = 0;
  let totalConvergenceTicks = 0;
  let validRejections = 0;
  let totalValidNonStaleAcceptances = 0;
  let simultaneousViolations = 0;
  let totalEventsProcessed = 0;

  for (const trial of trials) {
    let committedOwner: string | null = null;
    let firstArrivalTick: number | null = null;
    let transitionCount = 0;
    let trialHadConflictSituation = false;
    let trialHadSimultaneousDispatch = false;

    for (const pkt of trial.packets) {
      totalEventsProcessed += 1;

      if (!pkt.isExpectedStale && !pkt.isDuplicateCopy && pkt.action === 'ACCEPT') {
        totalValidNonStaleAcceptances += 1;
      }

      if (pkt.isDuplicateCopy) {
        // Without event-ID idempotency, a duplicate packet triggers a redundant state check/transition
        duplicateTransitions += 1;
        transitionCount += 1;
        continue;
      }

      if (pkt.isExpectedStale) {
        // Without version checking, a stale packet arriving after handover either wrongly alters state
        // or causes unflagged conflicting contention instead of clean stale rejection.
        staleAccepted += 1;
        committedOwner = pkt.responderId;
        transitionCount += 1;
        trialHadConflictSituation = true;
        continue;
      }

      if (pkt.action === 'ACCEPT') {
        if (committedOwner === null) {
          committedOwner = pkt.responderId;
          firstArrivalTick = pkt.arrivalTick;
          transitionCount += 1;
        } else {
          // First-arrival-wins silently discards the competing coordinator's valid acceptance
          // while both coordinators assumed local acceptance during disconnection.
          validRejections += 1;
          trialHadConflictSituation = true;
          if (pkt.isConcurrentPartitionClaim) {
            trialHadSimultaneousDispatch = true;
          }
        }
      } else if (pkt.action === 'HANDOVER') {
        committedOwner = pkt.responderId;
        if (firstArrivalTick === null) {
          firstArrivalTick = pkt.arrivalTick;
        }
        transitionCount += 1;
      } else if (pkt.action === 'RELEASE') {
        committedOwner = null;
        transitionCount += 1;
      }
    }

    if (trialHadConflictSituation) conflictingTrials += 1;
    if (trialHadSimultaneousDispatch) simultaneousViolations += 1;

    // Baseline settles immediately upon first arrival without waiting for human conflict review
    const settledTick = firstArrivalTick ?? trial.reconnectionTick;
    const convergence = Math.max(1, settledTick - (trial.packets[0]?.createdTick ?? 1) + 1);
    totalConvergenceTicks += convergence + (transitionCount > 0 ? 0 : 1);
  }

  const count = Math.max(1, trials.length);

  return {
    approachName: 'Approach A: Simplified First-Arrival-Wins Baseline',
    isBaseline: true,
    conflictingOwnershipRate: round1((conflictingTrials / count) * 100),
    staleAcceptanceErrorRate: round1(
      (staleAccepted / Math.max(1, totalEventsProcessed)) * 100
    ),
    duplicateTransitionRate: round1(
      (duplicateTransitions / Math.max(1, totalEventsProcessed)) * 100
    ),
    convergenceTimeTicks: round1(totalConvergenceTicks / count),
    unresolvedConflictCount: 0, // Baseline skips conflict review entirely
    validAcceptanceRejectionRate: round1(
      (validRejections / Math.max(1, totalValidNonStaleAcceptances)) * 100
    ),
    simultaneousOwnershipViolations: simultaneousViolations,
    totalEventsProcessed,
  };
}

/**
 * Approach B: Conflict-aware ownership handling executed via the real OwnershipEngine.
 */
function simulateApproachB(
  trials: Array<{
    packets: SimulatedPacket[];
    hasConcurrentPartition: boolean;
    reconnectionTick: number;
  }>,
  adminReviewTicks: number
): ApproachMetrics {
  let conflictingTrials = 0;
  let staleAccepted = 0;
  let duplicateTransitions = 0;
  let totalConvergenceTicks = 0;
  let unresolvedConflicts = 0;
  let validRejections = 0;
  let totalValidNonStaleAcceptances = 0;
  let simultaneousViolations = 0;
  let totalEventsProcessed = 0;

  for (const trial of trials) {
    const engine = new OwnershipEngine();
    const created = engine.createIncident({
      title: `Evaluation Trial ${trial.packets[0]?.trialIndex ?? 0}`,
      description: 'Controlled comparative evaluation incident.',
      location: 'Simulation Sector',
      priority: 'high',
    });

    let lastDeliveryTick = 1;
    let trialConflicted = false;

    for (const pkt of trial.packets) {
      totalEventsProcessed += 1;
      if (!pkt.isExpectedStale && !pkt.isDuplicateCopy && pkt.action === 'ACCEPT') {
        totalValidNonStaleAcceptances += 1;
      }

      const result = engine.deliverEventToServer({
        eventId: pkt.eventId,
        incidentId: created.id,
        responderId: pkt.responderId,
        action: pkt.action,
        coordinatorId: pkt.coordinatorId,
        baseOwnershipVersion: pkt.baseOwnershipVersion,
        localSequence: pkt.localSequence,
        logicalTime: pkt.logicalTime,
      });

      lastDeliveryTick = Math.max(lastDeliveryTick, pkt.arrivalTick);

      if (result.outcome === 'CONFLICTED') {
        trialConflicted = true;
      }

      if (pkt.isExpectedStale && result.outcome === 'COMMITTED') {
        staleAccepted += 1;
      }
      if (pkt.isDuplicateCopy && result.outcome === 'COMMITTED') {
        duplicateTransitions += 1;
      }
    }

    const latestIncident = engine
      .getState()
      .incidents.find((inc) => inc.id === created.id)!;

    if (trialConflicted || latestIncident.status === 'conflicted') {
      conflictingTrials += 1;
    }
    if (latestIncident.status === 'conflicted') {
      unresolvedConflicts += 1;
    }

    // Approach B pauses conflicted incidents for authorised Administrator review,
    // which adds review latency relative to automatic overwrite.
    const startTick = trial.packets[0]?.createdTick ?? 1;
    const reviewOverhead = latestIncident.status === 'conflicted' ? adminReviewTicks : 0;
    const convergence = Math.max(1, lastDeliveryTick - startTick + 1 + reviewOverhead);
    totalConvergenceTicks += convergence;
  }

  const count = Math.max(1, trials.length);

  return {
    approachName: 'Approach B: Conflict-Aware Ownership Handling',
    isBaseline: false,
    conflictingOwnershipRate: round1((conflictingTrials / count) * 100),
    staleAcceptanceErrorRate: round1(
      (staleAccepted / Math.max(1, totalEventsProcessed)) * 100
    ),
    duplicateTransitionRate: round1(
      (duplicateTransitions / Math.max(1, totalEventsProcessed)) * 100
    ),
    convergenceTimeTicks: round1(totalConvergenceTicks / count),
    unresolvedConflictCount: unresolvedConflicts,
    validAcceptanceRejectionRate: round1(
      (validRejections / Math.max(1, totalValidNonStaleAcceptances)) * 100
    ),
    simultaneousOwnershipViolations: simultaneousViolations,
    totalEventsProcessed,
  };
}

export function runComparativeEvaluation(input: {
  scenarioId: ExperimentScenarioId;
  seed: number;
  trialCount: number;
}): EvaluationComparisonResult {
  const scenario = SCENARIOS[input.scenarioId];
  const rand = createRng(input.seed);

  const trials = Array.from({length: input.trialCount}, (_, idx) =>
    generateTrialPackets(idx + 1, scenario, rand)
  );

  const approachA = simulateApproachA(trials);
  const approachB = simulateApproachB(trials, scenario.adminReviewTicks);

  return {
    scenarioId: input.scenarioId,
    scenarioTitle: scenario.title,
    scenarioSummary: scenario.summary,
    seed: input.seed,
    trialCount: input.trialCount,
    executedAt: new Date().toISOString(),
    approachA,
    approachB,
  };
}
