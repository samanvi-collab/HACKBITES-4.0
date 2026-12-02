import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {useState} from 'react';
import type {EventClassification, Incident} from '../../shared/types.ts';
import {IncidentAssistantPanel} from '../components/IncidentAssistantPanel.tsx';
import {PageErrorState} from '../components/PageErrorState.tsx';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

function classificationStyle(classification: EventClassification): string {
  switch (classification) {
    case 'VALID':
      return 'text-emerald-700 font-semibold';
    case 'CONFLICT':
      return 'text-red-700 font-semibold';
    case 'UNRESOLVED':
      return 'text-amber-700 font-semibold';
    case 'STALE':
    case 'DUPLICATE':
      return 'text-slate-600 font-medium';
  }
}

function ConflictReviewCard({incident}: {incident: Incident}) {
  const {state, activeRole, setActiveRole, busy, resolveConflict} = useSimulation();
  const {
    t,
    formatRole,
    formatClassification,
    formatResponderName,
    formatResponderDetail,
    formatIncidentText,
    formatEventNote,
    formatTime,
  } = useLanguage();

  const [selectedResponderId, setSelectedResponderId] = useState(
    incident.activeClaims[0]?.responderId ?? 'resp-alpha'
  );
  const [resolutionNote, setResolutionNote] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  if (!state) return null;

  const isAdmin = activeRole === 'administrator';
  const candidateResponderIds = Array.from(
    new Set(incident.activeClaims.map((c) => c.responderId))
  );
  const incidentText = formatIncidentText(incident);

  async function handleResolve() {
    if (resolutionNote.trim().length < 3) return;
    const ok = await resolveConflict({
      incidentId: incident.id,
      winningResponderId: selectedResponderId,
      resolutionNote: resolutionNote.trim(),
    });
    if (ok) {
      setResolutionNote('');
    }
  }

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Card Header */}
      <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs font-mono text-slate-500">
            {incident.id} · {incidentText.location} · {t.incidents.versionWord}{' '}
            {incident.ownershipVersion}
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            {incident.id} — {incidentText.title}
          </h3>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5 text-amber-700" />
          <span>{t.conflicts.requiresReview}</span>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {/* RED WARNING Banner */}
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{t.conflicts.redWarningTitle}</span>
          </div>
          <p className="text-sm text-red-900">{t.conflicts.redWarningBody}</p>
        </div>

        {/* Side-by-Side Coordinator Claims */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {incident.activeClaims.map((claim) => {
            const responder = state.responders.find((r) => r.id === claim.responderId);
            const localizedResp = responder ? formatResponderDetail(responder) : null;
            return (
              <div
                key={claim.claimId}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    {formatRole(claim.coordinatorId)}
                  </span>
                  <span className="font-mono text-slate-500">
                    {t.conflicts.recordedLabel} {formatTime(claim.receivedTime)}
                  </span>
                </div>

                <div className="text-base font-semibold text-slate-900">
                  {localizedResp
                    ? `${localizedResp.name} ${t.conflicts.acceptedSuffix}`
                    : `${claim.responderId} ${t.conflicts.acceptedSuffix}`}
                </div>

                {responder && localizedResp && (
                  <div className="text-xs text-slate-600">
                    {responder.unitCode} · {localizedResp.specialty} ·{' '}
                    {localizedResp.homeZone}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-slate-500">
                  <span>
                    {t.incidents.baseVer}
                    {claim.baseOwnershipVersion}
                  </span>
                  <span>·</span>
                  <span>
                    {t.conflicts.seqLabel}
                    {claim.localSequence}
                  </span>
                  <span>·</span>
                  <span>
                    {t.conflicts.logicalTimeLabel} {claim.logicalTime}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Grounded Read-Only AI Explanation Assistant */}
        <IncidentAssistantPanel incidentId={incident.id} defaultTopic="why_conflict" />

        {/* Expandable Event History Comparison */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="w-full px-4 py-3 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <History className="w-4 h-4 text-slate-500" />
              <span>
                {t.conflicts.viewHistoryToggle} ({incident.eventHistory.length}{' '}
                {t.conflicts.eventsWord})
              </span>
            </span>
            {showHistory ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {showHistory && (
            <div className="divide-y divide-slate-200 bg-white max-h-60 overflow-y-auto">
              {incident.eventHistory
                .slice()
                .reverse()
                .map((evt, idx) => (
                  <div key={`${evt.eventId}-${idx}`} className="px-4 py-3 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={classificationStyle(evt.classification)}>
                          {formatClassification(evt.classification)}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-slate-700">{evt.eventId}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-700">
                          {formatRole(evt.coordinatorId)}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-500">
                        {formatTime(evt.receivedTime)}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      {formatEventNote(evt, state.responders)}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Authorised Resolution Controls */}
        <div className="pt-4 border-t border-slate-200 space-y-4">
          {!isAdmin ? (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5 text-sm text-amber-900">
                <Lock className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                <span>{t.conflicts.adminGateNote}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveRole('administrator')}
                className="px-4 py-2 bg-blue-600 text-white text-xs font-medium rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                {t.conflicts.switchToAdmin}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="text-xs font-semibold text-slate-800 mb-2">
                  {t.conflicts.selectOwnership}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {candidateResponderIds.map((respId) => {
                    const responder = state.responders.find((r) => r.id === respId);
                    const localizedResp = responder
                      ? formatResponderDetail(responder)
                      : null;
                    const isSelected = selectedResponderId === respId;
                    const claimingCoords = incident.activeClaims
                      .filter((c) => c.responderId === respId)
                      .map((c) => formatRole(c.coordinatorId))
                      .join(', ');

                    return (
                      <label
                        key={respId}
                        className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`winner-${incident.id}`}
                          value={respId}
                          checked={isSelected}
                          onChange={() => setSelectedResponderId(respId)}
                          className="mt-1 text-blue-600"
                        />
                        <div className="space-y-0.5 text-xs">
                          <div className="text-sm font-semibold text-slate-900">
                            {formatResponderName(state.responders, respId)}
                          </div>
                          {localizedResp && (
                            <div className="text-slate-600">{localizedResp.specialty}</div>
                          )}
                          <div className="text-slate-500">
                            {t.conflicts.claimedByLabel} {claimingCoords}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor={`reason-${incident.id}`}
                  className="block text-xs font-semibold text-slate-800 mb-1"
                >
                  {t.conflicts.reasonLabel}
                </label>
                <input
                  id={`reason-${incident.id}`}
                  type="text"
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder={t.conflicts.reasonPlaceholder}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy || resolutionNote.trim().length < 3}
                  onClick={() => void handleResolve()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t.conflicts.confirmBtn}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function ConflictResolutionPage() {
  const {state, loading, loadError} = useSimulation();
  const {t, formatRole, formatResponderName, formatIncidentText, formatTime} =
    useLanguage();

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
        {t.conflicts.loading}
      </div>
    );
  }

  if (loadError || !state) {
    return <PageErrorState error={loadError} />;
  }

  const conflicted = state.incidents.filter((i) => i.status === 'conflicted');
  const resolved = state.incidents.filter((i) => i.status === 'resolved');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{t.conflicts.heading}</h2>
        <p className="text-sm text-slate-600">{t.conflicts.subtitle}</p>
      </div>

      {conflicted.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-8 text-center space-y-2">
          <CheckCircle2 className="w-6 h-6 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-700">
            {t.conflicts.emptyTitle}
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">{t.conflicts.emptyDesc}</p>
        </div>
      ) : (
        <div className="space-y-5">
          {conflicted.map((incident) => (
            <ConflictReviewCard key={incident.id} incident={incident} />
          ))}
        </div>
      )}

      {/* Resolved Conflicts with Preserved Audit Records */}
      {resolved.length > 0 && (
        <section className="space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            {t.conflicts.resolvedSectionTitle}
          </h3>

          {resolved.map((inc) => {
            const latestResolution = inc.resolutionHistory[0];
            const incText = formatIncidentText(inc);
            return (
              <div
                key={inc.id}
                className="bg-white rounded-xl border border-emerald-200 shadow-xs p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {inc.id} · {t.incidents.versionWord} {inc.ownershipVersion}
                    </div>
                    <h4 className="text-base font-bold text-slate-900">
                      {inc.id} — {incText.title}
                    </h4>
                  </div>

                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>{t.conflicts.resolvedBadge}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-lg bg-emerald-50/50 border border-emerald-200 p-4 text-xs">
                  <div>
                    <div className="text-slate-500">{t.conflicts.finalOwnership}</div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {formatResponderName(state.responders, inc.committedOwner)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{t.conflicts.resolvedBy}</div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {latestResolution
                        ? formatRole(latestResolution.resolvedBy)
                        : t.roles.administrator}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{t.conflicts.resolutionTime}</div>
                    <div className="mt-1 text-sm font-mono text-slate-900">
                      {latestResolution
                        ? formatTime(latestResolution.resolvedAt)
                        : formatTime(inc.updatedAt)}
                    </div>
                  </div>
                </div>

                <IncidentAssistantPanel
                  incidentId={inc.id}
                  defaultTopic="final_ownership"
                />

                {latestResolution && (
                  <div className="space-y-3">
                    <div className="text-xs text-slate-700">
                      <strong>{t.conflicts.decisionReason}</strong>{' '}
                      {latestResolution.resolutionNote}
                    </div>

                    {latestResolution.preservedClaims.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-500">
                          {t.conflicts.preservedRecords} (
                          {latestResolution.preservedClaims.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {latestResolution.preservedClaims.map((claim) => (
                            <div
                              key={claim.claimId}
                              className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-0.5"
                            >
                              <div className="font-semibold text-slate-800">
                                {formatRole(claim.coordinatorId)}:{' '}
                                {formatResponderName(state.responders, claim.responderId)}
                              </div>
                              <div className="text-slate-500 font-mono">
                                {claim.eventId} · {t.incidents.baseVer}
                                {claim.baseOwnershipVersion} ·{' '}
                                {formatTime(claim.receivedTime)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
