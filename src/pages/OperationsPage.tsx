import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  LogOut,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import type {CoordinatorId, LocalClaim} from '../../shared/types.ts';
import {PageErrorState} from '../components/PageErrorState.tsx';
import {StatusIndicator} from '../components/StatusIndicator.tsx';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

export function OperationsPage() {
  const {state, loading, loadError, busy, activeRole, setActiveRole, submitClaim} =
    useSimulation();
  const {
    t,
    formatZone,
    formatResponderName,
    formatResponderOption,
    formatIncidentText,
  } = useLanguage();

  const [selectedIncidentId, setSelectedIncidentId] = useState('INC-101');
  const [responderByCoordinator, setResponderByCoordinator] = useState<
    Record<CoordinatorId, string>
  >({
    coordinator_a: 'resp-alpha',
    coordinator_b: 'resp-bravo',
  });

  useEffect(() => {
    if (!state?.incidents.length) return;
    if (!state.incidents.some((i) => i.id === selectedIncidentId)) {
      setSelectedIncidentId(state.incidents[0].id);
    }
  }, [state, selectedIncidentId]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
        {t.operations.loading}
      </div>
    );
  }

  if (loadError || !state) {
    return <PageErrorState error={loadError} />;
  }

  const incident =
    state.incidents.find((i) => i.id === selectedIncidentId) ?? state.incidents[0];

  if (!incident) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
        {t.operations.noIncidents}
      </div>
    );
  }

  function formatLocalLabel(claim: LocalClaim): string {
    switch (claim.localStatus) {
      case 'LOCAL_UNCONFIRMED':
        return t.operations.localStatus.LOCAL_UNCONFIRMED;
      case 'QUEUED_FOR_SYNC':
        return t.operations.localStatus.QUEUED_FOR_SYNC;
      case 'SYNCED_COMMITTED':
        return claim.action === 'RELEASE'
          ? t.operations.localStatus.SYNCED_RELEASED
          : t.operations.localStatus.SYNCED_COMMITTED;
      case 'SYNCED_CONFLICTED':
        return t.operations.localStatus.SYNCED_CONFLICTED;
      case 'SYNCED_REJECTED':
        return t.operations.localStatus.SYNCED_REJECTED;
    }
  }

  const coordinatorList: CoordinatorId[] = ['coordinator_a', 'coordinator_b'];

  return (
    <div className="space-y-6">
      {/* Global Committed Ownership Banner */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <label
            htmlFor="operations-incident-select"
            className="block text-xs font-medium text-slate-500"
          >
            {t.operations.selectedIncident}
          </label>
          <select
            id="operations-incident-select"
            value={incident.id}
            onChange={(e) => setSelectedIncidentId(e.target.value)}
            className="w-full max-w-md text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {state.incidents.map((item) => {
              const incText = formatIncidentText(item);
              return (
                <option key={item.id} value={item.id}>
                  {item.id} — {incText.title}
                </option>
              );
            })}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <div className="text-xs text-slate-500">{t.operations.confirmedOwnership}</div>
            <div className="font-semibold text-slate-900">
              {formatResponderName(state.responders, incident.committedOwner)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">{t.operations.ownershipVersion}</div>
            <div className="font-mono tabular-nums font-semibold text-slate-900">
              {t.app.versionShort}
              {incident.ownershipVersion}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 mb-0.5">{t.operations.currentStatus}</div>
            <StatusIndicator status={incident.status} />
          </div>
        </div>
      </section>

      {incident.status === 'conflicted' && (
        <section className="rounded-xl border border-red-200 bg-red-50 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-red-900">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            <span>
              <strong>{incident.id}</strong> {t.operations.conflictedBanner}
            </span>
          </div>
          <Link
            to="/conflicts"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-700 text-white text-xs font-medium rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{t.operations.openConflictResolution}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </section>
      )}

      {/* Two Independent Coordinator Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {coordinatorList.map((coordId) => {
          const coord = state.coordinators[coordId];
          const localClaim = coord.localClaimsByIncident[incident.id];
          const isRoleActive = activeRole === coordId;
          const selectedResponderId = responderByCoordinator[coordId];

          const hasLocalUnconfirmedAssignment =
            localClaim?.localStatus === 'LOCAL_UNCONFIRMED' &&
            localClaim.action !== 'RELEASE';

          const effectiveOwnerOnDesk = coord.connected
            ? incident.committedOwner
            : hasLocalUnconfirmedAssignment
              ? localClaim.responderId
              : incident.committedOwner;

          const canHandOver =
            Boolean(effectiveOwnerOnDesk) &&
            selectedResponderId !== effectiveOwnerOnDesk &&
            incident.status !== 'conflicted';

          const canRelease =
            Boolean(effectiveOwnerOnDesk) && incident.status !== 'conflicted';

          return (
            <section
              key={coordId}
              className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">{formatZone(coord.zone)}</div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {t.roles[coordId]}
                    </h3>
                  </div>

                  <div className="inline-flex items-center gap-1.5 text-xs font-medium">
                    {coord.connected ? (
                      <>
                        <Wifi className="w-4 h-4 text-emerald-600" />
                        <span className="text-emerald-700">{t.operations.connected}</span>
                      </>
                    ) : (
                      <>
                        <WifiOff className="w-4 h-4 text-amber-600" />
                        <span className="text-amber-700">
                          {t.operations.waitingConnection}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                    <div className="font-medium text-slate-500">
                      {t.operations.localClaimTitle}
                    </div>
                    {localClaim ? (
                      <>
                        <div className="text-sm font-semibold text-slate-900">
                          {localClaim.action === 'RELEASE'
                            ? t.operations.provisionalRelease
                            : formatResponderName(state.responders, localClaim.responderId)}
                        </div>
                        <div className="flex items-center gap-1.5 font-medium text-amber-800">
                          {localClaim.localStatus === 'LOCAL_UNCONFIRMED' ? (
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          )}
                          <span>{formatLocalLabel(localClaim)}</span>
                        </div>
                      </>
                    ) : (
                      <div className="text-slate-500">{t.operations.noLocalDecision}</div>
                    )}
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                    <div className="font-medium text-slate-500">
                      {t.operations.globalClaimTitle}
                    </div>
                    <div className="text-sm font-semibold text-slate-900">
                      {formatResponderName(state.responders, incident.committedOwner)}
                    </div>
                    <StatusIndicator status={incident.status} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`responder-${coordId}`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    {t.operations.chooseResponder}
                  </label>
                  <select
                    id={`responder-${coordId}`}
                    value={selectedResponderId}
                    onChange={(e) =>
                      setResponderByCoordinator((prev) => ({
                        ...prev,
                        [coordId]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    {state.responders.map((resp) => (
                      <option key={resp.id} value={resp.id}>
                        {formatResponderOption(resp)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-3">
                {isRoleActive ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void submitClaim({
                            incidentId: incident.id,
                            coordinatorId: coordId,
                            responderId: selectedResponderId,
                            action: 'ACCEPT',
                          })
                        }
                        className="px-3.5 py-2.5 bg-blue-600 text-white text-xs sm:text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        {t.operations.acceptBtn}
                      </button>

                      <button
                        type="button"
                        disabled={busy || !canHandOver}
                        onClick={() =>
                          void submitClaim({
                            incidentId: incident.id,
                            coordinatorId: coordId,
                            responderId: selectedResponderId,
                            action: 'HANDOVER',
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white text-slate-800 border border-slate-300 text-xs sm:text-sm font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>{t.operations.handoverBtn}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy || !canRelease}
                        onClick={() =>
                          void submitClaim({
                            incidentId: incident.id,
                            coordinatorId: coordId,
                            responderId: effectiveOwnerOnDesk ?? '',
                            action: 'RELEASE',
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white text-slate-800 border border-slate-300 text-xs sm:text-sm font-medium rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{t.operations.releaseBtn}</span>
                      </button>
                    </div>

                    <p className="text-xs text-slate-500">
                      {!coord.connected
                        ? t.operations.hintDisconnected
                        : effectiveOwnerOnDesk
                          ? selectedResponderId === effectiveOwnerOnDesk
                            ? t.operations.hintHandoverSame
                            : t.operations.hintHandoverOrRelease
                          : t.operations.hintAccept}
                    </p>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveRole(coordId)}
                    className="w-full px-4 py-2.5 bg-white text-slate-700 border border-slate-200 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    {t.operations.switchRoleToAct} {t.roles[coordId]}{' '}
                    {t.operations.switchSuffix}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
