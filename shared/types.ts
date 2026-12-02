export type UserRole = 'coordinator_a' | 'coordinator_b' | 'administrator';
export type CoordinatorId = 'coordinator_a' | 'coordinator_b';

export type IncidentPriority = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'open' | 'assigned' | 'conflicted' | 'resolved';

export type CoordinatorActionType = 'ACCEPT' | 'HANDOVER' | 'RELEASE';

export type OwnershipEventType =
  | 'CLAIM_SUBMITTED'
  | 'HANDOVER_SUBMITTED'
  | 'RELEASE_SUBMITTED'
  | 'OWNERSHIP_COMMITTED'
  | 'OWNERSHIP_HANDED_OVER'
  | 'OWNERSHIP_RELEASED'
  | 'DUPLICATE_IGNORED'
  | 'STALE_REJECTED'
  | 'CONFLICT_DETECTED'
  | 'CONFLICT_RESOLVED';

export type OwnershipEventOutcome =
  | 'PENDING_LOCAL'
  | 'COMMITTED'
  | 'DUPLICATE'
  | 'STALE'
  | 'CONFLICTED'
  | 'RESOLVED';

export interface Responder {
  id: string;
  name: string;
  unitCode: string;
  specialty: string;
  homeZone: string;
}

export type EventClassification =
  | 'VALID'
  | 'STALE'
  | 'DUPLICATE'
  | 'CONFLICT'
  | 'UNRESOLVED';

export interface OwnershipEvent {
  eventId: string;
  incidentId: string;
  responderId: string;
  coordinatorId: UserRole;
  eventType: OwnershipEventType;
  classification: EventClassification;
  baseOwnershipVersion: number;
  localSequence: number;
  logicalTime: number;
  receivedTime: string | null;
  outcome: OwnershipEventOutcome;
  note: string;
}

export interface CompetingClaim {
  claimId: string;
  eventId: string;
  incidentId: string;
  responderId: string;
  coordinatorId: CoordinatorId;
  baseOwnershipVersion: number;
  localSequence: number;
  logicalTime: number;
  receivedTime: string;
}

export interface ResolvedConflictRecord {
  resolutionId: string;
  incidentId: string;
  resolvedBy: UserRole;
  winningResponderId: string;
  resolutionNote: string;
  ownershipVersion: number;
  resolvedAt: string;
  preservedClaims: CompetingClaim[];
}

export interface LocalClaim {
  eventId: string;
  incidentId: string;
  responderId: string;
  action: CoordinatorActionType;
  coordinatorId: CoordinatorId;
  baseOwnershipVersion: number;
  localSequence: number;
  logicalTime: number;
  localStatus:
    | 'LOCAL_UNCONFIRMED'
    | 'QUEUED_FOR_SYNC'
    | 'SYNCED_COMMITTED'
    | 'SYNCED_CONFLICTED'
    | 'SYNCED_REJECTED';
  createdAt: string;
}

export interface QueuedOwnershipMessage {
  messageId: string;
  eventId: string;
  incidentId: string;
  responderId: string;
  action: CoordinatorActionType;
  coordinatorId: CoordinatorId;
  baseOwnershipVersion: number;
  localSequence: number;
  logicalTime: number;
  queuedAt: string;
}

export interface CoordinatorState {
  coordinatorId: CoordinatorId;
  label: string;
  zone: string;
  connected: boolean;
  localSequenceCounter: number;
  logicalClock: number;
  localClaimsByIncident: Record<string, LocalClaim>;
  outbox: QueuedOwnershipMessage[];
}

export interface Incident {
  id: string;
  title: string;
  description: string;
  location: string;
  priority: IncidentPriority;
  status: IncidentStatus;
  imageRef: string | null;
  committedOwner: string | null;
  ownershipVersion: number;
  committedFromBaseVersion: number | null;
  lastResolvedVersion: number;
  activeClaims: CompetingClaim[];
  resolutionHistory: ResolvedConflictRecord[];
  eventHistory: OwnershipEvent[];
  createdAt: string;
  updatedAt: string;
}

