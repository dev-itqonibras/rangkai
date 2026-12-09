export type TextAlignOption = "left" | "center" | "right";

export type AspectRatioId = "9:16" | "3:4" | "1:1";

export type VideoFitMode = "cover" | "blur-fill";

export function hasAspectMismatch(
  videoWidth: number,
  videoHeight: number,
  aspectRatio: AspectRatioId
): boolean {
  if (videoWidth <= 0 || videoHeight <= 0) return false;
  const spec = ASPECT_RATIOS[aspectRatio] ?? ASPECT_RATIOS["9:16"];
  const sourceRatio = videoWidth / videoHeight;
  const targetRatio = spec.width / spec.height;
  return Math.abs(sourceRatio / targetRatio - 1) > 0.08;
}

export interface AspectRatioSpec {
  id: AspectRatioId;
  label: string;
  width: number;
  height: number;
  cssAspect: string;
  frameWidth: number;
  frameHeight: number;
}

export const ASPECT_RATIO_ORDER: AspectRatioId[] = ["9:16", "3:4", "1:1"];

export const ASPECT_RATIOS: Record<AspectRatioId, AspectRatioSpec> = {
  "9:16": {
    id: "9:16",
    label: "9:16",
    width: 1080,
    height: 1920,
    cssAspect: "9 / 16",
    frameWidth: 432,
    frameHeight: 768,
  },
  "3:4": {
    id: "3:4",
    label: "3:4",
    width: 1080,
    height: 1440,
    cssAspect: "3 / 4",
    frameWidth: 450,
    frameHeight: 600,
  },
  "1:1": {
    id: "1:1",
    label: "1:1",
    width: 1080,
    height: 1080,
    cssAspect: "1 / 1",
    frameWidth: 512,
    frameHeight: 512,
  },
};

export type TextBackdropStyle = "none" | "shadow" | "soft-box" | "outline";

export type FontId =
  | "lora"
  | "plus-jakarta"
  | "cormorant"
  | "reenie-beanie"
  | "playfair";

export type FilterId =
  | "original"
  | "warm"
  | "vivid"
  | "clean"
  | "golden"
  | "morning"
  | "cinematic"
  | "dusk"
  | "retro"
  | "pastel"
  | "mono";

export interface FontOption {
  id: FontId;
  name: string;
  label: string;
  /** CSS custom property exposed by next/font/google on <html> */
  cssVar: string;
  /** Fallback font stack */
  fallbackStack: string;
  /** CSS font-family value for HTML preview */
  fontFamily: string;
  /** Font weight used on both preview and Canvas */
  weight: number;
  /** Relative scale multiplier so handwritten/thin fonts feel visually balanced */
  scaleFactor: number;
  lineHeight: number;
}

export interface FilterOption {
  id: FilterId;
  name: string;
  /** Standard CSS/Canvas 2D filter string */
  cssFilter: string;
  /** Optional subtle color wash overlay (CSS rgba) rendered on preview & Canvas */
  overlayColor?: string;
  /** Optional subtle vignette strength (0..0.45) */
  vignette?: number;
  /** Preview swatch gradient for UI cards */
  swatch: string;
}

export interface PresetConfig {
  id: string;
  name: string;
  description: string;
  filterId: FilterId;
  fontId: FontId;
  textColor: string;
  backdrop: TextBackdropStyle;
  accentSwatch: string;
}

export interface PlacementOption {
  /** Short Indonesian description of the detected negative space (e.g. "Langit atas", "Ruang kiri") */
  label: string;
  /** Horizontal center of text block in percentage (32..68) */
  x: number;
  /** Vertical center of text block in percentage (16..74) */
  y: number;
  align: TextAlignOption;
  textColor: string;
  hasShadow: boolean;
}

export type PlacementOptionIndex = 0 | 1 | 2;

export interface PlacementResult {
  /** 3 AI-detected positions: [0] = Opsi 1 (default, prefers centered), [1] = Opsi 2, [2] = Opsi 3 */
  options: [PlacementOption, PlacementOption, PlacementOption];
}

export interface TextStyleState {
  presetId: string;
  aspectRatio: AspectRatioId;
  videoFit: VideoFitMode;
  filterId: FilterId;
  fontId: FontId;
  textColor: string;
  backdrop: TextBackdropStyle;
  /** Base font size in 1080px-width canvas pixels (e.g. 42..86, default 58) */
  fontSize: number;
  /** Horizontal position in percentage (0..100) */
  x: number;
  /** Vertical position in percentage (0..100) */
  y: number;
  align: TextAlignOption;
}

export interface VideoSourceInfo {
  file: File;
  objectUrl: string;
  duration: number;
  width: number;
  height: number;
  /** Trim start in seconds (default 0) */
  trimStart: number;
  /** Effective clip duration in seconds (capped at MAX_VIDEO_DURATION_SEC) */
  clipDuration: number;
}

export interface RenderProgress {
  phase: "preparing" | "rendering" | "finalizing" | "done";
  percent: number;
  message: string;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  engine: "webcodecs" | "mediarecorder";
  sizeBytes: number;
}

export const MAX_VIDEO_DURATION_SEC = 90;
export const EXPORT_FPS = 30;
export const EXPORT_VIDEO_BITRATE = 5_000_000;
