import { NextResponse } from "next/server";
import {
  FALLBACK_AI_MODELS,
  listActiveGroqModels,
  pickDefaultModel,
} from "@/lib/ai-models";

export const runtime = "nodejs";

export async function GET() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      models: FALLBACK_AI_MODELS,
      defaultModel: pickDefaultModel(FALLBACK_AI_MODELS),
      source: "fallback",
    });
  }

  const result = await listActiveGroqModels(apiKey);
  return NextResponse.json(result);
}
