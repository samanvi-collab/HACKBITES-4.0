import {useState} from 'react';
import {BarChart3, Info, Play} from 'lucide-react';
import type {ExperimentScenarioId} from '../../shared/types.ts';
import {PageErrorState} from '../components/PageErrorState.tsx';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

type MetricKey =
  | 'conflictingOwnershipRate'
  | 'staleAcceptanceErrorRate'
  | 'duplicateTransitionRate'
  | 'convergenceTimeTicks'
  | 'unresolvedConflictCount'
  | 'validAcceptanceRejectionRate'
  | 'simultaneousOwnershipViolations';

export function EvaluationPage() {
  const {
    state,
    loading,
    loadError,
    evaluationComparison,
    evaluationLoading,
    runEvaluationExperiment,
  } = useSimulation();
  const {t} = useLanguage();

  const [scenarioId, setScenarioId] = useState<ExperimentScenarioId>('flood_partition');
  const [seed, setSeed] = useState(20260401);
  const [trialCount, setTrialCount] = useState(12);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
        {t.evaluation.loading}
      </div>
    );
  }

  if (loadError || !state) {
    return <PageErrorState error={loadError} />;
  }

  const {evaluation} = state;

  const metrics: Array<{key: MetricKey; unit: string}> = [
    {key: 'conflictingOwnershipRate', unit: '%'},
    {key: 'staleAcceptanceErrorRate', unit: '%'},
    {key: 'duplicateTransitionRate', unit: '%'},
    {key: 'validAcceptanceRejectionRate', unit: '%'},
    {key: 'convergenceTimeTicks', unit: ` ${t.evaluation.ticksUnit}`},
    {key: 'unresolvedConflictCount', unit: ''},
    {key: 'simultaneousOwnershipViolations', unit: ''},
  ];

  const rateMetrics = metrics.slice(0, 4);
  const countAndTimeMetrics = metrics.slice(4);

  const maxCountOrTime = evaluationComparison
    ? Math.max(
        10,
        evaluationComparison.trialCount,
        evaluationComparison.approachA.convergenceTimeTicks,
        evaluationComparison.approachB.convergenceTimeTicks,
        evaluationComparison.approachA.simultaneousOwnershipViolations,
        evaluationComparison.approachB.unresolvedConflictCount
      )
    : 12;

  return (
    <div className="space-y-6">
      {/* Experiment Runner Header */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {t.evaluation.heading}
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">{t.evaluation.subtitle}</p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runEvaluationExperiment({scenarioId, seed, trialCount});
            }}
            className="flex flex-wrap items-end gap-3"
          >
            <div>
              <label
                htmlFor="eval-scenario"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                {t.evaluation.scenarioLabel}
              </label>
              <select
                id="eval-scenario"
                value={scenarioId}
                onChange={(e) => setScenarioId(e.target.value as ExperimentScenarioId)}
                className="text-sm bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="flood_partition">
                  {t.evaluation.scenarios.flood_partition}
                </option>
                <option value="loss_and_duplicates">
                  {t.evaluation.scenarios.loss_and_duplicates}
                </option>
                <option value="handover_and_stale">
                  {t.evaluation.scenarios.handover_and_stale}
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="eval-trials"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                {t.evaluation.incidentsLabel}
              </label>
              <select
                id="eval-trials"
                value={trialCount}
                onChange={(e) => setTrialCount(Number(e.target.value))}
                className="text-sm bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value={8}>8</option>
                <option value={12}>12</option>
                <option value={20}>20</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="eval-seed"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                {t.evaluation.seedLabel}
              </label>
              <input
                id="eval-seed"
                type="number"
                min={1}
                max={2147483647}
                value={seed}
                onChange={(e) => setSeed(Math.max(1, Number(e.target.value) || 1))}
                className="w-28 text-sm bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={evaluationLoading}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>
                {evaluationLoading ? t.evaluation.runningBtn : t.evaluation.runBtn}
              </span>
            </button>
          </form>
        </div>

        {/* Baseline Scope Notice */}
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
          <Info className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <div>
              <strong>{t.evaluation.baselineNoteLabel}</strong>{' '}
              {t.evaluation.baselineNoteText}
            </div>
            <div>
              <strong>{t.evaluation.tradeoffNoteLabel}</strong>{' '}
              {t.evaluation.tradeoffNoteText}
            </div>
          </div>
        </div>
      </section>

      {evaluationComparison && (
        <>
          <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <BarChart3 className="w-4 h-4 text-blue-700" />
                  <span>{t.evaluation.scenarios[evaluationComparison.scenarioId]}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  {t.evaluation.scenarioDescriptions[evaluationComparison.scenarioId]} (
                  {evaluationComparison.trialCount} {t.evaluation.incidentsUnit} ·{' '}
                  {evaluationComparison.approachB.totalEventsProcessed}{' '}
                  {t.evaluation.eventsUnit} · {t.evaluation.seedLabel}{' '}
                  <span className="font-mono">{evaluationComparison.seed}</span>)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs shrink-0">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-amber-500 inline-block" />
                  <span className="font-medium text-slate-700">
                    {t.evaluation.approachALegend}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-xs bg-blue-600 inline-block" />
                  <span className="font-medium text-slate-700">
                    {t.evaluation.approachBLegend}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t.evaluation.rateChartTitle}
                </h3>
                <div className="space-y-4">
                  {rateMetrics.map((metric) => {
                    const valA = evaluationComparison.approachA[metric.key];
                    const valB = evaluationComparison.approachB[metric.key];
                    const widthA = Math.min(100, Math.max(valA > 0 ? 4 : 0, valA));
                    const widthB = Math.min(100, Math.max(valB > 0 ? 4 : 0, valB));

                    return (
                      <div key={metric.key} className="space-y-1.5">
                        <div className="text-xs font-semibold text-slate-800">
                          {t.evaluation.metrics[metric.key].label}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="w-28 text-slate-500 shrink-0 truncate">
                              {t.evaluation.colApproachA}
                            </span>
                            <div className="flex-1 h-4 bg-slate-100 rounded-xs overflow-hidden">
                              <div
                                className="h-full bg-amber-500 transition-all"
                                style={{width: `${widthA}%`}}
                              />
                            </div>
                            <span className="w-16 text-right font-mono tabular-nums font-medium text-slate-800">
                              {valA}%
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="w-28 text-slate-500 shrink-0 truncate">
                              {t.evaluation.colApproachB}
                            </span>
                            <div className="flex-1 h-4 bg-slate-100 rounded-xs overflow-hidden">
                              <div
                                className="h-full bg-blue-600 transition-all"
                                style={{width: `${widthB}%`}}
                              />
                            </div>
                            <span className="w-16 text-right font-mono tabular-nums font-medium text-slate-800">
                              {valB}%
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t.evaluation.countChartTitle}
                </h3>
                <div className="space-y-4">
                  {countAndTimeMetrics.map((metric) => {
                    const valA = evaluationComparison.approachA[metric.key];
                    const valB = evaluationComparison.approachB[metric.key];
                    const widthA = Math.min(
                      100,
                      Math.max(valA > 0 ? 4 : 0, (valA / maxCountOrTime) * 100)
                    );
                    const widthB = Math.min(
                      100,
                      Math.max(valB > 0 ? 4 : 0, (valB / maxCountOrTime) * 100)
                    );

                    return (
                      <div key={metric.key} className="space-y-1.5">
                        <div className="text-xs font-semibold text-slate-800">
                          {t.evaluation.metrics[metric.key].label}
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="w-28 text-slate-500 shrink-0 truncate">
                              {t.evaluation.colApproachA}
                            </span>
                            <div className="flex-1 h-4 bg-slate-100 rounded-xs overflow-hidden">
                              <div
                                className="h-full bg-amber-500 transition-all"
                                style={{width: `${widthA}%`}}
                              />
                            </div>
                            <span className="w-20 text-right font-mono tabular-nums font-medium text-slate-800">
                              {valA}
                              {metric.unit}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <span className="w-28 text-slate-500 shrink-0 truncate">
                              {t.evaluation.colApproachB}
                            </span>
                            <div className="flex-1 h-4 bg-slate-100 rounded-xs overflow-hidden">
                              <div
                                className="h-full bg-blue-600 transition-all"
                                style={{width: `${widthB}%`}}
                              />
                            </div>
                            <span className="w-20 text-right font-mono tabular-nums font-medium text-slate-800">
                              {valB}
                              {metric.unit}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {t.evaluation.tableTitle}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{t.evaluation.colMetric}</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      {t.evaluation.colApproachA}
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      {t.evaluation.colApproachB}
                    </th>
                    <th className="py-3 px-4">{t.evaluation.colMeasures}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {metrics.map((metric) => {
                    const valA = evaluationComparison.approachA[metric.key];
                    const valB = evaluationComparison.approachB[metric.key];
                    const meta = t.evaluation.metrics[metric.key];
                    return (
                      <tr key={metric.key} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                          {meta.label}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-amber-800 whitespace-nowrap">
                          {valA}
                          {metric.unit}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-blue-800 whitespace-nowrap">
                          {valB}
                          {metric.unit}
                        </td>
                        <td className="py-3 px-4 text-slate-600 min-w-[260px]">
                          {meta.explanation}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <section className="bg-white rounded-xl border border-slate-200 shadow-xs p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">
          {t.evaluation.liveCountersTitle}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">
              {t.evaluation.liveCounters.preserved}
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
              {evaluation.totalEventsPreserved}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">
              {t.evaluation.liveCounters.duplicates}
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
              {evaluation.duplicateEventsIgnored}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">{t.evaluation.liveCounters.stale}</div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
              {evaluation.staleEventsRejected}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-500">
              {t.evaluation.liveCounters.resolved}
            </div>
            <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700">
              {evaluation.resolvedIncidents}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
