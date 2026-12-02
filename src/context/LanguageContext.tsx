import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type {
  EventClassification,
  Incident,
  IncidentPriority,
  IncidentStatus,
  OwnershipEvent,
  OwnershipEventOutcome,
  Responder,
  SupportedLanguage,
  TimelineEntry,
  UserRole,
} from '../../shared/types.ts';
import {
  TRANSLATIONS,
  type TranslationDictionary,
} from '../i18n/translations.ts';

const STORAGE_KEY = 'woi_language';

function readInitialLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'kn' || saved === 'hi') {
      return saved;
    }
  } catch {
    // Ignore storage read restrictions
  }
  return 'en';
}

interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: TranslationDictionary;
  formatRole: (role: UserRole) => string;
  formatPriority: (priority: IncidentPriority) => string;
  formatStatus: (status: IncidentStatus) => string;
  formatOutcome: (outcome: OwnershipEventOutcome) => string;
  formatClassification: (classification: EventClassification) => string;
  formatZone: (zone: string) => string;
  formatResponderName: (responders: Responder[], responderId: string | null) => string;
  formatResponderOption: (responder: Responder) => string;
  formatResponderDetail: (responder: Responder) => {
    name: string;
    specialty: string;
    homeZone: string;
  };
  formatIncidentText: (incident: Pick<Incident, 'id' | 'title' | 'description' | 'location'>) => {
    title: string;
    description: string;
    location: string;
  };
  formatActorName: (actor: string) => string;
  formatTimelineEntry: (entry: TimelineEntry) => {title: string; description: string; actor: string};
  formatEventNote: (evt: OwnershipEvent, responders: Responder[]) => string;
  formatTime: (iso: string | null) => string;
  translateServerError: (rawMessage: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({children}: {children: ReactNode}) {
  const [language, setLanguageState] = useState<SupportedLanguage>(readInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage write restrictions
    }
  }, [language]);

  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
  }, []);

  const t = TRANSLATIONS[language];

  const formatRole = useCallback(
    (role: UserRole) => t.roles[role],
    [t]
  );

  const formatPriority = useCallback(
    (priority: IncidentPriority) => t.priorities[priority],
    [t]
  );

  const formatStatus = useCallback(
    (status: IncidentStatus) => t.statuses[status],
    [t]
  );

  const formatOutcome = useCallback(
    (outcome: OwnershipEventOutcome) => t.outcomes[outcome],
    [t]
  );

  const formatClassification = useCallback(
    (classification: EventClassification) => t.classifications[classification],
    [t]
  );

  const formatZone = useCallback(
    (zone: string) => {
      if (zone === 'North Sector Desk' || zone === 'South Sector Desk') {
        return t.zones[zone];
      }
      return zone;
    },
    [t]
  );

  const formatResponderDetail = useCallback(
    (responder: Responder) => {
      const id = responder.id;
      if (
        id === 'resp-alpha' ||
        id === 'resp-bravo' ||
        id === 'resp-charlie' ||
        id === 'resp-delta'
      ) {
        return t.responders[id];
      }
      return {
        name: responder.name,
        specialty: responder.specialty,
        homeZone: responder.homeZone,
      };
    },
    [t]
  );

  const formatResponderName = useCallback(
    (responders: Responder[], responderId: string | null) => {
      if (!responderId) return t.responders.unassigned;
      const found = responders.find((r) => r.id === responderId);
      if (!found) return responderId;
      const localized = formatResponderDetail(found);
      return `${localized.name} (${found.unitCode})`;
    },
    [t, formatResponderDetail]
  );

  const formatResponderOption = useCallback(
    (responder: Responder) => {
      const localized = formatResponderDetail(responder);
      return `${localized.name} (${responder.unitCode}) — ${localized.specialty}`;
    },
    [formatResponderDetail]
  );

  const formatIncidentText = useCallback(
    (incident: Pick<Incident, 'id' | 'title' | 'description' | 'location'>) => {
      if (incident.id === 'INC-101' || incident.id === 'INC-102') {
        return t.seedIncidents[incident.id];
      }
      return {
        title: incident.title,
        description: incident.description,
        location: incident.location,
      };
    },
    [t]
  );

  const formatActorName = useCallback(
    (actor: string) => {
      if (actor === 'Coordinator A') return t.roles.coordinator_a;
      if (actor === 'Coordinator B') return t.roles.coordinator_b;
      if (actor === 'Administrator') return t.roles.administrator;
      if (language === 'kn') {
        if (actor === 'Dispatch Log') return 'ರವಾನೆ ದಾಖಲೆ';
        if (actor === 'Coordinator Desk') return 'ಸಂಯೋಜಕ ಕೇಂದ್ರ';
        if (actor === 'Network Simulation') return 'ನೆಟ್‌ವರ್ಕ್ ಸಿಮ್ಯುಲೇಶನ್';
        if (actor === 'Ownership Check') return 'ಹೊಣೆಗಾರಿಕೆ ಪರಿಶೀಲನೆ';
      }
      if (language === 'hi') {
        if (actor === 'Dispatch Log') return 'प्रेषण लॉग';
        if (actor === 'Coordinator Desk') return 'समन्वयक डेस्क';
        if (actor === 'Network Simulation') return 'नेटवर्क सिमुलेशन';
        if (actor === 'Ownership Check') return 'स्वामित्व जांच';
      }
      return actor;
    },
    [language, t]
  );

  const localizeResponderPhrase = useCallback(
    (text: string): string => {
      if (language === 'en') return text;
      return text
        .replaceAll('Responder Alpha', t.responders['resp-alpha'].name)
        .replaceAll('Responder Bravo', t.responders['resp-bravo'].name)
        .replaceAll('Responder Charlie', t.responders['resp-charlie'].name)
        .replaceAll('Responder Delta', t.responders['resp-delta'].name)
        .replaceAll('Coordinator A', t.roles.coordinator_a)
        .replaceAll('Coordinator B', t.roles.coordinator_b)
        .replaceAll('Administrator', t.roles.administrator);
    },
    [language, t]
  );

  const formatTimelineEntry = useCallback(
    (entry: TimelineEntry) => {
      const actor = formatActorName(entry.actor);
      if (language === 'en') {
        return {title: entry.title, description: entry.description, actor};
      }

      const incId = entry.incidentId ?? '';

      if (entry.kind === 'INCIDENT_CREATED') {
        return {
          title:
            language === 'kn'
              ? `ಘಟನೆ ${incId} ರಚಿಸಲಾಗಿದೆ`
              : `घटना ${incId} दर्ज की गई`,
          description:
            incId === 'INC-101' || incId === 'INC-102'
              ? `${t.seedIncidents[incId].title} (${t.seedIncidents[incId].location})`
              : entry.description,
          actor,
        };
      }

      if (entry.kind === 'NETWORK_DISCONNECTED') {
        return {
          title:
            language === 'kn'
              ? `${actor}: ಸಂಪರ್ಕ ಕಡಿತಗೊಂಡಿದೆ`
              : `${actor}: नेटवर्क कनेक्शन टूट गया`,
          description:
            language === 'kn'
              ? 'ಸಂಪರ್ಕ ಕಡಿತಗೊಂಡಿರುವುದರಿಂದ ಸಂಯೋಜಕರು ಸ್ವತಂತ್ರವಾಗಿ ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತಿದ್ದಾರೆ.'
              : 'संपर्क टूटने के कारण समन्वयक स्वतंत्र रूप से काम कर रहे हैं।',
          actor,
        };
      }

      if (entry.kind === 'NETWORK_RECONNECTED') {
        return {
          title:
            language === 'kn'
              ? `${actor}: ಮರುಸಂಪರ್ಕಗೊಂಡಿದೆ`
              : `${actor}: नेटवर्क पुनः जुड़ गया`,
          description:
            language === 'kn'
              ? 'ಸಂಯೋಜಕರು ಕೇಂದ್ರ ಸರ್ವರ್‌ನೊಂದಿಗೆ ಮತ್ತೆ ಮಾಹಿತಿ ವಿನಿಮಯ ಮಾಡಬಹುದು.'
              : 'समन्वयक अब केंद्रीय सर्वर के साथ जानकारी साझा कर सकते हैं।',
          actor,
        };
      }

      if (entry.kind === 'COORDINATOR_ACTION') {
        return {
          title: localizeResponderPhrase(entry.title).replace(
            'offline',
            language === 'kn' ? '(ಆಫ್‌ಲೈನ್)' : '(ऑफ़लाइन)'
          ),
          description:
            language === 'kn'
              ? `${incId} ಗಾಗಿ ಸಂಪರ್ಕ ಕಡಿತದ ನಡುವೆ ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಲಾಗಿದೆ. ಮರುಸಂಪರ್ಕಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ.`
              : `${incId} के लिए ऑफ़लाइन रहते हुए स्थानीय स्तर पर सहेजा गया। कनेक्शन की प्रतीक्षा है।`,
          actor,
        };
      }

      if (entry.kind === 'OWNERSHIP_CONFIRMED') {
        return {
          title: localizeResponderPhrase(entry.title),
          description:
            language === 'kn'
              ? `${incId} ಘಟನೆಯ ಹೊಣೆಗಾರಿಕೆ ಕೇಂದ್ರ ಸರ್ವರ್‌ನಲ್ಲಿ ದೃಢಪಟ್ಟಿದೆ.`
              : `घटना ${incId} के लिए स्वामित्व केंद्रीय सर्वर पर पक्का हो गया है।`,
          actor,
        };
      }

      if (entry.kind === 'CONFLICT_DETECTED') {
        return {
          title:
            language === 'kn'
              ? `${incId} ನಲ್ಲಿ ಸಂಘರ್ಷ ಪತ್ತೆಯಾಗಿದೆ`
              : `${incId} में स्वामित्व विवाद पाया गया`,
          description: t.conflicts.redWarningBody,
          actor,
        };
      }

      if (entry.kind === 'CONFLICT_RESOLVED') {
        return {
          title:
            language === 'kn'
              ? `${incId} ಸಂಘರ್ಷ ಪರಿಹರಿಸಲಾಗಿದೆ`
              : `${incId} विवाद हल हो गया`,
          description: localizeResponderPhrase(entry.description),
          actor,
        };
      }

      // EVENT_IGNORED_OR_REJECTED
      return {
        title:
          language === 'kn'
            ? `${incId}: ನಕಲು/ಹಳೆಯ ಸಂದೇಶ ತಡೆಯಲಾಗಿದೆ`
            : `${incId}: दोहराव या पुराना संदेश रोका गया`,
        description: localizeResponderPhrase(entry.description),
        actor,
      };
    },
    [formatActorName, language, localizeResponderPhrase, t]
  );

  const formatEventNote = useCallback(
    (evt: OwnershipEvent, responders: Responder[]) => {
      if (language === 'en') return evt.note;
      const actor = formatRole(evt.coordinatorId);
      const resp = formatResponderName(responders, evt.responderId);

      if (evt.eventType === 'CONFLICT_DETECTED') {
        return language === 'kn'
          ? `ಸಂಘರ್ಷ ಪತ್ತೆಯಾಗಿದೆ: ಬೇರೊಂದು ಸಕ್ರಿಯ ಹೊಣೆಗಾರಿಕೆ ಇರುವಾಗಲೇ ${actor} ${resp} ಹಕ್ಕನ್ನು ಸಲ್ಲಿಸಿದ್ದಾರೆ.`
          : `विवाद पाया गया: एक अन्य सक्रिय स्वामित्व रिकॉर्ड मौजूद रहते हुए ${actor} ने ${resp} का दावा भेजा।`;
      }
      if (evt.eventType === 'DUPLICATE_IGNORED') {
        return language === 'kn'
          ? `ನಕಲು ದಾಖಲೆ ${evt.eventId} ಅನ್ನು ಈಗಾಗಲೇ ಪ್ರಕ್ರಿಯೆಗೊಳಿಸಿರುವುದರಿಂದ ಸುರಕ್ಷಿತವಾಗಿ ಕಡೆಗಣಿಸಲಾಗಿದೆ.`
          : `दोहराव संदेश ${evt.eventId} पहले ही प्रोसेस हो चुका था, इसलिए सुरक्षित रूप से अनदेखा किया गया।`;
      }
      if (evt.eventType === 'STALE_REJECTED') {
        return language === 'kn'
          ? `${actor} ಕಳುಹಿಸಿದ ಹಳೆಯ ಆವೃತ್ತಿಯ (v${evt.baseOwnershipVersion}) ಕ್ರಿಯೆಯನ್ನು ತಿರಸ್ಕರಿಸಲಾಗಿದೆ.`
          : `${actor} द्वारा भेजे गए पुराने संस्करण (v${evt.baseOwnershipVersion}) के अपडेट को अस्वीकार कर दिया गया।`;
      }
      if (evt.eventType === 'CONFLICT_RESOLVED') {
        return language === 'kn'
          ? `ನಿರ್ವಾಹಕರು ${resp} ಅನ್ನು ಅಂತಿಮ ಹೊಣೆಗಾರರಾಗಿ ದೃಢಪಡಿಸಿದರು.`
          : `प्रशासक ने ${resp} को अंतिम स्वामित्व के रूप में पक्का किया।`;
      }
      if (evt.outcome === 'PENDING_LOCAL') {
        return language === 'kn'
          ? `${actor} ಸಂಪರ್ಕಕ್ಕಾಗಿ ಕಾಯುತ್ತಿರುವಾಗ ${resp} ಗಾಗಿ ಸ್ಥಳೀಯ ತಾತ್ಕಾಲಿಕ ಹಕ್ಕನ್ನು ದಾಖಲಿಸಿದ್ದಾರೆ.`
          : `${actor} ने कनेक्शन की प्रतीक्षा में ${resp} के लिए स्थानीय अस्थायी दावा दर्ज किया।`;
      }
      return language === 'kn'
        ? `${actor} ${resp} ಕುರಿತು ಹೊಣೆಗಾರಿಕೆಯನ್ನು ದೃಢಪಡಿಸಿದರು.`
        : `${actor} ने ${resp} के लिए स्वामित्व की पुष्टि की।`;
    },
    [formatResponderName, formatRole, language]
  );

  const formatTime = useCallback(
    (iso: string | null) => {
      if (!iso) return t.history.notReceived;
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return iso;
      const locale =
        language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : undefined;
      return date.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    },
    [language, t.history.notReceived]
  );

  const translateServerError = useCallback(
    (rawMessage: string) => {
      if (language === 'en') return rawMessage;
      if (rawMessage.includes('only an Administrator can resolve')) {
        return t.errors.adminRequired;
      }
      if (rawMessage.includes('does not currently have an assigned responder to release')) {
        return t.errors.noReleaseOwner;
      }
      if (rawMessage.includes('Accept the incident before handing it over')) {
        return t.errors.handoverNeedsOwner;
      }
      if (rawMessage.includes('Select a different responder to hand over')) {
        return t.errors.handoverSameResponder;
      }
      if (rawMessage.includes('disconnected. Reconnect before retrying')) {
        return t.errors.droppedRetryDisconnected;
      }
      if (rawMessage.includes('GEMINI_API_KEY')) {
        return t.assistant.errorUnavailable;
      }
      return rawMessage;
    },
    [language, t]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        formatRole,
        formatPriority,
        formatStatus,
        formatOutcome,
        formatClassification,
        formatZone,
        formatResponderName,
        formatResponderOption,
        formatResponderDetail,
        formatIncidentText,
        formatActorName,
        formatTimelineEntry,
        formatEventNote,
        formatTime,
        translateServerError,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used inside LanguageProvider');
  }
  return ctx;
}
