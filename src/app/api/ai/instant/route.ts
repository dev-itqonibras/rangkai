import { NextResponse } from "next/server";
import {
  callGroqChat,
  DEFAULT_GROQ_VISION_MODEL,
  formatGroqErrorMessage,
  isVisionModel,
  sanitizeModelId,
  type GroqContentPart,
} from "@/lib/ai-models";
import { PRESETS } from "@/lib/presets";
import { checkRateLimit, getClientIp, validateFrames } from "@/lib/rate-limit";
import type { PlacementResult } from "@/lib/types";

export const runtime = "nodejs";

const VALID_PRESET_IDS = PRESETS.map((p) => p.id);

const INSTANT_SYSTEM_PROMPT = `Kamu adalah pengarah kreatif dan penulis quote bahasa Indonesia untuk video Reels/Shorts.
Amati cuplikan frame video 9:16 dan cerita singkat pengguna (jika ada), lalu lakukan 3 hal sekaligus:

1. PILIH PRESET TERBAIK dari daftar ID ini sesuai suasana & cahaya video:
   - "warm-tenang": suasana hangat, sore/kopi/keluarga, tenang
   - "minimalis-bersih": cerah natural, rapi, modern
   - "cinematic-gelap": gelap, malam, hujan, moody, kontras tinggi
   - "pagi-cerah": pagi hari, terang lembut, segar, ceria tenang
   - "senja-nostalgia": senja, kenangan, nuansa film hangat

2. BUAT 3 QUOTE BAHASA INDONESIA yang tenang, dewasa, hangat, dan modern:
   - DILARANG kaku/klise motivasi, tanda seru berlebihan (!!!), huruf kapital semua, hashtag, atau emoji.
   - Panjang WAJIB 6 sampai 15 kata per quote.

3. TENTUKAN KETINGGIAN TEKS (y antara 16 sampai 72) agar tidak menutupi wajah/objek utama dan menghindari 20% area bawah (caption):
   - centerY (prioritas utama tengah), leftY (opsi kiri), rightY (opsi kanan)
   - textColor ("#FFFFFF" atau "#1A1A1A") dan hasShadow (boolean)

Kembalikan HANYA JSON object persis dengan format:
{
  "presetId": "warm-tenang",
  "quotes": ["quote 1", "quote 2", "quote 3"],
  "centerY": 26,
  "leftY": 28,
  "rightY": 28,
  "textColor": "#FFFFFF",
  "hasShadow": true
}`;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizeQuote(raw: string): string {
  return raw
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/!{2,}/g, ".")
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

interface RawInstantPayload {
  presetId?: unknown;
  quotes?: unknown;
  centerY?: unknown;
  leftY?: unknown;
  rightY?: unknown;
  textColor?: unknown;
  hasShadow?: unknown;
}

function parseInstantPayload(rawText: string): RawInstantPayload {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as RawInstantPayload;
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!objMatch) return {};
    return JSON.parse(objMatch[0]) as RawInstantPayload;
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak permintaan. Coba lagi dalam ${rate.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GROQ_API_KEY belum diatur di server. Silakan isi file .env.local terlebih dahulu.",
      },
      { status: 503 }
    );
  }

  let body: { context?: unknown; frames?: unknown; model?: unknown };
  try {
    body = (await request.json()) as {
      context?: unknown;
      frames?: unknown;
      model?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const requestedModel = sanitizeModelId(body.model, DEFAULT_GROQ_VISION_MODEL);
  const activeModel = isVisionModel(requestedModel)
    ? requestedModel
    : DEFAULT_GROQ_VISION_MODEL;

  const contextText =
    typeof body.context === "string" ? body.context.trim().slice(0, 280) : "";

  const { frames, error: frameError } = validateFrames(body.frames);
  if (frameError || frames.length === 0) {
    return NextResponse.json(
      { error: frameError ?? "Minimal 1 gambar frame diperlukan." },
      { status: 400 }
    );
  }

  const userPrompt = contextText
    ? `Cerita singkat pengguna: "${contextText}". Amati cuplikan video terlampir, lalu pilih preset terbaik, buatkan 3 quote bahasa Indonesia yang estetik, dan tentukan posisi teks terbaik dalam format JSON.`
    : "Amati suasana, cahaya, dan momen dari cuplikan video terlampir. Pilih preset terbaik, buatkan 3 quote bahasa Indonesia yang estetik, dan tentukan posisi teks terbaik dalam format JSON.";

  const contentParts: GroqContentPart[] = [
    ...frames.map(
      (frame): GroqContentPart => ({
        type: "image_url",
        image_url: { url: `data:${frame.mimeType};base64,${frame.data}` },
      })
    ),
    { type: "text", text: userPrompt },
  ];

  try {
    const rawText = await callGroqChat({
      apiKey,
      model: activeModel,
      messages: [
        { role: "system", content: INSTANT_SYSTEM_PROMPT },
        { role: "user", content: contentParts },
      ],
      temperature: 0.7,
      jsonObject: true,
      maxTokens: 600,
    });

    const parsed = parseInstantPayload(rawText);

    const presetId =
      typeof parsed.presetId === "string" &&
      VALID_PRESET_IDS.includes(parsed.presetId)
        ? parsed.presetId
        : PRESETS[0].id;

    const quotes = Array.isArray(parsed.quotes)
      ? parsed.quotes
          .filter((item): item is string => typeof item === "string")
          .map(sanitizeQuote)
          .filter((item) => item.length > 0)
          .slice(0, 3)
      : [];

    const centerY =
      typeof parsed.centerY === "number" && Number.isFinite(parsed.centerY)
        ? Math.round(clamp(parsed.centerY, 16, 72))
        : 26;
    const leftY =
      typeof parsed.leftY === "number" && Number.isFinite(parsed.leftY)
        ? Math.round(clamp(parsed.leftY, 16, 72))
        : centerY;
    const rightY =
      typeof parsed.rightY === "number" && Number.isFinite(parsed.rightY)
        ? Math.round(clamp(parsed.rightY, 16, 72))
        : centerY;

    const textColor =
      parsed.textColor === "#1A1A1A" || parsed.textColor === "#FFFFFF"
        ? parsed.textColor
        : "#FFFFFF";
    const hasShadow =
      typeof parsed.hasShadow === "boolean" ? parsed.hasShadow : true;

    const placement: PlacementResult = {
      x: 50,
      y: centerY,
      align: "center",
      textColor,
      hasShadow,
      options: {
        center: { x: 50, y: centerY, align: "center" },
        left: { x: 43, y: leftY, align: "left" },
        right: { x: 57, y: rightY, align: "right" },
      },
    };

    return NextResponse.json({
      presetId,
      quotes,
      placement,
      model: activeModel,
    });
  } catch (err) {
    console.error(`[/api/ai/instant] Groq error (model=${activeModel}):`, err);
    const { message, status } = formatGroqErrorMessage(err);
    return NextResponse.json(
      {
        error: message,
        ...(process.env.NODE_ENV !== "production" && err instanceof Error
          ? { detail: err.message }
          : {}),
      },
      { status }
    );
  }
}
