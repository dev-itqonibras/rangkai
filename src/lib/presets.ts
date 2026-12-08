import type {
  FilterId,
  FilterOption,
  FontId,
  FontOption,
  PresetConfig,
  TextBackdropStyle,
} from "./types";

export const FONT_OPTIONS: Record<FontId, FontOption> = {
  lora: {
    id: "lora",
    name: "Lora",
    label: "Serif Elegan",
    cssVar: "--font-lora",
    fallbackStack: "Georgia, serif",
    fontFamily: "var(--font-lora), Georgia, serif",
    weight: 500,
    scaleFactor: 1.0,
    lineHeight: 1.38,
  },
  "plus-jakarta": {
    id: "plus-jakarta",
    name: "Plus Jakarta Sans",
    label: "Modern Bersih",
    cssVar: "--font-plus-jakarta",
    fallbackStack: "system-ui, sans-serif",
    fontFamily: "var(--font-plus-jakarta), system-ui, sans-serif",
    weight: 600,
    scaleFactor: 0.94,
    lineHeight: 1.36,
  },
  cormorant: {
    id: "cormorant",
    name: "Cormorant Garamond",
    label: "Serif Tipis",
    cssVar: "--font-cormorant",
    fallbackStack: "Georgia, serif",
    fontFamily: "var(--font-cormorant), Georgia, serif",
    weight: 600,
    scaleFactor: 1.18,
    lineHeight: 1.24,
  },
  caveat: {
    id: "caveat",
    name: "Caveat",
    label: "Tulisan Tangan",
    cssVar: "--font-caveat",
    fallbackStack: "cursive",
    fontFamily: "var(--font-caveat), cursive",
    weight: 600,
    scaleFactor: 1.28,
    lineHeight: 1.22,
  },
  playfair: {
    id: "playfair",
    name: "Playfair Display",
    label: "Klasik Hangat",
    cssVar: "--font-playfair",
    fallbackStack: "Georgia, serif",
    fontFamily: "var(--font-playfair), Georgia, serif",
    weight: 500,
    scaleFactor: 1.02,
    lineHeight: 1.34,
  },
};

export const FONT_LIST: FontOption[] = Object.values(FONT_OPTIONS);

export const FILTER_OPTIONS: Record<FilterId, FilterOption> = {
  warm: {
    id: "warm",
    name: "Hangat",
    cssFilter: "brightness(1.03) contrast(0.96) saturate(1.12) sepia(0.18)",
    overlayColor: "rgba(255, 204, 153, 0.08)",
    vignette: 0.14,
    swatch: "linear-gradient(135deg, #D99B66 0%, #8C5A3C 100%)",
  },
  clean: {
    id: "clean",
    name: "Natural Cerah",
    cssFilter: "brightness(1.06) contrast(1.02) saturate(1.04)",
    overlayColor: "rgba(255, 255, 255, 0.03)",
    vignette: 0.06,
    swatch: "linear-gradient(135deg, #E2E8F0 0%, #94A3B8 100%)",
  },
  cinematic: {
    id: "cinematic",
    name: "Cinematic Gelap",
    cssFilter: "brightness(0.84) contrast(1.16) saturate(0.88)",
    overlayColor: "rgba(12, 20, 32, 0.16)",
    vignette: 0.34,
    swatch: "linear-gradient(135deg, #334155 0%, #0F172A 100%)",
  },
  morning: {
    id: "morning",
    name: "Pagi Lembut",
    cssFilter: "brightness(1.1) contrast(0.94) saturate(1.08) sepia(0.06)",
    overlayColor: "rgba(255, 248, 225, 0.1)",
    vignette: 0.08,
    swatch: "linear-gradient(135deg, #FDE68A 0%, #FCA5A5 100%)",
  },
  dusk: {
    id: "dusk",
    name: "Senja Film",
    cssFilter: "brightness(0.94) contrast(1.06) saturate(1.18) sepia(0.24) hue-rotate(-6deg)",
    overlayColor: "rgba(180, 96, 62, 0.12)",
    vignette: 0.24,
    swatch: "linear-gradient(135deg, #C26D53 0%, #4A2C2A 100%)",
  },
  original: {
    id: "original",
    name: "Asli",
    cssFilter: "none",
    vignette: 0,
    swatch: "linear-gradient(135deg, #52525B 0%, #27272A 100%)",
  },
};

export const FILTER_LIST: FilterOption[] = Object.values(FILTER_OPTIONS);

export const DEFAULT_PRESET: PresetConfig = {
  id: "default",
  name: "Default",
  description: "Asli tanpa filter, huruf bersih",
  filterId: "original",
  fontId: "plus-jakarta",
  textColor: "#FFFFFF",
  backdrop: "outline",
  accentSwatch: "linear-gradient(135deg, #27272A 0%, #141417 100%)",
};

export const PRESETS: PresetConfig[] = [
  {
    id: "warm-tenang",
    name: "Warm & Tenang",
    description: "Filter hangat, serif elegan",
    filterId: "warm",
    fontId: "lora",
    textColor: "#FFF8EC",
    backdrop: "shadow",
    accentSwatch: "linear-gradient(135deg, #D99B66 0%, #7C4D32 100%)",
  },
  {
    id: "minimalis-bersih",
    name: "Minimalis Bersih",
    description: "Natural cerah, huruf modern",
    filterId: "clean",
    fontId: "plus-jakarta",
    textColor: "#FFFFFF",
    backdrop: "shadow",
    accentSwatch: "linear-gradient(135deg, #CBD5E1 0%, #64748B 100%)",
  },
  {
    id: "cinematic-gelap",
    name: "Cinematic Gelap",
    description: "Moody kontras, serif tipis",
    filterId: "cinematic",
    fontId: "cormorant",
    textColor: "#F5F2EB",
    backdrop: "shadow",
    accentSwatch: "linear-gradient(135deg, #334155 0%, #090D16 100%)",
  },
  {
    id: "pagi-cerah",
    name: "Pagi Cerah",
    description: "Soft terang, tulisan tangan",
    filterId: "morning",
    fontId: "caveat",
    textColor: "#FFFDF9",
    backdrop: "shadow",
    accentSwatch: "linear-gradient(135deg, #FDE68A 0%, #F59E0B 100%)",
  },
  {
    id: "senja-nostalgia",
    name: "Senja Nostalgia",
    description: "Nuansa film hangat, klasik",
    filterId: "dusk",
    fontId: "playfair",
    textColor: "#FFF4E0",
    backdrop: "soft-box",
    accentSwatch: "linear-gradient(135deg, #C26D53 0%, #4A2C2A 100%)",
  },
];

export const ALL_PRESETS: PresetConfig[] = [DEFAULT_PRESET, ...PRESETS];

export const TEXT_COLOR_SWATCHES = [
  { label: "Putih", value: "#FFFFFF" },
  { label: "Krem Hangat", value: "#FFF4E0" },
  { label: "Kuning Lembut", value: "#FEF08A" },
  { label: "Hitam Arang", value: "#1A1A1A" },
];

export const BACKDROP_OPTIONS: { id: TextBackdropStyle; label: string }[] = [
  { id: "none", label: "Tanpa Latar" },
  { id: "outline", label: "Garis Tepi" },
  { id: "shadow", label: "Bayangan" },
  { id: "soft-box", label: "Kotak Lembut" },
];

export function getPresetById(id: string): PresetConfig {
  return ALL_PRESETS.find((preset) => preset.id === id) ?? DEFAULT_PRESET;
}
