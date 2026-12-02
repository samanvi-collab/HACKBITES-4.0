import {
  ArrowRight,
  ImagePlus,
  MapPin,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {useNavigate} from 'react-router-dom';
import type {Incident, IncidentPriority} from '../../shared/types.ts';
import {IncidentAssistantPanel} from '../components/IncidentAssistantPanel.tsx';
import {IncidentImage} from '../components/IncidentImage.tsx';
import {PageErrorState} from '../components/PageErrorState.tsx';
import {StatusIndicator} from '../components/StatusIndicator.tsx';
import {useLanguage} from '../context/LanguageContext.tsx';
import {useSimulation} from '../context/SimulationContext.tsx';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const PRIORITY_TONE: Record<IncidentPriority, string> = {
  low: 'text-slate-600',
  medium: 'text-blue-700',
  high: 'text-amber-700',
  critical: 'text-red-700 font-semibold',
};

export function IncidentsPage() {
  const {
    state,
    loading,
    loadError,
    busy,
    createIncident,
    uploadIncidentImage,
    removeUploadedImage,
  } = useSimulation();
  const {
    language,
    t,
    formatPriority,
    formatRole,
    formatOutcome,
    formatResponderName,
    formatIncidentText,
    formatEventNote,
    formatTime,
  } = useLanguage();
  const navigate = useNavigate();

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [priority, setPriority] = useState<IncidentPriority>('high');
  const [description, setDescription] = useState('');
  const [uploadedImageRef, setUploadedImageRef] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  // Voice dictation state (real browser Web Speech API feature detection)
  const speechCtor = useMemo(() => getSpeechRecognitionConstructor(), []);
  const speechSupported = Boolean(speechCtor);
  const [isListening, setIsListening] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);
  const [dictatedBeforeSubmit, setDictatedBeforeSubmit] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseDescriptionRef = useRef('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-sm text-slate-500">
        {t.incidents.loading}
      </div>
    );
  }

  if (loadError || !state) {
    return <PageErrorState error={loadError} />;
  }

  function toggleVoiceDictation() {
    if (!speechCtor) return;

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      return;
    }

    try {
      const recognition = new speechCtor();
      recognition.lang =
        language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.continuous = true;
      recognition.interimResults = true;

      baseDescriptionRef.current = description.trim();
      setVoiceFeedback(null);

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0]?.transcript ?? '';
        }
        const cleaned = transcript.trim();
        if (cleaned) {
          const prefix = baseDescriptionRef.current;
          setDescription(prefix ? `${prefix} ${cleaned}` : cleaned);
          setDictatedBeforeSubmit(true);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceFeedback(t.incidents.voice.micDenied);
        } else if (event.error === 'no-speech') {
          setVoiceFeedback(t.incidents.voice.noSpeech);
        } else {
          setVoiceFeedback(t.incidents.voice.failed);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceFeedback(t.incidents.voice.failed);
    }
  }

  async function handleImageSelected(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingImage(true);
    const previousRef = uploadedImageRef;
    const nextRef = await uploadIncidentImage(file);
    setUploadingImage(false);

    if (nextRef) {
      setUploadedImageRef(nextRef);
      if (previousRef) {
        void removeUploadedImage(previousRef);
      }
    }
  }

  async function handleRemoveImage() {
    if (!uploadedImageRef) return;
    const toDelete = uploadedImageRef;
    setUploadedImageRef(null);
    await removeUploadedImage(toDelete);
  }

  async function handleCancelForm() {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
    }
    if (uploadedImageRef) {
      await removeUploadedImage(uploadedImageRef);
      setUploadedImageRef(null);
    }
    setVoiceFeedback(null);
    setDictatedBeforeSubmit(false);
    setShowForm(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
    }

    const ok = await createIncident({
      title,
      location,
      priority,
      description,
      imageRef: uploadedImageRef,
    });
    if (ok) {
      setTitle('');
      setLocation('');
      setPriority('high');
      setDescription('');
      setUploadedImageRef(null);
      setVoiceFeedback(null);
      setDictatedBeforeSubmit(false);
      setShowForm(false);
    }
  }

  const activeDetailsIncident = selectedIncident
    ? state.incidents.find((i) => i.id === selectedIncident.id) ?? selectedIncident
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.incidents.heading}</h2>
          <p className="text-sm text-slate-600">{t.incidents.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showForm) {
              void handleCancelForm();
            } else {
              setShowForm(true);
            }
          }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>
            {showForm ? t.incidents.closeFormButton : t.incidents.createButton}
          </span>
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                {t.incidents.formTitle}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{t.incidents.formSubtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="incident-title"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {t.incidents.titleLabel}
              </label>
              <input
                id="incident-title"
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.incidents.titlePlaceholder}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="incident-priority"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {t.incidents.priorityLabel}
              </label>
              <select
                id="incident-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as IncidentPriority)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="low">{formatPriority('low')}</option>
                <option value="medium">{formatPriority('medium')}</option>
                <option value="high">{formatPriority('high')}</option>
                <option value="critical">{formatPriority('critical')}</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="incident-location"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              {t.incidents.locationLabel}
            </label>
            <input
              id="incident-location"
              type="text"
              required
              minLength={2}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t.incidents.locationPlaceholder}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Description + Voice Dictation */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="incident-description"
                className="block text-xs font-medium text-slate-700"
              >
                {t.incidents.descriptionLabel}
              </label>

              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceDictation}
                  aria-pressed={isListening}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                    isListening
                      ? 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100'
                      : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  {isListening ? (
                    <>
                      <MicOff className="w-3.5 h-3.5 text-red-600" />
                      <span>{t.incidents.voice.stopBtn}</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 text-blue-600" />
                      <span>{t.incidents.voice.dictateBtn}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <textarea
              id="incident-description"
              required
              minLength={5}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t.incidents.descriptionPlaceholder}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            {!speechSupported ? (
              <p className="text-xs text-slate-500">{t.incidents.voice.unsupported}</p>
            ) : isListening ? (
              <p className="text-xs font-medium text-blue-700">
                {t.incidents.voice.listening}
              </p>
            ) : dictatedBeforeSubmit ? (
              <p className="text-xs font-medium text-emerald-700">
                {t.incidents.voice.reviewHint}
              </p>
            ) : null}

            {voiceFeedback && <p className="text-xs text-red-700">{voiceFeedback}</p>}
          </div>

          {/* Image Upload Section */}
          <div className="space-y-3">
            <div className="text-xs font-medium text-slate-700">
              {t.incidents.photoLabel}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(e) => void handleImageSelected(e)}
              className="hidden"
            />

            {!uploadedImageRef ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="text-sm font-medium text-slate-800">
                    {uploadingImage
                      ? t.incidents.photoUploading
                      : t.incidents.photoReadyPrompt}
                  </div>
                  <div className="text-xs text-slate-500">{t.incidents.photoHint}</div>
                </div>

                <button
                  type="button"
                  disabled={uploadingImage || busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="w-4 h-4 text-blue-600" />
                  <span>
                    {uploadingImage
                      ? t.incidents.uploadingBtn
                      : t.incidents.uploadImageBtn}
                  </span>
                </button>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                <IncidentImage
                  src={uploadedImageRef}
                  alt={t.incidents.photoLabel}
                  className="w-full h-56"
                />
                <div className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white border-t border-slate-200">
                  <div className="text-xs text-emerald-700 font-medium">
                    {t.incidents.uploadedStatus}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingImage || busy}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>
                        {uploadingImage
                          ? t.incidents.uploadingBtn
                          : t.incidents.replaceImageBtn}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={uploadingImage || busy}
                      onClick={() => void handleRemoveImage()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t.incidents.removeImageBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => void handleCancelForm()}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              {t.incidents.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={busy || uploadingImage}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {t.incidents.submitCreateBtn}
            </button>
          </div>
        </form>
      )}

      {/* Incident Cards */}
      {state.incidents.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          {t.incidents.noIncidents}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {state.incidents.map((incident) => {
            const text = formatIncidentText(incident);
            return (
              <article
                key={incident.id}
                className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col"
              >
                {incident.imageRef && (
                  <IncidentImage
                    src={incident.imageRef}
                    alt={text.title}
                    className="w-full h-48"
                  />
                )}

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-slate-500">
                        <span className="font-mono font-semibold text-slate-800">
                          {incident.id}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={PRIORITY_TONE[incident.priority]}>
                          {formatPriority(incident.priority)} {t.priorities.suffix}
                        </span>
                      </div>
                      <StatusIndicator status={incident.status} />
                    </div>

                    <h3 className="text-base font-semibold text-slate-900">{text.title}</h3>

                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{text.location}</span>
                    </div>

                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                      {text.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="text-slate-500">
                        {t.incidents.assignedResponder}{' '}
                      </span>
                      <span className="font-semibold text-slate-900">
                        {formatResponderName(state.responders, incident.committedOwner)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedIncident(incident)}
                      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
                    >
                      <span>{t.incidents.viewDetails}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Incident Details Modal */}
      {activeDetailsIncident && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={activeDetailsIncident.id}
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            {(() => {
              const detailsText = formatIncidentText(activeDetailsIncident);
              return (
                <>
                  <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 sticky top-0 bg-white z-10">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">
                        {activeDetailsIncident.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={PRIORITY_TONE[activeDetailsIncident.priority]}>
                        {formatPriority(activeDetailsIncident.priority)}{' '}
                        {t.priorities.suffix}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedIncident(null)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      aria-label={t.incidents.modalClose}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {activeDetailsIncident.imageRef && (
                    <IncidentImage
                      src={activeDetailsIncident.imageRef}
                      alt={detailsText.title}
                      className="w-full h-64"
                    />
                  )}

                  <div className="p-6 space-y-5">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xl font-bold text-slate-900">
                          {detailsText.title}
                        </h3>
                        <StatusIndicator status={activeDetailsIncident.status} />
                      </div>
                      <div className="flex items-center gap-1.5 text-sm text-slate-600">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>{detailsText.location}</span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed pt-1">
                        {detailsText.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs">
                      <div>
                        <div className="text-slate-500">{t.incidents.confirmedOwner}</div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          {formatResponderName(
                            state.responders,
                            activeDetailsIncident.committedOwner
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">
                          {t.incidents.ownershipVersion}
                        </div>
                        <div className="mt-1 text-sm font-mono tabular-nums font-semibold text-slate-900">
                          {t.incidents.versionWord} {activeDetailsIncident.ownershipVersion}
                        </div>
                      </div>
                    </div>

                    {activeDetailsIncident.activeClaims.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-amber-800">
                          {t.incidents.competingClaims} (
                          {activeDetailsIncident.activeClaims.length})
                        </div>
                        <div className="divide-y divide-amber-200 rounded-lg border border-amber-200 bg-amber-50">
                          {activeDetailsIncident.activeClaims.map((claim) => (
                            <div
                              key={claim.claimId}
                              className="p-3 text-xs flex items-center justify-between gap-2"
                            >
                              <span className="font-medium text-slate-900">
                                {formatRole(claim.coordinatorId)} {t.incidents.claimedBy}{' '}
                                {formatResponderName(state.responders, claim.responderId)}
                              </span>
                              <span className="font-mono text-slate-600">
                                {t.incidents.baseVer}
                                {claim.baseOwnershipVersion}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Grounded AI Explanation Assistant */}
                    <IncidentAssistantPanel incidentId={activeDetailsIncident.id} />

                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-700">
                        {t.incidents.incidentActivity} (
                        {activeDetailsIncident.eventHistory.length})
                      </div>
                      {activeDetailsIncident.eventHistory.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          {t.incidents.noIncidentActivity}
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-48 overflow-y-auto">
                          {activeDetailsIncident.eventHistory
                            .slice()
                            .reverse()
                            .map((evt, idx) => (
                              <div
                                key={`${evt.eventId}-${idx}`}
                                className="p-3 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between text-slate-500">
                                  <span className="font-medium text-slate-800">
                                    {formatOutcome(evt.outcome)}
                                  </span>
                                  <span>{formatTime(evt.receivedTime)}</span>
                                </div>
                                <div className="text-slate-600">
                                  {formatEventNote(evt, state.responders)}
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => setSelectedIncident(null)}
                        className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
                      >
                        {t.incidents.modalClose}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIncident(null);
                          navigate('/operations');
                        }}
                        className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                      >
                        {t.incidents.modalOpenOps}
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
