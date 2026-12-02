import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Play,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {Link} from 'react-router-dom';
import type {Incident, TimelineKind} from '../../shared/types.ts';
import {PageErrorState} from '../components/PageErrorState.tsx';
import {StatusIndicator} from '../components/StatusIndicator.tsx';
import {resolveMediaUrl} from '../config/api.ts';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

function priorityAccentClass(priority: Incident['priority']) {
  switch (priority) {
    case 'critical':
      return 'text-red-700 font-semibold';
    case 'high':
      return 'text-amber-700 font-semibold';
    case 'medium':
      return 'text-blue-700 font-medium';
    case 'low':
      return 'text-slate-600 font-medium';
  }
}

function TimelineMiniIcon({kind}: {kind: TimelineKind}) {
  switch (kind) {
    case 'CONFLICT_DETECTED':
      return <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />;
    case 'CONFLICT_RESOLVED':
    case 'OWNERSHIP_CONFIRMED':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'NETWORK_DISCONNECTED':
      return <WifiOff className="w-4 h-4 text-red-600 shrink-0" />;
    case 'NETWORK_RECONNECTED':
      return <Wifi className="w-4 h-4 text-emerald-600 shrink-0" />;
    default:
      return <Clock className="w-4 h-4 text-blue-600 shrink-0" />;
  }
}

