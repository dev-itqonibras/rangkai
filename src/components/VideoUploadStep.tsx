"use client";

import { useRef } from "react";
import { Loader2, Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface VideoUploadStepProps {
  isLoadingVideo: boolean;
  videoError: string | null;
  onSelectFile: (file: File) => void;
}

export function VideoUploadStep({
  isLoadingVideo,
  videoError,
  onSelectFile,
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
            <Upload aria-hidden="true" />
            <span>Pilih Video</span>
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

      {isLoadingVideo && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/70"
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
