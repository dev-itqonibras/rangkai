export interface AiModelOption {
  id: string;
  name: string;
  supportsVision: boolean;
}

export const GROQ_API_BASE = "https://api.groq.com/openai/v1";

export const DEFAULT_GROQ_MODEL =
  process.env.GROQ_DEFAULT_MODEL?.trim() || "openai/gpt-oss-120b";

export const FALLBACK_AI_MODELS: AiModelOption[] = [
  {
    id: "openai/gpt-oss-120b",
    name: "GPT-OSS 120B",
    supportsVision: false,
  },
  {
    id: "qwen/qwen3.8-27b",
    name: "Qwen 3.8 27B (Vision)",
    supportsVision: true,
  },
  {
    id: "openai/gpt-oss-20b",
    name: "GPT-OSS 20B",
    supportsVision: false,
  },
  {
    id: "llama-3.3-70b-versatile",
    name: "Llama 3.3 70B Versatile",
    supportsVision: false,
  },
  {
    id: "llama-3.1-8b-instant",
    name: "Llama 3.1 8B Instant",
    supportsVision: false,
  },
];

const EXCLUDED_MODEL_PATTERNS = [
  "whisper",
  "playai",
  "tts",
  "orpheus",
  "speech",
  "guard",
  "safeguard",
  "moderation",
  "embedding",
  "rerank",
  "distil-whisper",
];

export function isVisionModel(id: string): boolean {
  const lower = id.toLowerCase();
  return (
    lower.includes("qwen3.8") ||
    lower.includes("qwen3.5") ||
    lower.includes("-vl") ||
    lower.includes("vision") ||
    lower.includes("llama-4-scout") ||
    lower.includes("llama-4-maverick") ||
    lower.includes("pixtral") ||
    lower.includes("llava")
  );
}

export function isEligibleGroqModel(id: string): boolean {
  const lower = id.toLowerCase();
  if (!lower) return false;
  return !EXCLUDED_MODEL_PATTERNS.some((pattern) => lower.includes(pattern));
}

export function formatGroqModelName(id: string): string {
  const short = id.includes("/") ? id.split("/").pop() ?? id : id;
  const knownNames: Record<string, string> = {
    "gpt-oss-120b": "GPT-OSS 120B",
    "gpt-oss-20b": "GPT-OSS 20B",
    "qwen3.8-27b": "Qwen 3.8 27B",
    "llama-3.3-70b-versatile": "Llama 3.3 70B Versatile",
    "llama-3.1-8b-instant": "Llama 3.1 8B Instant",
  };
  const base =
    knownNames[short.toLowerCase()] ??
    short
      .split("-")
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
      .join(" ");

  return isVisionModel(id) ? `${base} (Vision)` : base;
}

export function sanitizeModelId(
  raw: unknown,
  fallback = DEFAULT_GROQ_MODEL
): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.trim();
  if (!cleaned || cleaned.length > 120) return fallback;
  if (!/^[a-zA-Z0-9._/-]+$/.test(cleaned)) return fallback;
  return cleaned;
}

export function sortAiModels(models: AiModelOption[]): AiModelOption[] {
  const rank = (m: AiModelOption): number => {
    const lower = m.id.toLowerCase();
    if (lower === DEFAULT_GROQ_MODEL.toLowerCase()) return 0;
    if (lower.includes("gpt-oss-120b")) return 1;
    if (lower.includes("llama-4-scout")) return 2;
    if (lower.includes("llama-4-maverick")) return 3;
    if (m.supportsVision) return 4;
    if (lower === "llama-3.3-70b-versatile") return 5;
    if (lower === "llama-3.1-8b-instant") return 6;
    if (lower.includes("qwen")) return 7;
    if (lower.includes("llama")) return 8;
    return 9;
  };

  return [...models].sort((a, b) => {
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}

export function pickDefaultModel(models: AiModelOption[]): string {
  const ids = new Set(models.map((m) => m.id));
  if (ids.has(DEFAULT_GROQ_MODEL)) return DEFAULT_GROQ_MODEL;
  const gptOss = models.find((m) => m.id.toLowerCase().includes("gpt-oss-120b"));
  if (gptOss) return gptOss.id;
  const firstVision = models.find((m) => m.supportsVision);
  if (firstVision) return firstVision.id;
  return models[0]?.id ?? DEFAULT_GROQ_MODEL;
}

export class GroqApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "GroqApiError";
    this.status = status;
    this.detail = detail;
  }
}

export type GroqContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

export interface GroqMessage {
  role: "system" | "user" | "assistant";
  content: string | GroqContentPart[];
}

