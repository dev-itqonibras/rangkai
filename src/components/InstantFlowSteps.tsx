"use client";

import { useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Film,
  Loader2,
  PenLine,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { AiModelOption } from "@/lib/ai-models";
import type { TextStyleState, VideoSourceInfo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VideoPreview } from "./VideoPreview";

interface InstantFormStepProps {
  selectedFile: File | null;
  thumbnailUrl: string | null;
  context: string;
  aiModels: AiModelOption[];
  defaultModel: string;
  selectedModel: string;
  isLoadingModels: boolean;
  isProcessing: boolean;
  error: string | null;
  onSelectFile: (file: File) => void;
  onChangeContext: (ctx: string) => void;
  onSelectModel: (modelId: string) => void;
  onSubmit: () => void;
}

export function InstantFormStep({
  selectedFile,
  thumbnailUrl,
  context,
  aiModels,
  defaultModel,
  selectedModel,
  isLoadingModels,
  isProcessing,
  error,
  onSelectFile,
  onChangeContext,
  onSelectModel,
  onSubmit,
}: InstantFormStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onSelectFile(file);
    e.target.value = "";
  };

  const canSubmit =
    selectedFile !== null && context.trim().length > 0 && !isProcessing;

  return (
    <section
      aria-label="Buat otomatis dengan AI"
      className="flex h-full min-h-0 w-full flex-col"
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        aria-label="Pilih video dari galeri"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Scrollable Form Fields */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-6 pt-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-medium tracking-tight text-foreground">
            Buat otomatis dengan AI
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pilih video dan tulis cerita singkat, AI akan memilihkan preset,
            quote, dan posisinya.
          </p>
        </div>

        {/* 1. Upload Video with Thumbnail */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-muted-foreground">
            1. Video dari galeri
          </span>
          {selectedFile ? (
            <Card className="flex items-center justify-between gap-3 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-secondary">
                  {thumbnailUrl ? (
                    <img
                      src={thumbnailUrl}
                      alt="Cuplikan video terpilih"
                      width={48}
                      height={64}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Film
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  )}
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isProcessing}
                onClick={() => inputRef.current?.click()}
                className="shrink-0"
              >
                <RefreshCw aria-hidden="true" />
                <span>Ganti</span>
              </Button>
            </Card>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={isProcessing}
              onClick={() => inputRef.current?.click()}
              className="h-14 w-full border-dashed"
            >
              <Upload aria-hidden="true" />
              <span>Pilih Video dari Galeri</span>
            </Button>
          )}
        </div>

        {/* 2. Required Short Story / Quote Hint with Model Selector inside prompt box */}
        <div className="space-y-2">
          <label
            htmlFor="instant-story-input"
            className="text-xs font-medium text-muted-foreground"
          >
            2. Gambaran singkat untuk quote{" "}
            <span className="text-primary">*</span>
          </label>
          <div className="rounded-xl border border-input bg-card p-3 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
            <AutoTextarea
              id="instant-story-input"
              rows={2}
              maxHeight={160}
              required
              value={context}
              disabled={isProcessing}
              onChange={(e) => onChangeContext(e.target.value)}
              placeholder="Misal: minum kopi pagi di teras, suasana tenang"
              maxLength={200}
              className="w-full bg-transparent text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
            />
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
              <span className="text-[11px] text-muted-foreground">
                Model AI
              </span>
              <select
                id="instant-form-model-select"
                aria-label="Pilih model AI"
                value={selectedModel}
                disabled={isLoadingModels || isProcessing}
                onChange={(e) => onSelectModel(e.target.value)}
                className="h-7 max-w-[200px] truncate rounded-md border border-border bg-secondary/70 px-2 text-[11px] font-medium text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
              >
                {aiModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                    {model.id === defaultModel ? " (Default)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Gagal memproses AI</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="shrink-0 border-t border-border bg-background px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <Button
          type="button"
          size="lg"
          disabled={!canSubmit}
          onClick={onSubmit}
          className="w-full"
        >
          {isProcessing ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles aria-hidden="true" />
          )}
          <span>
            {isProcessing ? "AI sedang merangkai..." : "Rangkai dengan AI"}
          </span>
        </Button>
      </div>

      {isProcessing && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 px-4"
        >
          <Card className="flex flex-col items-center justify-center gap-2.5 p-5 shadow-lg">
            <Loader2
              className="size-7 animate-spin text-primary"
              aria-hidden="true"
            />
            <span className="text-xs font-medium text-muted-foreground">
              AI memilih preset, quote & posisi...
            </span>
          </Card>
        </div>
      )}
    </section>
  );
}

