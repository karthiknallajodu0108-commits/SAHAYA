import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { loadEnv } from '../utils/env.ts';

let cachedAi: GoogleGenAI | null = null;
let cachedKey: string | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const { geminiApiKey } = loadEnv();
  if (!geminiApiKey) return null;
  if (!cachedAi || cachedKey !== geminiApiKey) {
    cachedKey = geminiApiKey;
    cachedAi = new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export interface GeminiStructuredResult<T> {
  data: T | null;
  usedGemini: boolean;
  fallbackReason: string | null;
  model: string;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Gemini request timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Unknown Gemini API error';
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('quota')) {
    const retryMatch = raw.match(/Please retry in ([0-9hms.]+)/i);
    const retryNote = retryMatch ? ` Retry in ${retryMatch[1]} or` : '';
    return `Gemini API daily quota reached (429).${retryNote} select a billing-enabled API key in Settings > Secrets.`;
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return 'Gemini API key rejected (400/403). Verify GEMINI_API_KEY in Settings > Secrets.';
  }
  return raw.length > 180 ? `${raw.slice(0, 177)}...` : raw;
}

export interface AllocationRecommendationInput {
  request: {
    id: string;
    title: string;
    priority: string;
    category: string;
    requiredQuantity: number;
    reliefCenterName: string;
  };
  weatherRisk: {
    riskLevel: string;
    precipitationMm: number;
    windSpeedKmh: number;
    notes: string;
  };
  candidates: Array<{
    supplierId: string;
    supplierName: string;
    availableQuantity: number;
    vehicleId: string;
    vehicleCode: string;
    vehicleType: string;
    vehicleCapacityUnits: number;
    distanceKm: number;
    durationMinutes: number;
    hazardCount: number;
  }>;
}

export interface AllocationRecommendationOutput {
  recommendedSupplierId: string;
  recommendedVehicleId: string;
  recommendedQuantity: number;
  rationale: string;
  riskAdvisory: string;
}

/**
 * Requests a structured JSON optimization recommendation from Gemini on the server.
 * IMPORTANT: The returned recommendation is NEVER trusted as authorization to reserve stock
 * or assign vehicles; the deterministic backend Optimization & Delivery agents validate all constraints.
 */
export async function requestGeminiAllocationAdvice(
  input: AllocationRecommendationInput,
  timeoutMs = 8000
): Promise<GeminiStructuredResult<AllocationRecommendationOutput>> {
  const env = loadEnv();
  const ai = getGeminiClient();

  if (!ai) {
    return {
      data: null,
      usedGemini: false,
      fallbackReason: 'GEMINI_API_KEY not configured on server; deterministic optimization used.',
      model: env.geminiModel,
    };
  }

  try {
    const prompt = [
      'You are an emergency supply-chain optimization advisor for SAHAYA.',
      'Select the single best (supplierId, vehicleId) candidate from the provided list to fulfill the emergency request.',
      'Respect exact IDs from the candidates list, maximize fulfillment within available stock and vehicle capacity, minimize route duration and hazard exposure, and keep medical/rescue vehicle matching in mind.',
      'Never claim routes are verified safe or that weather proves road passability.',
      `Context JSON: ${JSON.stringify(input)}`,
    ].join('\n');

    const response = await withTimeout(
      ai.models.generateContent({
        model: env.geminiModel,
        contents: prompt,
        config: {
          systemInstruction:
            'Return strict JSON adhering to the responseSchema. Keep rationale concise (max 2 sentences).',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedSupplierId: { type: Type.STRING },
              recommendedVehicleId: { type: Type.STRING },
              recommendedQuantity: { type: Type.INTEGER },
              rationale: { type: Type.STRING },
              riskAdvisory: { type: Type.STRING },
            },
            required: [
              'recommendedSupplierId',
              'recommendedVehicleId',
              'recommendedQuantity',
              'rationale',
              'riskAdvisory',
            ],
          },
        },
      }),
      timeoutMs
    );

    const raw = (response.text ?? '').trim();
    if (!raw) {
      return {
        data: null,
        usedGemini: false,
        fallbackReason: 'Gemini returned an empty response; deterministic fallback used.',
        model: env.geminiModel,
      };
    }

    const parsed = JSON.parse(raw) as AllocationRecommendationOutput;
    return {
      data: parsed,
      usedGemini: true,
      fallbackReason: null,
      model: env.geminiModel,
    };
  } catch (err) {
    const message = formatGeminiError(err);
    return {
      data: null,
      usedGemini: false,
      fallbackReason: `${message} Deterministic optimization fallback active.`,
      model: env.geminiModel,
    };
  }
}

export interface WeatherSummaryOutput {
  operationalSummary: string;
  logisticsCaution: string;
}

export async function requestGeminiWeatherBrief(
  weatherPayload: Record<string, unknown>,
  timeoutMs = 7000
): Promise<GeminiStructuredResult<WeatherSummaryOutput>> {
  const env = loadEnv();
  const ai = getGeminiClient();

  if (!ai) {
    return {
      data: null,
      usedGemini: false,
      fallbackReason: 'GEMINI_API_KEY not configured; rule-based weather risk assessment used.',
      model: env.geminiModel,
    };
  }

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: env.geminiModel,
        contents: `Summarize meteorological logistics considerations for these emergency relief center observations. Never claim weather data proves road safety or exact flood depth.\n${JSON.stringify(weatherPayload)}`,
        config: {
          systemInstruction: 'Return concise, factual emergency logistics weather guidance in JSON.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              operationalSummary: { type: Type.STRING },
              logisticsCaution: { type: Type.STRING },
            },
            required: ['operationalSummary', 'logisticsCaution'],
          },
        },
      }),
      timeoutMs
    );

    const raw = (response.text ?? '').trim();
    if (!raw) {
      return {
        data: null,
        usedGemini: false,
        fallbackReason: 'Empty Gemini weather response; deterministic summary used.',
        model: env.geminiModel,
      };
    }
    return {
      data: JSON.parse(raw) as WeatherSummaryOutput,
      usedGemini: true,
      fallbackReason: null,
      model: env.geminiModel,
    };
  } catch (err) {
    const message = formatGeminiError(err);
    return {
      data: null,
      usedGemini: false,
      fallbackReason: `${message} Deterministic weather summary active.`,
      model: env.geminiModel,
    };
  }
}
