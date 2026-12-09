"use client";

import { useRef } from "react";
import {
  Check,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { TextStyleState, VideoSourceInfo } from "@/lib/types";
import { cn } from "@/lib/utils";
import { VideoPreview } from "./VideoPreview";

interface InstantFormStepProps {
  selectedFile: File | null;
  context: string;
  isProcessing: boolean;
  error: string | null;
  onSelectFile: (file: File) => void;
  onChangeContext: (ctx: string) => void;
  onSubmit: () => void;
}

export function InstantFormStep({
  selectedFile,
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

  return (
    <section
      aria-label="Buat otomatis dengan AI"
      className="flex flex-col gap-5 pb-8"
    >
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        aria-label="Pilih video dari galeri"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="space-y-1">
        <h2 className="font-serif text-xl font-medium tracking-tight text-foreground">
          Buat otomatis dengan AI
        </h2>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Pilih video dan tulis cerita singkat, AI akan memilihkan preset,
          quote, dan posisinya.
        </p>
      </div>

      {/* 1. Upload Video */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-muted-foreground">
          1. Video dari galeri
        </span>
        {selectedFile ? (
          <Card className="flex items-center justify-between gap-3 p-3.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                {selectedFile.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {(selectedFile.size / (1024 * 1024)).toFixed(1)} MB
              </p>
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

      {/* 2. Short Story / Quote Hint */}
      <div className="space-y-2">
        <label
          htmlFor="instant-story-input"
          className="text-xs font-medium text-muted-foreground"
        >
          2. Gambaran singkat (opsional)
        </label>
        <textarea
          id="instant-story-input"
          rows={3}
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

      <Button
        type="button"
        size="lg"
        disabled={!selectedFile || isProcessing}
        onClick={onSubmit}
        className="w-full"
      >
        {isProcessing ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Sparkles aria-hidden="true" />
        )}
        <span>{isProcessing ? "AI sedang merangkai..." : "Rangkai dengan AI"}</span>
      </Button>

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
  return (
    <section
      aria-label="Preview hasil AI"
      className="flex h-full min-h-0 w-full flex-col"
    >
      {/* Locked Preview Stage (never scrolls away) */}
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-2 pt-3">
        <VideoPreview video={video} quote={quote} style={style} fillHeight />
      </div>

      {/* Compact Fixed Bottom Dock: Swipeable Quote Cards + Sesuaikan / Lanjut */}
      <div className="shrink-0 space-y-3 border-t border-border bg-card px-4 py-3">
        {aiQuotes.length > 0 && (
          <div className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1">
            {aiQuotes.map((item, idx) => {
              const selected = quote === item;
              return (
                <button
                  key={`${idx}-${item}`}
                  type="button"
                  onClick={() => onSelectQuote(item)}
                  className={cn(
                    "flex w-[224px] shrink-0 snap-start items-start justify-between gap-2 rounded-lg border p-2.5 text-left text-xs leading-relaxed transition-colors",
                    selected
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-foreground/90 hover:bg-secondary/60"
                  )}
                >
                  <span className="line-clamp-3">{item}</span>
                  {selected && (
                    <Check
                      className="mt-0.5 size-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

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
