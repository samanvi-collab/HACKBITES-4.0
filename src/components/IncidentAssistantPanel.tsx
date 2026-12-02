import {AlertCircle, Bot, Send, Sparkles} from 'lucide-react';
import {useEffect, useState, type FormEvent} from 'react';
import type {AssistantTopic} from '../../shared/types.ts';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

export function IncidentAssistantPanel({
  incidentId,
  defaultTopic = 'incident_overview',
}: {
  incidentId: string;
  defaultTopic?: AssistantTopic;
}) {
  const {language, t, translateServerError} = useLanguage();
  const {explainIncident} = useSimulation();

  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [answerLang, setAnswerLang] = useState(language);
  const [activeTopic, setActiveTopic] = useState<AssistantTopic | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [question, setQuestion] = useState('');

  // Clear previous-language explanation if user switches UI language
  useEffect(() => {
    if (answer && answerLang !== language) {
      setAnswer(null);
      setActiveTopic(null);
    }
    setErrorText(null);
  }, [language, answer, answerLang]);

  async function requestExplanation(topic: AssistantTopic, customQuestion?: string) {
    setLoading(true);
    setErrorText(null);
    setActiveTopic(topic);
    try {
      const res = await explainIncident({
        incidentId,
        topic,
        customQuestion,
      });
      setAnswer(res.explanation);
      setAnswerLang(res.language);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorText(msg ? translateServerError(msg) : t.assistant.errorFailed);
    } finally {
      setLoading(false);
    }
  }

  function handleCustomSubmit(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    void requestExplanation('custom', question.trim());
  }

  const quickActions: Array<{topic: AssistantTopic; label: string}> = [
    {topic: 'incident_overview', label: t.assistant.askOverview},
    {topic: 'event_summary', label: t.assistant.askSummary},
    {topic: 'why_conflict', label: t.assistant.askWhyConflict},
    {topic: 'final_ownership', label: t.assistant.askFinalOwnership},
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          <Bot className="w-4 h-4 text-blue-700 shrink-0" />
          <span>{t.assistant.heading}</span>
        </div>
      </div>

      <p className="text-xs text-slate-600">{t.assistant.guardrailNote}</p>

      <div className="flex flex-wrap gap-2">
        {quickActions.map((item) => {
          const isSelected = activeTopic === item.topic && Boolean(answer);
          return (
            <button
              key={item.topic}
              type="button"
              disabled={loading}
              onClick={() => void requestExplanation(item.topic)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors disabled:opacity-50 ${
                isSelected
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <form onSubmit={handleCustomSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t.assistant.customPlaceholder}
          aria-label={t.assistant.customPlaceholder}
          maxLength={250}
          className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          onClick={() => {
            if (!question.trim() && defaultTopic) return;
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium hover:bg-slate-900 disabled:opacity-50 whitespace-nowrap"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{t.assistant.askBtn}</span>
        </button>
      </form>

      {loading && (
        <div className="rounded-lg bg-white border border-slate-200 p-3 text-xs text-slate-600">
          {t.assistant.thinking}
        </div>
      )}

      {errorText && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-3 flex items-start gap-2 text-xs text-red-900">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorText}</span>
        </div>
      )}

      {answer && !loading && (
        <div className="rounded-lg bg-white border border-blue-200 p-3.5 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-line">
          {answer}
        </div>
      )}
    </div>
  );
}
