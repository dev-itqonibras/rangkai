"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  MoreVertical,
  PlusSquare,
  Share,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

declare global {
  interface Window {
    __rangkaiInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const displayModeStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches;
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
    true;
  const androidAppReferrer = document.referrer.startsWith("android-app://");
  return displayModeStandalone || iosStandalone || androidAppReferrer;
}

function detectIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIOSDevice = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS =
    navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isIOSDevice || isIPadOS;
}

function detectInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return /FBAN|FBAV|Instagram|Line\/|WhatsApp|MicroMessenger|; wv\)/i.test(ua);
}

export function PwaInstallGate({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<"checking" | "standalone" | "browser">(
    "checking"
  );
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);
  const [isPrompting, setIsPrompting] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);
  const [showManualGuide, setShowManualGuide] = useState(false);

  useEffect(() => {
    const updateStandalone = () => {
      setStatus(detectStandalone() ? "standalone" : "browser");
    };

    updateStandalone();
    setIsIOS(detectIOS());
    setIsInAppBrowser(detectInAppBrowser());

    if (window.__rangkaiInstallPrompt) {
      setDeferredPrompt(window.__rangkaiInstallPrompt);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__rangkaiInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
      setShowManualGuide(false);
    };

    const handleAppInstalled = () => {
      window.__rangkaiInstallPrompt = null;
      setDeferredPrompt(null);
      setJustInstalled(true);
    };

    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    mediaQuery.addEventListener("change", updateStandalone);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      mediaQuery.removeEventListener("change", updateStandalone);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (status === "standalone") {
    return <>{children}</>;
  }

  if (status === "checking") {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-background">
        <span className="font-serif text-2xl font-semibold leading-none tracking-[-0.02em] text-foreground">
          rangkai<span className="text-primary">.</span>
        </span>
      </div>
    );
  }

  const handleInstallClick = async () => {
    const promptEvent = deferredPrompt ?? window.__rangkaiInstallPrompt ?? null;
    if (!promptEvent) {
      setShowManualGuide(true);
      return;
    }

    setIsPrompting(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        window.__rangkaiInstallPrompt = null;
        setDeferredPrompt(null);
        setJustInstalled(true);
      }
    } catch {
      setShowManualGuide(true);
    } finally {
      setIsPrompting(false);
    }
  };

  return (
    <main className="mx-auto flex h-[100dvh] w-full max-w-md flex-col items-center justify-between overflow-hidden bg-background px-6 py-10 text-center">
      <div className="pt-2">
        <h1 className="font-serif text-2xl font-semibold leading-none tracking-[-0.02em] text-foreground">
          rangkai<span className="text-primary">.</span>
        </h1>
      </div>

      <div className="flex w-full max-w-[300px] flex-col items-center gap-6">
        <div className="space-y-2.5">
          <h2 className="font-serif text-[26px] font-medium leading-snug tracking-tight text-foreground">
            Pasang aplikasi untuk mulai.
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Download rangkai. ke layar utama HP agar tampil layar penuh dan
            lebih nyaman dipakai.
          </p>
        </div>

        {justInstalled ? (
          <div className="flex w-full flex-col items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/10 px-4 py-4 text-center">
            <CheckCircle2
              className="size-6 text-primary"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-foreground">
              Aplikasi sedang dipasang
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Tunggu beberapa detik, lalu buka ikon{" "}
              <span className="font-medium text-foreground">rangkai.</span> dari
              layar utama HP Anda.
            </p>
          </div>
        ) : (
          <div className="flex w-full flex-col items-center gap-3">
            {!isIOS && !isInAppBrowser && (
              <Button
                type="button"
                size="lg"
                className="w-full max-w-[250px]"
                disabled={isPrompting}
                onClick={handleInstallClick}
              >
                {isPrompting ? (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                ) : (
                  <Download aria-hidden="true" />
                )}
                <span>Download Aplikasi</span>
              </Button>
            )}

            {(isIOS || isInAppBrowser || showManualGuide) && (
              <div className="w-full rounded-lg border border-border bg-card p-3.5 text-left text-xs leading-relaxed text-muted-foreground">
                {isInAppBrowser ? (
                  <ol className="space-y-2">
                    <li className="flex items-start gap-2">
                      <MoreVertical
                        className="mt-0.5 size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>
                        Ketuk ikon{" "}
                        <strong className="font-medium text-foreground">
                          titik tiga
                        </strong>{" "}
                        di pojok kanan atas layar ini.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <ExternalLink
                        className="mt-0.5 size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>
                        Pilih{" "}
                        <strong className="font-medium text-foreground">
                          Buka di Chrome
                        </strong>{" "}
                        atau{" "}
                        <strong className="font-medium text-foreground">
                          Buka di Browser
                        </strong>{" "}
                        untuk memasang rangkai.
                      </span>
                    </li>
                  </ol>
                ) : isIOS ? (
                  <ol className="space-y-2">
                    <li className="flex items-start gap-2">
                      <Share
                        className="mt-0.5 size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>
                        Ketuk tombol{" "}
                        <strong className="font-medium text-foreground">
                          Bagikan
                        </strong>{" "}
                        di bagian bawah Safari.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <PlusSquare
                        className="mt-0.5 size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>
                        Pilih{" "}
                        <strong className="font-medium text-foreground">
                          Tambahkan ke Layar Utama
                        </strong>
                        .
                      </span>
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-2">
                    <li className="flex items-start gap-2">
                      <MoreVertical
                        className="mt-0.5 size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>
                        Ketuk ikon{" "}
                        <strong className="font-medium text-foreground">
                          titik tiga
                        </strong>{" "}
                        di pojok kanan atas browser.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Download
                        className="mt-0.5 size-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>
                        Pilih{" "}
                        <strong className="font-medium text-foreground">
                          Install aplikasi
                        </strong>{" "}
                        atau{" "}
                        <strong className="font-medium text-foreground">
                          Tambahkan ke layar utama
                        </strong>
                        .
                      </span>
                    </li>
                  </ol>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <p className="max-w-[260px] text-[11px] leading-relaxed text-muted-foreground">
        Sudah terpasang? Buka langsung ikon{" "}
        <span className="font-medium text-foreground">rangkai.</span> dari layar
        utama HP Anda.
      </p>
    </main>
  );
}
