"use client";

import { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  Share2,
  Sparkles,
} from "lucide-react";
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
  onBack: () => void;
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
  onBack,
  onStartOver,
}: ExportStepProps) {
  const [shareNote, setShareNote] = useState<string | null>(null);

  const handleDownload = () => {
    if (!exportResult) return;
    const link = document.createElement("a");
    link.href = exportResult.url;
    link.download = exportResult.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleShare = async () => {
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
          title: "Video Quote Rangkai",
        });
        return;
      }

      setShareNote(
        "Browser ini belum mendukung berbagi langsung. Silakan tekan 'Download ke Galeri' lalu unggah ke Instagram Reels dari galeri."
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      setShareNote(
        "Gagal membuka menu berbagi. Anda tetap bisa menyimpannya lewat tombol 'Download ke Galeri'."
      );
    }
  };

  return (
    <section className="flex flex-col gap-5 pb-8">
      <VideoPreview video={video} quote={quote} style={style} />

      {isExporting && progress ? (
        <div className="flex flex-col gap-4 rounded-3xl border border-[#E6A96B]/30 bg-[#16161A] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-5 w-5 animate-spin text-[#E6A96B]" />
              <span className="text-sm font-bold text-[#F6F5F2]">
                {progress.message}
              </span>
            </div>
            <span className="text-sm font-bold tabular-nums text-[#E6A96B]">
              {Math.round(progress.percent)}%
            </span>
          </div>

          <div className="h-3 w-full overflow-hidden rounded-full bg-[#26262E]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D99B66] to-[#F3C58D] transition-all duration-300"
              style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
            />
          </div>

          <p className="text-center text-xs text-[#9E9C96]">
            Mohon tunggu sebentar dan jangan tutup layar HP sampai proses selesai.
          </p>
        </div>
      ) : exportResult ? (
        <div className="flex flex-col gap-3.5 rounded-3xl border border-emerald-400/25 bg-[#16161A] p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F6F5F2]">
                Video Berhasil Dibuat
              </h2>
              <p className="text-xs text-[#B4B2AC]">
                Ukuran {formatFileSize(exportResult.sizeBytes)} • Siap dibagikan
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#E6A96B] px-5 text-base font-bold text-[#14100C] shadow-lg shadow-[#E6A96B]/15 active:scale-[0.98]"
          >
            <Download className="h-5 w-5" />
            <span>Download ke Galeri</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#25252D] px-5 text-base font-bold text-[#F6F5F2] ring-1 ring-white/15 active:scale-[0.98]"
          >
            <Share2 className="h-5 w-5 text-[#E6A96B]" />
            <span>Bagikan ke Reels</span>
          </button>

          {shareNote && (
            <p className="rounded-xl bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200 ring-1 ring-amber-400/25">
              {shareNote}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={onBack}
              className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#1E1E24] px-3 text-xs font-semibold text-[#D6D4CE] ring-1 ring-white/10"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Ubah Teks</span>
            </button>
            <button
              type="button"
              onClick={onStartOver}
              className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-[#1E1E24] px-3 text-xs font-semibold text-[#D6D4CE] ring-1 ring-white/10"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Buat Baru</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5 rounded-3xl border border-white/10 bg-[#16161A] p-5">
          <div className="flex items-center justify-between text-xs text-[#B4B2AC]">
            <span className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#E6A96B]" />
              <span>
                Resolusi HD {ASPECT_RATIOS[style.aspectRatio].width}×
                {ASPECT_RATIOS[style.aspectRatio].height} (
                {ASPECT_RATIOS[style.aspectRatio].label})
              </span>
            </span>
            <span>30 FPS • Audio Asli</span>
          </div>

          {exportError && (
            <p className="rounded-xl bg-red-500/15 px-3.5 py-2.5 text-xs leading-relaxed text-red-200 ring-1 ring-red-400/30">
              {exportError}
            </p>
          )}

          <button
            type="button"
            onClick={onStartExport}
            className="flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#E6A96B] px-6 text-base font-bold text-[#14100C] shadow-lg shadow-[#E6A96B]/15 transition active:scale-[0.98]"
          >
            <Download className="h-5 w-5" />
            <span>Simpan Video</span>
          </button>

          <button
            type="button"
            onClick={onBack}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#202026] px-5 text-sm font-semibold text-[#E6E4DE] ring-1 ring-white/10 active:scale-[0.98]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali Ubah Gaya & Kata</span>
          </button>
        </div>
      )}
    </section>
  );
}
