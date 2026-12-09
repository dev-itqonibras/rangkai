"use client";

import { useRef, useState } from "react";
import { Loader2, Sparkles, Upload } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface VideoUploadStepProps {
  isLoadingVideo: boolean;
  loadingLabel?: string;
  videoError: string | null;
  onSelectFile: (file: File) => void;
  onInstantCreate: (file: File, context: string) => void;
}

export function VideoUploadStep({
  isLoadingVideo,
  loadingLabel,
  videoError,
  onSelectFile,
  onInstantCreate,
}: VideoUploadStepProps) {
  const manualInputRef = useRef<HTMLInputElement>(null);
  const instantInputRef = useRef<HTMLInputElement>(null);
  const [pendingInstantFile, setPendingInstantFile] = useState<File | null>(null);
  const [instantContext, setInstantContext] = useState("");

  const handleManualFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onSelectFile(file);
    }
    e.target.value = "";
  };

  const handleInstantFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPendingInstantFile(file);
      setInstantContext("");
    }
    e.target.value = "";
  };

  const handleConfirmInstant = () => {
    if (!pendingInstantFile) return;
    const file = pendingInstantFile;
    const ctx = instantContext.trim();
    setPendingInstantFile(null);
    onInstantCreate(file, ctx);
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
      <input
        ref={instantInputRef}
        type="file"
        accept="video/*"
        aria-label="Pilih file video untuk buat otomatis dengan AI"
        onChange={handleInstantFileChange}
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
            onClick={() => instantInputRef.current?.click()}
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

      {/* Instant AI Context Modal */}
      {pendingInstantFile && !isLoadingVideo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="instant-ai-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
        >
          <Card className="w-full max-w-sm space-y-4 p-5 shadow-lg">
            <div className="space-y-1">
              <h3
                id="instant-ai-title"
                className="flex items-center gap-1.5 text-base font-semibold text-foreground"
              >
                <Sparkles className="size-4 text-primary" aria-hidden="true" />
                <span>Ceritakan singkat videonya</span>
              </h3>
              <p className="truncate text-xs text-muted-foreground">
                {pendingInstantFile.name}
              </p>
            </div>

            <div className="space-y-1.5">
              <textarea
                rows={3}
                value={instantContext}
                onChange={(e) => setInstantContext(e.target.value)}
                placeholder="Misal: minum kopi pagi di teras (boleh dikosongkan)"
                maxLength={200}
                autoFocus
                className="w-full rounded-md border border-input bg-background p-2.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              />
              <p className="text-[11px] text-muted-foreground">
                AI akan langsung memilihkan preset, quote, dan posisi teksnya.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPendingInstantFile(null)}
              >
                Batal
              </Button>
              <Button type="button" onClick={handleConfirmInstant}>
                <Sparkles aria-hidden="true" />
                <span>Rangkai</span>
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Compact Circular Loading Modal */}
      {isLoadingVideo && (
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
            {loadingLabel ? (
              <span className="text-xs font-medium text-muted-foreground">
                {loadingLabel}
              </span>
            ) : (
              <span className="sr-only">Memproses video...</span>
            )}
          </Card>
        </div>
      )}
    </section>
  );
}
