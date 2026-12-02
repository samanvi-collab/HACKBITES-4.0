import {useState} from 'react';
import {
  Ban,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {EventClassification, TimelineKind} from '../../shared/types.ts';
import {PageErrorState} from '../components/PageErrorState.tsx';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

function ClassificationText({classification}: {classification: EventClassification}) {
  const {formatClassification} = useLanguage();
  const label = formatClassification(classification);
  switch (classification) {
    case 'VALID':
      return <span className="text-xs font-semibold text-emerald-700">{label}</span>;
    case 'CONFLICT':
      return <span className="text-xs font-semibold text-red-700">{label}</span>;
    case 'UNRESOLVED':
      return <span className="text-xs font-semibold text-amber-700">{label}</span>;
    case 'STALE':
    case 'DUPLICATE':
      return <span className="text-xs font-semibold text-slate-600">{label}</span>;
  }
}

function TimelineIcon({kind}: {kind: TimelineKind}) {
  switch (kind) {
    case 'INCIDENT_CREATED':
      return (
        <div className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
          <ClipboardPlus className="w-4 h-4" />
        </div>
      );
    case 'COORDINATOR_ACTION':
      return (
        <div className="w-8 h-8 rounded-full bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
          <Clock className="w-4 h-4" />
        </div>
      );
    case 'NETWORK_DISCONNECTED':
      return (
        <div className="w-8 h-8 rounded-full bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0">
          <WifiOff className="w-4 h-4" />
        </div>
      );
    case 'NETWORK_RECONNECTED':
      return (
        <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
          <Wifi className="w-4 h-4" />
        </div>
      );
    case 'OWNERSHIP_CONFIRMED':
      return (
        <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </div>
      );
    case 'CONFLICT_DETECTED':
      return (
        <div className="w-8 h-8 rounded-full bg-red-50 border border-red-200 text-red-700 flex items-center justify-center shrink-0">
          <ShieldAlert className="w-4 h-4" />
        </div>
      );
    case 'CONFLICT_RESOLVED':
      return (
        <div className="w-8 h-8 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-4 h-4" />
        </div>
      );
    case 'EVENT_IGNORED_OR_REJECTED':
      return (
        <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
          <Ban className="w-4 h-4" />
        </div>
      );
  }
}

export function ActivityHistoryPage() {
  const {state, loading, loadError} = useSimulation();
  const {
    t,
    formatRole,
    formatOutcome,
    formatClassification,
    formatResponderName,
    formatTimelineEntry,
    formatTime,
  } = useLanguage();

  const [viewMode, setViewMode] = useState<'timeline' | 'events'>('timeline');
  const [incidentFilter, setIncidentFilter] = useState('ALL');
  const [classificationFilter, setClassificationFilter] = useState<string>('ALL');

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
        {t.history.loading}
      </div>
    );
  }

  if (loadError || !state) {
    return <PageErrorState error={loadError} />;
  }

  const timelineEntries = state.timeline.filter(
    (entry) =>
      incidentFilter === 'ALL' ||
      entry.incidentId === incidentFilter ||
      entry.incidentId === null
  );

  const allEvents = state.incidents
    .flatMap((inc) => inc.eventHistory)
    .filter((evt) => incidentFilter === 'ALL' || evt.incidentId === incidentFilter)
    .filter(
      (evt) =>
        classificationFilter === 'ALL' || evt.classification === classificationFilter
    )
    .sort((a, b) => b.logicalTime - a.logicalTime);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.history.heading}</h2>
          <p className="text-sm text-slate-600">{t.history.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200"
            role="group"
            aria-label={t.history.heading}
          >
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'timeline'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.history.timelineTab}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('events')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'events'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.history.eventsTab}
            </button>
          </div>

          {viewMode === 'events' && (
            <select
              value={classificationFilter}
              onChange={(e) => setClassificationFilter(e.target.value)}
              aria-label={t.history.allClassifications}
              className="text-sm bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="ALL">{t.history.allClassifications}</option>
              <option value="VALID">{formatClassification('VALID')}</option>
              <option value="CONFLICT">{formatClassification('CONFLICT')}</option>
              <option value="UNRESOLVED">{formatClassification('UNRESOLVED')}</option>
              <option value="STALE">{formatClassification('STALE')}</option>
              <option value="DUPLICATE">{formatClassification('DUPLICATE')}</option>
            </select>
          )}

          <select
            value={incidentFilter}
            onChange={(e) => setIncidentFilter(e.target.value)}
            aria-label={t.history.allIncidents}
            className="text-sm bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="ALL">
              {t.history.allIncidents} ({state.incidents.length})
            </option>
            {state.incidents.map((inc) => (
              <option key={inc.id} value={inc.id}>
                {inc.id} ({inc.eventHistory.length})
              </option>
            ))}
          </select>
        </div>
      </div>

      {viewMode === 'timeline' ? (
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 sm:p-6">
          {timelineEntries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {t.history.noTimeline}
            </div>
          ) : (
            <ol className="relative space-y-6">
              {timelineEntries.map((entry, idx) => {
                const isLast = idx === timelineEntries.length - 1;
                const localized = formatTimelineEntry(entry);
                return (
                  <li key={entry.id} className="relative flex items-start gap-4">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-4 top-8 -bottom-6 w-px bg-slate-200"
                      />
                    )}

                    <TimelineIcon kind={entry.kind} />

                    <div className="min-w-0 flex-1 pb-1">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                        <div className="text-sm font-semibold text-slate-900">
                          {localized.title}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 shrink-0">
                          <span>{localized.actor}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {formatTime(entry.timestamp)}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 mt-1">
                        {localized.description}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      ) : (
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          {allEvents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {t.history.noEvents}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{t.history.cols.classification}</th>
                    <th className="py-3 px-4">{t.history.cols.eventId}</th>
                    <th className="py-3 px-4">{t.history.cols.incident}</th>
                    <th className="py-3 px-4">{t.history.cols.actor}</th>
                    <th className="py-3 px-4">{t.history.cols.responder}</th>
                    <th className="py-3 px-4">{t.history.cols.eventType}</th>
                    <th className="py-3 px-4 text-right">{t.history.cols.baseVer}</th>
                    <th className="py-3 px-4 text-right">{t.history.cols.logicalTime}</th>
                    <th className="py-3 px-4">{t.history.cols.received}</th>
                    <th className="py-3 px-4">{t.history.cols.outcome}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {allEvents.map((evt, index) => (
                    <tr
                      key={`${evt.eventId}-${evt.eventType}-${index}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <ClassificationText classification={evt.classification} />
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-800 whitespace-nowrap">
                        {evt.eventId}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {evt.incidentId}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                        {formatRole(evt.coordinatorId)}
                      </td>
                      <td className="py-3 px-4 text-slate-800 whitespace-nowrap">
                        {formatResponderName(state.responders, evt.responderId)}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                        {evt.eventType}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-700">
                        v{evt.baseOwnershipVersion}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-700">
                        {evt.logicalTime}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {formatTime(evt.receivedTime)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                        {formatOutcome(evt.outcome)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
