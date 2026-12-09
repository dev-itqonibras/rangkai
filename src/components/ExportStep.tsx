"use client";

import { useState } from "react";
import {
  CheckCircle2,
  CirclePlus,
  Clapperboard,
  Download,
  Grid2x2,
  Home,
  Loader2,
  Share2,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  ASPECT_RATIOS,
  type ExportResult,
  type RenderProgress,
  type TextStyleState,
  type VideoSourceInfo,
} from "@/lib/types";
import { VideoPreview } from "./VideoPreview";

interface ExportStepProps {
  video: VideoSourceInfo;
  quote: string;
  style: TextStyleState;
  isExporting: boolean;
  progress: RenderProgress | null;
  exportResult: ExportResult | null;
  exportError: string | null;
  onStartExport: () => void;
  onStartOver: () => void;
}

function formatFileSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

export function ExportStep({
  video,
  quote,
  style,
  isExporting,
  progress,
  exportResult,
  exportError,
  onStartExport,
  onStartOver,
}: ExportStepProps) {
  const [shareNote, setShareNote] = useState<string | null>(null);
  const ratio = ASPECT_RATIOS[style.aspectRatio];

  const triggerDownload = () => {
    if (!exportResult) return;
    const link = document.createElement("a");
    link.href = exportResult.url;
    link.download = exportResult.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const shareVideoFile = async (destinationLabel?: "Reels" | "Post" | "Story") => {
    if (!exportResult) return;
    setShareNote(null);

    try {
      const file = new File([exportResult.blob], exportResult.fileName, {
        type: exportResult.mimeType,
      });

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        await navigator.share({
          files: [file],
          title: destinationLabel
            ? `Unggah ke Instagram ${destinationLabel}`
            : "Video Quote rangkai.",
        });
        return;
      }

      // Fallback: download directly so user can upload from Gallery
      triggerDownload();
      setShareNote(
        destinationLabel
          ? `Video disimpan ke Galeri. Buka Instagram untuk mengunggah ke ${destinationLabel}.`
          : "Video disimpan ke Galeri karena browser ini belum mendukung berbagi file langsung."
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      setShareNote(
        "Gagal membuka menu berbagi. Gunakan tombol Simpan untuk mengunduh ke Galeri."
      );
    }
  };

  return (
    <section
      aria-label="Simpan dan bagikan video"
      className="flex h-full min-h-0 w-full flex-col"
    >
      {/* Locked Preview Stage (never scrolls) */}
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-2 pt-3">
        <VideoPreview video={video} quote={quote} style={style} fillHeight />
      </div>

      {/* Fixed Non-Scrollable Bottom Dock */}
      <div className="shrink-0 border-t border-border bg-card px-4 pb-5 pt-4">
        {isExporting && progress ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Loader2
                  className="size-4 animate-spin text-primary"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-foreground">
                  {progress.message}
                </span>
              </div>
              <span className="text-xs font-semibold tabular-nums text-primary">
                {Math.round(progress.percent)}%
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{
                  width: `${Math.max(4, Math.min(100, progress.percent))}%`,
                }}
              />
            </div>

            <p className="text-center text-[11px] text-muted-foreground">
              Mohon jangan tutup layar HP sampai proses selesai.
            </p>
          </div>
        ) : exportResult ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <CheckCircle2
                  className="size-4 text-emerald-400"
                  aria-hidden="true"
                />
                <span>Video siap ({formatFileSize(exportResult.sizeBytes)})</span>
              </span>
              <span className="text-[11px] text-muted-foreground">
                {ratio.width}×{ratio.height} ({ratio.label})
              </span>
            </div>

            {/* Primary Actions: Simpan & Share */}
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                size="lg"
                onClick={triggerDownload}
                className="w-full"
              >
                <Download aria-hidden="true" />
                <span>Simpan</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => shareVideoFile()}
                className="w-full"
              >
                <Share2 aria-hidden="true" />
                <span>Bagikan</span>
              </Button>
            </div>

            {/* Quick Upload Targets: Reels, Post, Story */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">
                Unggah cepat ke Instagram
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => shareVideoFile("Reels")}
                  className="w-full"
                >
                  <Clapperboard aria-hidden="true" />
                  <span>Reels</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => shareVideoFile("Post")}
                  className="w-full"
                >
                  <Grid2x2 aria-hidden="true" />
                  <span>Post</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => shareVideoFile("Story")}
                  className="w-full"
                >
                  <CirclePlus aria-hidden="true" />
                  <span>Story</span>
                </Button>
              </div>
            </div>

            {shareNote && (
              <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
                {shareNote}
              </p>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onStartOver}
              className="w-full text-muted-foreground hover:text-foreground"
            >
              <Home aria-hidden="true" />
              <span>Kembali ke Home</span>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                HD {ratio.width}×{ratio.height} ({ratio.label})
              </span>
              <span>30 FPS • Audio Asli</span>
            </div>

            {exportError && (
              <Alert variant="destructive" className="p-3">
                <AlertDescription>{exportError}</AlertDescription>
              </Alert>
            )}

            <Button
              type="button"
              size="lg"
              onClick={onStartExport}
              className="w-full"
            >
              <Download aria-hidden="true" />
              <span>Simpan Video</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onStartOver}
              className="w-full text-muted-foreground hover:text-foreground"
            >
              <Home aria-hidden="true" />
              <span>Kembali ke Home</span>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
