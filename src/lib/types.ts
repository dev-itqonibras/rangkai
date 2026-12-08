export type TextAlignOption = "left" | "center" | "right";

export type TextBackdropStyle = "none" | "shadow" | "soft-box" | "outline";

export type FontId =
  | "lora"
  | "plus-jakarta"
  | "cormorant"
  | "caveat"
  | "playfair";

export type FilterId =
  | "warm"
  | "clean"
  | "cinematic"
  | "morning"
  | "dusk"
  | "original";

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
  /** Horizontal center of text block in percentage (0..100) */
  x: number;
  /** Vertical center of text block in percentage (0..100) */
  y: number;
  align: TextAlignOption;
}

export type PlacementPresetKey = "left" | "center" | "right";

export interface PlacementResult {
  /** Default active anchor (center-prioritized) */
  x: number;
  y: number;
  align: TextAlignOption;
  textColor: string;
  hasShadow: boolean;
  options: Record<PlacementPresetKey, PlacementOption>;
}

export interface TextStyleState {
  presetId: string;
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
export const EXPORT_WIDTH = 1080;
export const EXPORT_HEIGHT = 1920;
export const EXPORT_FPS = 30;
export const EXPORT_VIDEO_BITRATE = 5_000_000;