export async function callGroqChat(params: {
  apiKey: string;
  model: string;
  messages: GroqMessage[];
  temperature?: number;
  jsonObject?: boolean;
  maxTokens?: number;
}): Promise<string> {
  const hasImages = params.messages.some(
    (msg) =>
      Array.isArray(msg.content) &&
      msg.content.some((part) => part.type === "image_url")
  );

  // Groq Vision models reject response_format: json_object when image_url parts are attached
  const useJsonFormat = Boolean(params.jsonObject) && !hasImages;

  const sendRequest = async (withJsonFormat: boolean) =>
    fetch(`${GROQ_API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        messages: params.messages,
        temperature: params.temperature ?? 0.7,
        max_tokens: params.maxTokens ?? 400,
        ...(withJsonFormat ? { response_format: { type: "json_object" } } : {}),
      }),
    });

  let response = await sendRequest(useJsonFormat);
  if (!response.ok && useJsonFormat && response.status === 400) {
    // Fallback without json_object if a specific model rejects json mode
    response = await sendRequest(false);
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => response.statusText);
    throw new GroqApiError(response.status, errText);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content?.trim() ?? "";
}

const MODELS_CACHE_TTL_MS = 10 * 60 * 1000;
let cachedGroqModels: {
  expiresAt: number;
  models: AiModelOption[];
  defaultModel: string;
} | null = null;

/**
 * Fetches and caches active eligible models on the user's Groq account (10-min TTL).
 */
export async function listActiveGroqModels(apiKey: string): Promise<{
  models: AiModelOption[];
  defaultModel: string;
  source: "api" | "fallback";
}> {
  if (cachedGroqModels && Date.now() < cachedGroqModels.expiresAt) {
    return {
      models: cachedGroqModels.models,
      defaultModel: cachedGroqModels.defaultModel,
      source: "api",
    };
  }

  try {
    const res = await fetch(`${GROQ_API_BASE}/models`, {
      method: "GET",
      headers: { Authorization: `Bearer ${apiKey}` },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Groq models API returned ${res.status}`);
    }

    const payload = (await res.json()) as {
      data?: Array<{ id?: string; active?: boolean }>;
    };
    const seen = new Set<string>();
    const discovered: AiModelOption[] = [];

    for (const item of payload.data ?? []) {
      const id = item.id?.trim();
      if (!id || item.active === false || seen.has(id)) continue;
      if (!isEligibleGroqModel(id)) continue;

      seen.add(id);
      discovered.push({
        id,
        name: formatGroqModelName(id),
        supportsVision: isVisionModel(id),
      });
    }

    const models =
      discovered.length > 0 ? sortAiModels(discovered) : FALLBACK_AI_MODELS;
    const defaultModel = pickDefaultModel(models);

    if (discovered.length > 0) {
      cachedGroqModels = {
        expiresAt: Date.now() + MODELS_CACHE_TTL_MS,
        models,
        defaultModel,
      };
    }

    return {
      models,
      defaultModel,
      source: discovered.length > 0 ? "api" : "fallback",
    };
  } catch (err) {
    console.error("[ai-models] Failed to list Groq models:", err);
    return {
      models: FALLBACK_AI_MODELS,
      defaultModel: pickDefaultModel(FALLBACK_AI_MODELS),
      source: "fallback",
    };
  }
}

/**
 * Dynamically discovers an active Vision-capable model on the user's Groq account
 * so retired model IDs never break Vision requests.
 */
export async function resolveGroqVisionModel(
  apiKey: string,
  preferredModel?: string
): Promise<string | null> {
  if (preferredModel && isVisionModel(preferredModel)) {
    return preferredModel;
  }

  const { models } = await listActiveGroqModels(apiKey);
  const envVision = process.env.GROQ_VISION_MODEL?.trim();
  if (envVision && models.some((m) => m.id === envVision)) {
    return envVision;
  }

  return models.find((m) => m.supportsVision)?.id ?? null;
}

export function formatGroqErrorMessage(err: unknown): {
  message: string;
  status: number;
} {
  const status = err instanceof GroqApiError ? err.status : 500;
  const lower = (err instanceof Error ? err.message : "").toLowerCase();

  if (status === 401 || status === 403 || lower.includes("invalid_api_key")) {
    return {
      status: 401,
      message:
        "GROQ_API_KEY tidak valid. Periksa API key Anda di file .env.local.",
    };
  }
  if (status === 429 || lower.includes("rate_limit")) {
    return {
      status: 429,
      message:
        "Batas permintaan Groq API sedang tercapai. Tunggu beberapa detik atau pilih model lain.",
    };
  }
  if (status === 404 || lower.includes("model_not_found") || lower.includes("decommissioned")) {
    return {
      status: 400,
      message:
        "Model Groq yang dipilih sedang tidak tersedia. Silakan pilih model lain di daftar model.",
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 500,
    message:
      "Maaf, gagal membuat kata-kata saat ini. Coba ganti model AI, ulangi lagi, atau tulis sendiri.",
  };
}
