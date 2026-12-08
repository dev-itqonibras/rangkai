import { NextResponse } from "next/server";
import {
  FALLBACK_AI_MODELS,
  formatGroqModelName,
  GROQ_API_BASE,
  isEligibleGroqModel,
  isVisionModel,
  pickDefaultModel,
  sortAiModels,
  type AiModelOption,
} from "@/lib/ai-models";

export const runtime = "nodejs";

const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
let cachedResult: {
  expiresAt: number;
  models: AiModelOption[];
  defaultModel: string;
} | null = null;

interface GroqModelsResponse {
  data?: Array<{
    id?: string;
    active?: boolean;
  }>;
}

export async function GET() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      models: FALLBACK_AI_MODELS,
      defaultModel: pickDefaultModel(FALLBACK_AI_MODELS),
      source: "fallback",
    });
  }

  if (cachedResult && Date.now() < cachedResult.expiresAt) {
    return NextResponse.json({
      models: cachedResult.models,
      defaultModel: cachedResult.defaultModel,
      source: "api",
    });
  }

  try {
    const res = await fetch(`${GROQ_API_BASE}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Groq models API returned ${res.status}`);
    }

    const payload = (await res.json()) as GroqModelsResponse;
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

    cachedResult = {
      expiresAt: Date.now() + CACHE_TTL_MS,
      models,
      defaultModel,
    };

    return NextResponse.json({
      models,
      defaultModel,
      source: discovered.length > 0 ? "api" : "fallback",
    });
  } catch (err) {
    console.error("[/api/ai/models] Failed to list Groq models:", err);
    return NextResponse.json({
      models: FALLBACK_AI_MODELS,
      defaultModel: pickDefaultModel(FALLBACK_AI_MODELS),
      source: "fallback",
    });
  }
}
