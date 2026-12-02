import {randomUUID} from 'node:crypto';
import type {
  CompetingClaim,
  CoordinatorActionType,
  CoordinatorId,
  CoordinatorState,
  EvaluationCounters,
  Incident,
  IncidentPriority,
  NetworkDeliveryStatus,
  NetworkMessageRecord,
  NetworkSimulationSettings,
  OwnershipEvent,
  OwnershipEventOutcome,
  ProcessEventResult,
  QueuedOwnershipMessage,
  Responder,
  SimulationState,
  TimelineEntry,
  TimelineKind,
  UserRole,
} from '../../shared/types.ts';

export class EngineError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'EngineError';
    this.statusCode = statusCode;
  }
}

const DEFAULT_NETWORK_SETTINGS: NetworkSimulationSettings = {
  seed: 20260401,
  delayTicks: 0,
  dropRatePercent: 0,
  duplicateRatePercent: 0,
  outOfOrderEnabled: false,
};

const DEFAULT_RESPONDERS: Responder[] = [
  {
    id: 'resp-alpha',
    name: 'Responder Alpha',
    unitCode: 'UNIT-A1',
    specialty: 'Swiftwater Rescue Boat',
    homeZone: 'North Bank',
  },
  {
    id: 'resp-bravo',
    name: 'Responder Bravo',
    unitCode: 'UNIT-B2',
    specialty: 'Emergency Medical & Evacuation',
    homeZone: 'South Bridge',
  },
  {
    id: 'resp-charlie',
    name: 'Responder Charlie',
    unitCode: 'UNIT-C3',
    specialty: 'Drainage Pump & Road Clearing',
    homeZone: 'East Ward',
  },
  {
    id: 'resp-delta',
    name: 'Responder Delta',
    unitCode: 'UNIT-D4',
    specialty: 'Ground Search & Relief Supply',
    homeZone: 'Central Basin',
  },
];

