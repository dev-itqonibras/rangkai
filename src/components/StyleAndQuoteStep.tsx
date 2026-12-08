"use client";

import { useEffect, useState } from "react";
import {
  ALargeSmall,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Contrast,
  Droplet,
  Loader2,
  Move,
  Palette,
  PenLine,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Square,
  Type,
  Wand2,
  X,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import type { AiModelOption } from "@/lib/ai-models";
import {
  BACKDROP_OPTIONS,
  DEFAULT_PRESET,
  FILTER_LIST,
  FILTER_OPTIONS,
  FONT_LIST,
  FONT_OPTIONS,
  PRESETS,
  TEXT_COLOR_SWATCHES,
} from "@/lib/presets";
import {
  MAX_VIDEO_DURATION_SEC,
  type FilterId,
  type FontId,
  type PresetConfig,
  type TextAlignOption,
  type TextBackdropStyle,
  type TextStyleState,
  type VideoSourceInfo,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { VideoPreview } from "./VideoPreview";
import { VideoTrimBar } from "./VideoTrimBar";

export type EditorMode = "simple" | "advanced";

export type EditorToolId =
  | "preset"
  | "teks"
  | "filter"
  | "huruf"
  | "warna"
  | "latar"
  | "posisi"
  | "potong";

interface ToolItem {
  id: EditorToolId;
  label: string;
  Icon: typeof Palette;
}

const TOOL_TITLES: Record<EditorToolId, string> = {
  preset: "Preset",
  teks: "Teks Quote",
  filter: "Filter Video",
  huruf: "Jenis Huruf",
  warna: "Warna Teks",
  latar: "Latar Teks",
  posisi: "Posisi & Ukuran",
  potong: "Potong Video",
};

const AUTO_TRIM_DURATIONS = [15, 30, 60, 90] as const;

interface StyleAndQuoteStepProps {
  video: VideoSourceInfo;
  quote: string;
  quoteContext: string;
  aiQuotes: string[];
  isGeneratingQuotes: boolean;
  quoteError: string | null;
  aiModels: AiModelOption[];
  defaultModel: string;
  selectedModel: string;
  isLoadingModels: boolean;
  style: TextStyleState;
  hasAiPlacement: boolean;
  editorMode: EditorMode;
  activeTool: EditorToolId | null;
  trimThumbnails: string[];
  snapshotUrl?: string;
  onSelectTool: (tool: EditorToolId | null) => void;
  onToggleEditorMode: () => void;
  onChangeTrimRange: (startSec: number, durationSec: number) => void;
  onSelectPreset: (preset: PresetConfig) => void;
  onChangeQuote: (quote: string) => void;
  onChangeQuoteContext: (ctx: string) => void;
  onSelectModel: (modelId: string) => void;
  onGenerateQuotes: () => void;
  onUpdateStyle: (partial: Partial<TextStyleState>) => void;
  onResetAutoPlacement: () => void;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function StyleAndQuoteStep({
  video,
  quote,
  quoteContext,
  aiQuotes,
  isGeneratingQuotes,
  quoteError,
  aiModels,
  defaultModel,
  selectedModel,
  isLoadingModels,
  style,
  hasAiPlacement,
  editorMode,
  activeTool,
  trimThumbnails,
  snapshotUrl,
  onSelectTool,
  onToggleEditorMode,
  onChangeTrimRange,
  onSelectPreset,
  onChangeQuote,
  onChangeQuoteContext,
  onSelectModel,
  onGenerateQuotes,
  onUpdateStyle,
  onResetAutoPlacement,
}: StyleAndQuoteStepProps) {
  const [quoteMode, setQuoteMode] = useState<"ai" | "manual">("ai");
  const [renderedTool, setRenderedTool] = useState<EditorToolId | null>(activeTool);
  const [isTrimming, setIsTrimming] = useState(false);
  const [trimPreviewTime, setTrimPreviewTime] = useState<number | null>(null);
  const [trimRevision, setTrimRevision] = useState(0);
  const totalDuration = Math.max(1, video.duration);
  const trimEnd = Math.min(totalDuration, video.trimStart + video.clipDuration);

  // Keep last opened tool content mounted during slide-down exit animation
  useEffect(() => {
    if (activeTool !== null) {
      setRenderedTool(activeTool);
      return;
    }
    const timer = window.setTimeout(() => {
      setRenderedTool(null);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [activeTool]);

  const panelTool = activeTool ?? renderedTool;
  const isPanelOpen = activeTool !== null;
  const trimStartPct = Math.min(100, Math.max(0, (video.trimStart / totalDuration) * 100));
  const trimWidthPct = Math.min(
    100 - trimStartPct,
    Math.max(4, ((trimEnd - video.trimStart) / totalDuration) * 100)
  );
  const showSamplePlaceholder =
    activeTool === "preset" ||
    activeTool === "huruf" ||
    activeTool === "warna" ||
    activeTool === "latar" ||
    activeTool === "posisi";

  const renderPresetCard = (preset: PresetConfig) => {
    const isActive = style.presetId === preset.id;
    const presetFilter = FILTER_OPTIONS[preset.filterId] ?? FILTER_OPTIONS.original;
    const presetFont = FONT_OPTIONS[preset.fontId];

    return (
      <button
        key={preset.id}
        type="button"
        onClick={() => onSelectPreset(preset)}
        className="group flex w-[84px] shrink-0 flex-col items-center gap-1.5 text-center focus-visible:outline-none"
      >
        <div
          className={cn(
            "relative h-[112px] w-[84px] overflow-hidden rounded-lg border transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring",
            isActive
              ? "border-primary ring-2 ring-primary/80"
              : "border-border bg-background"
          )}
        >
          {snapshotUrl ? (
            <img
              src={snapshotUrl}
              alt=""
              width={84}
              height={112}
              draggable={false}
              className="h-full w-full object-cover"
              style={{
                filter:
                  presetFilter.cssFilter === "none"
                    ? undefined
                    : presetFilter.cssFilter,
              }}
            />
          ) : (
            <div
              className="h-full w-full"
              style={{ background: preset.accentSwatch }}
            />
          )}

          {presetFilter.overlayColor && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: presetFilter.overlayColor }}
            />
          )}

          {presetFilter.vignette && presetFilter.vignette > 0 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 30%, rgba(0,0,0,${presetFilter.vignette}) 100%)`,
              }}
            />
          ) : null}

          {/* Sample "Aa" preview in preset's exact typography & backdrop */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-2">
            <span
              className="leading-none"
              style={{
                fontFamily: presetFont.fontFamily,
                fontWeight: presetFont.weight,
                fontSize: `${Math.round(24 * presetFont.scaleFactor)}px`,
                color: preset.textColor,
                WebkitTextStroke:
                  preset.backdrop === "outline"
                    ? "2px rgba(0, 0, 0, 0.92)"
                    : undefined,
                paintOrder:
                  preset.backdrop === "outline" ? "stroke fill" : undefined,
                textShadow:
                  preset.backdrop === "shadow"
                    ? "0 2px 6px rgba(0, 0, 0, 0.85)"
                    : "none",
                backgroundColor:
                  preset.backdrop === "soft-box"
                    ? "rgba(10, 10, 14, 0.55)"
                    : "transparent",
                padding: preset.backdrop === "soft-box" ? "4px 8px" : undefined,
                borderRadius:
                  preset.backdrop === "soft-box" ? "6px" : undefined,
              }}
            >
              Aa
            </span>
          </div>

          {isActive && (
            <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check className="size-3 stroke-[3]" aria-hidden="true" />
            </span>
          )}
        </div>

        <span
          className={cn(
            "w-full truncate text-[11px] font-medium leading-tight",
            isActive ? "text-primary" : "text-muted-foreground"
          )}
        >
          {preset.name}
        </span>
      </button>
    );
  };

  const tools: ToolItem[] =
    editorMode === "simple"
      ? [
          { id: "preset", label: "Preset", Icon: Palette },
          { id: "teks", label: "Teks", Icon: Type },
          { id: "potong", label: "Potong", Icon: Scissors },
        ]
      : [
          { id: "preset", label: "Preset", Icon: Palette },
          { id: "teks", label: "Teks", Icon: Type },
          { id: "potong", label: "Potong", Icon: Scissors },
          { id: "filter", label: "Filter", Icon: Contrast },
          { id: "huruf", label: "Huruf", Icon: ALargeSmall },
          { id: "warna", label: "Warna", Icon: Droplet },
          { id: "latar", label: "Latar", Icon: Square },
          { id: "posisi", label: "Posisi", Icon: Move },
        ];

  const handleApplyAutoDuration = (targetSec: number) => {
    const clampedLen = Math.min(targetSec, totalDuration, MAX_VIDEO_DURATION_SEC);
    const nextStart =
      video.trimStart + clampedLen <= totalDuration
        ? video.trimStart
        : Math.max(0, totalDuration - clampedLen);
    onChangeTrimRange(nextStart, clampedLen);
    setTrimRevision((prev) => prev + 1);
  };

  const handleToolClick = (id: EditorToolId) => {
    if (activeTool === id) {
      onSelectTool(null);
    } else {
      onSelectTool(id);
    }
  };

  return (
    <section
      aria-label="Editor video"
      className="flex h-full min-h-0 w-full flex-col"
    >
      {/* Video Preview Stage (auto-resizes smoothly when bottom panel opens/closes) */}
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-2 pt-3">
        <VideoPreview
          video={video}
          quote={quote}
          placeholderQuote={
            showSamplePlaceholder ? "Ini contoh teks quote" : undefined
          }
          style={style}
          fillHeight
          interactiveDrag={activeTool === "posisi"}
          onChangePosition={(x, y) => onUpdateStyle({ x, y })}
          isTrimming={isTrimming}
          trimPreviewTime={trimPreviewTime}
          trimRevision={trimRevision}
        />
      </div>

      {/* Bottom Dock: Expands by the exact 88px freed when header collapses so video preview size stays identical */}
      <div
        className={cn(
          "relative shrink-0 overflow-hidden border-t border-border bg-background transition-[height] duration-200 ease-out",
          isPanelOpen ? "h-[300px]" : "h-[212px]"
        )}
      >
        {/* Base Layer: CapCut-style Mini Timeline + Scrollable Bottom Icon Menu */}
        <div
          aria-hidden={isPanelOpen}
          className="flex h-full flex-col justify-between bg-background"
        >
          <div className="flex flex-1 flex-col justify-center gap-2 px-4 py-2">
            {/* Track 1: Video Filmstrip Track (tap -> Potong) */}
            <button
              type="button"
              tabIndex={isPanelOpen ? -1 : 0}
              aria-label="Atur potongan video"
              onClick={() => handleToolClick("potong")}
              className="group relative h-11 w-full overflow-hidden rounded-md border border-border bg-secondary text-left transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {trimThumbnails.length > 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex h-full w-full"
                >
                  {trimThumbnails.map((src, idx) => (
                    <img
                      key={idx}
                      src={src}
                      alt=""
                      width={72}
                      height={96}
                      draggable={false}
                      className="h-full min-w-0 flex-1 object-cover"
                    />
                  ))}
                </div>
              )}

              {/* Dimmed areas outside active trim range */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 bg-black/70"
                style={{ width: `${trimStartPct}%` }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 bg-black/70"
                style={{
                  width: `${Math.max(0, 100 - trimStartPct - trimWidthPct)}%`,
                }}
              />

              {/* Active trim window highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 rounded-sm border-2 border-primary/90"
                style={{
                  left: `${trimStartPct}%`,
                  width: `${trimWidthPct}%`,
                }}
              />

              <span className="pointer-events-none absolute bottom-1 right-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-foreground">
                {formatDuration(video.clipDuration)}
              </span>
            </button>

            {/* Track 2: Quote Text Track (tap -> Teks) */}
            <button
              type="button"
              tabIndex={isPanelOpen ? -1 : 0}
              aria-label={quote.trim() ? "Ubah teks quote" : "Tambah teks quote"}
              onClick={() => handleToolClick("teks")}
              className={cn(
                "flex h-9 w-full items-center gap-2 rounded-md px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                quote.trim()
                  ? "border border-primary/40 bg-accent text-foreground hover:border-primary/70"
                  : "justify-center border border-dashed border-border bg-card/60 text-muted-foreground hover:border-primary/50 hover:text-foreground"
              )}
            >
              {quote.trim() ? (
                <>
                  <Type className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span className="truncate">{quote}</span>
                </>
              ) : (
                <>
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Tambah teks quote</span>
                </>
              )}
            </button>
          </div>

          <nav
            aria-label="Menu edit video"
            className="flex shrink-0 items-center border-t border-border bg-background px-2 py-2"
          >
            <div className="no-scrollbar flex flex-1 items-center gap-1 overflow-x-auto">
              {tools.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  tabIndex={isPanelOpen ? -1 : 0}
                  onClick={() => handleToolClick(id)}
                  className="flex min-h-12 min-w-[60px] shrink-0 flex-col items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground active:bg-secondary"
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="ml-1.5 shrink-0 border-l border-border pl-1.5">
              <button
                type="button"
                tabIndex={isPanelOpen ? -1 : 0}
                aria-pressed={editorMode === "advanced"}
                onClick={onToggleEditorMode}
                className={cn(
                  "flex min-h-12 min-w-[64px] flex-col items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                  editorMode === "advanced"
                    ? "bg-accent text-primary"
                    : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                )}
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                <span>{editorMode === "simple" ? "Advanced" : "Simple"}</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Slide-Up Detail Menu Overlay (slides up from bottom to cover icon menu, slides down on close) */}
        <div
          aria-hidden={!isPanelOpen}
          className={cn(
            "absolute inset-0 z-10 flex flex-col bg-card transition-transform duration-200 ease-out will-change-transform",
            isPanelOpen
              ? "translate-y-0 pointer-events-auto"
              : "translate-y-full pointer-events-none"
          )}
        >
          {panelTool && (
            <>
              {/* Compact Panel Header */}
              <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-4">
                <span className="text-xs font-semibold text-foreground">
                  {TOOL_TITLES[panelTool]}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Tutup panel"
                  onClick={() => onSelectTool(null)}
                  className="-mr-2 h-7 w-7 text-muted-foreground hover:text-foreground"
                >
                  <X aria-hidden="true" />
                </Button>
              </div>

              {/* Active Panel Body */}
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
              {panelTool === "preset" && (
                <div className="no-scrollbar -mx-1 flex items-start gap-2.5 overflow-x-auto px-1 py-1">
                  {renderPresetCard(DEFAULT_PRESET)}
                  <Separator
                    orientation="vertical"
                    className="mt-1 h-[104px] shrink-0 bg-border"
                  />
                  {PRESETS.map((preset) => renderPresetCard(preset))}
                </div>
              )}

              {panelTool === "teks" && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5 rounded-md border border-border bg-background p-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={quoteMode === "ai" ? "default" : "ghost"}
                      onClick={() => setQuoteMode("ai")}
                      className="h-8 text-xs"
                    >
                      <Wand2 aria-hidden="true" />
                      <span>Bantuan AI</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={quoteMode === "manual" ? "default" : "ghost"}
                      onClick={() => setQuoteMode("manual")}
                      className="h-8 text-xs"
                    >
                      <PenLine aria-hidden="true" />
                      <span>Tulis Sendiri</span>
                    </Button>
                  </div>

                  {quoteMode === "ai" ? (
                    <div className="space-y-2.5">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={quoteContext}
                          onChange={(e) => onChangeQuoteContext(e.target.value)}
                          placeholder="Cerita singkat, misal: kopi pagi (opsional)"
                          maxLength={200}
                          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                        />
                        <Button
                          type="button"
                          size="default"
                          disabled={isGeneratingQuotes}
                          onClick={onGenerateQuotes}
                          className="shrink-0"
                        >
                          {isGeneratingQuotes ? (
                            <Loader2 className="animate-spin" aria-hidden="true" />
                          ) : (
                            <Wand2 aria-hidden="true" />
                          )}
                          <span>{isGeneratingQuotes ? "Proses" : "Buat"}</span>
                        </Button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="ai-model-select"
                          className="shrink-0 text-[11px] text-muted-foreground"
                        >
                          Model AI
                        </label>
                        <select
                          id="ai-model-select"
                          value={selectedModel}
                          disabled={isLoadingModels || isGeneratingQuotes}
                          onChange={(e) => onSelectModel(e.target.value)}
                          className="h-8 max-w-[210px] truncate rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                        >
                          {aiModels.map((model) => (
                            <option key={model.id} value={model.id}>
                              {model.name}
                              {model.id === defaultModel ? " (Default)" : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      {quoteError && (
                        <Alert variant="destructive" className="p-3">
                          <AlertDescription>{quoteError}</AlertDescription>
                        </Alert>
                      )}

                      {aiQuotes.length > 0 && (
                        <div className="space-y-1.5">
                          {aiQuotes.map((item, idx) => {
                            const selected = quote === item;
                            return (
                              <button
                                key={`${idx}-${item}`}
                                type="button"
                                onClick={() => onChangeQuote(item)}
                                className={cn(
                                  "flex w-full items-start justify-between gap-2.5 rounded-lg border p-2.5 text-left text-xs leading-relaxed transition-colors",
                                  selected
                                    ? "border-primary bg-accent text-foreground"
                                    : "border-border bg-background text-foreground/90 hover:bg-secondary/60"
                                )}
                              >
                                <span>{item}</span>
                                {selected && (
                                  <Check
                                    className="mt-0.5 size-4 shrink-0 text-primary"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <textarea
                        rows={3}
                        value={quote}
                        onChange={(e) => onChangeQuote(e.target.value)}
                        placeholder="Tulis kata-kata quote di sini..."
                        maxLength={160}
                        className="w-full rounded-md border border-input bg-background p-2.5 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      />
                      <div className="flex justify-end text-[11px] text-muted-foreground">
                        {quote.length}/160
                      </div>
                    </div>
                  )}
                </div>
              )}

              {panelTool === "filter" && (
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
                  {FILTER_LIST.map((flt) => {
                    const active = style.filterId === flt.id;
                    return (
                      <Button
                        key={flt.id}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "secondary"}
                        onClick={() =>
                          onUpdateStyle({
                            filterId: flt.id as FilterId,
                            presetId: "custom",
                          })
                        }
                        className="shrink-0"
                      >
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 rounded-full border border-white/30"
                          style={{ background: flt.swatch }}
                        />
                        <span>{flt.name}</span>
                      </Button>
                    );
                  })}
                </div>
              )}

              {panelTool === "huruf" && (
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
                  {FONT_LIST.map((font) => {
                    const active = style.fontId === font.id;
                    return (
                      <Button
                        key={font.id}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "secondary"}
                        onClick={() =>
                          onUpdateStyle({
                            fontId: font.id as FontId,
                            presetId: "custom",
                          })
                        }
                        className="shrink-0"
                      >
                        <span
                          style={{
                            fontFamily: font.fontFamily,
                            fontWeight: font.weight,
                          }}
                        >
                          {font.label}
                        </span>
                      </Button>
                    );
                  })}
                </div>
              )}

              {panelTool === "warna" && (
                <div className="grid grid-cols-4 gap-2">
                  {TEXT_COLOR_SWATCHES.map((swatch) => {
                    const active =
                      style.textColor.toUpperCase() ===
                      swatch.value.toUpperCase();
                    return (
                      <button
                        key={swatch.value}
                        type="button"
                        onClick={() => onUpdateStyle({ textColor: swatch.value })}
                        className={cn(
                          "flex flex-col items-center justify-center gap-1.5 rounded-lg border py-2 text-[11px] font-medium transition-colors",
                          active
                            ? "border-primary bg-accent text-foreground"
                            : "border-border bg-background text-muted-foreground hover:bg-secondary/60"
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className="h-5 w-5 rounded-full border border-white/30"
                          style={{ backgroundColor: swatch.value }}
                        />
                        <span className="truncate">{swatch.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {panelTool === "latar" && (
                <div className="grid grid-cols-2 gap-2">
                  {BACKDROP_OPTIONS.map((opt) => {
                    const active = style.backdrop === opt.id;
                    return (
                      <Button
                        key={opt.id}
                        type="button"
                        size="sm"
                        variant={active ? "default" : "secondary"}
                        onClick={() =>
                          onUpdateStyle({
                            backdrop: opt.id as TextBackdropStyle,
                            presetId: "custom",
                          })
                        }
                        className="w-full"
                      >
                        {opt.label}
                      </Button>
                    );
                  })}
                </div>
              )}

              {panelTool === "posisi" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      Geser teks langsung di atas video.
                    </p>
                    {hasAiPlacement && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={onResetAutoPlacement}
                        className="h-7 shrink-0 text-xs"
                      >
                        <RotateCcw aria-hidden="true" />
                        <span>Posisi AI</span>
                      </Button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Ukuran Huruf</span>
                      <span className="font-medium text-foreground">
                        {style.fontSize < 50
                          ? "Kecil"
                          : style.fontSize > 66
                            ? "Besar"
                            : "Sedang"}
                      </span>
                    </div>
                    <Slider
                      aria-label="Ukuran huruf"
                      min={40}
                      max={82}
                      step={2}
                      value={[style.fontSize]}
                      onValueChange={([val]) => {
                        if (typeof val === "number") {
                          onUpdateStyle({ fontSize: val });
                        }
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: "left", label: "Kiri", Icon: AlignLeft },
                        { id: "center", label: "Tengah", Icon: AlignCenter },
                        { id: "right", label: "Kanan", Icon: AlignRight },
                      ] as {
                        id: TextAlignOption;
                        label: string;
                        Icon: typeof AlignLeft;
                      }[]
                    ).map(({ id, label, Icon }) => (
                      <Button
                        key={id}
                        type="button"
                        size="sm"
                        variant={style.align === id ? "default" : "secondary"}
                        onClick={() => onUpdateStyle({ align: id })}
                        className="w-full"
                      >
                        <Icon aria-hidden="true" />
                        <span>{label}</span>
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {panelTool === "potong" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="tabular-nums text-muted-foreground">
                      {formatDuration(video.trimStart)} - {formatDuration(trimEnd)}
                    </span>
                    <Badge variant="secondary" className="tabular-nums">
                      Durasi {Math.round(video.clipDuration)}d
                    </Badge>
                  </div>

                  <VideoTrimBar
                    totalDuration={totalDuration}
                    trimStart={video.trimStart}
                    clipDuration={video.clipDuration}
                    thumbnails={trimThumbnails}
                    onChangeRange={onChangeTrimRange}
                    onTrimDragChange={(dragging, previewTime) => {
                      setIsTrimming(dragging);
                      setTrimPreviewTime(previewTime);
                    }}
                  />

                  <div className="grid grid-cols-4 gap-1.5">
                    {AUTO_TRIM_DURATIONS.map((sec) => {
                      const disabled = totalDuration < sec;
                      const isActive =
                        !disabled && Math.round(video.clipDuration) === sec;
                      return (
                        <Button
                          key={sec}
                          type="button"
                          size="sm"
                          variant={isActive ? "default" : "secondary"}
                          disabled={disabled}
                          onClick={() => handleApplyAutoDuration(sec)}
                          className="w-full tabular-nums"
                        >
                          {sec}d
                        </Button>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
