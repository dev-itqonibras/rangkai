"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_GROQ_MODEL,
  FALLBACK_AI_MODELS,
  type AiModelOption,
} from "@/lib/ai-models";
import { PRESETS } from "@/lib/presets";
import {
  MAX_VIDEO_DURATION_SEC,
  type ExportResult,
  type PlacementResult,
  type PresetConfig,
  type RenderProgress,
  type TextStyleState,
  type VideoSourceInfo,
} from "@/lib/types";
import { exportVideoWithOverlay } from "@/lib/video/export-engine";
import {
  extractVideoFrames,
  readVideoMetadata,
} from "@/lib/video/frame-extractor";
import { ExportStep } from "./ExportStep";
import { StepHeader, type EditorStep } from "./StepHeader";
import { StyleAndQuoteStep } from "./StyleAndQuoteStep";
import { VideoUploadStep } from "./VideoUploadStep";

const INITIAL_PRESET = PRESETS[0];

const DEFAULT_STYLE: TextStyleState = {
  presetId: INITIAL_PRESET.id,
  filterId: INITIAL_PRESET.filterId,
  fontId: INITIAL_PRESET.fontId,
  textColor: INITIAL_PRESET.textColor,
  backdrop: INITIAL_PRESET.backdrop,
  fontSize: 58,
  x: 46,
  y: 28,
  align: "center",
};

