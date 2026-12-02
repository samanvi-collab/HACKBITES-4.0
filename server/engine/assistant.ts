import {GoogleGenAI, ThinkingLevel} from '@google/genai';
import type {
  AssistantExplanationResponse,
  AssistantTopic,
  SimulationState,
  SupportedLanguage,
} from '../../shared/types.ts';
import {EngineError} from './ownershipEngine.ts';

const LANGUAGE_INSTRUCTION: Record<SupportedLanguage, string> = {
  en: 'Respond strictly in clear, plain English suitable for ordinary volunteers.',
  kn: 'Respond strictly in clear, natural Kannada (ಕನ್ನಡ) script suitable for local emergency volunteers in Karnataka. Keep incident IDs like INC-101 in Latin script for clarity.',
  hi: 'Respond strictly in clear, natural Hindi (हिन्दी) Devanagari script suitable for local emergency volunteers. Keep incident IDs like INC-101 in Latin script for clarity.',
};

const TOPIC_PROMPTS: Record<AssistantTopic, string> = {
  incident_overview:
    'Explain this incident clearly: what happened, where it is, its priority, and its current ownership status based strictly on the provided records.',
  event_summary:
    'Summarise the recorded ownership event history for this incident in chronological order using simple language.',
  why_conflict:
    'Explain why an ownership conflict occurred (or confirm if no conflict occurred) using only the recorded coordinator claims, disconnection context, and ownership versions.',
  final_ownership:
    'Explain the final or current ownership status of this incident, who holds responsibility, or why it is still awaiting an Administrator decision.',
  custom:
    'Answer the user question strictly using the provided incident and event records.',
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatGeminiFailureMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.error?.message) {
      return String(parsed.error.message);
    }
  } catch {
    // Raw text is not JSON
  }
  return raw || 'Unable to reach AI explanation service.';
}

export async function explainIncidentWithGemini(input: {
  state: SimulationState;
  incidentId: string;
  language: SupportedLanguage;
  topic: AssistantTopic;
  customQuestion?: string;
}): Promise<AssistantExplanationResponse> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new EngineError(
      'AI assistant is unavailable because GEMINI_API_KEY is not configured on the server.',
      503
    );
  }

  const incident = input.state.incidents.find((i) => i.id === input.incidentId);
  if (!incident) {
    throw new EngineError(`Incident ${input.incidentId} not found`, 404);
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const groundedContext = {
    incident: {
      id: incident.id,
      title: incident.title,
      description: incident.description,
      location: incident.location,
      priority: incident.priority,
      status: incident.status,
      committedOwner: incident.committedOwner,
      ownershipVersion: incident.ownershipVersion,
      activeClaims: incident.activeClaims,
      resolutionHistory: incident.resolutionHistory,
      eventHistory: incident.eventHistory,
    },
    responders: input.state.responders,
    networkConnected: input.state.network.networkConnected,
    coordinatorStatus: {
      coordinator_a_connected: input.state.coordinators.coordinator_a.connected,
      coordinator_b_connected: input.state.coordinators.coordinator_b.connected,
    },
  };

  const taskPrompt =
    input.topic === 'custom' && input.customQuestion?.trim()
      ? `${TOPIC_PROMPTS.custom}\n\nUser question: ${input.customQuestion.trim()}`
      : TOPIC_PROMPTS[input.topic];

  const systemInstruction = [
    'You are an explanation-only assistant inside an educational flood incident ownership simulation called "Who Owns This Incident?".',
    LANGUAGE_INSTRUCTION[input.language],
    'STRICT SAFETY & HONESTY RULES:',
    '1. Base every statement ONLY on the JSON record provided. Do NOT invent responder names, timestamps, locations, damages, or events.',
    '2. NEVER decide, choose, or declare a winning responder on your own. If status is "conflicted", explain both claims neutrally and state that only an authorised Administrator can confirm final ownership.',
    '3. Keep the explanation concise (under 140 words), friendly for ordinary citizens and volunteers, and avoid technical jargon where simple words work.',
    '4. Do not present this simulation as a live real-world dispatch center.',
  ].join('\n');

  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${taskPrompt}\n\nGrounded Incident Record (JSON):\n${JSON.stringify(groundedContext, null, 2)}`,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      });

      const text = response.text?.trim();
      if (!text) {
        throw new EngineError('AI assistant returned an empty explanation.', 502);
      }

      return {
        incidentId: incident.id,
        language: input.language,
        topic: input.topic,
        explanation: text,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : '';
      const isTransient =
        msg.includes('503') ||
        msg.includes('429') ||
        msg.toLowerCase().includes('high demand') ||
        msg.toLowerCase().includes('unavailable');
      if (isTransient && attempt < maxAttempts) {
        await sleep(350 * attempt);
        continue;
      }
      break;
    }
  }

  if (lastError instanceof EngineError) {
    throw lastError;
  }
  throw new EngineError(
    `AI assistant could not reply right now: ${formatGeminiFailureMessage(lastError)}`,
    502
  );
}
