"use client";

import { useRef } from "react";
import {
  ArrowRight,
  Clock,
  FolderOpen,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
} from "lucide-react";
import {
  MAX_VIDEO_DURATION_SEC,
  type TextStyleState,
  type VideoSourceInfo,
} from "@/lib/types";
import { VideoPreview } from "./VideoPreview";

interface VideoUploadStepProps {
  video: VideoSourceInfo | null;
  quote: string;
  style: TextStyleState;
  isLoadingVideo: boolean;
  videoError: string | null;
  placementStatus: "idle" | "loading" | "ready" | "fallback";
  onSelectFile: (file: File) => void;
  onChangeTrimStart: (startSec: number) => void;
  onNext: () => void;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function VideoUploadStep({
  video,
  quote,
  style,
  isLoadingVideo,
  videoError,
  placementStatus,
  onSelectFile,
  onChangeTrimStart,
  onNext,
}: VideoUploadStepProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectFile(file);
    }
    e.target.value = "";
  };

  const triggerPicker = () => {
    fileInputRef.current?.click();
  };

  const isLongVideo = video !== null && video.duration > MAX_VIDEO_DURATION_SEC;
  const maxTrimStart = isLongVideo
    ? Math.max(0, Math.floor(video.duration - MAX_VIDEO_DURATION_SEC))
    : 0;

  return (
    <section className="flex flex-col gap-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {!video ? (
        <div className="flex flex-col items-center gap-6 rounded-3xl border border-white/10 bg-[#16161A] px-6 py-10 text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#E6A96B]/15 text-[#E6A96B] ring-1 ring-[#E6A96B]/30">
            {isLoadingVideo ? (
              <Loader2 className="h-10 w-10 animate-spin" />
            ) : (
              <Upload className="h-10 w-10" />
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[#F6F5F2]">
              Mulai dari Video di Galeri
            </h2>
            <p className="text-sm leading-relaxed text-[#B4B2AC]">
              Pilih video kenangan atau momen harian Anda. Ukurannya akan
              otomatis disesuaikan untuk Reels dan Shorts.
            </p>
          </div>

          <button
            type="button"
            disabled={isLoadingVideo}
            onClick={triggerPicker}
            className="flex min-h-[58px] w-full items-center justify-center gap-3 rounded-2xl bg-[#E6A96B] px-6 text-base font-bold text-[#14100C] shadow-lg shadow-[#E6A96B]/15 transition active:scale-[0.98] disabled:opacity-60"
          >
            <FolderOpen className="h-5 w-5" />
            <span>
              {isLoadingVideo ? "Memuat Video..." : "Pilih Video dari Galeri"}
            </span>
          </button>

          {videoError && (
            <p className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-200 ring-1 ring-red-400/30">
              {videoError}
            </p>
          )}

          <p className="text-xs text-[#8C8A84]">
            Video diproses langsung di HP Anda • Suara asli tetap terjaga
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <VideoPreview video={video} quote={quote} style={style} />

          {/* Status & Change Video Row */}
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#16161A] px-4 py-3 ring-1 ring-white/10">
            <div className="flex items-center gap-2 text-xs text-[#B4B2AC]">
              {placementStatus === "loading" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#E6A96B]" />
                  <span>AI mencari posisi teks terbaik...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-[#E6A96B]" />
                  <span>
                    Durasi {formatDuration(video.clipDuration)} • Siap diedit
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={triggerPicker}
              className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-[#F6F5F2] active:scale-95"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Ganti Video</span>
            </button>
          </div>

          {/* Friendly Trim Card if Video > 90s */}
          {isLongVideo && (
            <div className="flex flex-col gap-3 rounded-2xl bg-amber-500/10 p-4 ring-1 ring-amber-400/30">
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-amber-100">
                    Video lebih dari 90 detik ({formatDuration(video.duration)})
                  </p>
                  <p className="text-xs leading-relaxed text-amber-200/85">
                    Reels maksimal 90 detik. Geser pengatur di bawah untuk
                    memilih titik mulainya.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-xs font-semibold text-amber-100">
                  <span>Mulai: {formatDuration(video.trimStart)}</span>
                  <span>
                    Selesai:{" "}
                    {formatDuration(video.trimStart + video.clipDuration)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={maxTrimStart}
                  step={1}
                  value={Math.round(video.trimStart)}
                  onChange={(e) => onChangeTrimStart(Number(e.target.value))}
                  className="rangkai-slider"
                />
              </div>
            </div>
          )}

          {videoError && (
            <p className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-200 ring-1 ring-red-400/30">
              {videoError}
            </p>
          )}

          {/* Primary Next CTA */}
          <button
            type="button"
            onClick={onNext}
            className="flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#E6A96B] px-6 text-base font-bold text-[#14100C] shadow-lg shadow-[#E6A96B]/15 transition active:scale-[0.98]"
          >
            <span>Lanjut: Pilih Gaya & Kata</span>
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </section>
  );
}