interface InstantPreviewStepProps {
  video: VideoSourceInfo;
  quote: string;
  quoteContext: string;
  aiQuotes: string[];
  aiModels: AiModelOption[];
  defaultModel: string;
  selectedModel: string;
  isLoadingModels: boolean;
  isGeneratingQuotes: boolean;
  quoteError: string | null;
  style: TextStyleState;
  onSelectQuote: (quote: string) => void;
  onChangeQuoteContext: (ctx: string) => void;
  onSelectModel: (modelId: string) => void;
  onRegenerateQuotes: () => Promise<boolean>;
  onAdjustInEditor: () => void;
  onContinueToExport: () => void;
}

export function InstantPreviewStep({
  video,
  quote,
  quoteContext,
  aiQuotes,
  aiModels,
  defaultModel,
  selectedModel,
  isLoadingModels,
  isGeneratingQuotes,
  quoteError,
  style,
  onSelectQuote,
  onChangeQuoteContext,
  onSelectModel,
  onRegenerateQuotes,
  onAdjustInEditor,
  onContinueToExport,
}: InstantPreviewStepProps) {
  const [panelMode, setPanelMode] = useState<"ai" | "prompt" | "manual">(
    aiQuotes.length > 0 ? "ai" : "manual"
  );

  const handleRegenerateAndShow = async () => {
    const ok = await onRegenerateQuotes();
    if (ok) {
      setPanelMode("ai");
    }
  };

  return (
    <section
      aria-label="Preview hasil AI"
      className="flex h-full min-h-0 w-full flex-col"
    >
      {/* Locked Preview Stage (never scrolls away) */}
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-2 pt-3">
        <VideoPreview video={video} quote={quote} style={style} fillHeight />
      </div>

      {/* Fixed-Height Bottom Dock (212px + safe area) so preview never resizes across modes */}
      <div className="flex h-[calc(212px+env(safe-area-inset-bottom))] shrink-0 flex-col justify-between border-t border-border bg-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-center justify-between gap-1.5">
          <span className="flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-foreground">
            {panelMode === "ai" ? (
              <>
                <Sparkles
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate">Rekomendasi AI</span>
              </>
            ) : panelMode === "prompt" ? (
              <>
                <Wand2
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate">Ubah Prompt & Model</span>
              </>
            ) : (
              <>
                <PenLine
                  className="size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate">Tulis Teks Sendiri</span>
              </>
            )}
          </span>

          <div className="flex shrink-0 items-center gap-0.5">
            {panelMode === "ai" ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Buat ulang quote baru dengan prompt sama"
                  disabled={isGeneratingQuotes}
                  onClick={() => void handleRegenerateAndShow()}
                  className="h-9 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RefreshCw
                    className={cn(
                      "size-3.5",
                      isGeneratingQuotes && "animate-spin text-primary"
                    )}
                    aria-hidden="true"
                  />
                  <span>Ulang</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isGeneratingQuotes}
                  onClick={() => setPanelMode("prompt")}
                  className="h-9 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Wand2 className="size-3.5" aria-hidden="true" />
                  <span>Prompt</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isGeneratingQuotes}
                  onClick={() => setPanelMode("manual")}
                  className="-mr-2 h-9 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <PenLine className="size-3.5" aria-hidden="true" />
                  <span>Tulis</span>
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isGeneratingQuotes}
                onClick={() => setPanelMode("ai")}
                className="-mr-2 h-9 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                <span>Pilihan AI</span>
              </Button>
            )}
          </div>
        </div>

        <div className="flex h-[88px] items-center">
          {panelMode === "ai" && aiQuotes.length > 0 ? (
            isGeneratingQuotes ? (
              <div className="flex h-[78px] w-full items-center justify-center gap-2 rounded-lg border border-border bg-background/70 text-xs text-muted-foreground">
                <Loader2
                  className="size-4 animate-spin text-primary"
                  aria-hidden="true"
                />
                <span>Merangkai kata-kata baru...</span>
              </div>
            ) : (
              <div className="flex w-full flex-col gap-1">
                {quoteError && (
                  <p className="truncate text-[11px] text-destructive">
                    {quoteError}
                  </p>
                )}
                <div className="no-scrollbar -mx-1 flex w-full snap-x snap-mandatory gap-2.5 overflow-x-auto px-1">
                  {aiQuotes.map((item, idx) => {
                    const selected = quote === item;
                    return (
                      <button
                        key={`${idx}-${item}`}
                        type="button"
                        onClick={() => onSelectQuote(item)}
                        className={cn(
                          "flex h-[78px] w-[260px] shrink-0 snap-start items-start justify-between gap-2.5 rounded-lg border p-3 text-left text-xs leading-relaxed transition-colors",
                          selected
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-background text-foreground/90 hover:bg-secondary/60"
                        )}
                      >
                        <span className="line-clamp-3">{item}</span>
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
              </div>
            )
          ) : panelMode === "prompt" ? (
            <div className="flex h-full w-full flex-col justify-center">
              <div className="rounded-lg border border-input bg-background px-2.5 py-1.5 transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30">
                <AutoTextarea
                  aria-label="Ubah cerita singkat untuk quote AI"
                  rows={1}
                  maxHeight={38}
                  value={quoteContext}
                  disabled={isGeneratingQuotes}
                  onChange={(e) => onChangeQuoteContext(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      quoteContext.trim().length > 0 &&
                      !isGeneratingQuotes
                    ) {
                      e.preventDefault();
                      void handleRegenerateAndShow();
                    }
                  }}
                  placeholder="Tulis gambaran baru untuk quote..."
                  maxLength={200}
                  className="w-full bg-transparent text-xs leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-50"
                />
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <select
                    id="instant-preview-model-select"
                    aria-label="Pilih model AI"
                    value={selectedModel}
                    disabled={isLoadingModels || isGeneratingQuotes}
                    onChange={(e) => onSelectModel(e.target.value)}
                    className="h-7 max-w-[195px] truncate rounded-md border border-border bg-secondary/70 px-2 text-[11px] font-medium text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                  >
                    {aiModels.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}
                        {model.id === defaultModel ? " (Default)" : ""}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    size="icon"
                    aria-label="Buat quote baru dari prompt ini"
                    disabled={
                      isGeneratingQuotes || quoteContext.trim().length === 0
                    }
                    onClick={() => void handleRegenerateAndShow()}
                    className="h-7 w-7 shrink-0 rounded-md"
                  >
                    {isGeneratingQuotes ? (
                      <Loader2
                        className="size-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <ArrowUp className="size-3.5" aria-hidden="true" />
                    )}
                  </Button>
                </div>
              </div>
              {quoteError && (
                <p className="mt-1 truncate text-[10px] text-destructive">
                  {quoteError}
                </p>
              )}
            </div>
          ) : (
            <div className="flex h-full w-full flex-col justify-center gap-1">
              <AutoTextarea
                aria-label="Tulis kata-kata quote"
                rows={2}
                maxHeight={68}
                value={quote}
                onChange={(e) => onSelectQuote(e.target.value)}
                placeholder="Tulis kata-kata quote Anda di sini..."
                maxLength={160}
                className="w-full rounded-md border border-input bg-background p-2.5 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              />
              <div className="flex justify-end text-[10px] leading-none text-muted-foreground">
                {quote.length}/160
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isGeneratingQuotes}
            onClick={onAdjustInEditor}
            className="w-full"
          >
            <SlidersHorizontal aria-hidden="true" />
            <span>Sesuaikan</span>
          </Button>

          <Button
            type="button"
            size="lg"
            disabled={isGeneratingQuotes}
            onClick={onContinueToExport}
            className="w-full"
          >
            <span>Lanjut</span>
          </Button>
        </div>
      </div>
    </section>
  );
}
