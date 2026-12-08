"use client";

import { useRef } from "react";
import { Loader2, RefreshCw, Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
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

  const placementLabel =
    placementStatus === "loading"
      ? "Mencari posisi teks..."
      : placementStatus === "ready"
        ? "Posisi teks otomatis siap"
        : "Siap diedit";

  return (
    <section aria-label="Pilih video" className="w-full">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        aria-label="Pilih file video dari galeri"
        onChange={handleFileChange}
        className="hidden"
      />

      {!video ? (
        <div className="flex min-h-[calc(100dvh-88px)] flex-col items-center justify-center gap-7 px-2 text-center">
          <div className="max-w-[290px] space-y-2.5">
            <h2 className="font-serif text-[26px] font-medium leading-snug tracking-tight text-foreground">
              Video quote estetik, selesai lebih cepat.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Unggah video dari galeri, pilih gaya, lalu simpan siap tayang.
            </p>
          </div>

          <div className="flex flex-col items-center gap-4">
            <Button
              type="button"
              size="lg"
              disabled={isLoadingVideo}
              onClick={triggerPicker}
            >
              {isLoadingVideo ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <Upload aria-hidden="true" />
              )}
              <span>{isLoadingVideo ? "Memuat..." : "Pilih Video"}</span>
            </Button>

            {videoError && (
              <Alert variant="destructive" className="max-w-[300px] text-left">
                <AlertTitle>Video tidak bisa dibuka</AlertTitle>
                <AlertDescription>
                  {videoError} Pilih file video MP4 atau MOV lain dari galeri.
                </AlertDescription>
              </Alert>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-8">
          <VideoPreview video={video} quote={quote} style={style} />

          <Card>
            <CardContent className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">
                    {formatDuration(video.clipDuration)}
                  </Badge>
                  <span className="truncate text-xs text-muted-foreground">
                    {placementLabel}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  {video.file.name}
                </p>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={triggerPicker}
                className="shrink-0"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Ganti Video</span>
              </Button>
            </CardContent>
          </Card>

          {isLongVideo && (
            <Alert variant="warning" className="space-y-3">
              <div>
                <AlertTitle>
                  Durasi video {formatDuration(video.duration)} (maksimal 90
                  detik)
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
                    Selesai:{" "}
                    {formatDuration(video.trimStart + video.clipDuration)}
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

          {videoError && (
            <Alert variant="destructive">
              <AlertTitle>Video tidak bisa dibuka</AlertTitle>
              <AlertDescription>{videoError}</AlertDescription>
            </Alert>
          )}

          <Button
            type="button"
            size="lg"
            onClick={onNext}
            className="w-full"
          >
            Lanjut
          </Button>
        </div>
      )}
    </section>
  );
}
