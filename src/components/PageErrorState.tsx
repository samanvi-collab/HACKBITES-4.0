import {AlertOctagon, RefreshCw} from 'lucide-react';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

export function PageErrorState({error}: {error?: string | null}) {
  const {refreshState, loading} = useSimulation();
  const {t} = useLanguage();

  return (
    <div
      role="alert"
      className="bg-white rounded-xl border border-red-200 shadow-xs p-6 sm:p-8 space-y-4"
    >
      <div className="flex items-start gap-3">
        <AlertOctagon className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900">
            {t.app.loadErrorTitle}
          </h2>
          {error && (
            <p className="text-sm font-medium text-red-700">{error}</p>
          )}
          <p className="text-xs sm:text-sm text-slate-600">
            {t.app.loadErrorHint}
          </p>
        </div>
      </div>

      <div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void refreshState()}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{t.app.retryBtn}</span>
        </button>
      </div>
    </div>
  );
}
