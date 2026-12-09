import { NextResponse } from "next/server";
import {
  callGroqChat,
  DEFAULT_GROQ_MODEL,
  formatGroqErrorMessage,
  resolveGroqVisionModel,
  sanitizeModelId,
  type GroqContentPart,
} from "@/lib/ai-models";
import {
  extractJsonObject,
  normalizePlacementOptions,
  sanitizeQuote,
} from "@/lib/ai-parsers";
import { PRESETS } from "@/lib/presets";
import { checkRateLimit, getClientIp, validateFrames } from "@/lib/rate-limit";

export const runtime = "nodejs";

const VALID_PRESET_IDS = PRESETS.map((p) => p.id);

const INSTANT_SYSTEM_PROMPT = `Kamu adalah pengarah kreatif dan penulis quote bahasa Indonesia untuk video Reels/Shorts.
Amati cuplikan frame video 9:16 dan cerita singkat pengguna (jika ada), lalu lakukan 3 hal sekaligus:

1. PILIH PRESET TERBAIK dari daftar ID ini sesuai suasana & cahaya video:
   - "warm-tenang": suasana hangat, sore/kopi/keluarga, tenang
   - "cerah-vivid": cerah, warna hidup & segar (outdoor, alam, jalan-jalan, makanan)
   - "minimalis-bersih": cerah natural, rapi, modern
   - "golden-hour": cahaya matahari emas sore/pagi, hangat estetik
   - "pagi-cerah": pagi hari, terang lembut, santai dengan tulisan tangan
   - "cinematic-gelap": gelap, malam, hujan, moody, kontras tinggi
   - "senja-nostalgia": senja, kenangan, nuansa film hangat
   - "retro-kodak": nuansa film analog retro hangat, klasik
   - "pastel-lembut": cerah pastel lembut, manis & ringan
   - "monokrom-bw": hitam putih dramatis, reflektif & puitis

2. BUAT 3 QUOTE BAHASA INDONESIA yang tenang, dewasa, hangat, dan modern:
   - DILARANG kaku/klise motivasi, tanda seru berlebihan (!!!), huruf kapital semua, hashtag, atau emoji.
   - Panjang WAJIB 6 sampai 15 kata per quote.

3. DETEKSI WAJAH/OBJEK UTAMA & TEMUKAN 3 RUANG KOSONG (negative space seperti langit, dinding polos, area tenang) untuk menaruh teks tanpa menutupi wajah/objek dan hindari 20% terbawah (area caption):
   - Opsi 1 (index 0, UTAMA): Prioritaskan TENGAH (x=50, align="center"), bebas pilih ketinggian y (16..72) di ruang paling kosong.
   - Opsi 2 & 3 (index 1 & 2): Bebas pilih 2 ruang kosong alternatif terbaik (kiri align "left" x 36..44, kanan align "right" x 56..64, atau ketinggian tengah lain).
   - Setiap opsi punya: "label" (2-3 kata area kosong, misal "Langit atas", "Ruang kiri"), "x" (34..66), "y" (16..74), "align", "textColor" ("#FFFFFF" atau "#1A1A1A"), "hasShadow" (boolean).

Kembalikan HANYA JSON object persis dengan format:
{
  "presetId": "warm-tenang",
  "quotes": ["quote 1", "quote 2", "quote 3"],
  "options": [
    { "label": "Langit atas", "x": 50, "y": 22, "align": "center", "textColor": "#FFFFFF", "hasShadow": true },
    { "label": "Ruang kiri", "x": 42, "y": 34, "align": "left", "textColor": "#FFFFFF", "hasShadow": true },
    { "label": "Area bawah", "x": 50, "y": 68, "align": "center", "textColor": "#FFFFFF", "hasShadow": true }
  ]
}`;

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

  const requestedModel = sanitizeModelId(body.model, DEFAULT_GROQ_MODEL);
  const visionModel = await resolveGroqVisionModel(apiKey, requestedModel);

  const contextText =
    typeof body.context === "string" ? body.context.trim().slice(0, 280) : "";

  const { frames, error: frameError } = validateFrames(body.frames);
  if (frameError || frames.length === 0) {
    return NextResponse.json(
      { error: frameError ?? "Minimal 1 gambar frame diperlukan." },
      { status: 400 }
    );
  }

  const visionPrompt = contextText
    ? `Cerita singkat pengguna: "${contextText}". Amati cuplikan video terlampir, lalu pilih preset terbaik, buatkan 3 quote bahasa Indonesia yang estetik, dan tentukan posisi teks terbaik dalam format JSON.`
    : "Amati suasana, cahaya, dan momen dari cuplikan video terlampir. Pilih preset terbaik, buatkan 3 quote bahasa Indonesia yang estetik, dan tentukan posisi teks terbaik dalam format JSON.";

  const textOnlyPrompt = contextText
    ? `Cerita singkat pengguna tentang videonya: "${contextText}". Pilih preset terbaik dari daftar yang sesuai suasana cerita tersebut, buatkan 3 quote bahasa Indonesia yang estetik, dan tentukan posisi teks aman (y antara 22 sampai 36) dalam format JSON.`
    : "Pengguna mengunggah video momen harian yang tenang. Pilih preset terbaik yang hangat dan estetik, buatkan 3 quote bahasa Indonesia reflektif dan dewasa, dan tentukan posisi teks aman (y antara 22 sampai 32) dalam format JSON.";

  const contentParts: GroqContentPart[] = [
    ...frames.map(
      (frame): GroqContentPart => ({
        type: "image_url",
        image_url: { url: `data:${frame.mimeType};base64,${frame.data}` },
      })
    ),
    { type: "text", text: visionPrompt },
  ];

  let activeModel = visionModel ?? requestedModel;

  try {
    let rawText = "";
    if (visionModel) {
      try {
        activeModel = visionModel;
        rawText = await callGroqChat({
          apiKey,
          model: visionModel,
          messages: [
            { role: "system", content: INSTANT_SYSTEM_PROMPT },
            { role: "user", content: contentParts },
          ],
          temperature: 0.7,
          jsonObject: false,
          maxTokens: 900,
        });
      } catch (visionErr) {
        console.warn(
          `[/api/ai/instant] Vision model (${visionModel}) gagal, fallback ke ${requestedModel}:`,
          visionErr
        );
        activeModel = requestedModel;
        rawText = await callGroqChat({
          apiKey,
          model: requestedModel,
          messages: [
            { role: "system", content: INSTANT_SYSTEM_PROMPT },
            { role: "user", content: textOnlyPrompt },
          ],
          temperature: 0.75,
          jsonObject: true,
          maxTokens: 1500,
        });
      }
    } else {
      activeModel = requestedModel;
      rawText = await callGroqChat({
        apiKey,
        model: requestedModel,
        messages: [
          { role: "system", content: INSTANT_SYSTEM_PROMPT },
          { role: "user", content: textOnlyPrompt },
        ],
        temperature: 0.75,
        jsonObject: true,
        maxTokens: 1500,
      });
    }

    const parsed = extractJsonObject(rawText);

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

    const placement = normalizePlacementOptions(parsed.options);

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
