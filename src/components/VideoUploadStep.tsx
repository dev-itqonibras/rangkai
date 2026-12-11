"use client";

import { useRef } from "react";
import { Loader2, Sparkles, Upload, WifiOff } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface VideoUploadStepProps {
  isLoadingVideo: boolean;
  isOffline: boolean;
  videoError: string | null;
  onSelectFile: (file: File) => void;
  onOpenInstantFlow: () => void;
}

export function VideoUploadStep({
  isLoadingVideo,
  isOffline,
  videoError,
  onSelectFile,
  onOpenInstantFlow,
}: VideoUploadStepProps) {
  const manualInputRef = useRef<HTMLInputElement>(null);

  const handleManualFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectFile(file);
    }
    e.target.value = "";
  };

  return (
    <section aria-label="Pilih video" className="w-full">
      <input
        ref={manualInputRef}
        type="file"
        accept="video/*"
        aria-label="Pilih file video untuk edit manual"
        onChange={handleManualFileChange}
        className="hidden"
      />

      <div className="flex min-h-[calc(100dvh-88px)] flex-col items-center justify-center gap-10 px-2 text-center">
        <div className="max-w-[290px] space-y-2.5">
          <h2 className="font-serif text-[26px] font-medium leading-snug tracking-tight text-foreground">
            Video quote estetik, selesai lebih cepat.
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Unggah video dari galeri, biarkan AI pilihkan gaya dan kata, atau
            atur sendiri.
          </p>
        </div>

        <div className="flex w-full max-w-[250px] flex-col items-center gap-4">
          {isOffline && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground">
              <WifiOff className="size-3.5 text-primary" aria-hidden="true" />
              <span>Mode offline • Fitur AI nonaktif</span>
            </div>
          )}

          {isOffline ? (
            <>
              <Button
                type="button"
                size="lg"
                disabled={isLoadingVideo}
                onClick={() => manualInputRef.current?.click()}
                className="w-full"
              >
                <Upload aria-hidden="true" />
                <span>Pilih Video (Edit Manual)</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled
                className="w-full"
              >
                <Sparkles aria-hidden="true" />
                <span>Pilih Video dengan AI</span>
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                size="lg"
                disabled={isLoadingVideo}
                onClick={onOpenInstantFlow}
                className="w-full"
              >
                <Sparkles aria-hidden="true" />
                <span>Pilih Video dengan AI</span>
              </Button>

              <p className="text-xs text-muted-foreground">
                atau{" "}
                <button
                  type="button"
                  disabled={isLoadingVideo}
                  onClick={() => manualInputRef.current?.click()}
                  className="rounded-sm px-1 py-2 font-medium text-foreground/90 underline decoration-border underline-offset-4 transition-colors hover:text-primary hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  edit manual
                </button>
              </p>
            </>
          )}

          {videoError && (
            <Alert variant="destructive" className="mt-2 w-full text-left">
              <AlertTitle>Video tidak bisa dibuka</AlertTitle>
              <AlertDescription>
                {videoError} Pilih file video MP4 atau MOV lain dari galeri.
              </AlertDescription>
            </Alert>
          )}
        </div>
      </div>

      {/* Compact Circular Loading Modal */}
      {isLoadingVideo && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 px-4"
        >
          <Card className="flex items-center justify-center p-5 shadow-lg">
            <Loader2
              className="size-7 animate-spin text-primary"
              aria-hidden="true"
            />
            <span className="sr-only">Memproses video...</span>
          </Card>
        </div>
      )}
    </section>
  );
}
