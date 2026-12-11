import { NextResponse } from "next/server";
import {
  callGroqChat,
  DEFAULT_GROQ_MODEL,
  formatGroqErrorMessage,
  GroqApiError,
  isVisionModel,
  resolveGroqVisionModel,
  sanitizeModelId,
  type GroqContentPart,
} from "@/lib/ai-models";
import { sanitizeQuote } from "@/lib/ai-parsers";
import { checkRateLimit, getClientIp, validateFrames } from "@/lib/rate-limit";

export const runtime = "nodejs";

const QUOTE_SYSTEM_PROMPT = `Kamu adalah penulis kata-kata estetik berbahasa Indonesia untuk video Reels dan Shorts.
Tugasmu adalah membuat 3 pilihan quote singkat bahasa Indonesia yang tenang, dewasa, hangat, dan modern.

Aturan ketat:
1. DILARANG menggunakan gaya bahasa kaku, menggurui, atau klise motivasi murahan.
2. DILARANG menggunakan tanda seru berlebihan (!!!), huruf kapital semua, hashtag, atau emoji apa pun.
3. Panjang setiap quote WAJIB antara 6 sampai 15 kata agar nyaman dan elegan dibaca di layar HP.
4. Gunakan ejaan bahasa Indonesia yang natural, mengalir, dan terasa tulus untuk orang dewasa/orang tua.
5. Jika diberikan gambar dari video, sesuaikan suasana dan makna quote dengan isi visual video tersebut.
6. Kembalikan HANYA JSON object dengan format persis: {"quotes": ["quote 1", "quote 2", "quote 3"]}.`;

function parseQuotesPayload(rawText: string): string[] {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    const arrMatch = cleaned.match(/\[[\s\S]*\]/);
    if (objMatch) {
      parsed = JSON.parse(objMatch[0]);
    } else if (arrMatch) {
      parsed = JSON.parse(arrMatch[0]);
    } else {
      throw new Error("Respons AI tidak mengandung JSON yang valid.");
    }
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { quotes?: unknown }).quotes)
      ? (parsed as { quotes: unknown[] }).quotes
      : null;

  if (!list) {
    throw new Error("Respons AI tidak berupa daftar quote.");
  }

  return list
    .filter((item): item is string => typeof item === "string")
    .map(sanitizeQuote)
    .filter((item) => item.length > 0)
    .slice(0, 3);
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

  let body: {
    context?: unknown;
    frames?: unknown;
    model?: unknown;
    excludeQuotes?: unknown;
  };
  try {
    body = (await request.json()) as {
      context?: unknown;
      frames?: unknown;
      model?: unknown;
      excludeQuotes?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const requestedModel = sanitizeModelId(body.model);
  const contextText =
    typeof body.context === "string" ? body.context.trim().slice(0, 280) : "";

  const excludeQuotes = Array.isArray(body.excludeQuotes)
    ? body.excludeQuotes
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().slice(0, 180))
        .filter((item) => item.length > 0)
        .slice(-12)
    : [];

  const { frames, error: frameError } = validateFrames(body.frames);
  if (frameError) {
    return NextResponse.json({ error: frameError }, { status: 400 });
  }

  if (!contextText && frames.length === 0) {
    return NextResponse.json(
      { error: "Pilih video terlebih dahulu atau tulis cerita singkatnya." },
      { status: 400 }
    );
  }

  // If user left text empty, prefer an active Vision model to read the video frame(s)
  let activeModel = requestedModel;
  if (!contextText && !isVisionModel(activeModel)) {
    const discoveredVision = await resolveGroqVisionModel(apiKey);
    if (discoveredVision) {
      activeModel = discoveredVision;
    }
  }

  const buildMessages = (targetModel: string) => {
    const canAttachImages = isVisionModel(targetModel) && frames.length > 0;
    const excludeInstruction =
      excludeQuotes.length > 0
        ? ` PENTING: Jangan mengulang, meniru, atau memparafrasekan quote berikut yang sudah pernah dibuat sebelumnya: ${excludeQuotes
            .map((q) => `"${q}"`)
            .join(", ")}. Buat 3 ide, diksi, dan sudut pandang yang benar-benar baru.`
        : "";
    const userPrompt = contextText
      ? `Cerita singkat dari pengguna: "${contextText}".${
          canAttachImages
            ? " Perhatikan juga suasana dari cuplikan video terlampir."
            : ""
        } Buatkan 3 pilihan quote bahasa Indonesia yang estetik dan berbeda nuansanya (reflektif, syukur/hangat, dan tenang/puitis).${excludeInstruction} Kembalikan dalam JSON {"quotes": ["...", "...", "..."]}.`
      : canAttachImages
        ? `Amati suasana, cahaya, dan momen dari cuplikan video terlampir. Buatkan 3 pilihan quote bahasa Indonesia yang estetik, tenang, dewasa, dan sangat cocok dengan momen di video ini.${excludeInstruction} Kembalikan dalam JSON {"quotes": ["...", "...", "..."]}.`
        : `Buatkan 3 pilihan quote bahasa Indonesia yang estetik, tenang, dewasa, dan hangat untuk video momen harian di Reels.${excludeInstruction} Kembalikan dalam JSON {"quotes": ["...", "...", "..."]}.`;

    const userContent: string | GroqContentPart[] = canAttachImages
      ? [
          ...frames.map(
            (frame): GroqContentPart => ({
              type: "image_url",
              image_url: { url: `data:${frame.mimeType};base64,${frame.data}` },
            })
          ),
          { type: "text", text: userPrompt },
        ]
      : userPrompt;

    return [
      { role: "system" as const, content: QUOTE_SYSTEM_PROMPT },
      { role: "user" as const, content: userContent },
    ];
  };

  const temperature = excludeQuotes.length > 0 ? 0.92 : 0.85;

  try {
    let rawText = "";
    try {
      rawText = await callGroqChat({
        apiKey,
        model: activeModel,
        messages: buildMessages(activeModel),
        temperature,
        jsonObject: true,
        maxTokens: 1500,
      });
    } catch (firstErr) {
      const canFallback =
        firstErr instanceof GroqApiError &&
        (firstErr.status === 404 || firstErr.status === 400) &&
        activeModel !== DEFAULT_GROQ_MODEL;

      if (canFallback) {
        activeModel = DEFAULT_GROQ_MODEL;
        rawText = await callGroqChat({
          apiKey,
          model: activeModel,
          messages: buildMessages(activeModel),
          temperature,
          jsonObject: true,
          maxTokens: 1500,
        });
      } else {
        throw firstErr;
      }
    }

    const parsedQuotes = parseQuotesPayload(rawText);
    const excludeSet = new Set(excludeQuotes.map((q) => q.toLowerCase()));
    const freshQuotes = parsedQuotes.filter(
      (q) => !excludeSet.has(q.toLowerCase())
    );
    const quotes = freshQuotes.length > 0 ? freshQuotes : parsedQuotes;
    if (quotes.length === 0) {
      throw new Error("AI tidak menghasilkan quote.");
    }

    return NextResponse.json({ quotes, model: activeModel });
  } catch (err) {
    console.error(`[/api/ai/quote] Groq error (model=${activeModel}):`, err);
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
