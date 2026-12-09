"use client";

import { useRef } from "react";
import { Loader2, Sparkles, Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface VideoUploadStepProps {
  isLoadingVideo: boolean;
  videoError: string | null;
  onSelectFile: (file: File) => void;
  onOpenInstantFlow: () => void;
}

export function VideoUploadStep({
  isLoadingVideo,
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

      <div className="flex min-h-[calc(100dvh-88px)] flex-col items-center justify-center gap-7 px-2 text-center">
        <div className="max-w-[290px] space-y-2.5">
          <h2 className="font-serif text-[26px] font-medium leading-snug tracking-tight text-foreground">
            Video quote estetik, selesai lebih cepat.
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Unggah video dari galeri, biarkan AI pilihkan gaya dan kata, atau
            atur sendiri.
          </p>
        </div>

        <div className="flex w-full max-w-[250px] flex-col items-stretch gap-2.5">
          <Button
            type="button"
            size="lg"
            disabled={isLoadingVideo}
            onClick={onOpenInstantFlow}
          >
            <Sparkles aria-hidden="true" />
            <span>Buat Otomatis AI</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={isLoadingVideo}
            onClick={() => manualInputRef.current?.click()}
          >
            <Upload aria-hidden="true" />
            <span>Pilih Video</span>
          </Button>

          {videoError && (
            <Alert variant="destructive" className="mt-2 text-left">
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