export function RangkaiStudio() {
  const [step, setStep] = useState<EditorStep>(1);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);

  // Video & extracted vision frames
  const [video, setVideo] = useState<VideoSourceInfo | null>(null);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [frames, setFrames] = useState<string[]>([]);

  // Quote & AI states
  const [quote, setQuote] = useState("");
  const [quoteContext, setQuoteContext] = useState("");
  const [aiQuotes, setAiQuotes] = useState<string[]>([]);
  const [isGeneratingQuotes, setIsGeneratingQuotes] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Dynamic AI model selection
  const [aiModels, setAiModels] = useState<AiModelOption[]>(FALLBACK_AI_MODELS);
  const [defaultModel, setDefaultModel] = useState<string>(DEFAULT_GROQ_MODEL);
  const [selectedModel, setSelectedModel] = useState<string>(DEFAULT_GROQ_MODEL);
  const [isLoadingModels, setIsLoadingModels] = useState(true);
  const selectedModelRef = useRef<string>(DEFAULT_GROQ_MODEL);

  // Style & AI Auto-Placement
  const [style, setStyle] = useState<TextStyleState>(DEFAULT_STYLE);
  const [aiPlacement, setAiPlacement] = useState<PlacementResult | null>(null);
  const [placementStatus, setPlacementStatus] = useState<
    "idle" | "loading" | "ready" | "fallback"
  >("idle");

  // Export states
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<RenderProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const analysisVersionRef = useRef(0);
  const hasVideoRef = useRef(false);
  const isExportingRef = useRef(false);
  const historyDepthRef = useRef(0);

  useEffect(() => {
    hasVideoRef.current = video !== null;
  }, [video]);

  useEffect(() => {
    isExportingRef.current = isExporting;
  }, [isExporting]);

  // Sync Android hardware/gesture Back button with stepper & "Sesuaikan" panel
  useEffect(() => {
    if (typeof window === "undefined") return;

    window.history.replaceState(
      { rangkaiStep: 1 as EditorStep, adjustOpen: false, depth: 0 },
      ""
    );
    historyDepthRef.current = 0;

    const handlePopState = (event: PopStateEvent) => {
      if (isExportingRef.current) {
        window.history.pushState(
          {
            rangkaiStep: 3 as EditorStep,
            adjustOpen: false,
            depth: historyDepthRef.current + 1,
          },
          ""
        );
        historyDepthRef.current += 1;
        return;
      }

      const state = event.state as
        | { rangkaiStep?: EditorStep; adjustOpen?: boolean; depth?: number }
        | null;

      const targetStep: EditorStep =
        state?.rangkaiStep === 2 || state?.rangkaiStep === 3
          ? hasVideoRef.current
            ? state.rangkaiStep
            : 1
          : 1;
      const targetAdjust = targetStep === 2 && Boolean(state?.adjustOpen);

      historyDepthRef.current =
        typeof state?.depth === "number"
          ? state.depth
          : Math.max(0, historyDepthRef.current - 1);

      setStep(targetStep);
      setIsAdjustOpen(targetAdjust);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const pushNavState = useCallback((nextStep: EditorStep, nextAdjust: boolean) => {
    setStep(nextStep);
    setIsAdjustOpen(nextAdjust);
    if (typeof window !== "undefined") {
      historyDepthRef.current += 1;
      window.history.pushState(
        {
          rangkaiStep: nextStep,
          adjustOpen: nextAdjust,
          depth: historyDepthRef.current,
        },
        ""
      );
    }
  }, []);

  const goBackNav = useCallback(
    (fallbackStep: EditorStep, fallbackAdjust = false) => {
      if (typeof window !== "undefined" && historyDepthRef.current > 0) {
        window.history.back();
        return;
      }
      setStep(fallbackStep);
      setIsAdjustOpen(fallbackAdjust);
    },
    []
  );

  const handleHeaderSelectStep = useCallback(
    (nextStep: EditorStep) => {
      if (isExporting) return;
      if (nextStep === step) {
        if (isAdjustOpen) goBackNav(step, false);
        return;
      }
      if (nextStep < step) {
        const stepsBack = step - nextStep + (isAdjustOpen ? 1 : 0);
        if (typeof window !== "undefined" && historyDepthRef.current >= stepsBack) {
          window.history.go(-stepsBack);
          return;
        }
        setStep(nextStep);
        setIsAdjustOpen(false);
        return;
      }
      pushNavState(nextStep, false);
    },
    [goBackNav, isAdjustOpen, isExporting, pushNavState, step]
  );

  // Sync ref with state
  useEffect(() => {
    selectedModelRef.current = selectedModel;
  }, [selectedModel]);

  // Fetch dynamic Gemini models list once on mount
  useEffect(() => {
    let active = true;
    const loadModels = async () => {
      try {
        const res = await fetch("/api/ai/models");
        if (!res.ok) return;
        const data = (await res.json()) as {
          models?: AiModelOption[];
          defaultModel?: string;
        };
        if (!active) return;

        const list =
          Array.isArray(data.models) && data.models.length > 0
            ? data.models
            : FALLBACK_AI_MODELS;
        const def = data.defaultModel || DEFAULT_GROQ_MODEL;

        setAiModels(list);
        setDefaultModel(def);

        let saved: string | null = null;
        try {
          saved = window.localStorage.getItem("rangkai_groq_model");
        } catch {
          saved = null;
        }

        const hasSaved = saved && list.some((m) => m.id === saved);
        const initial = hasSaved && saved ? saved : def;
        setSelectedModel(initial);
        selectedModelRef.current = initial;
      } catch {
        // Keep fallback models silently
      } finally {
        if (active) setIsLoadingModels(false);
      }
    };
    void loadModels();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectModel = (modelId: string) => {
    setSelectedModel(modelId);
    selectedModelRef.current = modelId;
    setQuoteError(null);
    try {
      window.localStorage.setItem("rangkai_groq_model", modelId);
    } catch {
      // Ignore storage errors in private mode
    }
  };

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (video?.objectUrl) URL.revokeObjectURL(video.objectUrl);
    };
  }, [video?.objectUrl]);

  useEffect(() => {
    return () => {
      if (exportResult?.url) URL.revokeObjectURL(exportResult.url);
    };
  }, [exportResult?.url]);

  const applyPlacement = useCallback((placement: PlacementResult) => {
    setStyle((prev) => ({
      ...prev,
      x: placement.x,
      y: placement.y,
      align: placement.align,
      textColor: placement.textColor,
      backdrop: placement.hasShadow
        ? prev.backdrop === "soft-box"
          ? "soft-box"
          : "shadow"
        : "none",
    }));
  }, []);

  const runBackgroundAnalysis = useCallback(
    async (objectUrl: string, trimStart: number, clipDuration: number) => {
      const version = ++analysisVersionRef.current;
      setPlacementStatus("loading");

      try {
        const extracted = await extractVideoFrames(
          objectUrl,
          trimStart,
          clipDuration
        );
        if (analysisVersionRef.current !== version) return;
        setFrames(extracted);

        if (extracted.length === 0) {
          setPlacementStatus("fallback");
          return;
        }

        const res = await fetch("/api/ai/placement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            frames: extracted,
            model: selectedModelRef.current,
          }),
        });
        if (analysisVersionRef.current !== version) return;

        if (!res.ok) {
          setPlacementStatus("fallback");
          return;
        }

        const data = (await res.json()) as {
          placement?: PlacementResult;
          fallback?: boolean;
        };

        if (data.placement) {
          setAiPlacement(data.placement);
          applyPlacement(data.placement);
          setPlacementStatus(data.fallback ? "fallback" : "ready");
        } else {
          setPlacementStatus("fallback");
        }
      } catch {
        if (analysisVersionRef.current === version) {
          setPlacementStatus("fallback");
        }
      }
    },
    [applyPlacement]
  );

  const handleSelectFile = async (file: File) => {
    setVideoError(null);
    setIsLoadingVideo(true);

    const nextUrl = URL.createObjectURL(file);
    try {
      const meta = await readVideoMetadata(nextUrl);
      if (meta.duration <= 0) {
        URL.revokeObjectURL(nextUrl);
        throw new Error("Video tidak memiliki durasi yang valid.");
      }

      if (video?.objectUrl) {
        URL.revokeObjectURL(video.objectUrl);
      }
      if (exportResult?.url) {
        URL.revokeObjectURL(exportResult.url);
        setExportResult(null);
      }

      const clipDuration = Math.min(meta.duration, MAX_VIDEO_DURATION_SEC);
      const nextVideo: VideoSourceInfo = {
        file,
        objectUrl: nextUrl,
        duration: meta.duration,
        width: meta.width,
        height: meta.height,
        trimStart: 0,
        clipDuration,
      };

      setVideo(nextVideo);
      setAiQuotes([]);
      setQuoteError(null);
      setExportError(null);
      setAiPlacement(null);

      // Kick off Vision Auto-Placement in background immediately
      void runBackgroundAnalysis(nextUrl, 0, clipDuration);
    } catch (err) {
      URL.revokeObjectURL(nextUrl);
      setVideoError(
        err instanceof Error
          ? err.message
          : "Gagal membuka video. Coba pilih video MP4 lain dari galeri."
      );
    } finally {
      setIsLoadingVideo(false);
    }
  };

  const handleChangeTrimStart = (startSec: number) => {
    if (!video) return;
    const maxStart = Math.max(0, video.duration - MAX_VIDEO_DURATION_SEC);
    const clampedStart = Math.max(0, Math.min(startSec, maxStart));
    const clipDuration = Math.min(
      MAX_VIDEO_DURATION_SEC,
      video.duration - clampedStart
    );

    setVideo({
      ...video,
      trimStart: clampedStart,
      clipDuration,
    });
    if (exportResult?.url) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }
  };

  const handleSelectPreset = (preset: PresetConfig) => {
    setStyle((prev) => ({
      ...prev,
      presetId: preset.id,
      filterId: preset.filterId,
      fontId: preset.fontId,
      textColor: preset.textColor,
      backdrop: preset.backdrop,
    }));
    if (exportResult) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }
  };

  const handleUpdateStyle = (partial: Partial<TextStyleState>) => {
    setStyle((prev) => ({ ...prev, ...partial }));
    if (exportResult) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }
  };

  const handleChangeQuote = (nextQuote: string) => {
    setQuote(nextQuote);
    if (exportResult) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }
  };

  const handleGenerateQuotes = async () => {
    if (!video) return;
    setQuoteError(null);
    setIsGeneratingQuotes(true);

    try {
      let currentFrames = frames;
      if (currentFrames.length === 0) {
        currentFrames = await extractVideoFrames(
          video.objectUrl,
          video.trimStart,
          video.clipDuration
        );
        setFrames(currentFrames);
      }

      const res = await fetch("/api/ai/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: quoteContext,
          frames: currentFrames,
          model: selectedModel,
        }),
      });

      const data = (await res.json()) as {
        quotes?: string[];
        model?: string;
        error?: string;
      };

      if (!res.ok || !data.quotes || data.quotes.length === 0) {
        throw new Error(
          data.error ?? "Gagal membuat kata-kata. Coba lagi sebentar."
        );
      }

      if (data.model && data.model !== selectedModel) {
        handleSelectModel(data.model);
      }

      setAiQuotes(data.quotes);
      if (!quote.trim()) {
        setQuote(data.quotes[0]);
      }
    } catch (err) {
      setQuoteError(
        err instanceof Error
          ? err.message
          : "Gagal menghubungi AI. Silakan coba lagi atau tulis sendiri."
      );
    } finally {
      setIsGeneratingQuotes(false);
    }
  };

  const handleStartExport = async () => {
    if (!video || isExporting) return;
    setExportError(null);
    setIsExporting(true);
    setProgress({
      phase: "preparing",
      percent: 2,
      message: "Menyiapkan video...",
    });

    if (exportResult?.url) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }

    try {
      const result = await exportVideoWithOverlay({
        video,
        quote,
        style,
        onProgress: (p) => setProgress(p),
      });
      setExportResult(result);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat menyimpan video. Coba ulangi lagi."
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleStartOver = () => {
    if (video?.objectUrl) URL.revokeObjectURL(video.objectUrl);
    if (exportResult?.url) URL.revokeObjectURL(exportResult.url);
    setVideo(null);
    setFrames([]);
    setQuote("");
    setQuoteContext("");
    setAiQuotes([]);
    setQuoteError(null);
    setStyle(DEFAULT_STYLE);
    setAiPlacement(null);
    setPlacementStatus("idle");
    setExportResult(null);
    setExportError(null);
    setProgress(null);
    setIsAdjustOpen(false);
    setStep(1);
    if (typeof window !== "undefined" && historyDepthRef.current > 0) {
      window.history.go(-historyDepthRef.current);
      historyDepthRef.current = 0;
    }
  };

  return (
    <div className="min-h-dvh bg-[#0C0C0E] text-[#F6F5F2]">
      <StepHeader
        currentStep={step}
        hasVideo={video !== null}
        onSelectStep={handleHeaderSelectStep}
      />

      <main className="mx-auto w-full max-w-md px-4 pt-4">
        {step === 1 && (
          <VideoUploadStep
            video={video}
            quote={quote}
            style={style}
            isLoadingVideo={isLoadingVideo}
            videoError={videoError}
            placementStatus={placementStatus}
            onSelectFile={handleSelectFile}
            onChangeTrimStart={handleChangeTrimStart}
            onNext={() => pushNavState(2, false)}
          />
        )}

        {step === 2 && video && (
          <StyleAndQuoteStep
            video={video}
            quote={quote}
            quoteContext={quoteContext}
            aiQuotes={aiQuotes}
            isGeneratingQuotes={isGeneratingQuotes}
            quoteError={quoteError}
            aiModels={aiModels}
            defaultModel={defaultModel}
            selectedModel={selectedModel}
            isLoadingModels={isLoadingModels}
            style={style}
            hasAiPlacement={aiPlacement !== null}
            isAdjustOpen={isAdjustOpen}
            onOpenAdjust={() => pushNavState(2, true)}
            onCloseAdjust={() => goBackNav(2, false)}
            onSelectPreset={handleSelectPreset}
            onChangeQuote={handleChangeQuote}
            onChangeQuoteContext={setQuoteContext}
            onSelectModel={handleSelectModel}
            onGenerateQuotes={handleGenerateQuotes}
            onUpdateStyle={handleUpdateStyle}
            onResetAutoPlacement={() => {
              if (aiPlacement) applyPlacement(aiPlacement);
            }}
            onBack={() => goBackNav(1, false)}
            onNext={() => pushNavState(3, false)}
          />
        )}

        {step === 3 && video && (
          <ExportStep
            video={video}
            quote={quote}
            style={style}
            isExporting={isExporting}
            progress={progress}
            exportResult={exportResult}
            exportError={exportError}
            onStartExport={handleStartExport}
            onBack={() => goBackNav(2, false)}
            onStartOver={handleStartOver}
          />
        )}
      </main>
    </div>
  );
}