export type NetworkMessageStatus =
  | 'PENDING'
  | 'DELAYED'
  | 'DUPLICATE_COPY'
  | 'DROPPED'
  | 'DELIVERED';

export type NetworkDeliveryStatus =
  | 'WAITING_FOR_CONNECTION'
  | 'DELAYED_IN_TRANSIT'
  | 'DROPPED_ON_WIRE'
  | 'DELIVERED_COMMITTED'
  | 'DELIVERED_CONFLICT'
  | 'DELIVERED_DUPLICATE'
  | 'DELIVERED_STALE';

export interface NetworkMessageRecord {
  messageId: string;
  eventId: string;
  sender: CoordinatorId;
  receiver: string;
  incidentId: string;
  responderId: string;
  action: CoordinatorActionType;
  baseOwnershipVersion: number;
  localSequence: number;
  logicalTime: number;
  createdTick: number;
  deliverAtTick: number;
  messageStatus: NetworkMessageStatus;
  deliveryStatus: NetworkDeliveryStatus;
  isDuplicateCopy: boolean;
  createdAt: string;
  deliveredAt: string | null;
  note: string;
}

export interface NetworkSimulationSettings {
  seed: number;
  delayTicks: number;
  dropRatePercent: number;
  duplicateRatePercent: number;
  outOfOrderEnabled: boolean;
}

export interface NetworkSimulationState {
  currentTick: number;
  networkConnected: boolean;
  settings: NetworkSimulationSettings;
  messages: NetworkMessageRecord[];
}

export type TimelineKind =
  | 'INCIDENT_CREATED'
  | 'COORDINATOR_ACTION'
  | 'NETWORK_DISCONNECTED'
  | 'NETWORK_RECONNECTED'
  | 'OWNERSHIP_CONFIRMED'
  | 'CONFLICT_DETECTED'
  | 'CONFLICT_RESOLVED'
  | 'EVENT_IGNORED_OR_REJECTED';

export interface TimelineEntry {
  id: string;
  incidentId: string | null;
  kind: TimelineKind;
  title: string;
  description: string;
  timestamp: string;
  actor: string;
}

export type ExperimentScenarioId =
  | 'flood_partition'
  | 'loss_and_duplicates'
  | 'handover_and_stale';

export interface ApproachMetrics {
  approachName: string;
  isBaseline: boolean;
  conflictingOwnershipRate: number;
  staleAcceptanceErrorRate: number;
  duplicateTransitionRate: number;
  convergenceTimeTicks: number;
  unresolvedConflictCount: number;
  validAcceptanceRejectionRate: number;
  simultaneousOwnershipViolations: number;
  totalEventsProcessed: number;
}

export interface EvaluationComparisonResult {
  scenarioId: ExperimentScenarioId;
  scenarioTitle: string;
  scenarioSummary: string;
  seed: number;
  trialCount: number;
  executedAt: string;
  approachA: ApproachMetrics;
  approachB: ApproachMetrics;
}

export interface EvaluationCounters {
  totalIncidents: number;
  activeIncidents: number;
  assignedIncidents: number;
  conflictedIncidents: number;
  resolvedIncidents: number;
  totalEventsPreserved: number;
  duplicateEventsIgnored: number;
  staleEventsRejected: number;
  pendingOutboxMessages: number;
  droppedMessages: number;
  delayedMessages: number;
}

export interface SimulationState {
  incidents: Incident[];
  responders: Responder[];
  coordinators: Record<CoordinatorId, CoordinatorState>;
  network: NetworkSimulationState;
  timeline: TimelineEntry[];
  globalLogicalClock: number;
  processedEventIds: string[];
  evaluation: EvaluationCounters;
}

export interface ProcessEventResult {
  outcome: OwnershipEventOutcome;
  incident: Incident;
  event: OwnershipEvent;
  message: string;
}

export type SupportedLanguage = 'en' | 'kn' | 'hi';

export type AssistantTopic =
  | 'incident_overview'
  | 'event_summary'
  | 'why_conflict'
  | 'final_ownership'
  | 'custom';

export interface AssistantExplanationResponse {
  incidentId: string;
  language: SupportedLanguage;
  topic: AssistantTopic;
  explanation: string;
}
