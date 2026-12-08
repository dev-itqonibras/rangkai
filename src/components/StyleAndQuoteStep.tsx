"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Move,
  Paintbrush,
  Palette,
  PenLine,
  Scissors,
  SlidersHorizontal,
  Sparkles,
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
  type PlacementPresetKey,
  type PlacementResult,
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

export type EditorToolId = "preset" | "teks" | "gaya" | "posisi" | "potong";

interface ToolItem {
  id: EditorToolId;
  label: string;
  Icon: typeof Palette;
}

const TOOL_TITLES: Record<EditorToolId, string> = {
  preset: "Preset",
  teks: "Teks Quote",
  gaya: "Gaya Teks & Filter",
  posisi: "Posisi Teks",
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
  aiPlacement: PlacementResult | null;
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
  onSelectAiPosition: (key: PlacementPresetKey) => void;
  onCycleAspectRatio: () => void;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

function describeVerticalZone(y: number): string {
  if (y < 36) return "Atas";
  if (y <= 58) return "Tengah";
  return "Bawah";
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
  aiPlacement,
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
  onSelectAiPosition,
  onCycleAspectRatio,
}: StyleAndQuoteStepProps) {
  const [quoteMode, setQuoteMode] = useState<"ai" | "manual">("ai");
  const [renderedTool, setRenderedTool] = useState<EditorToolId | null>(activeTool);
  const [isTrimming, setIsTrimming] = useState(false);
  const [trimPreviewTime, setTrimPreviewTime] = useState<number | null>(null);
  const [trimRevision, setTrimRevision] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const toolStripRef = useRef<HTMLDivElement>(null);
  const positionSnapshotRef = useRef<{
    x: number;
    y: number;
    align: TextAlignOption;
    fontSize: number;
  } | null>(null);

  const totalDuration = Math.max(1, video.duration);
  const trimEnd = Math.min(totalDuration, video.trimStart + video.clipDuration);

  // Track horizontal overflow on the bottom icon menu so chevrons appear only when items are clipped
  useEffect(() => {
    const el = toolStripRef.current;
    if (!el) return;

    const updateScrollHints = () => {
      setCanScrollLeft(el.scrollLeft > 4);
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
    };

    updateScrollHints();
    el.addEventListener("scroll", updateScrollHints, { passive: true });
    const observer = new ResizeObserver(updateScrollHints);
    observer.observe(el);

    return () => {
      el.removeEventListener("scroll", updateScrollHints);
      observer.disconnect();
    };
  }, [editorMode]);

  const scrollToolStrip = (deltaX: number) => {
    toolStripRef.current?.scrollBy({ left: deltaX, behavior: "smooth" });
  };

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
  const showSamplePlaceholder =
    activeTool === "preset" || activeTool === "gaya" || activeTool === "posisi";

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
          { id: "gaya", label: "Gaya", Icon: Paintbrush },
          { id: "posisi", label: "Posisi", Icon: Move },
          { id: "potong", label: "Potong", Icon: Scissors },
        ];

  const openPositionTool = () => {
    if (activeTool !== "posisi") {
      positionSnapshotRef.current = {
        x: style.x,
        y: style.y,
        align: style.align,
        fontSize: style.fontSize,
      };
      onSelectTool("posisi");
    }
  };

  const handleCancelPosition = () => {
    if (positionSnapshotRef.current) {
      onUpdateStyle(positionSnapshotRef.current);
      positionSnapshotRef.current = null;
    }
    onSelectTool(null);
  };

  const handleSavePosition = () => {
    positionSnapshotRef.current = null;
    onSelectTool(null);
  };

  const handleToolClick = (id: EditorToolId) => {
    if (activeTool === id) {
      onSelectTool(null);
      return;
    }
    if (id === "posisi") {
      openPositionTool();
      return;
    }
    onSelectTool(id);
  };

  const handleApplyAutoDuration = (targetSec: number) => {
    const clampedLen = Math.min(targetSec, totalDuration, MAX_VIDEO_DURATION_SEC);
    const nextStart =
      video.trimStart + clampedLen <= totalDuration
        ? video.trimStart
        : Math.max(0, totalDuration - clampedLen);
    onChangeTrimRange(nextStart, clampedLen);
    setTrimRevision((prev) => prev + 1);
  };

  const activeOptionClass =
    "border-primary bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary";

  const renderFilterCard = (flt: (typeof FILTER_LIST)[number]) => {
    const isActive = style.filterId === flt.id;
    return (
      <button
        key={flt.id}
        type="button"
        onClick={() =>
          onUpdateStyle({
            filterId: flt.id as FilterId,
            presetId: "custom",
          })
        }
        className="group flex w-[68px] shrink-0 flex-col items-center gap-1 text-center focus-visible:outline-none"
      >
        <div
          className={cn(
            "relative h-[88px] w-[68px] overflow-hidden rounded-lg border transition-colors group-focus-visible:ring-2 group-focus-visible:ring-ring",
            isActive
              ? "border-primary ring-1 ring-primary"
              : "border-border bg-background"
          )}
        >
          {snapshotUrl ? (
            <img
              src={snapshotUrl}
              alt=""
              width={68}
              height={88}
              draggable={false}
              className="h-full w-full object-cover"
              style={{
                filter:
                  flt.cssFilter === "none" ? undefined : flt.cssFilter,
              }}
            />
          ) : (
            <div className="h-full w-full" style={{ background: flt.swatch }} />
          )}

          {flt.overlayColor && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: flt.overlayColor }}
            />
          )}

          {flt.vignette && flt.vignette > 0 ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 30%, rgba(0,0,0,${flt.vignette}) 100%)`,
              }}
            />
          ) : null}

          {isActive && (
            <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-primary bg-background/90 text-primary">
              <Check className="size-2.5 stroke-[3]" aria-hidden="true" />
            </span>
          )}
        </div>

        <span
          className={cn(
            "w-full truncate text-[11px] font-medium leading-tight",
            isActive ? "text-primary" : "text-muted-foreground"
          )}
        >
          {flt.name}
        </span>
      </button>
    );
  };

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
            <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-primary bg-background/90 text-primary">
              <Check className="size-2.5 stroke-[3]" aria-hidden="true" />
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

  return (
    <section
      aria-label="Editor video"
      className="flex h-full min-h-0 w-full flex-col"
    >
      {/* Video Preview Stage */}
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-2 pt-3">
        <VideoPreview
          video={video}
          quote={quote}
          placeholderQuote={
            showSamplePlaceholder ? "Ini contoh teks quote" : undefined
          }
          style={style}
          fillHeight
          interactiveDrag
          isTextSelected={activeTool === "posisi"}
          onSelectText={openPositionTool}
          onChangePosition={(x, y) => onUpdateStyle({ x, y })}
          onCycleAspectRatio={onCycleAspectRatio}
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
        {/* Base Layer: Bottom-Anchored Scrollable Icon Menu */}
        <div
          aria-hidden={isPanelOpen}
          className="flex h-full flex-col justify-end bg-background"
        >
          <nav
            aria-label="Menu edit video"
            className="flex shrink-0 items-center border-t border-border bg-background px-2 py-2"
          >
            <div className="relative flex min-w-0 flex-1 items-center">
              <div
                ref={toolStripRef}
                className="no-scrollbar flex w-full items-center gap-1 overflow-x-auto"
              >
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

              {canScrollLeft && (
                <button
                  type="button"
                  tabIndex={isPanelOpen ? -1 : 0}
                  aria-label="Geser menu ke kiri"
                  onClick={() => scrollToolStrip(-120)}
                  className="absolute inset-y-0 left-0 flex w-7 items-center justify-start bg-gradient-to-r from-background via-background/90 to-transparent text-muted-foreground hover:text-foreground"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
              )}

              {canScrollRight && (
                <button
                  type="button"
                  tabIndex={isPanelOpen ? -1 : 0}
                  aria-label="Geser menu ke kanan"
                  onClick={() => scrollToolStrip(120)}
                  className="absolute inset-y-0 right-0 flex w-7 items-center justify-end bg-gradient-to-l from-background via-background/90 to-transparent text-muted-foreground hover:text-foreground"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              )}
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

        {/* Slide-Up Detail Menu Overlay */}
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
              {/* Panel Header: Batal + Simpan for Posisi, Title + Close for others */}
              {panelTool === "posisi" ? (
                <div className="flex h-10 shrink-0 items-center justify-between border-b border-border px-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCancelPosition}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                    <span>Batal</span>
                  </Button>

                  <span className="text-xs font-semibold text-foreground">
                    {TOOL_TITLES.posisi}
                  </span>

                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSavePosition}
                    className="h-7 px-2.5 text-xs"
                  >
                    <Check className="size-3.5" aria-hidden="true" />
                    <span>Simpan</span>
                  </Button>
                </div>
              ) : (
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
              )}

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
                        variant={quoteMode === "ai" ? "outline" : "ghost"}
                        onClick={() => setQuoteMode("ai")}
                        className={cn(
                          "h-8 text-xs",
                          quoteMode === "ai" && activeOptionClass
                        )}
                      >
                        <Wand2 aria-hidden="true" />
                        <span>Bantuan AI</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={quoteMode === "manual" ? "outline" : "ghost"}
                        onClick={() => setQuoteMode("manual")}
                        className={cn(
                          "h-8 text-xs",
                          quoteMode === "manual" && activeOptionClass
                        )}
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

                {panelTool === "gaya" && (
                  <div className="space-y-3.5">
                    {/* Filter Snapshot Cards (Asli | Color Filters) */}
                    <div className="space-y-1.5">
                      <span className="text-xs text-muted-foreground">
                        Filter Video
                      </span>
                      <div className="no-scrollbar -mx-1 flex items-start gap-2 overflow-x-auto px-1 py-0.5">
                        {renderFilterCard(FILTER_OPTIONS.original)}
                        <Separator
                          orientation="vertical"
                          className="mt-1 h-[80px] shrink-0 bg-border"
                        />
                        {FILTER_LIST.filter((f) => f.id !== "original").map(
                          (flt) => renderFilterCard(flt)
                        )}
                      </div>
                    </div>

                    {/* Font */}
                    <div className="space-y-1.5">
                      <span className="text-xs text-muted-foreground">
                        Jenis Huruf
                      </span>
                      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                        {FONT_LIST.map((font) => {
                          const active = style.fontId === font.id;
                          return (
                            <Button
                              key={font.id}
                              type="button"
                              size="sm"
                              variant={active ? "outline" : "secondary"}
                              onClick={() =>
                                onUpdateStyle({
                                  fontId: font.id as FontId,
                                  presetId: "custom",
                                })
                              }
                              className={cn(
                                "shrink-0",
                                active && activeOptionClass
                              )}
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
                    </div>

                    {/* Text Color */}
                    <div className="space-y-1.5">
                      <span className="text-xs text-muted-foreground">
                        Warna Teks
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {TEXT_COLOR_SWATCHES.map((swatch) => {
                          const active =
                            style.textColor.toUpperCase() ===
                            swatch.value.toUpperCase();
                          return (
                            <button
                              key={swatch.value}
                              type="button"
                              onClick={() =>
                                onUpdateStyle({
                                  textColor: swatch.value,
                                  presetId: "custom",
                                })
                              }
                              className={cn(
                                "flex flex-col items-center justify-center gap-1 rounded-md border py-1.5 text-[11px] font-medium transition-colors",
                                active
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "border-border bg-background text-muted-foreground hover:bg-secondary/60"
                              )}
                            >
                              <span
                                aria-hidden="true"
                                className="h-4 w-4 rounded-full border border-white/30"
                                style={{ backgroundColor: swatch.value }}
                              />
                              <span className="truncate">{swatch.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Backdrop */}
                    <div className="space-y-1.5">
                      <span className="text-xs text-muted-foreground">
                        Latar Teks
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {BACKDROP_OPTIONS.map((opt) => {
                          const active = style.backdrop === opt.id;
                          return (
                            <Button
                              key={opt.id}
                              type="button"
                              size="sm"
                              variant={active ? "outline" : "secondary"}
                              onClick={() =>
                                onUpdateStyle({
                                  backdrop: opt.id as TextBackdropStyle,
                                  presetId: "custom",
                                })
                              }
                              className={cn(
                                "w-full",
                                active && activeOptionClass
                              )}
                            >
                              {opt.label}
                            </Button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {panelTool === "posisi" && (
                  <div className="space-y-3">
                    {/* Distinct AI Auto-Positioning Card */}
                    <div className="space-y-2 rounded-lg border border-primary/35 bg-accent/60 p-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <Sparkles
                          className="size-3.5 text-primary"
                          aria-hidden="true"
                        />
                        <span>Atur Posisi dengan AI</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { key: "left", label: "AI Kiri" },
                            { key: "center", label: "AI Tengah" },
                            { key: "right", label: "AI Kanan" },
                          ] as { key: PlacementPresetKey; label: string }[]
                        ).map(({ key, label }) => {
                          const opt = aiPlacement?.options[key];
                          const isMatch =
                            opt !== undefined &&
                            style.x === opt.x &&
                            style.y === opt.y &&
                            style.align === opt.align;
                          const zoneLabel = opt
                            ? describeVerticalZone(opt.y)
                            : "Atas";
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => onSelectAiPosition(key)}
                              className={cn(
                                "flex flex-col items-center justify-center rounded-md border px-2 py-1.5 text-center transition-colors",
                                isMatch
                                  ? "border-primary bg-primary/10 text-primary"
                                  : "border-border bg-background/90 text-foreground hover:bg-secondary"
                              )}
                            >
                              <span className="text-xs font-medium leading-tight">
                                {label}
                              </span>
                              <span
                                className={cn(
                                  "text-[10px] leading-tight",
                                  isMatch
                                    ? "text-primary/80"
                                    : "text-muted-foreground"
                                )}
                              >
                                Area {zoneLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Manual Text Alignment */}
                    <div className="space-y-1.5">
                      <span className="text-xs text-muted-foreground">
                        Perataan Teks
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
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
                        ).map(({ id, label, Icon }) => {
                          const active = style.align === id;
                          return (
                            <Button
                              key={id}
                              type="button"
                              size="sm"
                              variant={active ? "outline" : "secondary"}
                              onClick={() => onUpdateStyle({ align: id })}
                              className={cn("w-full", active && activeOptionClass)}
                            >
                              <Icon aria-hidden="true" />
                              <span>{label}</span>
                            </Button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Font Size Slider */}
                    <div className="space-y-1">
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
                  </div>
                )}

                {panelTool === "potong" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="tabular-nums text-muted-foreground">
                        {formatDuration(video.trimStart)} -{" "}
                        {formatDuration(trimEnd)}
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
                            variant={isActive ? "outline" : "secondary"}
                            disabled={disabled}
                            onClick={() => handleApplyAutoDuration(sec)}
                            className={cn(
                              "w-full tabular-nums",
                              isActive && activeOptionClass
                            )}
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
