import { NextResponse } from "next/server";
import {
  callGroqChat,
  DEFAULT_GROQ_VISION_MODEL,
  isVisionModel,
  sanitizeModelId,
  type GroqContentPart,
} from "@/lib/ai-models";
import { checkRateLimit, getClientIp, validateFrames } from "@/lib/rate-limit";
import type { PlacementResult } from "@/lib/types";

export const runtime = "nodejs";

const PLACEMENT_SYSTEM_PROMPT = `Kamu adalah pengarah visual untuk video vertikal 9:16 (Instagram Reels / YouTube Shorts).
Analisis gambar frame video 9:16 yang diberikan dan tentukan ketinggian vertikal terbaik (y dalam persen 16 sampai 72) untuk menaruh teks quote agar:
1. Tidak menutupi objek utama, wajah manusia, atau titik fokus penting.
2. Menghindari area 20% terbawah (y > 72) karena area caption video, dan hindari 12% paling atas (y < 16).
3. TIDAK PERLU menghindari area tombol like/komentar di sisi kanan.
4. Prioritas utama adalah posisi TENGAH (centerY), namun berikan juga ketinggian terbaik untuk opsi rata kiri (leftY) dan rata kanan (rightY).
5. Pilih warna teks paling kontras: "#FFFFFF" jika latar gelap/sedang, atau "#1A1A1A" jika latar sangat terang/putih bersih.
6. Tentukan hasShadow = true jika latar di belakang teks bertekstur ramai atau kontrasnya sedang.

Kembalikan HANYA JSON terstruktur dengan format:
{
  "centerY": 26,
  "leftY": 28,
  "rightY": 28,
  "textColor": "#FFFFFF",
  "hasShadow": true
}
Keterangan: centerY, leftY, rightY berupa angka 16 sampai 72, textColor "#FFFFFF" atau "#1A1A1A", hasShadow boolean.`;

const DEFAULT_PLACEMENT: PlacementResult = {
  x: 50,
  y: 26,
  align: "center",
  textColor: "#FFFFFF",
  hasShadow: true,
  options: {
    center: { x: 50, y: 26, align: "center" },
    left: { x: 43, y: 28, align: "left" },
    right: { x: 57, y: 28, align: "right" },
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface RawPlacementPayload {
  centerY?: number;
  leftY?: number;
  rightY?: number;
  y?: number;
  textColor?: string;
  hasShadow?: boolean;
}

function normalizePlacement(raw: RawPlacementPayload): PlacementResult {
  const baseY =
    typeof raw.centerY === "number" && Number.isFinite(raw.centerY)
      ? Math.round(clamp(raw.centerY, 16, 72))
      : typeof raw.y === "number" && Number.isFinite(raw.y)
        ? Math.round(clamp(raw.y, 16, 72))
        : DEFAULT_PLACEMENT.y;

  const leftY =
    typeof raw.leftY === "number" && Number.isFinite(raw.leftY)
      ? Math.round(clamp(raw.leftY, 16, 72))
      : baseY;

  const rightY =
    typeof raw.rightY === "number" && Number.isFinite(raw.rightY)
      ? Math.round(clamp(raw.rightY, 16, 72))
      : baseY;

  const textColor =
    raw.textColor === "#1A1A1A" || raw.textColor === "#FFFFFF"
      ? raw.textColor
      : "#FFFFFF";

  const hasShadow =
    typeof raw.hasShadow === "boolean" ? raw.hasShadow : true;

  return {
    x: 50,
    y: baseY,
    align: "center",
    textColor,
    hasShadow,
    options: {
      center: { x: 50, y: baseY, align: "center" },
      left: { x: 43, y: leftY, align: "left" },
      right: { x: 57, y: rightY, align: "right" },
    },
  };
}

function parsePlacementJson(rawText: string): RawPlacementPayload {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as RawPlacementPayload;
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!objMatch) return {};
    return JSON.parse(objMatch[0]) as RawPlacementPayload;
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
      text: "Analisis komposisi frame 9:16 ini dan berikan ketinggian y terbaik (hindari 20% bawah area caption & wajah/objek utama) untuk posisi tengah (prioritas), kiri, dan kanan dalam format JSON.",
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
      maxTokens: 220,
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
