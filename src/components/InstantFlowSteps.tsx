"use client";

import { useRef, useState } from "react";
import {
  Check,
  Film,
  Loader2,
  PenLine,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { TextStyleState, VideoSourceInfo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VideoPreview } from "./VideoPreview";

interface InstantFormStepProps {
  selectedFile: File | null;
  thumbnailUrl: string | null;
  context: string;
  isProcessing: boolean;
  error: string | null;
  onSelectFile: (file: File) => void;
  onChangeContext: (ctx: string) => void;
  onSubmit: () => void;
}

export function InstantFormStep({
  selectedFile,
  thumbnailUrl,
  context,
  isProcessing,
  error,
  onSelectFile,
  onChangeContext,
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

        {/* 2. Required Short Story / Quote Hint (auto-grow, min 2 rows, no manual resize) */}
        <div className="space-y-2">
          <label
            htmlFor="instant-story-input"
            className="text-xs font-medium text-muted-foreground"
          >
            2. Gambaran singkat untuk quote{" "}
            <span className="text-primary">*</span>
          </label>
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
            className="w-full rounded-md border border-input bg-card p-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
          />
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
  aiQuotes: string[];
  style: TextStyleState;
  onSelectQuote: (quote: string) => void;
  onAdjustInEditor: () => void;
  onContinueToExport: () => void;
}

export function InstantPreviewStep({
  video,
  quote,
  aiQuotes,
  style,
  onSelectQuote,
  onAdjustInEditor,
  onContinueToExport,
}: InstantPreviewStepProps) {
  const [textMode, setTextMode] = useState<"ai" | "manual">(
    aiQuotes.length > 0 ? "ai" : "manual"
  );

  return (
    <section
      aria-label="Preview hasil AI"
      className="flex h-full min-h-0 w-full flex-col"
    >
      {/* Locked Preview Stage (never scrolls away) */}
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-2 pt-3">
        <VideoPreview video={video} quote={quote} style={style} fillHeight />
      </div>

      {/* Fixed-Height Bottom Dock (212px + safe area) so preview never resizes between AI & Manual modes */}
      <div className="flex h-[calc(212px+env(safe-area-inset-bottom))] shrink-0 flex-col justify-between border-t border-border bg-card px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            {textMode === "ai" ? (
              <>
                <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                <span>Hasil Rekomendasi AI</span>
              </>
            ) : (
              <>
                <PenLine className="size-3.5 text-primary" aria-hidden="true" />
                <span>Tulis Teks Sendiri</span>
              </>
            )}
          </span>

          {aiQuotes.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setTextMode((prev) => (prev === "ai" ? "manual" : "ai"))
              }
              className="-mr-2 h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              {textMode === "ai" ? (
                <>
                  <PenLine className="size-3.5" aria-hidden="true" />
                  <span>Tulis Sendiri</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  <span>Pilihan AI</span>
                </>
              )}
            </Button>
          )}
        </div>

        <div className="flex h-[88px] items-center">
          {textMode === "ai" && aiQuotes.length > 0 ? (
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
            onClick={onAdjustInEditor}
            className="w-full"
          >
            <SlidersHorizontal aria-hidden="true" />
            <span>Sesuaikan</span>
          </Button>

          <Button
            type="button"
            size="lg"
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
