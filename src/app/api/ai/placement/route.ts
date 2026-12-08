import { NextResponse } from "next/server";
import {
  callGroqChat,
  DEFAULT_GROQ_VISION_MODEL,
  isVisionModel,
  sanitizeModelId,
  type GroqContentPart,
} from "@/lib/ai-models";
import { checkRateLimit, getClientIp, validateFrames } from "@/lib/rate-limit";
import type { PlacementResult, TextAlignOption } from "@/lib/types";

export const runtime = "nodejs";

const PLACEMENT_SYSTEM_PROMPT = `Kamu adalah pengarah visual untuk video vertikal 9:16 (Instagram Reels / YouTube Shorts).
Analisis gambar frame video 9:16 yang diberikan dan tentukan titik terbaik untuk menaruh teks quote agar:
1. Tidak menutupi objek utama, wajah manusia, atau titik fokus penting.
2. Menghindari area 20% terbawah (y > 76) karena tertutup caption Instagram Reels.
3. Menghindari area 15% paling kanan (x > 52 untuk blok teks lebar) karena tertutup tombol like/komentar Reels, serta hindari area 12% teratas (y < 16).
4. Memilih warna teks paling kontras dan mudah dibaca di area tersebut: "#FFFFFF" jika latar cenderung gelap/sedang, atau "#1A1A1A" jika latar sangat terang/putih bersih.
5. Tentukan hasShadow = true jika latar di belakang teks bertekstur ramai atau kontrasnya sedang.

Kembalikan HANYA JSON terstruktur dengan format:
{
  "x": 46,
  "y": 26,
  "align": "center",
  "textColor": "#FFFFFF",
  "hasShadow": true
}
Keterangan: x antara 38 sampai 48, y antara 18 sampai 72, align salah satu dari "left" | "center" | "right", textColor "#FFFFFF" atau "#1A1A1A", hasShadow boolean.`;

const DEFAULT_PLACEMENT: PlacementResult = {
  x: 46,
  y: 26,
  align: "center",
  textColor: "#FFFFFF",
  hasShadow: true,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizePlacement(raw: Partial<PlacementResult>): PlacementResult {
  const align: TextAlignOption =
    raw.align === "left" || raw.align === "right" || raw.align === "center"
      ? raw.align
      : "center";

  const x =
    typeof raw.x === "number" && Number.isFinite(raw.x)
      ? Math.round(clamp(raw.x, 38, 48))
      : DEFAULT_PLACEMENT.x;

  const y =
    typeof raw.y === "number" && Number.isFinite(raw.y)
      ? Math.round(clamp(raw.y, 18, 72))
      : DEFAULT_PLACEMENT.y;

  const textColor =
    raw.textColor === "#1A1A1A" || raw.textColor === "#FFFFFF"
      ? raw.textColor
      : "#FFFFFF";

  const hasShadow =
    typeof raw.hasShadow === "boolean" ? raw.hasShadow : true;

  return { x, y, align, textColor, hasShadow };
}

function parsePlacementJson(rawText: string): Partial<PlacementResult> {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as Partial<PlacementResult>;
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!objMatch) return {};
    return JSON.parse(objMatch[0]) as Partial<PlacementResult>;
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        placement: DEFAULT_PLACEMENT,
        fallback: true,
        error: `Terlalu banyak permintaan. Coba lagi dalam ${rate.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      placement: DEFAULT_PLACEMENT,
      fallback: true,
    });
  }

  let body: { frames?: unknown; model?: unknown };
  try {
    body = (await request.json()) as { frames?: unknown; model?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const requestedModel = sanitizeModelId(body.model);
  const activeModel = isVisionModel(requestedModel)
    ? requestedModel
    : DEFAULT_GROQ_VISION_MODEL;

  const { frames, error: frameError } = validateFrames(body.frames);
  if (frameError || frames.length === 0) {
    return NextResponse.json(
      { error: frameError ?? "Minimal 1 gambar frame diperlukan." },
      { status: 400 }
    );
  }

  const contentParts: GroqContentPart[] = [
    ...frames.map(
      (frame): GroqContentPart => ({
        type: "image_url",
        image_url: { url: `data:${frame.mimeType};base64,${frame.data}` },
      })
    ),
    {
      type: "text",
      text: "Analisis komposisi frame 9:16 ini dan berikan koordinat JSON terbaik untuk teks quote di zona aman Reels.",
    },
  ];

  try {
    const rawText = await callGroqChat({
      apiKey,
      model: activeModel,
      messages: [
        { role: "system", content: PLACEMENT_SYSTEM_PROMPT },
        { role: "user", content: contentParts },
      ],
      temperature: 0.2,
      jsonObject: true,
      maxTokens: 200,
    });

    const parsed = parsePlacementJson(rawText);
    const placement = normalizePlacement(parsed);

    return NextResponse.json({ placement, fallback: false, model: activeModel });
  } catch (err) {
    console.error(`[/api/ai/placement] Groq error (model=${activeModel}):`, err);
    return NextResponse.json({
      placement: DEFAULT_PLACEMENT,
      fallback: true,
    });
  }
}