export function OverviewPage() {
  const {state, loading, loadError, busy, replayMainScenario} = useSimulation();
  const {
    t,
    formatPriority,
    formatResponderName,
    formatIncidentText,
    formatTimelineEntry,
    formatTime,
    formatZone,
  } = useLanguage();

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
        {t.overview.loading}
      </div>
    );
  }

  if (loadError || !state) {
    return <PageErrorState error={loadError} />;
  }

  const {evaluation, incidents, responders, coordinators, timeline} = state;

  const connectedCount = [coordinators.coordinator_a, coordinators.coordinator_b].filter(
    (c) => c.connected
  ).length;

  const importantOrder: Record<Incident['priority'], number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  const orderedIncidents = incidents
    .slice()
    .sort((a, b) => {
      if (a.status === 'conflicted' && b.status !== 'conflicted') return -1;
      if (b.status === 'conflicted' && a.status !== 'conflicted') return 1;
      return importantOrder[a.priority] - importantOrder[b.priority];
    });

  const recentTimeline = timeline.slice(-5).reverse();
  const conflictedList = incidents.filter((i) => i.status === 'conflicted');
  const disconnectedWithPending =
    connectedCount < 2 && evaluation.pendingOutboxMessages > 0;

  return (
    <div className="space-y-6">
      {/* Contextual Alert & Primary Next Action */}
      {conflictedList.length > 0 ? (
        <section className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertOctagon className="w-5 h-5 text-red-700 mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-red-900">
                {conflictedList.length > 1
                  ? t.overview.conflictAlertMultiTitle
                  : t.overview.conflictAlertTitle}
              </div>
              <p className="text-xs text-red-800 mt-0.5">
                {t.overview.conflictAlertBody}{' '}
                <strong className="font-mono">
                  {conflictedList.map((c) => c.id).join(', ')}
                </strong>
              </p>
            </div>
          </div>
          <Link
            to="/conflicts"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-700 text-white text-sm font-medium rounded-lg hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{t.overview.resolveConflictsCta}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      ) : disconnectedWithPending ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-amber-900">
                {t.overview.offlineAlertTitle}
              </div>
              <p className="text-xs text-amber-800 mt-0.5">
                {t.overview.offlineAlertBody} {evaluation.pendingOutboxMessages}
              </p>
            </div>
          </div>
          <Link
            to="/network"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-700 text-white text-sm font-medium rounded-lg hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0"
          >
            <span>{t.overview.openNetworkCta}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      ) : (
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs px-6 py-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-blue-700">
              {t.app.educationalBadge}
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-0.5">
              {t.overview.heading}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void replayMainScenario()}
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>{t.overview.runDemo}</span>
            </button>
            <Link
              to="/operations"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-slate-700 border border-slate-200 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>{t.overview.coordinatorOperations}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      )}

      {/* 5 Live Summary Metrics */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
          <div className="text-xs font-medium text-slate-500">
            {t.overview.metrics.totalIncidents}
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {evaluation.totalIncidents}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
          <div className="text-xs font-medium text-slate-500">
            {t.overview.metrics.activeIncidents}
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-blue-700">
            {evaluation.activeIncidents}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
          <div className="text-xs font-medium text-slate-500">
            {t.overview.metrics.connectedCoordinators}
          </div>
          <div
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              connectedCount === 2
                ? 'text-emerald-700'
                : connectedCount === 1
                  ? 'text-amber-700'
                  : 'text-red-700'
            }`}
          >
            {connectedCount} / 2
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5">
          <div className="text-xs font-medium text-slate-500">
            {t.overview.metrics.pendingMessages}
          </div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {evaluation.pendingOutboxMessages}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 col-span-2 sm:col-span-1">
          <div className="text-xs font-medium text-slate-500">
            {t.overview.metrics.ownershipConflicts}
          </div>
          <div
            className={`mt-2 text-2xl font-bold font-mono tabular-nums ${
              evaluation.conflictedIncidents > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {evaluation.conflictedIncidents}
          </div>
        </div>
      </section>

      {/* Incident Overview Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            {t.overview.incidentOverviewTitle}
          </h3>
          <Link
            to="/incidents"
            className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            {t.overview.viewCreateIncidents}
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {orderedIncidents.map((incident) => {
            const text = formatIncidentText(incident);
            return (
              <article
                key={incident.id}
                className={`bg-white rounded-xl border shadow-xs overflow-hidden flex flex-col ${
                  incident.status === 'conflicted'
                    ? 'border-red-300'
                    : incident.priority === 'critical'
                      ? 'border-amber-300'
                      : 'border-slate-200'
                }`}
              >
                {incident.imageRef && (
                  <img
                    src={resolveMediaUrl(incident.imageRef) ?? undefined}
                    alt={text.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-36 object-cover bg-slate-100 border-b border-slate-200"
                  />
                )}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-slate-700">
                        {incident.id}
                      </span>
                      <span className={priorityAccentClass(incident.priority)}>
                        {incident.priority === 'critical' ? '● ' : ''}
                        {formatPriority(incident.priority)} {t.priorities.suffix}
                      </span>
                    </div>

                    <h4 className="text-sm font-semibold text-slate-900 leading-snug">
                      {text.title}
                    </h4>

                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{text.location}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="text-slate-500">{t.overview.responderLabel} </span>
                      <span className="font-medium text-slate-900 truncate">
                        {formatResponderName(responders, incident.committedOwner)}
                      </span>
                    </div>
                    <StatusIndicator status={incident.status} />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Current Coordinator Status & Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              {t.overview.coordinatorStatusTitle}
            </h3>
            <Link
              to="/network"
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              {t.overview.manageLink}
            </Link>
          </div>
          <div className="divide-y divide-slate-200">
            {[coordinators.coordinator_a, coordinators.coordinator_b].map((coord) => {
              const localList = Object.values(coord.localClaimsByIncident);
              return (
                <div
                  key={coord.coordinatorId}
                  className="px-5 py-4 flex items-center justify-between gap-4"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      {t.roles[coord.coordinatorId]}
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatZone(coord.zone)} · {localList.length}{' '}
                      {localList.length === 1
                        ? t.overview.trackedSingular
                        : t.overview.trackedPlural}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 text-xs">
                    <div className="text-right font-mono tabular-nums text-slate-600">
                      {coord.outbox.length} {t.overview.queuedLabel}
                    </div>
                    {coord.connected ? (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 whitespace-nowrap">
                        <Wifi className="w-3.5 h-3.5" />
                        <span>{t.overview.connected}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-red-700 whitespace-nowrap">
                        <WifiOff className="w-3.5 h-3.5" />
                        <span>{t.overview.disconnected}</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              {t.overview.recentActivityTitle}
            </h3>
            <Link
              to="/history"
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
            >
              {t.overview.fullTimeline}
            </Link>
          </div>
          <div className="divide-y divide-slate-200">
            {recentTimeline.length === 0 ? (
              <div className="px-5 py-6 text-sm text-slate-500">
                {t.overview.noActivity}
              </div>
            ) : (
              recentTimeline.map((entry) => {
                const localized = formatTimelineEntry(entry);
                return (
                  <div key={entry.id} className="px-5 py-3.5 flex items-start gap-3">
                    <div className="mt-0.5">
                      <TimelineMiniIcon kind={entry.kind} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {localized.title}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                          {formatTime(entry.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-1">
                        {localized.description}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
