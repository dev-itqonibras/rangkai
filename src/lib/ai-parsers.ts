import type {
  PlacementOption,
  PlacementResult,
  TextAlignOption,
} from "./types";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function sanitizeQuote(raw: string): string {
  return raw
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/!{2,}/g, ".")
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const FALLBACK_PLACEMENT_OPTIONS: [
  PlacementOption,
  PlacementOption,
  PlacementOption,
] = [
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

export const DEFAULT_PLACEMENT: PlacementResult = {
  options: FALLBACK_PLACEMENT_OPTIONS,
};

export function normalizePlacementOption(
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

export function extractJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!objMatch) return {};
    try {
      const parsed = JSON.parse(objMatch[0]);
      return parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
}

export function normalizePlacementOptions(rawOptions: unknown): PlacementResult {
  const list = Array.isArray(rawOptions) ? rawOptions : [];
  return {
    options: [
      normalizePlacementOption(list[0], FALLBACK_PLACEMENT_OPTIONS[0], true),
      normalizePlacementOption(list[1], FALLBACK_PLACEMENT_OPTIONS[1], false),
      normalizePlacementOption(list[2], FALLBACK_PLACEMENT_OPTIONS[2], false),
    ],
  };
}
