import {AlertTriangle, CheckCircle2, CircleDot, ShieldCheck} from 'lucide-react';
import type {IncidentStatus} from '../../shared/types.ts';
import {useLanguage} from '../context/LanguageContext.tsx';

export function StatusIndicator({status}: {status: IncidentStatus}) {
  const {formatStatus} = useLanguage();

  switch (status) {
    case 'open':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <CircleDot className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>{formatStatus(status)}</span>
        </span>
      );
    case 'assigned':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{formatStatus(status)}</span>
        </span>
      );
    case 'conflicted':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
          <span>{formatStatus(status)}</span>
        </span>
      );
    case 'resolved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>{formatStatus(status)}</span>
        </span>
      );
  }
}