function createSeedIncidents(nowIso: string): Incident[] {
  return [
    {
      id: 'INC-101',
      title: 'Flood Emergency at North Sector',
      description:
        'Rising river water has covered the northern bridge approach road. Vehicle access is blocked and nearby households need evacuation support.',
      location: 'North Sector Bridge, Ward 4',
      priority: 'critical',
      status: 'open',
      imageRef: '/src/assets/images/flood_river_bridge_1796233403407.jpg',
      committedOwner: null,
      ownershipVersion: 0,
      committedFromBaseVersion: null,
      lastResolvedVersion: 0,
      activeClaims: [],
      resolutionHistory: [],
      eventHistory: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'INC-102',
      title: 'Waterlogged Access at Community Health Clinic',
      description:
        'Heavy runoff has cut off the main clinic road. Sandbag reinforcement and patient transfer coordination are requested.',
      location: 'Chhota Gaon Clinic, Sector 2',
      priority: 'high',
      status: 'open',
      imageRef: '/src/assets/images/flood_clinic_road_1796233401161.jpg',
      committedOwner: null,
      ownershipVersion: 0,
      committedFromBaseVersion: null,
      lastResolvedVersion: 0,
      activeClaims: [],
      resolutionHistory: [],
      eventHistory: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function createInitialCoordinators(): Record<CoordinatorId, CoordinatorState> {
  return {
    coordinator_a: {
      coordinatorId: 'coordinator_a',
      label: 'Coordinator A',
      zone: 'North Sector Desk',
      connected: true,
      localSequenceCounter: 0,
      logicalClock: 0,
      localClaimsByIncident: {},
      outbox: [],
    },
    coordinator_b: {
      coordinatorId: 'coordinator_b',
      label: 'Coordinator B',
      zone: 'South Sector Desk',
      connected: true,
      localSequenceCounter: 0,
      logicalClock: 0,
      localClaimsByIncident: {},
      outbox: [],
    },
  };
}

function outcomeToDeliveryStatus(outcome: OwnershipEventOutcome): NetworkDeliveryStatus {
  switch (outcome) {
    case 'COMMITTED':
    case 'RESOLVED':
      return 'DELIVERED_COMMITTED';
    case 'CONFLICTED':
      return 'DELIVERED_CONFLICT';
    case 'DUPLICATE':
      return 'DELIVERED_DUPLICATE';
    case 'STALE':
      return 'DELIVERED_STALE';
    case 'PENDING_LOCAL':
      return 'WAITING_FOR_CONNECTION';
  }
}

export class OwnershipEngine {
  private incidents: Incident[] = [];
  private responders: Responder[] = [];
  private coordinators: Record<CoordinatorId, CoordinatorState>;
  private globalLogicalClock = 0;
  private processedEventIds = new Set<string>();
  private committedClaimByIncident = new Map<string, CompetingClaim>();
  private incidentSequence = 103;
  private currentTick = 0;
  private networkSettings: NetworkSimulationSettings = {...DEFAULT_NETWORK_SETTINGS};
  private prngState: number = DEFAULT_NETWORK_SETTINGS.seed;
  private networkMessages: NetworkMessageRecord[] = [];
  private messageSequence = 1;
  private timeline: TimelineEntry[] = [];
  private timelineSequence = 1;

  constructor() {
    this.coordinators = createInitialCoordinators();
    this.reset();
  }

  private recordTimeline(input: {
    incidentId: string | null;
    kind: TimelineKind;
    title: string;
    description: string;
    actor: string;
    timestamp?: string;
  }) {
    this.timeline.push({
      id: `TL-${String(this.timelineSequence++).padStart(4, '0')}`,
      incidentId: input.incidentId,
      kind: input.kind,
      title: input.title,
      description: input.description,
      timestamp: input.timestamp ?? new Date().toISOString(),
      actor: input.actor,
    });
  }

  private nextRandom(): number {
    // Deterministic Mulberry32 PRNG
    this.prngState = (this.prngState + 0x6d2b79f5) | 0;
    let t = Math.imul(this.prngState ^ (this.prngState >>> 15), 1 | this.prngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  reset(preserveSettings = false): SimulationState {
    const nowIso = new Date().toISOString();
    this.incidents = createSeedIncidents(nowIso);
    this.responders = DEFAULT_RESPONDERS.map((r) => ({...r}));
    this.coordinators = createInitialCoordinators();
    this.globalLogicalClock = 0;
    this.processedEventIds.clear();
    this.committedClaimByIncident.clear();
    this.incidentSequence = 103;
    this.currentTick = 0;
    if (!preserveSettings) {
      this.networkSettings = {...DEFAULT_NETWORK_SETTINGS};
    }
    this.prngState = this.networkSettings.seed;
    this.networkMessages = [];
    this.messageSequence = 1;
    this.timeline = [];
    this.timelineSequence = 1;

    for (const inc of this.incidents) {
      this.recordTimeline({
        incidentId: inc.id,
        kind: 'INCIDENT_CREATED',
        title: `Incident ${inc.id} created`,
        description: `${inc.title} (${inc.location}) logged at ${inc.priority} priority.`,
        actor: 'Dispatch Log',
        timestamp: nowIso,
      });
    }
    return this.getState();
  }

  getState(): SimulationState {
    const evaluation = this.computeEvaluation();
    const networkConnected =
      this.coordinators.coordinator_a.connected &&
      this.coordinators.coordinator_b.connected;

    return {
      incidents: structuredClone(this.incidents),
      responders: structuredClone(this.responders),
      coordinators: structuredClone(this.coordinators),
      network: {
        currentTick: this.currentTick,
        networkConnected,
        settings: {...this.networkSettings},
        messages: structuredClone(this.networkMessages),
      },
      timeline: structuredClone(this.timeline),
      globalLogicalClock: this.globalLogicalClock,
      processedEventIds: Array.from(this.processedEventIds),
      evaluation,
    };
  }

  private computeEvaluation(): EvaluationCounters {
    let assignedIncidents = 0;
    let conflictedIncidents = 0;
    let resolvedIncidents = 0;
    let totalEventsPreserved = 0;
    let duplicateEventsIgnored = 0;
    let staleEventsRejected = 0;

    for (const incident of this.incidents) {
      if (incident.status === 'assigned') assignedIncidents += 1;
      if (incident.status === 'conflicted') conflictedIncidents += 1;
      if (incident.status === 'resolved') resolvedIncidents += 1;

      totalEventsPreserved += incident.eventHistory.length;
      for (const evt of incident.eventHistory) {
        if (evt.eventType === 'DUPLICATE_IGNORED') duplicateEventsIgnored += 1;
        if (evt.eventType === 'STALE_REJECTED') staleEventsRejected += 1;
      }
    }

    const pendingOutboxMessages =
      this.coordinators.coordinator_a.outbox.length +
      this.coordinators.coordinator_b.outbox.length;

    const droppedMessages = this.networkMessages.filter(
      (m) => m.messageStatus === 'DROPPED'
    ).length;
    const delayedMessages = this.networkMessages.filter(
      (m) => m.messageStatus === 'DELAYED'
    ).length;

    const activeIncidents = this.incidents.filter(
      (inc) => inc.status !== 'resolved'
    ).length;

    return {
      totalIncidents: this.incidents.length,
      activeIncidents,
      assignedIncidents,
      conflictedIncidents,
      resolvedIncidents,
      totalEventsPreserved,
      duplicateEventsIgnored,
      staleEventsRejected,
      pendingOutboxMessages,
      droppedMessages,
      delayedMessages,
    };
  }

  createIncident(input: {
    title: string;
    description: string;
    location: string;
    priority: IncidentPriority;
    imageRef?: string | null;
  }): Incident {
    const nowIso = new Date().toISOString();
    const id = `INC-${this.incidentSequence++}`;
    const incident: Incident = {
      id,
      title: input.title,
      description: input.description,
      location: input.location,
      priority: input.priority,
      status: 'open',
      imageRef: input.imageRef ?? null,
      committedOwner: null,
      ownershipVersion: 0,
      committedFromBaseVersion: null,
      lastResolvedVersion: 0,
      activeClaims: [],
      resolutionHistory: [],
      eventHistory: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.incidents.unshift(incident);
    this.recordTimeline({
      incidentId: incident.id,
      kind: 'INCIDENT_CREATED',
      title: `Incident ${incident.id} created`,
      description: `${incident.title} (${incident.location}) logged at ${incident.priority} priority.`,
      actor: 'Coordinator Desk',
      timestamp: nowIso,
    });
    return structuredClone(incident);
  }

  setCoordinatorConnectivity(
    coordinatorId: CoordinatorId,
    connected: boolean
  ): CoordinatorState {
    const coordinator = this.coordinators[coordinatorId];
    if (!coordinator) {
      throw new EngineError(`Unknown coordinator: ${coordinatorId}`, 404);
    }
    const previous = coordinator.connected;
    coordinator.connected = connected;
    if (previous !== connected) {
      this.recordTimeline({
        incidentId: null,
        kind: connected ? 'NETWORK_RECONNECTED' : 'NETWORK_DISCONNECTED',
        title: connected
          ? `${coordinator.label} reconnected`
          : `${coordinator.label} disconnected`,
        description: connected
          ? `${coordinator.label} can exchange ownership updates with the server again.`
          : `${coordinator.label} lost connectivity and is working independently.`,
        actor: coordinator.label,
      });
    }
    return structuredClone(coordinator);
  }

  setGlobalNetwork(connected: boolean): SimulationState {
    const wasConnected =
      this.coordinators.coordinator_a.connected &&
      this.coordinators.coordinator_b.connected;
    this.coordinators.coordinator_a.connected = connected;
    this.coordinators.coordinator_b.connected = connected;
    if (wasConnected !== connected) {
      this.recordTimeline({
        incidentId: null,
        kind: connected ? 'NETWORK_RECONNECTED' : 'NETWORK_DISCONNECTED',
        title: connected ? 'Network reconnected' : 'Network disconnected',
        description: connected
          ? 'Both coordinators reconnected to the central server.'
          : 'Network link interrupted. Coordinators A and B are working independently.',
        actor: 'Network Simulation',
      });
    }
    return this.getState();
  }

  updateNetworkSettings(settings: NetworkSimulationSettings): SimulationState {
    this.networkSettings = {...settings};
    this.prngState = settings.seed;
    return this.getState();
  }

  private createMessageRecord(input: {
    eventId: string;
    sender: CoordinatorId;
    incidentId: string;
    responderId: string;
    action: CoordinatorActionType;
    baseOwnershipVersion: number;
    localSequence: number;
    logicalTime: number;
    deliverAtTick: number;
    messageStatus: NetworkMessageRecord['messageStatus'];
    deliveryStatus: NetworkMessageRecord['deliveryStatus'];
    isDuplicateCopy?: boolean;
    note: string;
  }): NetworkMessageRecord {
    const msg: NetworkMessageRecord = {
      messageId: `MSG-${String(this.messageSequence++).padStart(4, '0')}`,
      eventId: input.eventId,
      sender: input.sender,
      receiver: 'Central Ownership Server',
      incidentId: input.incidentId,
      responderId: input.responderId,
      action: input.action,
      baseOwnershipVersion: input.baseOwnershipVersion,
      localSequence: input.localSequence,
      logicalTime: input.logicalTime,
      createdTick: this.currentTick,
      deliverAtTick: input.deliverAtTick,
      messageStatus: input.messageStatus,
      deliveryStatus: input.deliveryStatus,
      isDuplicateCopy: Boolean(input.isDuplicateCopy),
      createdAt: new Date().toISOString(),
      deliveredAt: null,
      note: input.note,
    };
    this.networkMessages.unshift(msg);
    return msg;
  }

  private transmitMessageRecord(
    msg: NetworkMessageRecord,
    bypassFaults = false
  ): ProcessEventResult | null {
    // Remove from sender outbox if present
    const senderCoord = this.coordinators[msg.sender];
    senderCoord.outbox = senderCoord.outbox.filter((m) => m.eventId !== msg.eventId || msg.isDuplicateCopy);

    if (!bypassFaults && !msg.isDuplicateCopy) {
      if (
        this.networkSettings.dropRatePercent > 0 &&
        this.nextRandom() * 100 < this.networkSettings.dropRatePercent
      ) {
        msg.messageStatus = 'DROPPED';
        msg.deliveryStatus = 'DROPPED_ON_WIRE';
        msg.note = `Dropped during transmission (simulated ${this.networkSettings.dropRatePercent}% loss).`;
        return null;
      }
    }

    const result = this.deliverEventToServer({
      eventId: msg.eventId,
      incidentId: msg.incidentId,
      responderId: msg.responderId,
      action: msg.action,
      coordinatorId: msg.sender,
      baseOwnershipVersion: msg.baseOwnershipVersion,
      localSequence: msg.localSequence,
      logicalTime: msg.logicalTime,
    });

    msg.messageStatus = 'DELIVERED';
    msg.deliveryStatus = outcomeToDeliveryStatus(result.outcome);
    msg.deliveredAt = new Date().toISOString();
    msg.note = result.message;

    // Duplicate simulation: deterministically generate and deliver a duplicate copy
    if (
      !bypassFaults &&
      !msg.isDuplicateCopy &&
      this.networkSettings.duplicateRatePercent > 0 &&
      this.nextRandom() * 100 < this.networkSettings.duplicateRatePercent
    ) {
      const dupRecord = this.createMessageRecord({
        eventId: msg.eventId,
        sender: msg.sender,
        incidentId: msg.incidentId,
        responderId: msg.responderId,
        action: msg.action,
        baseOwnershipVersion: msg.baseOwnershipVersion,
        localSequence: msg.localSequence,
        logicalTime: msg.logicalTime,
        deliverAtTick: this.currentTick,
        messageStatus: 'DUPLICATE_COPY',
        deliveryStatus: 'DELAYED_IN_TRANSIT',
        isDuplicateCopy: true,
        note: `Duplicate packet of ${msg.eventId} arriving on the wire.`,
      });
      const dupResult = this.deliverEventToServer({
        eventId: dupRecord.eventId,
        incidentId: dupRecord.incidentId,
        responderId: dupRecord.responderId,
        action: dupRecord.action,
        coordinatorId: dupRecord.sender,
        baseOwnershipVersion: dupRecord.baseOwnershipVersion,
        localSequence: dupRecord.localSequence,
        logicalTime: dupRecord.logicalTime,
      });
      dupRecord.messageStatus = 'DELIVERED';
      dupRecord.deliveryStatus = outcomeToDeliveryStatus(dupResult.outcome);
      dupRecord.deliveredAt = new Date().toISOString();
      dupRecord.note = dupResult.message;
    }

    return result;
  }

  submitCoordinatorClaim(input: {
    incidentId: string;
    coordinatorId: CoordinatorId;
    responderId?: string;
    action?: CoordinatorActionType;
    baseOwnershipVersion?: number;
    eventId?: string;
  }): {
    mode: 'QUEUED_OFFLINE' | 'QUEUED_IN_TRANSIT' | 'DELIVERED';
    result?: ProcessEventResult;
    state: SimulationState;
  } {
    const action: CoordinatorActionType = input.action ?? 'ACCEPT';

    const incident = this.incidents.find((item) => item.id === input.incidentId);
    if (!incident) {
      throw new EngineError(`Incident ${input.incidentId} not found`, 404);
    }

    const coordinator = this.coordinators[input.coordinatorId];
    if (!coordinator) {
      throw new EngineError(`Coordinator ${input.coordinatorId} not found`, 404);
    }

    const localClaim = coordinator.localClaimsByIncident[incident.id];
    let responderId = input.responderId?.trim() ?? '';

    if (action === 'RELEASE') {
      const targetOwner =
        responderId ||
        incident.committedOwner ||
        (localClaim?.localStatus === 'LOCAL_UNCONFIRMED' ? localClaim.responderId : '') ||
        '';
      if (!targetOwner) {
        throw new EngineError(
          'This incident does not currently have an assigned responder to release.',
          400
        );
      }
      responderId = targetOwner;
    } else {
      const responder = this.responders.find((item) => item.id === responderId);
      if (!responder) {
        throw new EngineError(`Responder ${responderId || '(none)'} not found`, 404);
      }
      if (action === 'HANDOVER') {
        const currentKnownOwner =
          coordinator.connected
            ? incident.committedOwner
            : localClaim?.localStatus === 'LOCAL_UNCONFIRMED' && localClaim.action !== 'RELEASE'
              ? localClaim.responderId
              : incident.committedOwner;
        if (!currentKnownOwner) {
          throw new EngineError(
            'Accept the incident before handing it over to another responder.',
            400
          );
        }
        if (responder.id === currentKnownOwner) {
          throw new EngineError(
            'Select a different responder to hand over this incident.',
            400
          );
        }
      }
    }

    coordinator.localSequenceCounter += 1;
    coordinator.logicalClock += 1;

    const baseOwnershipVersion =
      input.baseOwnershipVersion ?? incident.ownershipVersion;
    const eventId =
      input.eventId ??
      `EVT-${input.coordinatorId === 'coordinator_a' ? 'A' : 'B'}-${coordinator.localSequenceCounter}-${randomUUID().slice(0, 6)}`;
    const nowIso = new Date().toISOString();
    const responderName =
      this.responders.find((r) => r.id === responderId)?.name ?? responderId;

    if (!coordinator.connected) {
      coordinator.localClaimsByIncident[incident.id] = {
        eventId,
        incidentId: incident.id,
        responderId,
        action,
        coordinatorId: input.coordinatorId,
        baseOwnershipVersion,
        localSequence: coordinator.localSequenceCounter,
        logicalTime: coordinator.logicalClock,
        localStatus: 'LOCAL_UNCONFIRMED',
        createdAt: nowIso,
      };

      const queuedMsg: QueuedOwnershipMessage = {
        messageId: `MSG-${randomUUID().slice(0, 8)}`,
        eventId,
        incidentId: incident.id,
        responderId,
        action,
        coordinatorId: input.coordinatorId,
        baseOwnershipVersion,
        localSequence: coordinator.localSequenceCounter,
        logicalTime: coordinator.logicalClock,
        queuedAt: nowIso,
      };
      coordinator.outbox.push(queuedMsg);

      this.createMessageRecord({
        eventId,
        sender: input.coordinatorId,
        incidentId: incident.id,
        responderId,
        action,
        baseOwnershipVersion,
        localSequence: coordinator.localSequenceCounter,
        logicalTime: coordinator.logicalClock,
        deliverAtTick: this.currentTick,
        messageStatus: 'PENDING',
        deliveryStatus: 'WAITING_FOR_CONNECTION',
        note: `Queued while ${coordinator.label} is disconnected.`,
      });

      const submittedType =
        action === 'HANDOVER'
          ? 'HANDOVER_SUBMITTED'
          : action === 'RELEASE'
            ? 'RELEASE_SUBMITTED'
            : 'CLAIM_SUBMITTED';

      const noteText =
        action === 'HANDOVER'
          ? `${coordinator.label} recorded a local provisional handover to ${responderName} while waiting for connection.`
          : action === 'RELEASE'
            ? `${coordinator.label} recorded a local provisional release of ${responderName} while waiting for connection.`
            : `${coordinator.label} recorded a local provisional claim for ${responderName} while waiting for connection.`;

      incident.eventHistory.push({
        eventId,
        incidentId: incident.id,
        responderId,
        coordinatorId: input.coordinatorId,
        eventType: submittedType,
        classification: 'UNRESOLVED',
        baseOwnershipVersion,
        localSequence: coordinator.localSequenceCounter,
        logicalTime: coordinator.logicalClock,
        receivedTime: null,
        outcome: 'PENDING_LOCAL',
        note: noteText,
      });
      incident.updatedAt = nowIso;

      this.recordTimeline({
        incidentId: incident.id,
        kind: 'COORDINATOR_ACTION',
        title:
          action === 'HANDOVER'
            ? `${coordinator.label} handed over ${incident.id} offline to ${responderName}`
            : action === 'RELEASE'
              ? `${coordinator.label} released ${incident.id} offline`
              : `${coordinator.label} accepted ${responderName} offline`,
        description: `Saved locally while disconnected for ${incident.id}. Waiting for connection before confirmation.`,
        actor: coordinator.label,
        timestamp: nowIso,
      });

      return {
        mode: 'QUEUED_OFFLINE',
        state: this.getState(),
      };
    }

    // Connected: check if simulated network delay is configured
    coordinator.localClaimsByIncident[incident.id] = {
      eventId,
      incidentId: incident.id,
      responderId,
      action,
      coordinatorId: input.coordinatorId,
      baseOwnershipVersion,
      localSequence: coordinator.localSequenceCounter,
      logicalTime: coordinator.logicalClock,
      localStatus: 'QUEUED_FOR_SYNC',
      createdAt: nowIso,
    };

    if (this.networkSettings.delayTicks > 0) {
      const deliverAtTick = this.currentTick + this.networkSettings.delayTicks;
      coordinator.outbox.push({
        messageId: `MSG-${randomUUID().slice(0, 8)}`,
        eventId,
        incidentId: incident.id,
        responderId,
        action,
        coordinatorId: input.coordinatorId,
        baseOwnershipVersion,
        localSequence: coordinator.localSequenceCounter,
        logicalTime: coordinator.logicalClock,
        queuedAt: nowIso,
      });

      this.createMessageRecord({
        eventId,
        sender: input.coordinatorId,
        incidentId: incident.id,
        responderId,
        action,
        baseOwnershipVersion,
        localSequence: coordinator.localSequenceCounter,
        logicalTime: coordinator.logicalClock,
        deliverAtTick,
        messageStatus: 'DELAYED',
        deliveryStatus: 'DELAYED_IN_TRANSIT',
        note: `In transit — scheduled for tick ${deliverAtTick}.`,
      });

      return {
        mode: 'QUEUED_IN_TRANSIT',
        state: this.getState(),
      };
    }

    const msgRecord = this.createMessageRecord({
      eventId,
      sender: input.coordinatorId,
      incidentId: incident.id,
      responderId,
      action,
      baseOwnershipVersion,
      localSequence: coordinator.localSequenceCounter,
      logicalTime: coordinator.logicalClock,
      deliverAtTick: this.currentTick,
      messageStatus: 'PENDING',
      deliveryStatus: 'DELAYED_IN_TRANSIT',
      note: 'Transmitting to Central Ownership Server.',
    });

    const result = this.transmitMessageRecord(msgRecord);

    return {
      mode: 'DELIVERED',
      result: result ?? undefined,
      state: this.getState(),
    };
  }

  deliverPendingMessages(targetCoordinatorId?: CoordinatorId): {
    delivered: ProcessEventResult[];
    dropped: number;
    skippedDisconnected: CoordinatorId[];
    state: SimulationState;
  } {
    const targets: CoordinatorId[] = targetCoordinatorId
      ? [targetCoordinatorId]
      : ['coordinator_a', 'coordinator_b'];

    const skippedDisconnected: CoordinatorId[] = [];
    const connectedTargets: CoordinatorId[] = [];

    for (const coordId of targets) {
      const coord = this.coordinators[coordId];
      if (!coord.connected) {
        if (coord.outbox.length > 0) {
          skippedDisconnected.push(coordId);
        }
      } else {
        connectedTargets.push(coordId);
      }
    }

    // Collect pending/delayed message records for connected targets
    let readyRecords = this.networkMessages
      .filter(
        (m) =>
          connectedTargets.includes(m.sender) &&
          (m.messageStatus === 'PENDING' || m.messageStatus === 'DELAYED')
      )
      .slice()
      .reverse(); // chronological order by default

    if (this.networkSettings.outOfOrderEnabled && readyRecords.length > 1) {
      // Deterministic out-of-order permutation using seeded PRNG
      readyRecords = readyRecords.slice();
      for (let i = readyRecords.length - 1; i > 0; i--) {
        const j = Math.floor(this.nextRandom() * (i + 1));
        [readyRecords[i], readyRecords[j]] = [readyRecords[j], readyRecords[i]];
      }
      // Guarantee visible out-of-order change if random shuffle ended up identical
      if (readyRecords.length >= 2) {
        readyRecords.reverse();
      }
    }

    const delivered: ProcessEventResult[] = [];
    let dropped = 0;

    for (const record of readyRecords) {
      const res = this.transmitMessageRecord(record);
      if (res) {
        delivered.push(res);
      } else {
        dropped += 1;
      }
    }

    return {
      delivered,
      dropped,
      skippedDisconnected,
      state: this.getState(),
    };
  }

  advanceSimulation(): {
    tick: number;
    delivered: ProcessEventResult[];
    dropped: number;
    state: SimulationState;
  } {
    this.currentTick += 1;

    let dueRecords = this.networkMessages
      .filter((m) => {
        const senderConnected = this.coordinators[m.sender].connected;
        if (!senderConnected) return false;
        if (m.messageStatus === 'DELAYED') {
          return m.deliverAtTick <= this.currentTick;
        }
        return m.messageStatus === 'PENDING';
      })
      .slice()
      .reverse();

    if (this.networkSettings.outOfOrderEnabled && dueRecords.length > 1) {
      dueRecords.reverse();
    }

    const delivered: ProcessEventResult[] = [];
    let dropped = 0;

    for (const record of dueRecords) {
      const res = this.transmitMessageRecord(record);
      if (res) {
        delivered.push(res);
      } else {
        dropped += 1;
      }
    }

    return {
      tick: this.currentTick,
      delivered,
      dropped,
      state: this.getState(),
    };
  }

  retryDroppedMessage(messageId: string): {
    result: ProcessEventResult;
    state: SimulationState;
  } {
    const msg = this.networkMessages.find((m) => m.messageId === messageId);
    if (!msg) {
      throw new EngineError(`Message ${messageId} not found`, 404);
    }
    if (msg.messageStatus !== 'DROPPED') {
      throw new EngineError('Only dropped messages can be retried.', 400);
    }
    if (!this.coordinators[msg.sender].connected) {
      throw new EngineError(
        `${this.coordinators[msg.sender].label} is disconnected. Reconnect before retrying.`,
        400
      );
    }

    const result = this.transmitMessageRecord(msg, true);
    if (!result) {
      throw new EngineError('Retry failed unexpectedly.', 500);
    }
    return {
      result,
      state: this.getState(),
    };
  }

  replayMainScenario(): {
    summary: string;
    state: SimulationState;
  } {
    const savedSettings = {...this.networkSettings};
    this.reset(true);
    // Run deterministic demonstration cleanly with 0% drop so conflict is guaranteed
    this.networkSettings = {
      ...savedSettings,
      delayTicks: 0,
      dropRatePercent: 0,
    };
    this.prngState = savedSettings.seed;

    // 1. Coordinator A accepts Responder Alpha for INC-101 while connected
    this.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_a',
      responderId: 'resp-alpha',
      action: 'ACCEPT',
      baseOwnershipVersion: 0,
    });

    // 2. Disconnect the network
    this.setGlobalNetwork(false);

    // 3. Coordinator B independently accepts Responder Bravo for INC-101 while disconnected
    this.submitCoordinatorClaim({
      incidentId: 'INC-101',
      coordinatorId: 'coordinator_b',
      responderId: 'resp-bravo',
      action: 'ACCEPT',
      baseOwnershipVersion: 0,
    });

    // 4. Reconnect the network and deliver pending messages
    this.setGlobalNetwork(true);
    this.deliverPendingMessages();

    // Restore user's configured delay/drop settings while keeping deterministic seed
    this.networkSettings = savedSettings;

    return {
      summary:
        'Replayed Flood Emergency at North Sector (INC-101): Coordinator A accepted Responder Alpha, network disconnected, Coordinator B accepted Responder Bravo offline, network reconnected, and competing ownership claims were detected.',
      state: this.getState(),
    };
  }

  deliverEventToServer(incoming: {
    eventId: string;
    incidentId: string;
    responderId: string;
    action?: CoordinatorActionType;
    coordinatorId: CoordinatorId;
    baseOwnershipVersion: number;
    localSequence: number;
    logicalTime: number;
  }): ProcessEventResult {
    const action: CoordinatorActionType = incoming.action ?? 'ACCEPT';
    const incident = this.incidents.find((item) => item.id === incoming.incidentId);
    if (!incident) {
      throw new EngineError(`Incident ${incoming.incidentId} not found`, 404);
    }

    const responder = this.responders.find((item) => item.id === incoming.responderId);
    if (!responder && action !== 'RELEASE') {
      throw new EngineError(`Responder ${incoming.responderId} not found`, 404);
    }
    const responderLabel = responder?.name ?? incoming.responderId;

    const coordinator = this.coordinators[incoming.coordinatorId];
    const receivedTime = new Date().toISOString();
    this.globalLogicalClock = Math.max(this.globalLogicalClock, incoming.logicalTime) + 1;
    coordinator.logicalClock = Math.max(coordinator.logicalClock, this.globalLogicalClock);

    // 1. Duplicate event check
    if (this.processedEventIds.has(incoming.eventId)) {
      const dupEvent: OwnershipEvent = {
        eventId: incoming.eventId,
        incidentId: incident.id,
        responderId: incoming.responderId,
        coordinatorId: incoming.coordinatorId,
        eventType: 'DUPLICATE_IGNORED',
        classification: 'DUPLICATE',
        baseOwnershipVersion: incoming.baseOwnershipVersion,
        localSequence: incoming.localSequence,
        logicalTime: incoming.logicalTime,
        receivedTime,
        outcome: 'DUPLICATE',
        note: `Duplicate event ${incoming.eventId} was already processed and was safely ignored.`,
      };
      incident.eventHistory.push(dupEvent);
      incident.updatedAt = receivedTime;
      this.recordTimeline({
        incidentId: incident.id,
        kind: 'EVENT_IGNORED_OR_REJECTED',
        title: `Duplicate update ignored for ${incident.id}`,
        description: dupEvent.note,
        actor: coordinator.label,
        timestamp: receivedTime,
      });

      return {
        outcome: 'DUPLICATE',
        incident: structuredClone(incident),
        event: dupEvent,
        message: dupEvent.note,
      };
    }

    this.processedEventIds.add(incoming.eventId);

    // 2. Stale event check
    const isBeforeResolution =
      incident.lastResolvedVersion > 0 &&
      incoming.baseOwnershipVersion < incident.lastResolvedVersion;
    const isBeforeSequentialBase =
      incident.committedFromBaseVersion !== null &&
      incoming.baseOwnershipVersion < incident.committedFromBaseVersion;
    const isBeforeReleasedEpoch =
      incident.committedOwner === null &&
      incident.ownershipVersion > 0 &&
      incoming.baseOwnershipVersion < incident.ownershipVersion;

    if (isBeforeResolution || isBeforeSequentialBase || isBeforeReleasedEpoch) {
      const staleEvent: OwnershipEvent = {
        eventId: incoming.eventId,
        incidentId: incident.id,
        responderId: incoming.responderId,
        coordinatorId: incoming.coordinatorId,
        eventType: 'STALE_REJECTED',
        classification: 'STALE',
        baseOwnershipVersion: incoming.baseOwnershipVersion,
        localSequence: incoming.localSequence,
        logicalTime: incoming.logicalTime,
        receivedTime,
        outcome: 'STALE',
        note: `Stale action from ${coordinator.label} (base v${incoming.baseOwnershipVersion}) was rejected because global ownership is already at v${incident.ownershipVersion}.`,
      };
      incident.eventHistory.push(staleEvent);
      incident.updatedAt = receivedTime;
      this.updateLocalClaimStatus(incoming.coordinatorId, incident.id, incoming.eventId, 'SYNCED_REJECTED');
      this.recordTimeline({
        incidentId: incident.id,
        kind: 'EVENT_IGNORED_OR_REJECTED',
        title: `Outdated update rejected for ${incident.id}`,
        description: staleEvent.note,
        actor: coordinator.label,
        timestamp: receivedTime,
      });

      return {
        outcome: 'STALE',
        incident: structuredClone(incident),
        event: staleEvent,
        message: staleEvent.note,
      };
    }

    // 3A. Clean RELEASE
    if (action === 'RELEASE') {
      if (
        incident.status !== 'conflicted' &&
        incident.committedOwner !== null &&
        incoming.baseOwnershipVersion === incident.ownershipVersion
      ) {
        const releasedFrom = incident.committedOwner;
        const releasedName =
          this.responders.find((r) => r.id === releasedFrom)?.name ?? releasedFrom;
        incident.committedOwner = null;
        incident.committedFromBaseVersion = null;
        incident.ownershipVersion += 1;
        incident.status = 'open';
        incident.updatedAt = receivedTime;
        this.committedClaimByIncident.delete(incident.id);

        const releaseEvent: OwnershipEvent = {
          eventId: incoming.eventId,
          incidentId: incident.id,
          responderId: releasedFrom,
          coordinatorId: incoming.coordinatorId,
          eventType: 'OWNERSHIP_RELEASED',
          classification: 'VALID',
          baseOwnershipVersion: incoming.baseOwnershipVersion,
          localSequence: incoming.localSequence,
          logicalTime: incoming.logicalTime,
          receivedTime,
          outcome: 'COMMITTED',
          note: `${coordinator.label} released ownership from ${releasedName} (v${incident.ownershipVersion}).`,
        };
        incident.eventHistory.push(releaseEvent);
        this.updateLocalClaimStatus(incoming.coordinatorId, incident.id, incoming.eventId, 'SYNCED_COMMITTED');
        this.recordTimeline({
          incidentId: incident.id,
          kind: 'OWNERSHIP_CONFIRMED',
          title: `${coordinator.label} released ${incident.id}`,
          description: releaseEvent.note,
          actor: coordinator.label,
          timestamp: receivedTime,
        });

        return {
          outcome: 'COMMITTED',
          incident: structuredClone(incident),
          event: releaseEvent,
          message: releaseEvent.note,
        };
      }
    }

    // 3B. Clean HANDOVER
    if (action === 'HANDOVER' && responder) {
      if (
        incident.status !== 'conflicted' &&
        incident.committedOwner !== null &&
        incoming.baseOwnershipVersion === incident.ownershipVersion
      ) {
        const previousName =
          this.responders.find((r) => r.id === incident.committedOwner)?.name ??
          incident.committedOwner;
        incident.committedOwner = responder.id;
        incident.committedFromBaseVersion = incoming.baseOwnershipVersion;
        incident.ownershipVersion += 1;
        incident.status = 'assigned';
        incident.updatedAt = receivedTime;

        this.committedClaimByIncident.set(incident.id, {
          claimId: `CLM-${randomUUID().slice(0, 6)}`,
          eventId: incoming.eventId,
          incidentId: incident.id,
          responderId: responder.id,
          coordinatorId: incoming.coordinatorId,
          baseOwnershipVersion: incoming.baseOwnershipVersion,
          localSequence: incoming.localSequence,
          logicalTime: incoming.logicalTime,
          receivedTime,
        });

        const handoverEvent: OwnershipEvent = {
          eventId: incoming.eventId,
          incidentId: incident.id,
          responderId: responder.id,
          coordinatorId: incoming.coordinatorId,
          eventType: 'OWNERSHIP_HANDED_OVER',
          classification: 'VALID',
          baseOwnershipVersion: incoming.baseOwnershipVersion,
          localSequence: incoming.localSequence,
          logicalTime: incoming.logicalTime,
          receivedTime,
          outcome: 'COMMITTED',
          note: `${coordinator.label} handed over ownership from ${previousName} to ${responder.name} (v${incident.ownershipVersion}).`,
        };
        incident.eventHistory.push(handoverEvent);
        this.updateLocalClaimStatus(incoming.coordinatorId, incident.id, incoming.eventId, 'SYNCED_COMMITTED');
        this.recordTimeline({
          incidentId: incident.id,
          kind: 'OWNERSHIP_CONFIRMED',
          title: `${coordinator.label} handed over ${incident.id} to ${responder.name}`,
          description: handoverEvent.note,
          actor: coordinator.label,
          timestamp: receivedTime,
        });

        return {
          outcome: 'COMMITTED',
          incident: structuredClone(incident),
          event: handoverEvent,
          message: handoverEvent.note,
        };
      }
    }

    // 3C. Clean ACCEPT when no owner is committed yet and incident is not conflicted
    if (
      action === 'ACCEPT' &&
      responder &&
      incident.status !== 'conflicted' &&
      incident.committedOwner === null &&
      incoming.baseOwnershipVersion === incident.ownershipVersion
    ) {
      incident.committedOwner = responder.id;
      incident.committedFromBaseVersion = incoming.baseOwnershipVersion;
      incident.ownershipVersion += 1;
      incident.status = 'assigned';
      incident.updatedAt = receivedTime;

      this.committedClaimByIncident.set(incident.id, {
        claimId: `CLM-${randomUUID().slice(0, 6)}`,
        eventId: incoming.eventId,
        incidentId: incident.id,
        responderId: responder.id,
        coordinatorId: incoming.coordinatorId,
        baseOwnershipVersion: incoming.baseOwnershipVersion,
        localSequence: incoming.localSequence,
        logicalTime: incoming.logicalTime,
        receivedTime,
      });

      const committedEvent: OwnershipEvent = {
        eventId: incoming.eventId,
        incidentId: incident.id,
        responderId: responder.id,
        coordinatorId: incoming.coordinatorId,
        eventType: 'OWNERSHIP_COMMITTED',
        classification: 'VALID',
        baseOwnershipVersion: incoming.baseOwnershipVersion,
        localSequence: incoming.localSequence,
        logicalTime: incoming.logicalTime,
        receivedTime,
        outcome: 'COMMITTED',
        note: `${coordinator.label} confirmed ownership to ${responder.name} (v${incident.ownershipVersion}).`,
      };
      incident.eventHistory.push(committedEvent);
      this.updateLocalClaimStatus(incoming.coordinatorId, incident.id, incoming.eventId, 'SYNCED_COMMITTED');
      this.recordTimeline({
        incidentId: incident.id,
        kind: 'OWNERSHIP_CONFIRMED',
        title: `${coordinator.label} accepted ${responder.name}`,
        description: `Confirmed assignment for ${incident.id} (ownership v${incident.ownershipVersion}).`,
        actor: coordinator.label,
        timestamp: receivedTime,
      });

      return {
        outcome: 'COMMITTED',
        incident: structuredClone(incident),
        event: committedEvent,
        message: committedEvent.note,
      };
    }

    // 4. Competing ownership claim detection
    const incomingClaim: CompetingClaim = {
      claimId: `CLM-${randomUUID().slice(0, 6)}`,
      eventId: incoming.eventId,
      incidentId: incident.id,
      responderId: incoming.responderId,
      coordinatorId: incoming.coordinatorId,
      baseOwnershipVersion: incoming.baseOwnershipVersion,
      localSequence: incoming.localSequence,
      logicalTime: incoming.logicalTime,
      receivedTime,
    };

    const existingCommitted = this.committedClaimByIncident.get(incident.id);
    if (
      existingCommitted &&
      !incident.activeClaims.some((c) => c.eventId === existingCommitted.eventId)
    ) {
      incident.activeClaims.push(existingCommitted);
    }

    if (!incident.activeClaims.some((c) => c.eventId === incomingClaim.eventId)) {
      incident.activeClaims.push(incomingClaim);
    }

    incident.status = 'conflicted';
    incident.updatedAt = receivedTime;

    const conflictEvent: OwnershipEvent = {
      eventId: incoming.eventId,
      incidentId: incident.id,
      responderId: incoming.responderId,
      coordinatorId: incoming.coordinatorId,
      eventType: 'CONFLICT_DETECTED',
      classification: 'CONFLICT',
      baseOwnershipVersion: incoming.baseOwnershipVersion,
      localSequence: incoming.localSequence,
      logicalTime: incoming.logicalTime,
      receivedTime,
      outcome: 'CONFLICTED',
      note: `Conflict detected: ${coordinator.label} submitted ${action.toLowerCase()} for ${responderLabel} while another active ownership record exists.`,
    };
    incident.eventHistory.push(conflictEvent);

    for (const claim of incident.activeClaims) {
      this.updateLocalClaimStatus(claim.coordinatorId, incident.id, claim.eventId, 'SYNCED_CONFLICTED');
    }

    this.recordTimeline({
      incidentId: incident.id,
      kind: 'CONFLICT_DETECTED',
      title: `Conflict detected on ${incident.id}`,
      description: conflictEvent.note,
      actor: 'Ownership Check',
      timestamp: receivedTime,
    });

    return {
      outcome: 'CONFLICTED',
      incident: structuredClone(incident),
      event: conflictEvent,
      message: conflictEvent.note,
    };
  }

  resolveConflict(input: {
    incidentId: string;
    actorRole: UserRole;
    winningResponderId: string;
    resolutionNote: string;
  }): {incident: Incident; event: OwnershipEvent; state: SimulationState} {
    if (input.actorRole !== 'administrator') {
      throw new EngineError(
        'Authorisation required: only an Administrator can resolve ownership conflicts.',
        403
      );
    }

    const incident = this.incidents.find((item) => item.id === input.incidentId);
    if (!incident) {
      throw new EngineError(`Incident ${input.incidentId} not found`, 404);
    }

    if (incident.status !== 'conflicted') {
      throw new EngineError(
        `Incident ${input.incidentId} does not have an active conflict to resolve.`,
        400
      );
    }

    const responder = this.responders.find(
      (item) => item.id === input.winningResponderId
    );
    if (!responder) {
      throw new EngineError(`Responder ${input.winningResponderId} not found`, 404);
    }

    const nowIso = new Date().toISOString();
    this.globalLogicalClock += 1;

    const preservedClaims = structuredClone(incident.activeClaims);

    incident.committedOwner = responder.id;
    incident.ownershipVersion += 1;
    incident.committedFromBaseVersion = incident.ownershipVersion;
    incident.lastResolvedVersion = incident.ownershipVersion;
    incident.status = 'resolved';
    incident.activeClaims = [];
    incident.updatedAt = nowIso;

    incident.resolutionHistory.unshift({
      resolutionId: `RES-${randomUUID().slice(0, 6)}`,
      incidentId: incident.id,
      resolvedBy: input.actorRole,
      winningResponderId: responder.id,
      resolutionNote: input.resolutionNote,
      ownershipVersion: incident.ownershipVersion,
      resolvedAt: nowIso,
      preservedClaims,
    });

    this.committedClaimByIncident.set(incident.id, {
      claimId: `CLM-${randomUUID().slice(0, 6)}`,
      eventId: `EVT-ADM-${randomUUID().slice(0, 6)}`,
      incidentId: incident.id,
      responderId: responder.id,
      coordinatorId: 'coordinator_a',
      baseOwnershipVersion: incident.ownershipVersion,
      localSequence: 0,
      logicalTime: this.globalLogicalClock,
      receivedTime: nowIso,
    });

    const resolvedEvent: OwnershipEvent = {
      eventId: `EVT-RES-${randomUUID().slice(0, 6)}`,
      incidentId: incident.id,
      responderId: responder.id,
      coordinatorId: 'administrator',
      eventType: 'CONFLICT_RESOLVED',
      classification: 'VALID',
      baseOwnershipVersion: incident.ownershipVersion - 1,
      localSequence: 0,
      logicalTime: this.globalLogicalClock,
      receivedTime: nowIso,
      outcome: 'RESOLVED',
      note: `Administrator confirmed ${responder.name} as owner (v${incident.ownershipVersion}): ${input.resolutionNote}`,
    };

    incident.eventHistory.push(resolvedEvent);

    for (const coordId of ['coordinator_a', 'coordinator_b'] as const) {
      const local = this.coordinators[coordId].localClaimsByIncident[incident.id];
      if (local) {
        local.localStatus =
          local.responderId === responder.id
            ? 'SYNCED_COMMITTED'
            : 'SYNCED_REJECTED';
      }
    }

    this.recordTimeline({
      incidentId: incident.id,
      kind: 'CONFLICT_RESOLVED',
      title: `Conflict resolved for ${incident.id}`,
      description: `Administrator confirmed ${responder.name}: ${input.resolutionNote}`,
      actor: 'Administrator',
      timestamp: nowIso,
    });

    return {
      incident: structuredClone(incident),
      event: resolvedEvent,
      state: this.getState(),
    };
  }

  private updateLocalClaimStatus(
    coordinatorId: CoordinatorId,
    incidentId: string,
    eventId: string,
    status:
      | 'LOCAL_UNCONFIRMED'
      | 'QUEUED_FOR_SYNC'
      | 'SYNCED_COMMITTED'
      | 'SYNCED_CONFLICTED'
      | 'SYNCED_REJECTED'
  ) {
    const coord = this.coordinators[coordinatorId];
    const current = coord.localClaimsByIncident[incidentId];
    if (current && current.eventId === eventId) {
      current.localStatus = status;
    }
  }
}
