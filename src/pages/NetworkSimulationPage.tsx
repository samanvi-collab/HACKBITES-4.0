import {
  ChevronDown,
  ChevronUp,
  FastForward,
  Link2,
  Link2Off,
  Play,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import type {
  CoordinatorId,
  NetworkDeliveryStatus,
  NetworkMessageStatus,
  NetworkSimulationSettings,
} from '../../shared/types.ts';
import {PageErrorState} from '../components/PageErrorState.tsx';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

function getDeliveryTone(status: NetworkDeliveryStatus): string {
  switch (status) {
    case 'DELIVERED_COMMITTED':
      return 'text-emerald-700';
    case 'DELIVERED_CONFLICT':
      return 'text-amber-700 font-semibold';
    case 'DROPPED_ON_WIRE':
      return 'text-red-700 font-semibold';
    case 'WAITING_FOR_CONNECTION':
    case 'DELAYED_IN_TRANSIT':
      return 'text-amber-700';
    case 'DELIVERED_DUPLICATE':
    case 'DELIVERED_STALE':
      return 'text-slate-600';
  }
}

export function NetworkSimulationPage() {
  const {
    state,
    loading,
    loadError,
    busy,
    setConnectivity,
    setGlobalNetwork,
    updateNetworkSettings,
    advanceSimulation,
    deliverPending,
    retryDroppedMessage,
    replayMainScenario,
    resetSimulation,
  } = useSimulation();
  const {t, formatRole, formatZone, formatResponderName, formatTime} = useLanguage();

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [draftSettings, setDraftSettings] = useState<NetworkSimulationSettings>({
    seed: 20260401,
    delayTicks: 0,
    dropRatePercent: 0,
    duplicateRatePercent: 0,
    outOfOrderEnabled: false,
  });

  useEffect(() => {
    if (state?.network.settings) {
      setDraftSettings(state.network.settings);
    }
  }, [state?.network.settings]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
        {t.network.loading}
      </div>
    );
  }

  if (loadError || !state) {
    return <PageErrorState error={loadError} />;
  }

  const {network, coordinators, incidents, responders, evaluation} = state;
  const bothConnected =
    coordinators.coordinator_a.connected && coordinators.coordinator_b.connected;
  const totalQueued =
    evaluation.pendingOutboxMessages + evaluation.delayedMessages;
  const coordinatorIds: CoordinatorId[] = ['coordinator_a', 'coordinator_b'];

  function formatMsgStatus(status: NetworkMessageStatus): string {
    return t.network.msgStatus[status];
  }

  function formatDelivStatus(status: NetworkDeliveryStatus): string {
    return t.network.deliveryStatus[status];
  }

  return (
    <div className="space-y-6">
      {/* Primary Simulation Controls */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t.network.heading}</h2>
            <p className="text-sm text-slate-600">{t.network.subtitle}</p>
          </div>

          <div className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
            {t.network.tickLabel} <strong className="text-slate-900">{network.currentTick}</strong>
            <span className="mx-2 text-slate-300">|</span>
            {t.network.seedLabel} <strong className="text-slate-900">{network.settings.seed}</strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200">
          <button
            type="button"
            disabled={busy}
            onClick={() => void setGlobalNetwork(!bothConnected)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors whitespace-nowrap ${
              bothConnected
                ? 'bg-red-600 border-red-600 text-white hover:bg-red-700'
                : 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {bothConnected ? (
              <>
                <WifiOff className="w-4 h-4" />
                <span>{t.network.disconnectBtn}</span>
              </>
            ) : (
              <>
                <Wifi className="w-4 h-4" />
                <span>{t.network.reconnectBtn}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void advanceSimulation()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <FastForward className="w-4 h-4 text-blue-600" />
            <span>{t.network.advanceBtn}</span>
          </button>

          <button
            type="button"
            disabled={busy || totalQueued === 0}
            onClick={() => void deliverPending()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>
              {t.network.deliverBtn} ({totalQueued})
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void replayMainScenario()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4 text-blue-600" />
            <span>{t.network.replayBtn}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void resetSimulation()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t.network.resetBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAdvanced((prev) => !prev)}
            className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t.network.advancedBtn}</span>
            {showAdvanced ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Collapsible Advanced Settings */}
        {showAdvanced && (
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label
                  htmlFor="sim-seed"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t.network.deterministicSeed}
                </label>
                <input
                  id="sim-seed"
                  type="number"
                  min={1}
                  value={draftSettings.seed}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      seed: Math.max(1, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="sim-delay"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t.network.delayTicks} {draftSettings.delayTicks})
                </label>
                <input
                  id="sim-delay"
                  type="range"
                  min={0}
                  max={5}
                  value={draftSettings.delayTicks}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      delayTicks: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="sim-drop"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t.network.dropRate} ({draftSettings.dropRatePercent}%)
                </label>
                <input
                  id="sim-drop"
                  type="range"
                  min={0}
                  max={100}
                  step={25}
                  value={draftSettings.dropRatePercent}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      dropRatePercent: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="sim-dup"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  {t.network.duplicateRate} ({draftSettings.duplicateRatePercent}%)
                </label>
                <input
                  id="sim-dup"
                  type="range"
                  min={0}
                  max={100}
                  step={25}
                  value={draftSettings.duplicateRatePercent}
                  onChange={(e) =>
                    setDraftSettings((prev) => ({
                      ...prev,
                      duplicateRatePercent: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="flex flex-col justify-between">
                <span className="text-xs font-medium text-slate-700">
                  {t.network.deliveryOrdering}
                </span>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftSettings.outOfOrderEnabled}
                    onChange={(e) =>
                      setDraftSettings((prev) => ({
                        ...prev,
                        outOfOrderEnabled: e.target.checked,
                      }))
                    }
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>{t.network.outOfOrder}</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500">{t.network.individualLinks}</span>
                {coordinatorIds.map((coordId) => {
                  const coord = coordinators[coordId];
                  return (
                    <button
                      key={coordId}
                      type="button"
                      disabled={busy}
                      onClick={() => void setConnectivity(coordId, !coord.connected)}
                      className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                        coord.connected
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
                      }`}
                    >
                      {t.roles[coordId]}:{' '}
                      {coord.connected ? t.overview.connected : t.overview.disconnected}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void updateNetworkSettings(draftSettings)}
                className="px-4 py-2 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {t.network.applySettings}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Visual Coordinator Layout + Connection Bridge */}
      <section className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-stretch">
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4">
          <CoordinatorStatusCard
            coordinator={coordinators.coordinator_a}
            incidents={incidents}
            responders={responders}
            pendingCount={
              network.messages.filter(
                (m) =>
                  m.sender === 'coordinator_a' &&
                  (m.messageStatus === 'PENDING' || m.messageStatus === 'DELAYED')
              ).length
            }
          />
        </div>

        {/* Visual Connection Bridge */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col items-center justify-center text-center space-y-3">
          <div className="text-xs font-medium text-slate-500">
            {t.network.coordinationLink}
          </div>

          <div className="w-full flex items-center justify-center gap-2 py-2">
            <div
              className={`h-1 flex-1 rounded-full ${
                coordinators.coordinator_a.connected
                  ? 'bg-emerald-500'
                  : 'border-t-2 border-dashed border-red-500 h-0'
              }`}
            />
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center border ${
                bothConnected
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                  : 'bg-red-50 border-red-300 text-red-700'
              }`}
            >
              {bothConnected ? (
                <Link2 className="w-5 h-5" />
              ) : (
                <Link2Off className="w-5 h-5" />
              )}
            </div>
            <div
              className={`h-1 flex-1 rounded-full ${
                coordinators.coordinator_b.connected
                  ? 'bg-emerald-500'
                  : 'border-t-2 border-dashed border-red-500 h-0'
              }`}
            />
          </div>

          {bothConnected ? (
            <div className="space-y-1">
              <div className="text-sm font-semibold text-emerald-700">
                {t.network.connectedTitle}
              </div>
              <p className="text-xs text-slate-600">{t.network.connectedDesc}</p>
            </div>
          ) : (
            <div className="space-y-1">
              <div className="text-sm font-semibold text-red-700">
                {t.network.disconnectedTitle}
              </div>
              <p className="text-xs text-slate-600">{t.network.disconnectedDesc}</p>
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 w-full flex items-center justify-around text-xs font-mono tabular-nums text-slate-600">
            <span>
              {t.network.pendingCount} {totalQueued}
            </span>
            <span>
              {t.network.droppedCount} {evaluation.droppedMessages}
            </span>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col justify-between space-y-4">
          <CoordinatorStatusCard
            coordinator={coordinators.coordinator_b}
            incidents={incidents}
            responders={responders}
            pendingCount={
              network.messages.filter(
                (m) =>
                  m.sender === 'coordinator_b' &&
                  (m.messageStatus === 'PENDING' || m.messageStatus === 'DELAYED')
              ).length
            }
          />
        </div>
      </section>

      {/* Visual Message Cards */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              {t.network.messageLogTitle} ({network.messages.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{t.network.messageLogSubtitle}</p>
          </div>
        </div>

        {network.messages.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            {t.network.noMessages}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {network.messages.map((msg) => (
              <div
                key={msg.messageId}
                className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-800">
                      {msg.messageId}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.network.fromLabel}{' '}
                      <strong className="text-slate-800">{formatRole(msg.sender)}</strong>{' '}
                      {t.network.toLabel}{' '}
                      <strong className="text-slate-800">{t.network.centralServer}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-700">{msg.incidentId}</span>
                  </div>

                  <div className="text-sm font-medium text-slate-900">
                    {msg.action === 'RELEASE'
                      ? t.network.actionRelease
                      : `${
                          msg.action === 'HANDOVER'
                            ? t.network.actionHandover
                            : t.network.actionAccept
                        } — ${formatResponderName(responders, msg.responderId)}`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 shrink-0 text-xs">
                  <div>
                    <div className="text-slate-500">{t.network.messageStatusCol}</div>
                    <div className="font-semibold text-slate-900">
                      {formatMsgStatus(msg.messageStatus)}
                      {msg.messageStatus === 'DELAYED' && (
                        <span className="font-mono text-slate-500 ml-1">
                          ({msg.deliverAtTick})
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="text-slate-500">{t.network.deliveryStatusCol}</div>
                    <div className={getDeliveryTone(msg.deliveryStatus)}>
                      {formatDelivStatus(msg.deliveryStatus)}
                    </div>
                  </div>

                  {msg.deliveredAt && (
                    <div className="text-slate-500 font-mono tabular-nums">
                      {formatTime(msg.deliveredAt)}
                    </div>
                  )}

                  {msg.messageStatus === 'DROPPED' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void retryDroppedMessage(msg.messageId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t.network.retryBtn}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function CoordinatorStatusCard({
  coordinator,
  incidents,
  responders,
  pendingCount,
}: {
  coordinator: {
    coordinatorId: CoordinatorId;
    label: string;
    zone: string;
    connected: boolean;
    localClaimsByIncident: Record<
      string,
      {
        incidentId: string;
        responderId: string;
        action: string;
        localStatus: string;
      }
    >;
  };
  incidents: Array<{
    id: string;
    title: string;
    committedOwner: string | null;
    status: string;
  }>;
  responders: Array<{
    id: string;
    name: string;
    unitCode: string;
    specialty: string;
    homeZone: string;
  }>;
  pendingCount: number;
}) {
  const {t, formatZone, formatResponderName} = useLanguage();
  const localClaims = Object.values(coordinator.localClaimsByIncident);
  const assignedIncidents = incidents.filter((i) => i.committedOwner !== null);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-slate-500">{formatZone(coordinator.zone)}</div>
          <h3 className="text-base font-semibold text-slate-900">
            {t.roles[coordinator.coordinatorId]}
          </h3>
        </div>

        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
            coordinator.connected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {coordinator.connected ? (
            <>
              <Wifi className="w-3.5 h-3.5" />
              <span>{t.overview.connected}</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5" />
              <span>{t.overview.disconnected}</span>
            </>
          )}
        </div>
      </div>

      <div className="text-xs text-slate-600">
        {coordinator.connected
          ? t.network.coordConnectedDesc
          : t.network.coordDisconnectedDesc}
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-medium text-slate-500">
          {t.network.globalAssigned} ({assignedIncidents.length})
        </div>
        {assignedIncidents.length === 0 ? (
          <div className="text-xs text-slate-500">{t.network.noGlobalAssigned}</div>
        ) : (
          <div className="space-y-1">
            {assignedIncidents.map((inc) => (
              <div
                key={inc.id}
                className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="font-mono font-semibold text-slate-800">{inc.id}</span>
                <span className="text-slate-700 truncate">
                  {formatResponderName(responders, inc.committedOwner)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="text-xs font-medium text-slate-500">
          {t.network.localDecisions} ({localClaims.length})
        </div>
        {localClaims.length === 0 ? (
          <div className="text-xs text-slate-500">{t.network.noLocalDecisions}</div>
        ) : (
          <div className="space-y-1">
            {localClaims.map((claim) => (
              <div
                key={claim.incidentId}
                className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 space-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-800">
                    {claim.incidentId}
                  </span>
                  <span className="text-slate-600">
                    {claim.localStatus === 'LOCAL_UNCONFIRMED'
                      ? t.network.pendingSync
                      : claim.localStatus === 'SYNCED_CONFLICTED'
                        ? t.network.conflictDetected
                        : claim.localStatus === 'SYNCED_COMMITTED'
                          ? t.network.confirmed
                          : t.network.updated}
                  </span>
                </div>
                <div className="text-slate-700">
                  {claim.action === 'HANDOVER'
                    ? t.network.actionHandover
                    : claim.action === 'RELEASE'
                      ? t.network.actionRelease
                      : t.network.actionAccept}
                  : {formatResponderName(responders, claim.responderId)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
        <span className="text-slate-500">{t.network.pendingMessagesLabel}</span>
        <span className="font-mono tabular-nums font-semibold text-slate-900">
          {pendingCount}
        </span>
      </div>
    </div>
  );
}
