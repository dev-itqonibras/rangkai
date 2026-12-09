interface RateEntry {
  timestamps: number[];
}

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REQUESTS_PER_WINDOW = 30;
const MAX_FRAME_BASE64_CHARS = 240_000; // ~180 KB decoded binary per frame
const MAX_FRAMES = 2;

const ipBuckets = new Map<string, RateEntry>();

export function getClientIp(request: Request): string {
  const vercelIp = request.headers.get("x-vercel-forwarded-for")?.split(",").pop()?.trim();
  if (vercelIp) return vercelIp;

  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) return rightmost;
  }

  return "local";
}

export function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = ipBuckets.get(ip) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => now - ts < WINDOW_MS);

  if (entry.timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    ipBuckets.set(ip, entry);
    return { allowed: false, retryAfterSec };
  }

  entry.timestamps.push(now);
  ipBuckets.set(ip, entry);

  // Prevent unbounded growth on long-lived servers
  if (ipBuckets.size > 1000) {
    for (const [key, value] of ipBuckets.entries()) {
      if (value.timestamps.every((ts) => now - ts >= WINDOW_MS)) {
        ipBuckets.delete(key);
      }
    }
  }

  return { allowed: true };
}

export interface ValidatedFrame {
  mimeType: "image/jpeg" | "image/webp" | "image/png";
  data: string;
}

export function validateFrames(rawFrames: unknown): {
  frames: ValidatedFrame[];
  error?: string;
} {
  if (rawFrames === undefined || rawFrames === null) {
    return { frames: [] };
  }
  if (!Array.isArray(rawFrames)) {
    return { frames: [], error: "Format gambar tidak valid." };
  }
  if (rawFrames.length > MAX_FRAMES) {
    return { frames: [], error: `Maksimal ${MAX_FRAMES} gambar frame per permintaan.` };
  }

  const validated: ValidatedFrame[] = [];
  for (const item of rawFrames) {
    if (typeof item !== "string" || item.length === 0) continue;

    let mimeType: ValidatedFrame["mimeType"] = "image/jpeg";
    let base64Data = item;

    const dataUrlMatch = item.match(/^data:(image\/(?:jpeg|webp|png));base64,(.+)$/);
    if (dataUrlMatch) {
      mimeType = dataUrlMatch[1] as ValidatedFrame["mimeType"];
      base64Data = dataUrlMatch[2];
    }

    if (base64Data.length > MAX_FRAME_BASE64_CHARS) {
      return {
        frames: [],
        error: "Ukuran gambar frame terlalu besar. Coba kompresi ulang.",
      };
    }

    validated.push({ mimeType, data: base64Data });
  }

  return { frames: validated };
}
