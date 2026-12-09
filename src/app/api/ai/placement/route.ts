import { NextResponse } from "next/server";
import {
  callGroqChat,
  resolveGroqVisionModel,
  sanitizeModelId,
  type GroqContentPart,
} from "@/lib/ai-models";
import { checkRateLimit, getClientIp, validateFrames } from "@/lib/rate-limit";
import type {
  PlacementOption,
  PlacementResult,
  TextAlignOption,
} from "@/lib/types";

export const runtime = "nodejs";

const PLACEMENT_SYSTEM_PROMPT = `Kamu adalah pengarah fotografi dan tata letak teks untuk video vertikal.
Analisis gambar frame video dengan teliti:
1. DETEKSI dulu posisi WAJAH manusia, orang, atau objek utama. DILARANG KERAS menaruh teks menutupi wajah atau objek utama.
2. CARI RUANG KOSONG (negative space) yang tenang dan bersih: seperti langit, dinding polos, bayangan, lantai, atau area blur.
3. Hindari area 20% terbawah (y > 74, area caption) dan 12% paling atas (y < 16).
4. Berikan TEPAT 3 opsi posisi yang BERBEDA lokasi:
   - Opsi 1 (index 0, UTAMA): Prioritaskan posisi TENGAH (x = 50, align = "center"), tapi BEBAS memilih ketinggian y (16..72, bisa atas seperti langit, tengah, atau bawah-aman) di mana ruang paling kosong berada.
   - Opsi 2 & Opsi 3 (index 1 & 2): BEBAS pilih 2 ruang kosong terbaik lainnya di gambar (boleh kiri align "left" x 36..44, kanan align "right" x 56..64, atau tengah di ketinggian berbeda).
5. Untuk setiap opsi, berikan:
   - "label": 2 sampai 3 kata bahasa Indonesia yang menjelaskan area kosongnya (contoh: "Langit atas", "Ruang kiri", "Dinding polos", "Sudut kanan", "Area bawah")
   - "x": angka 34 sampai 66
   - "y": angka 16 sampai 74
   - "align": "left" | "center" | "right" (selaras dengan posisi x)
   - "textColor": "#FFFFFF" jika latar gelap/sedang, atau "#1A1A1A" jika latar sangat terang/putih
   - "hasShadow": boolean

Kembalikan HANYA JSON object persis dengan format:
{
  "options": [
    { "label": "Langit atas", "x": 50, "y": 22, "align": "center", "textColor": "#FFFFFF", "hasShadow": true },
    { "label": "Ruang kiri", "x": 42, "y": 32, "align": "left", "textColor": "#FFFFFF", "hasShadow": true },
    { "label": "Sudut kanan", "x": 58, "y": 66, "align": "right", "textColor": "#FFFFFF", "hasShadow": true }
  ]
}`;

const DEFAULT_OPTIONS: [PlacementOption, PlacementOption, PlacementOption] = [
  {
    label: "Tengah atas",
    x: 50,
    y: 24,
    align: "center",
    textColor: "#FFFFFF",
    hasShadow: true,
  },
  {
    label: "Ruang kiri",
    x: 42,
    y: 34,
    align: "left",
    textColor: "#FFFFFF",
    hasShadow: true,
  },
  {
    label: "Tengah bawah",
    x: 50,
    y: 68,
    align: "center",
    textColor: "#FFFFFF",
    hasShadow: true,
  },
];

const DEFAULT_PLACEMENT: PlacementResult = {
  options: DEFAULT_OPTIONS,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeOption(
  raw: unknown,
  fallback: PlacementOption,
  preferCenter = false
): PlacementOption {
  if (!raw || typeof raw !== "object") return fallback;
  const obj = raw as Record<string, unknown>;

  const align: TextAlignOption = preferCenter
    ? "center"
    : obj.align === "left" || obj.align === "right" || obj.align === "center"
      ? obj.align
      : fallback.align;

  const rawX =
    typeof obj.x === "number" && Number.isFinite(obj.x) ? obj.x : fallback.x;
  const x = preferCenter
    ? 50
    : align === "left"
      ? Math.round(clamp(rawX, 36, 46))
      : align === "right"
        ? Math.round(clamp(rawX, 54, 64))
        : Math.round(clamp(rawX, 44, 56));

  const y =
    typeof obj.y === "number" && Number.isFinite(obj.y)
      ? Math.round(clamp(obj.y, 16, 74))
      : fallback.y;

  const textColor =
    obj.textColor === "#1A1A1A" || obj.textColor === "#FFFFFF"
      ? obj.textColor
      : fallback.textColor;

  const hasShadow =
    typeof obj.hasShadow === "boolean" ? obj.hasShadow : fallback.hasShadow;

  const rawLabel = typeof obj.label === "string" ? obj.label.trim() : "";
  const label = rawLabel.length > 0 ? rawLabel.slice(0, 22) : fallback.label;

  return { label, x, y, align, textColor, hasShadow };
}

function parsePlacementJson(rawText: string): PlacementResult {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: unknown = {};
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        parsed = JSON.parse(objMatch[0]);
      } catch {
        parsed = {};
      }
    }
  }

  const rawOptions =
    parsed &&
    typeof parsed === "object" &&
    Array.isArray((parsed as { options?: unknown }).options)
      ? ((parsed as { options: unknown[] }).options)
      : [];

  return {
    options: [
      normalizeOption(rawOptions[0], DEFAULT_OPTIONS[0], true),
      normalizeOption(rawOptions[1], DEFAULT_OPTIONS[1], false),
      normalizeOption(rawOptions[2], DEFAULT_OPTIONS[2], false),
    ],
  };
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
  const activeModel = await resolveGroqVisionModel(apiKey, requestedModel);
  if (!activeModel) {
    return NextResponse.json({
      placement: DEFAULT_PLACEMENT,
      fallback: true,
    });
  }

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
      text: "Deteksi posisi wajah/objek utama dan temukan 3 ruang kosong terbaik (Opsi 1 prioritas tengah, Opsi 2 & 3 bebas di ruang kosong lain seperti langit/dinding/kiri/kanan). Kembalikan HANYA JSON.",
      type: "text",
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
      temperature: 0.25,
      jsonObject: false,
      maxTokens: 450,
    });

    const placement = parsePlacementJson(rawText);
    return NextResponse.json({ placement, fallback: false, model: activeModel });
  } catch (err) {
    console.error(`[/api/ai/placement] Groq error (model=${activeModel}):`, err);
    return NextResponse.json({
      placement: DEFAULT_PLACEMENT,
      fallback: true,
    });
  }
}
