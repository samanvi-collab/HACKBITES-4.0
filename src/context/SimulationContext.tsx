import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  AssistantExplanationResponse,
  AssistantTopic,
  CoordinatorActionType,
  CoordinatorId,
  EvaluationComparisonResult,
  ExperimentScenarioId,
  IncidentPriority,
  NetworkSimulationSettings,
  OwnershipEvent,
  SimulationState,
  UserRole,
} from '../../shared/types.ts';
import {buildApiUrl} from '../config/api.ts';
import {useLanguage} from './LanguageContext.tsx';

interface NoticeRecord {
  type: 'info' | 'warning' | 'error' | 'success';
  resolveText: () => string;
}

interface NoticeMessage {
  type: 'info' | 'warning' | 'error' | 'success';
  text: string;
}

interface SimulationContextValue {
  state: SimulationState | null;
  loading: boolean;
  loadError: string | null;
  busy: boolean;
  activeRole: UserRole;
  setActiveRole: (role: UserRole) => void;
  notice: NoticeMessage | null;
  clearNotice: () => void;
  refreshState: () => Promise<void>;
  uploadIncidentImage: (file: File) => Promise<string | null>;
  removeUploadedImage: (imageRef: string) => Promise<void>;
  createIncident: (input: {
    title: string;
    description: string;
    location: string;
    priority: IncidentPriority;
    imageRef?: string | null;
  }) => Promise<boolean>;
  submitClaim: (input: {
    incidentId: string;
    coordinatorId: CoordinatorId;
    responderId?: string;
    action?: CoordinatorActionType;
  }) => Promise<void>;
  setConnectivity: (coordinatorId: CoordinatorId, connected: boolean) => Promise<void>;
  setGlobalNetwork: (connected: boolean) => Promise<void>;
  updateNetworkSettings: (settings: NetworkSimulationSettings) => Promise<void>;
  advanceSimulation: () => Promise<void>;
  deliverPending: (coordinatorId?: CoordinatorId) => Promise<void>;
  retryDroppedMessage: (messageId: string) => Promise<void>;
  replayMainScenario: () => Promise<void>;
  replayEvent: (event: OwnershipEvent) => Promise<void>;
  resolveConflict: (input: {
    incidentId: string;
    winningResponderId: string;
    resolutionNote: string;
  }) => Promise<boolean>;
  evaluationComparison: EvaluationComparisonResult | null;
  evaluationLoading: boolean;
  runEvaluationExperiment: (input: {
    scenarioId: ExperimentScenarioId;
    seed: number;
    trialCount: number;
  }) => Promise<void>;
  explainIncident: (input: {
    incidentId: string;
    topic: AssistantTopic;
    customQuestion?: string;
  }) => Promise<AssistantExplanationResponse>;
  resetSimulation: () => Promise<void>;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(buildApiUrl(url), {
    headers: {'Content-Type': 'application/json'},
    ...options,
  });
  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json().catch(() => ({})) : {};

  if (!response.ok) {
    throw new Error(
      (data as {error?: string}).error || `Request failed with status ${response.status}`
    );
  }
  if (!isJson) {
    throw new Error(
      `API endpoint ${url} returned unexpected non-JSON content (${response.status}).`
    );
  }
  return data as T;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

export function SimulationProvider({children}: {children: ReactNode}) {
  const {language, t, formatRole, formatEventNote, translateServerError} = useLanguage();

  const [state, setState] = useState<SimulationState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeRole, setActiveRole] = useState<UserRole>('coordinator_a');
  const [noticeRecord, setNoticeRecord] = useState<NoticeRecord | null>(null);
  const [evaluationComparison, setEvaluationComparison] =
    useState<EvaluationComparisonResult | null>(null);
  const [evaluationLoading, setEvaluationLoading] = useState(false);

  const clearNotice = useCallback(() => setNoticeRecord(null), []);

  const notice = useMemo<NoticeMessage | null>(() => {
    if (!noticeRecord) return null;
    return {
      type: noticeRecord.type,
      text: noticeRecord.resolveText(),
    };
  }, [noticeRecord]);

