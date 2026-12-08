"use client";

import { useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Move,
  PenLine,
  RotateCcw,
  Sparkles,
  Wand2,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Slider } from "@/components/ui/slider";
import type { AiModelOption } from "@/lib/ai-models";
import {
  BACKDROP_OPTIONS,
  FILTER_LIST,
  FONT_LIST,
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
import { VideoPreview } from "./VideoPreview";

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
  isAdjustOpen: boolean;
  onOpenAdjust: () => void;
  onCloseAdjust: () => void;
  onChangeTrimStart: (startSec: number) => void;
  onSelectPreset: (preset: PresetConfig) => void;
  onChangeQuote: (quote: string) => void;
  onChangeQuoteContext: (ctx: string) => void;
  onSelectModel: (modelId: string) => void;
  onGenerateQuotes: () => void;
  onUpdateStyle: (partial: Partial<TextStyleState>) => void;
  onResetAutoPlacement: () => void;
  onBack: () => void;
  onNext: () => void;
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
  isAdjustOpen,
  onOpenAdjust,
  onCloseAdjust,
  onChangeTrimStart,
  onSelectPreset,
  onChangeQuote,
  onChangeQuoteContext,
  onSelectModel,
  onGenerateQuotes,
  onUpdateStyle,
  onResetAutoPlacement,
  onBack,
  onNext,
}: StyleAndQuoteStepProps) {
  const [quoteMode, setQuoteMode] = useState<"ai" | "manual">("ai");
  const isLongVideo = video.duration > MAX_VIDEO_DURATION_SEC;
  const maxTrimStart = isLongVideo
    ? Math.max(0, Math.floor(video.duration - MAX_VIDEO_DURATION_SEC))
    : 0;

  return (
    <section className="flex flex-col gap-5 pb-6">
      {/* Compact Video Preview with "Sesuaikan" trigger or Drag mode */}
      <VideoPreview
        video={video}
        quote={quote}
        style={style}
        compact
        interactiveDrag={isAdjustOpen}
        onChangePosition={(x, y) => onUpdateStyle({ x, y })}
        onOpenAdjust={onOpenAdjust}
      />

      {isLongVideo && !isAdjustOpen && (
        <Alert variant="warning" className="space-y-3">
          <div>
            <AlertTitle>
              Durasi video {formatDuration(video.duration)} (maksimal 90 detik)
            </AlertTitle>
            <AlertDescription>
              Geser pengatur di bawah untuk memilih titik mulai potongan 90
              detik.
            </AlertDescription>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-medium text-foreground">
              <span>Mulai: {formatDuration(video.trimStart)}</span>
              <span>
                Selesai: {formatDuration(video.trimStart + video.clipDuration)}
              </span>
            </div>
            <Slider
              aria-label="Titik mulai potongan video"
              min={0}
              max={maxTrimStart}
              step={1}
              value={[Math.round(video.trimStart)]}
              onValueChange={([val]) => {
                if (typeof val === "number") onChangeTrimStart(val);
              }}
            />
          </div>
        </Alert>
      )}

      {isAdjustOpen ? (
        /* === Secondary Manual Adjustment Panel ("Sesuaikan") === */
        <div className="flex flex-col gap-5 rounded-3xl border border-[#E6A96B]/30 bg-[#16161A] p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#F6F5F2]">
                Sesuaikan Tampilan
              </h2>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#E6A96B]">
                <Move className="h-3.5 w-3.5" />
                <span>Geser teks langsung di atas video</span>
              </p>
            </div>
            {hasAiPlacement && (
              <button
                type="button"
                onClick={onResetAutoPlacement}
                className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-[#F6F5F2] active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Posisi AI</span>
              </button>
            )}
          </div>

          {/* Font Size Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#D6D4CE]">
              <span>Ukuran Huruf</span>
              <span className="text-[#E6A96B]">
                {style.fontSize < 50
                  ? "Kecil"
                  : style.fontSize > 66
                    ? "Besar"
                    : "Sedang"}
              </span>
            </div>
            <input
              type="range"
              min={40}
              max={82}
              step={2}
              value={style.fontSize}
              onChange={(e) => onUpdateStyle({ fontSize: Number(e.target.value) })}
              className="rangkai-slider"
            />
          </div>

          {/* Text Alignment */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#D6D4CE]">
              Perataan Teks
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "left", label: "Kiri", Icon: AlignLeft },
                  { id: "center", label: "Tengah", Icon: AlignCenter },
                  { id: "right", label: "Kanan", Icon: AlignRight },
                ] as { id: TextAlignOption; label: string; Icon: typeof AlignLeft }[]
              ).map(({ id, label, Icon }) => {
                const active = style.align === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateStyle({ align: id })}
                    className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition ${
                      active
                        ? "bg-[#E6A96B] text-[#14100C]"
                        : "bg-[#202026] text-[#D6D4CE] ring-1 ring-white/10"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Backdrop Style */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#D6D4CE]">
              Gaya Latar Teks
            </span>
            <div className="grid grid-cols-3 gap-2">
              {BACKDROP_OPTIONS.map((opt) => {
                const active = style.backdrop === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateStyle({ backdrop: opt.id as TextBackdropStyle })
                    }
                    className={`flex min-h-[44px] items-center justify-center rounded-xl px-2 text-center text-xs font-semibold transition ${
                      active
                        ? "bg-[#E6A96B] text-[#14100C]"
                        : "bg-[#202026] text-[#D6D4CE] ring-1 ring-white/10"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Text Color Swatches */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#D6D4CE]">
              Warna Teks
            </span>
            <div className="grid grid-cols-4 gap-2">
              {TEXT_COLOR_SWATCHES.map((swatch) => {
                const active =
                  style.textColor.toUpperCase() === swatch.value.toUpperCase();
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    onClick={() => onUpdateStyle({ textColor: swatch.value })}
                    className={`flex min-h-[46px] flex-col items-center justify-center gap-1 rounded-xl p-1.5 text-[11px] font-medium transition ${
                      active
                        ? "bg-white/15 text-white ring-2 ring-[#E6A96B]"
                        : "bg-[#202026] text-[#B4B2AC] ring-1 ring-white/10"
                    }`}
                  >
                    <span
                      className="h-5 w-5 rounded-full ring-1 ring-white/30"
                      style={{ backgroundColor: swatch.value }}
                    />
                    <span className="truncate">{swatch.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Individual Filter Picker */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#D6D4CE]">
              Filter Video
            </span>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {FILTER_LIST.map((flt) => {
                const active = style.filterId === flt.id;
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
                    className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition ${
                      active
                        ? "bg-[#E6A96B] text-[#14100C]"
                        : "bg-[#202026] text-[#D6D4CE] ring-1 ring-white/10"
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full ring-1 ring-white/30"
                      style={{ background: flt.swatch }}
                    />
                    <span>{flt.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Individual Font Picker */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#D6D4CE]">
              Jenis Huruf
            </span>
            <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
              {FONT_LIST.map((font) => {
                const active = style.fontId === font.id;
                return (
                  <button
                    key={font.id}
                    type="button"
                    onClick={() =>
                      onUpdateStyle({
                        fontId: font.id as FontId,
                        presetId: "custom",
                      })
                    }
                    className={`flex min-h-[48px] shrink-0 flex-col items-start justify-center rounded-xl px-3.5 py-2 text-left transition ${
                      active
                        ? "bg-[#E6A96B] text-[#14100C]"
                        : "bg-[#202026] text-[#F6F5F2] ring-1 ring-white/10"
                    }`}
                  >
                    <span
                      className="text-sm leading-tight"
                      style={{
                        fontFamily: font.fontFamily,
                        fontWeight: font.weight,
                      }}
                    >
                      {font.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseAdjust}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#E6A96B] text-base font-bold text-[#14100C] active:scale-[0.98]"
          >
            <Check className="h-5 w-5" />
            <span>Selesai Menyesuaikan</span>
          </button>
        </div>
      ) : (
        /* === Main Simple Controls: Presets + Quote === */
        <>
          {/* 1-Click Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#F6F5F2]">
                Pilih Gaya Video
              </h2>
              <span className="text-xs text-[#8C8A84]">1 klik langsung jadi</span>
            </div>

            <div className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
              {PRESETS.map((preset) => {
                const isActive = style.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset)}
                    className={`flex w-[132px] shrink-0 flex-col gap-2 rounded-2xl p-2.5 text-left transition active:scale-[0.97] ${
                      isActive
                        ? "bg-[#26211B] ring-2 ring-[#E6A96B]"
                        : "bg-[#16161A] ring-1 ring-white/10"
                    }`}
                  >
                    <div
                      className="relative h-12 w-full rounded-xl ring-1 ring-white/10"
                      style={{ background: preset.accentSwatch }}
                    >
                      {isActive && (
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#E6A96B] text-[#14100C]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#F6F5F2]">
                        {preset.name}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-[#9E9C96]">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quote Section */}
          <div className="space-y-3 rounded-3xl border border-white/10 bg-[#16161A] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#F6F5F2]">
                Kata-kata Quote
              </h2>

              <div className="flex rounded-xl bg-[#0C0C0E] p-1 ring-1 ring-white/10">
                <button
                  type="button"
                  onClick={() => setQuoteMode("ai")}
                  className={`flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    quoteMode === "ai"
                      ? "bg-[#E6A96B] text-[#14100C]"
                      : "text-[#B4B2AC]"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Bantuan AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuoteMode("manual")}
                  className={`flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    quoteMode === "manual"
                      ? "bg-[#E6A96B] text-[#14100C]"
                      : "text-[#B4B2AC]"
                  }`}
                >
                  <PenLine className="h-3.5 w-3.5" />
                  <span>Tulis Sendiri</span>
                </button>
              </div>
            </div>

            {quoteMode === "ai" ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={quoteContext}
                  onChange={(e) => onChangeQuoteContext(e.target.value)}
                  placeholder="Ceritakan singkat isi videonya, misal: minum kopi pagi"
                  maxLength={200}
                  className="min-h-[52px] w-full rounded-2xl border border-white/10 bg-[#0C0C0E] px-4 text-sm text-[#F6F5F2] placeholder:text-[#7D7B75] focus:border-[#E6A96B] focus:outline-none"
                />

                <button
                  type="button"
                  disabled={isGeneratingQuotes}
                  onClick={onGenerateQuotes}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#27221B] px-5 text-sm font-bold text-[#F5C68E] ring-1 ring-[#E6A96B]/40 transition active:scale-[0.98] disabled:opacity-60"
                >
                  {isGeneratingQuotes ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Sedang merangkai kata...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="h-4 w-4" />
                      <span>
                        {aiQuotes.length > 0
                          ? "Buatkan Pilihan Lain"
                          : "Buatkan Kata-kata"}
                      </span>
                    </>
                  )}
                </button>

                <p className="text-center text-[11px] text-[#8C8A84]">
                  Boleh langsung tekan tombol di atas tanpa menulis cerita — AI
                  akan melihat suasana video Anda.
                </p>

                {/* Compact Dynamic Model Selector */}
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#0C0C0E]/80 px-3 py-2 ring-1 ring-white/10">
                  <label
                    htmlFor="ai-model-select"
                    className="shrink-0 text-xs font-medium text-[#9E9C96]"
                  >
                    Model AI
                  </label>
                  <select
                    id="ai-model-select"
                    value={selectedModel}
                    disabled={isLoadingModels || isGeneratingQuotes}
                    onChange={(e) => onSelectModel(e.target.value)}
                    className="min-h-[36px] max-w-[220px] truncate rounded-xl bg-[#1C1C22] px-2.5 text-xs font-semibold text-[#F6F5F2] ring-1 ring-white/10 focus:border-[#E6A96B] focus:outline-none disabled:opacity-60"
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
                  <p className="rounded-xl bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200 ring-1 ring-red-400/30">
                    {quoteError}
                  </p>
                )}

                {aiQuotes.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-[#B4B2AC]">
                      Pilih salah satu kata-kata di bawah:
                    </p>
                    {aiQuotes.map((item, idx) => {
                      const selected = quote === item;
                      return (
                        <button
                          key={`${idx}-${item}`}
                          type="button"
                          onClick={() => onChangeQuote(item)}
                          className={`flex w-full items-start justify-between gap-3 rounded-2xl p-3.5 text-left text-sm leading-relaxed transition active:scale-[0.99] ${
                            selected
                              ? "bg-[#E6A96B]/15 text-[#FFF8EC] ring-2 ring-[#E6A96B]"
                              : "bg-[#202026] text-[#E6E4DE] ring-1 ring-white/10"
                          }`}
                        >
                          <span>{item}</span>
                          {selected && (
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E6A96B] text-[#14100C]">
                              <Check className="h-3.5 w-3.5 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <textarea
                  rows={3}
                  value={quote}
                  onChange={(e) => onChangeQuote(e.target.value)}
                  placeholder="Tulis kata-kata quote Anda di sini..."
                  maxLength={160}
                  className="w-full rounded-2xl border border-white/10 bg-[#0C0C0E] p-3.5 text-sm leading-relaxed text-[#F6F5F2] placeholder:text-[#7D7B75] focus:border-[#E6A96B] focus:outline-none"
                />
                <div className="flex justify-between text-[11px] text-[#8C8A84]">
                  <span>Teks langsung tampil di video</span>
                  <span>{quote.length}/160</span>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Step Navigation */}
          <div className="grid grid-cols-[auto_1fr] gap-3 pt-1">
            <button
              type="button"
              onClick={onBack}
              className="flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl bg-[#1E1E24] px-4 text-sm font-semibold text-[#E6E4DE] ring-1 ring-white/10 active:scale-[0.98]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Kembali</span>
            </button>

            <button
              type="button"
              onClick={onNext}
              className="flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-[#E6A96B] px-5 text-base font-bold text-[#14100C] shadow-lg shadow-[#E6A96B]/15 active:scale-[0.98]"
            >
              <span>Lanjut: Simpan</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
