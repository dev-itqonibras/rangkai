import { NextResponse } from "next/server";
import {
  callGroqChat,
  resolveGroqVisionModel,
  sanitizeModelId,
  type GroqContentPart,
} from "@/lib/ai-models";
import {
  DEFAULT_PLACEMENT,
  extractJsonObject,
  normalizePlacementOptions,
} from "@/lib/ai-parsers";
import { checkRateLimit, getClientIp, validateFrames } from "@/lib/rate-limit";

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

    const parsed = extractJsonObject(rawText);
    const placement = normalizePlacementOptions(parsed.options);
    return NextResponse.json({ placement, fallback: false, model: activeModel });
  } catch (err) {
    console.error(`[/api/ai/placement] Groq error (model=${activeModel}):`, err);
    return NextResponse.json({
      placement: DEFAULT_PLACEMENT,
      fallback: true,
    });
  }
}