  const refreshState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [data, defaultEval] = await Promise.all([
        apiRequest<SimulationState>('/api/state'),
        apiRequest<EvaluationComparisonResult>('/api/evaluation/default'),
      ]);
      setState(data);
      setEvaluationComparison(defaultEval);
      setLoadError(null);
      setNoticeRecord((prev) => (prev?.type === 'error' ? null : prev));
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const resolved = msg ? translateServerError(msg) : t.notices.loadFailed;
      setLoadError(resolved);
      setNoticeRecord({
        type: 'error',
        resolveText: () => resolved,
      });
    } finally {
      setLoading(false);
    }
  }, [t.notices.loadFailed, translateServerError]);

  useEffect(() => {
    void refreshState();
  }, [refreshState]);

  const uploadIncidentImage = useCallback(
    async (file: File): Promise<string | null> => {
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (!allowedTypes.includes(file.type)) {
        setNoticeRecord({
          type: 'error',
          resolveText: () => t.notices.invalidImageType,
        });
        return null;
      }
      if (file.size > 5 * 1024 * 1024) {
        setNoticeRecord({
          type: 'error',
          resolveText: () => t.notices.imageTooLarge,
        });
        return null;
      }

      try {
        const dataUrl = await readFileAsDataUrl(file);
        const res = await apiRequest<{imageRef: string}>('/api/uploads/image', {
          method: 'POST',
          body: JSON.stringify({dataUrl, fileName: file.name}),
        });
        return res.imageRef;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.uploadFailed),
        });
        return null;
      }
    },
    [t, translateServerError]
  );

  const removeUploadedImage = useCallback(async (imageRef: string) => {
    if (!imageRef.startsWith('/uploads/')) return;
    try {
      await apiRequest('/api/uploads/image', {
        method: 'DELETE',
        body: JSON.stringify({imageRef}),
      });
    } catch {
      // Best-effort cleanup
    }
  }, []);

  const createIncident = useCallback(
    async (input: {
      title: string;
      description: string;
      location: string;
      priority: IncidentPriority;
      imageRef?: string | null;
    }) => {
      setBusy(true);
      try {
        const res = await apiRequest<{incident: {id: string}; state: SimulationState}>(
          '/api/incidents',
          {
            method: 'POST',
            body: JSON.stringify(input),
          }
        );
        setState(res.state);
        setNoticeRecord({
          type: 'success',
          resolveText: () => `${t.notices.incidentCreated} ${res.incident.id}`,
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [t, translateServerError]
  );

  const submitClaim = useCallback(
    async (input: {
      incidentId: string;
      coordinatorId: CoordinatorId;
      responderId?: string;
      action?: CoordinatorActionType;
    }) => {
      setBusy(true);
      try {
        const res = await apiRequest<{
          mode: 'QUEUED_OFFLINE' | 'QUEUED_IN_TRANSIT' | 'DELIVERED';
          result?: {outcome: string; message: string; event: OwnershipEvent};
          state: SimulationState;
        }>('/api/claims', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        setState(res.state);
        if (res.mode === 'QUEUED_OFFLINE') {
          setNoticeRecord({
            type: 'warning',
            resolveText: () => t.notices.queuedOffline,
          });
        } else if (res.mode === 'QUEUED_IN_TRANSIT') {
          setNoticeRecord({
            type: 'info',
            resolveText: () => t.notices.queuedInTransit,
          });
        } else if (res.result) {
          const capturedResult = res.result;
          setNoticeRecord({
            type: capturedResult.outcome === 'CONFLICTED' ? 'warning' : 'success',
            resolveText: () =>
              capturedResult.event
                ? formatEventNote(capturedResult.event, res.state.responders)
                : capturedResult.message,
          });
        } else {
          setNoticeRecord({
            type: 'warning',
            resolveText: () => t.notices.messageDropped,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
      } finally {
        setBusy(false);
      }
    },
    [formatEventNote, t, translateServerError]
  );

  const setConnectivity = useCallback(
    async (coordinatorId: CoordinatorId, connected: boolean) => {
      setBusy(true);
      try {
        const res = await apiRequest<{state: SimulationState}>(
          '/api/network/connectivity',
          {
            method: 'POST',
            body: JSON.stringify({coordinatorId, connected}),
          }
        );
        setState(res.state);
        setNoticeRecord({
          type: connected ? 'info' : 'warning',
          resolveText: () =>
            `${formatRole(coordinatorId)} ${
              connected ? t.notices.coordConnected : t.notices.coordDisconnected
            }`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
      } finally {
        setBusy(false);
      }
    },
    [formatRole, t, translateServerError]
  );

  const setGlobalNetwork = useCallback(
    async (connected: boolean) => {
      setBusy(true);
      try {
        const res = await apiRequest<{state: SimulationState}>('/api/network/global', {
          method: 'POST',
          body: JSON.stringify({connected}),
        });
        setState(res.state);
        setNoticeRecord({
          type: connected ? 'success' : 'warning',
          resolveText: () =>
            connected ? t.notices.networkReconnected : t.notices.networkDisconnected,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
      } finally {
        setBusy(false);
      }
    },
    [t, translateServerError]
  );

  const updateNetworkSettings = useCallback(
    async (settings: NetworkSimulationSettings) => {
      setBusy(true);
      try {
        const res = await apiRequest<{state: SimulationState}>('/api/network/settings', {
          method: 'POST',
          body: JSON.stringify(settings),
        });
        setState(res.state);
        setNoticeRecord({
          type: 'info',
          resolveText: () => `${t.notices.settingsUpdated} ${settings.seed}`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
      } finally {
        setBusy(false);
      }
    },
    [t, translateServerError]
  );

  const advanceSimulation = useCallback(async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{
        tick: number;
        delivered: Array<{outcome: string}>;
        dropped: number;
        state: SimulationState;
      }>('/api/network/advance', {method: 'POST'});
      setState(res.state);
      const hasConflict = res.delivered.some((d) => d.outcome === 'CONFLICTED');
      setNoticeRecord({
        type: hasConflict || res.dropped > 0 ? 'warning' : 'info',
        resolveText: () =>
          `${t.notices.advancedTick} ${res.tick} (${res.delivered.length} ${t.notices.deliveredCount}${
            res.dropped > 0 ? `, ${res.dropped} ${t.notices.droppedCount}` : ''
          }).${hasConflict ? ` ${t.notices.conflictDetectedShort}` : ''}`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setNoticeRecord({
        type: 'error',
        resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
      });
    } finally {
      setBusy(false);
    }
  }, [t, translateServerError]);

  const deliverPending = useCallback(
    async (coordinatorId?: CoordinatorId) => {
      setBusy(true);
      try {
        const res = await apiRequest<{
          delivered: Array<{outcome: string; message: string}>;
          dropped: number;
          skippedDisconnected: CoordinatorId[];
          state: SimulationState;
        }>('/api/network/deliver', {
          method: 'POST',
          body: JSON.stringify(coordinatorId ? {coordinatorId} : {}),
        });
        setState(res.state);

        if (
          res.delivered.length === 0 &&
          res.dropped === 0 &&
          res.skippedDisconnected.length > 0
        ) {
          setNoticeRecord({
            type: 'warning',
            resolveText: () => t.notices.deliverDisconnected,
          });
        } else if (res.delivered.length === 0 && res.dropped === 0) {
          setNoticeRecord({
            type: 'info',
            resolveText: () => t.notices.noPending,
          });
        } else {
          const hasConflict = res.delivered.some((d) => d.outcome === 'CONFLICTED');
          setNoticeRecord({
            type: hasConflict || res.dropped > 0 ? 'warning' : 'success',
            resolveText: () =>
              `${t.notices.processedPrefix} ${res.delivered.length} ${t.notices.deliveredCount}${
                res.dropped > 0 ? `, ${res.dropped} ${t.notices.droppedCount}` : ''
              }.${hasConflict ? ` ${t.notices.reviewConflictHint}` : ''}`,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
      } finally {
        setBusy(false);
      }
    },
    [t, translateServerError]
  );

  const retryDroppedMessage = useCallback(
    async (messageId: string) => {
      setBusy(true);
      try {
        const res = await apiRequest<{
          result: {outcome: string; message: string; event: OwnershipEvent};
          state: SimulationState;
        }>('/api/network/retry', {
          method: 'POST',
          body: JSON.stringify({messageId}),
        });
        setState(res.state);
        setNoticeRecord({
          type: res.result.outcome === 'CONFLICTED' ? 'warning' : 'success',
          resolveText: () =>
            res.result.event
              ? formatEventNote(res.result.event, res.state.responders)
              : res.result.message,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
      } finally {
        setBusy(false);
      }
    },
    [formatEventNote, t, translateServerError]
  );

  const replayMainScenario = useCallback(async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{summary: string; state: SimulationState}>(
        '/api/network/replay',
        {method: 'POST'}
      );
      setState(res.state);
      setNoticeRecord({
        type: 'warning',
        resolveText: () => t.notices.replaySummary,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setNoticeRecord({
        type: 'error',
        resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
      });
    } finally {
      setBusy(false);
    }
  }, [t, translateServerError]);

  const replayEvent = useCallback(
    async (event: OwnershipEvent) => {
      if (event.coordinatorId === 'administrator') return;
      setBusy(true);
      try {
        const res = await apiRequest<{
          result: {outcome: string; message: string; event: OwnershipEvent};
          state: SimulationState;
        }>('/api/events/replay', {
          method: 'POST',
          body: JSON.stringify({
            eventId: event.eventId,
            incidentId: event.incidentId,
            responderId: event.responderId,
            coordinatorId: event.coordinatorId,
            baseOwnershipVersion: event.baseOwnershipVersion,
            localSequence: event.localSequence,
            logicalTime: event.logicalTime,
          }),
        });
        setState(res.state);
        setNoticeRecord({
          type: 'info',
          resolveText: () =>
            res.result.event
              ? formatEventNote(res.result.event, res.state.responders)
              : res.result.message,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
      } finally {
        setBusy(false);
      }
    },
    [formatEventNote, t, translateServerError]
  );

  const resolveConflict = useCallback(
    async (input: {
      incidentId: string;
      winningResponderId: string;
      resolutionNote: string;
    }) => {
      setBusy(true);
      try {
        const res = await apiRequest<{
          event: OwnershipEvent;
          state: SimulationState;
        }>('/api/conflicts/resolve', {
          method: 'POST',
          body: JSON.stringify({
            ...input,
            actorRole: activeRole,
          }),
        });
        setState(res.state);
        setNoticeRecord({
          type: 'success',
          resolveText: () => formatEventNote(res.event, res.state.responders),
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [activeRole, formatEventNote, t, translateServerError]
  );

  const runEvaluationExperiment = useCallback(
    async (input: {
      scenarioId: ExperimentScenarioId;
      seed: number;
      trialCount: number;
    }) => {
      setEvaluationLoading(true);
      try {
        const res = await apiRequest<EvaluationComparisonResult>('/api/evaluation/run', {
          method: 'POST',
          body: JSON.stringify(input),
        });
        setEvaluationComparison(res);
        setNoticeRecord({
          type: 'info',
          resolveText: () =>
            `${t.notices.experimentCompleted} ${t.evaluation.scenarios[res.scenarioId]} (${res.trialCount}, ${t.evaluation.seedLabel} ${res.seed})`,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setNoticeRecord({
          type: 'error',
          resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
        });
      } finally {
        setEvaluationLoading(false);
      }
    },
    [t, translateServerError]
  );

  const explainIncident = useCallback(
    async (input: {
      incidentId: string;
      topic: AssistantTopic;
      customQuestion?: string;
    }) => {
      return apiRequest<AssistantExplanationResponse>('/api/assistant/explain', {
        method: 'POST',
        body: JSON.stringify({
          incidentId: input.incidentId,
          language,
          topic: input.topic,
          customQuestion: input.customQuestion,
        }),
      });
    },
    [language]
  );

  const resetSimulation = useCallback(async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{state: SimulationState}>('/api/reset', {
        method: 'POST',
      });
      setState(res.state);
      setNoticeRecord({
        type: 'info',
        resolveText: () => t.notices.resetDone,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setNoticeRecord({
        type: 'error',
        resolveText: () => (msg ? translateServerError(msg) : t.notices.actionFailed),
      });
    } finally {
      setBusy(false);
    }
  }, [t, translateServerError]);

  return (
    <SimulationContext.Provider
      value={{
        state,
        loading,
        loadError,
        busy,
        activeRole,
        setActiveRole,
        notice,
        clearNotice,
        refreshState,
        uploadIncidentImage,
        removeUploadedImage,
        createIncident,
        submitClaim,
        setConnectivity,
        setGlobalNetwork,
        updateNetworkSettings,
        advanceSimulation,
        deliverPending,
        retryDroppedMessage,
        replayMainScenario,
        replayEvent,
        resolveConflict,
        evaluationComparison,
        evaluationLoading,
        runEvaluationExperiment,
        explainIncident,
        resetSimulation,
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
}

export function useSimulation() {
  const ctx = useContext(SimulationContext);
  if (!ctx) {
    throw new Error('useSimulation must be used inside SimulationProvider');
  }
  return ctx;
}
