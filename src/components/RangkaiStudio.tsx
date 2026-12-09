"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DEFAULT_GROQ_MODEL,
  FALLBACK_AI_MODELS,
  type AiModelOption,
} from "@/lib/ai-models";
import { DEFAULT_PRESET, getPresetById } from "@/lib/presets";
import {
  ASPECT_RATIO_ORDER,
  MAX_VIDEO_DURATION_SEC,
  type AspectRatioId,
  type ExportResult,
  type PlacementPresetKey,
  type PlacementResult,
  type PresetConfig,
  type RenderProgress,
  type TextStyleState,
  type VideoSourceInfo,
} from "@/lib/types";
import { exportVideoWithOverlay } from "@/lib/video/export-engine";
import {
  extractTimelineThumbnails,
  extractVideoFrames,
  readVideoMetadata,
} from "@/lib/video/frame-extractor";
import { ExportStep } from "./ExportStep";
import { StepHeader, type EditorStep } from "./StepHeader";
import {
  StyleAndQuoteStep,
  type EditorToolId,
} from "./StyleAndQuoteStep";
import { VideoUploadStep } from "./VideoUploadStep";

const INITIAL_PRESET = DEFAULT_PRESET;

const DEFAULT_STYLE: TextStyleState = {
  presetId: INITIAL_PRESET.id,
  aspectRatio: "9:16",
  filterId: INITIAL_PRESET.filterId,
  fontId: INITIAL_PRESET.fontId,
  textColor: INITIAL_PRESET.textColor,
  backdrop: INITIAL_PRESET.backdrop,
  fontSize: 58,
  x: 50,
  y: 28,
  align: "center",
};

export function RangkaiStudio() {
  const [step, setStep] = useState<EditorStep>(1);
  const [activeTool, setActiveTool] = useState<EditorToolId | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  // Video & extracted vision frames
  const [video, setVideo] = useState<VideoSourceInfo | null>(null);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState<string | undefined>(undefined);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [frames, setFrames] = useState<string[]>([]);
  const [trimThumbnails, setTrimThumbnails] = useState<string[]>([]);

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

  // Export states
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<RenderProgress | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const analysisVersionRef = useRef(0);
  const hasVideoRef = useRef(false);
  const isExportingRef = useRef(false);
  const stepRef = useRef<EditorStep>(1);
  const activeToolRef = useRef<EditorToolId | null>(null);
  const hasManualPositionRef = useRef(false);
  const skipLeaveConfirmRef = useRef(false);
  const historyDepthRef = useRef(0);
  const placementCacheRef = useRef<Partial<Record<AspectRatioId, PlacementResult>>>({});
  const framesCacheRef = useRef<Partial<Record<AspectRatioId, string[]>>>({});

  useEffect(() => {
    hasVideoRef.current = video !== null;
  }, [video]);

  useEffect(() => {
    isExportingRef.current = isExporting;
  }, [isExporting]);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    activeToolRef.current = activeTool;
  }, [activeTool]);

  // Sync Android hardware/gesture Back button with stepper (1 <-> 2 <-> 3)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const baseState =
      window.history.state && typeof window.history.state === "object"
        ? window.history.state
        : {};
    window.history.replaceState(
      { ...baseState, rangkaiStep: 1 as EditorStep, depth: 0 },
      "",
      window.location.pathname + window.location.search
    );
    historyDepthRef.current = 0;

    const handlePopState = (event: PopStateEvent) => {
      if (isExportingRef.current) {
        const nextDepth = historyDepthRef.current + 1;
        window.history.pushState(
          {
            ...(event.state && typeof event.state === "object" ? event.state : {}),
            rangkaiStep: 3 as EditorStep,
            depth: nextDepth,
          },
          "",
          "#export"
        );
        historyDepthRef.current = nextDepth;
        return;
      }

      const state = event.state as
        | { rangkaiStep?: EditorStep; depth?: number }
        | null;

      const targetStep: EditorStep =
        state?.rangkaiStep === 2 || state?.rangkaiStep === 3
          ? hasVideoRef.current
            ? state.rangkaiStep
            : 1
          : 1;

      // On Step 2 hardware Back: first close open tool panel, or ask leave confirmation
      if (
        stepRef.current === 2 &&
        targetStep === 1 &&
        !skipLeaveConfirmRef.current
      ) {
        const currentDepth =
          typeof state?.depth === "number" ? state.depth : 0;
        window.history.pushState(
          {
            ...(state && typeof state === "object" ? state : {}),
            rangkaiStep: 2 as EditorStep,
            depth: currentDepth + 1,
          },
          "",
          "#editor"
        );
        historyDepthRef.current = currentDepth + 1;

        if (activeToolRef.current !== null) {
          setActiveTool(null);
        } else {
          setShowLeaveConfirm(true);
        }
        return;
      }

      skipLeaveConfirmRef.current = false;
      historyDepthRef.current =
        typeof state?.depth === "number"
          ? state.depth
          : Math.max(0, historyDepthRef.current - 1);

      setStep(targetStep);
      setActiveTool(null);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const pushNavState = useCallback((nextStep: EditorStep, skipPush = false) => {
    setStep(nextStep);
    setActiveTool(null);
    if (!skipPush && typeof window !== "undefined") {
      historyDepthRef.current += 1;
      const hash = nextStep === 2 ? "#editor" : nextStep === 3 ? "#export" : "";
      const prevState =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};
      window.history.pushState(
        {
          ...prevState,
          rangkaiStep: nextStep,
          depth: historyDepthRef.current,
        },
        "",
        hash || window.location.pathname + window.location.search
      );
    }
  }, []);

  const goBackNav = useCallback((fallbackStep: EditorStep) => {
    if (typeof window !== "undefined" && historyDepthRef.current > 0) {
      window.history.back();
      return;
    }
    setStep(fallbackStep);
    setActiveTool(null);
  }, []);

  const handleSelectTool = useCallback((nextTool: EditorToolId | null) => {
    setActiveTool(nextTool);
  }, []);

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

  const applyPlacement = useCallback(
    (placement: PlacementResult, key: PlacementPresetKey = "center") => {
      const target = placement.options?.[key] ?? {
        x: placement.x,
        y: placement.y,
        align: placement.align,
      };
      setStyle((prev) => ({
        ...prev,
        x: target.x,
        y: target.y,
        align: target.align,
        textColor:
          prev.backdrop === "outline" ? prev.textColor : placement.textColor,
        backdrop:
          prev.backdrop === "soft-box" || prev.backdrop === "outline"
            ? prev.backdrop
            : placement.hasShadow
              ? "shadow"
              : "none",
      }));
    },
    []
  );

  const handleSelectAiPosition = useCallback(
    (key: PlacementPresetKey) => {
      hasManualPositionRef.current = false;
      if (aiPlacement) {
        applyPlacement(aiPlacement, key);
      } else {
        const fallbackMap: Record<
          PlacementPresetKey,
          { x: number; y: number; align: TextStyleState["align"] }
        > = {
          center: { x: 50, y: 26, align: "center" },
          left: { x: 43, y: 28, align: "left" },
          right: { x: 57, y: 28, align: "right" },
        };
        const target = fallbackMap[key];
        setStyle((prev) => ({
          ...prev,
          x: target.x,
          y: target.y,
          align: target.align,
        }));
      }
      if (exportResult) {
        URL.revokeObjectURL(exportResult.url);
        setExportResult(null);
      }
    },
    [aiPlacement, applyPlacement, exportResult]
  );

  const runBackgroundAnalysis = useCallback(
    async (
      objectUrl: string,
      trimStart: number,
      clipDuration: number,
      aspectRatio: AspectRatioId = "9:16",
      applyResult = true
    ) => {
      const version = ++analysisVersionRef.current;

      // Reuse cached placement & frames for this aspect ratio if already analyzed
      const cachedPlacement = placementCacheRef.current[aspectRatio];
      const cachedFrames = framesCacheRef.current[aspectRatio];
      if (cachedPlacement) {
        if (cachedFrames) setFrames(cachedFrames);
        setAiPlacement(cachedPlacement);
        if (applyResult && !hasManualPositionRef.current) {
          applyPlacement(cachedPlacement);
        }
        return;
      }

      try {
        const extracted =
          cachedFrames && cachedFrames.length > 0
            ? cachedFrames
            : await extractVideoFrames(
                objectUrl,
                trimStart,
                clipDuration,
                aspectRatio
              );
        if (analysisVersionRef.current !== version) return;
        framesCacheRef.current[aspectRatio] = extracted;
        setFrames(extracted);

        if (extracted.length === 0) return;

        const res = await fetch("/api/ai/placement", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            frames: extracted,
            model: selectedModelRef.current,
          }),
        });
        if (analysisVersionRef.current !== version) return;
        if (!res.ok) return;

        const data = (await res.json()) as {
          placement?: PlacementResult;
          fallback?: boolean;
        };

        if (data.placement) {
          placementCacheRef.current[aspectRatio] = data.placement;
          setAiPlacement(data.placement);
          if (applyResult && !hasManualPositionRef.current) {
            applyPlacement(data.placement);
          }
        }
      } catch {
        // Keep default safe-zone placement silently
      }
    },
    [applyPlacement]
  );

  const handleSelectFile = async (file: File) => {
    setVideoError(null);
    setLoadingLabel(undefined);
    setIsLoadingVideo(true);

    // Push #editor synchronously inside the user gesture before any await
    // so Chrome's Back Button Intervention never skips the editor history entry
    let pushedOptimistically = false;
    if (typeof window !== "undefined" && stepRef.current === 1) {
      historyDepthRef.current += 1;
      const prevState =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};
      window.history.pushState(
        {
          ...prevState,
          rangkaiStep: 2 as EditorStep,
          depth: historyDepthRef.current,
        },
        "",
        "#editor"
      );
      pushedOptimistically = true;
    }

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
      hasVideoRef.current = true;
      hasManualPositionRef.current = false;
      placementCacheRef.current = {};
      framesCacheRef.current = {};
      setAiQuotes([]);
      setQuoteError(null);
      setExportError(null);
      setAiPlacement(null);
      setTrimThumbnails([]);

      // Kick off Vision Auto-Placement & filmstrip thumbnails in background
      void runBackgroundAnalysis(nextUrl, 0, clipDuration, style.aspectRatio, true);
      const currentVersion = analysisVersionRef.current;
      void extractTimelineThumbnails(nextUrl, meta.duration, 8)
        .then((thumbs) => {
          if (analysisVersionRef.current === currentVersion) {
            setTrimThumbnails(thumbs);
          }
        })
        .catch(() => undefined);
      pushNavState(2, pushedOptimistically);
    } catch (err) {
      URL.revokeObjectURL(nextUrl);
      if (pushedOptimistically && typeof window !== "undefined") {
        skipLeaveConfirmRef.current = true;
        window.history.back();
      }
      setVideoError(
        err instanceof Error
          ? err.message
          : "Gagal membuka video. Coba pilih video MP4 lain dari galeri."
      );
    } finally {
      setIsLoadingVideo(false);
      setLoadingLabel(undefined);
    }
  };

  const handleInstantCreate = async (file: File, context: string) => {
    setVideoError(null);
    setLoadingLabel("AI memilih gaya & kata...");
    setIsLoadingVideo(true);

    let pushedOptimistically = false;
    if (typeof window !== "undefined" && stepRef.current === 1) {
      historyDepthRef.current += 1;
      const prevState =
        window.history.state && typeof window.history.state === "object"
          ? window.history.state
          : {};
      window.history.pushState(
        {
          ...prevState,
          rangkaiStep: 2 as EditorStep,
          depth: historyDepthRef.current,
        },
        "",
        "#editor"
      );
      pushedOptimistically = true;
    }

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

      const extracted = await extractVideoFrames(
        nextUrl,
        0,
        clipDuration,
        "9:16"
      );

      setVideo(nextVideo);
      hasVideoRef.current = true;
      hasManualPositionRef.current = false;
      placementCacheRef.current = {};
      framesCacheRef.current = { "9:16": extracted };
      setFrames(extracted);
      setQuoteContext(context);
      setQuoteError(null);
      setExportError(null);
      setTrimThumbnails([]);

      const currentVersion = ++analysisVersionRef.current;
      void extractTimelineThumbnails(nextUrl, meta.duration, 8)
        .then((thumbs) => {
          if (analysisVersionRef.current === currentVersion) {
            setTrimThumbnails(thumbs);
          }
        })
        .catch(() => undefined);

      // Call unified Instant AI endpoint to pick Preset + Quotes + Placement in 1 shot
      try {
        const res = await fetch("/api/ai/instant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            frames: extracted,
            context,
            model: selectedModelRef.current,
          }),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            presetId?: string;
            quotes?: string[];
            placement?: PlacementResult;
          };

          const chosenPreset = getPresetById(data.presetId ?? "");
          const placement = data.placement ?? null;

          if (placement) {
            placementCacheRef.current["9:16"] = placement;
            setAiPlacement(placement);
          }

          setStyle({
            presetId: chosenPreset.id,
            aspectRatio: "9:16",
            filterId: chosenPreset.filterId,
            fontId: chosenPreset.fontId,
            textColor: chosenPreset.textColor,
            backdrop: chosenPreset.backdrop,
            fontSize: 58,
            x: placement?.options.center.x ?? 50,
            y: placement?.options.center.y ?? 26,
            align: placement?.options.center.align ?? "center",
          });

          if (Array.isArray(data.quotes) && data.quotes.length > 0) {
            setAiQuotes(data.quotes);
            setQuote(data.quotes[0]);
          }
        }
      } catch {
        // Non-fatal: still enter Step 2 cleanly with default preset
      }

      pushNavState(2, pushedOptimistically);
    } catch (err) {
      URL.revokeObjectURL(nextUrl);
      if (pushedOptimistically && typeof window !== "undefined") {
        skipLeaveConfirmRef.current = true;
        window.history.back();
      }
      setVideoError(
        err instanceof Error
          ? err.message
          : "Gagal membuka video. Coba pilih video MP4 lain dari galeri."
      );
    } finally {
      setIsLoadingVideo(false);
      setLoadingLabel(undefined);
    }
  };

  const handleChangeTrimRange = (nextStart: number, nextDuration: number) => {
    if (!video) return;
    const maxAllowedDuration = Math.min(MAX_VIDEO_DURATION_SEC, video.duration);
    const minDuration = Math.min(1, video.duration);
    const clampedDuration = Math.max(
      minDuration,
      Math.min(nextDuration, maxAllowedDuration)
    );
    const maxStart = Math.max(0, video.duration - clampedDuration);
    const clampedStart = Math.max(0, Math.min(nextStart, maxStart));

    setVideo({
      ...video,
      trimStart: Math.round(clampedStart * 10) / 10,
      clipDuration: Math.round(clampedDuration * 10) / 10,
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
    if (
      partial.x !== undefined ||
      partial.y !== undefined ||
      partial.align !== undefined
    ) {
      hasManualPositionRef.current = true;
    }
    setStyle((prev) => ({ ...prev, ...partial }));
    if (exportResult) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }
  };

  const handleCycleAspectRatio = () => {
    const idx = ASPECT_RATIO_ORDER.indexOf(style.aspectRatio);
    const nextRatio =
      ASPECT_RATIO_ORDER[(idx + 1) % ASPECT_RATIO_ORDER.length] ?? "9:16";

    setStyle((prev) => ({ ...prev, aspectRatio: nextRatio }));
    if (exportResult) {
      URL.revokeObjectURL(exportResult.url);
      setExportResult(null);
    }

    if (video) {
      void runBackgroundAnalysis(
        video.objectUrl,
        video.trimStart,
        video.clipDuration,
        nextRatio,
        !hasManualPositionRef.current
      );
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
          video.clipDuration,
          style.aspectRatio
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
    setTrimThumbnails([]);
    placementCacheRef.current = {};
    framesCacheRef.current = {};
    setQuote("");
    setQuoteContext("");
    setAiQuotes([]);
    setQuoteError(null);
    setStyle(DEFAULT_STYLE);
    setAiPlacement(null);
    setExportResult(null);
    setExportError(null);
    setProgress(null);
    setActiveTool(null);
    setStep(1);
    if (typeof window !== "undefined" && historyDepthRef.current > 0) {
      skipLeaveConfirmRef.current = true;
      window.history.go(-historyDepthRef.current);
      historyDepthRef.current = 0;
    }
  };

  const handleHeaderBack = () => {
    if (isExporting) return;
    if (step === 2) {
      if (activeTool !== null) {
        setActiveTool(null);
      } else {
        setShowLeaveConfirm(true);
      }
      return;
    }
    if (step === 3) {
      goBackNav(2);
    }
  };

  const handleConfirmLeaveStep2 = () => {
    setShowLeaveConfirm(false);
    skipLeaveConfirmRef.current = true;
    setQuote("");
    setQuoteContext("");
    setAiQuotes([]);
    setQuoteError(null);
    setStyle(DEFAULT_STYLE);
    setAiPlacement(null);
    setActiveTool(null);
    if (typeof window !== "undefined" && historyDepthRef.current > 0) {
      window.history.back();
      return;
    }
    skipLeaveConfirmRef.current = false;
    setStep(1);
  };

  const isLockedEditor = step === 2 && video !== null;

  return (
    <div
      className={`bg-background text-foreground ${
        isLockedEditor ? "flex h-dvh flex-col overflow-hidden" : "min-h-dvh"
      }`}
    >
      <StepHeader
        step={step}
        collapsed={step === 2 && activeTool !== null}
        disableBack={isExporting}
        onBack={handleHeaderBack}
        onExport={() => pushNavState(3)}
      />

      <main
        className={
          isLockedEditor
            ? "mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col overflow-hidden"
            : "mx-auto w-full max-w-md px-4 pt-4"
        }
      >
        {step === 1 && (
          <VideoUploadStep
            isLoadingVideo={isLoadingVideo}
            loadingLabel={loadingLabel}
            videoError={videoError}
            onSelectFile={handleSelectFile}
            onInstantCreate={handleInstantCreate}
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
            aiPlacement={aiPlacement}
            activeTool={activeTool}
            trimThumbnails={trimThumbnails}
            snapshotUrl={frames[0] ?? trimThumbnails[0]}
            onSelectTool={handleSelectTool}
            onChangeTrimRange={handleChangeTrimRange}
            onSelectPreset={handleSelectPreset}
            onChangeQuote={handleChangeQuote}
            onChangeQuoteContext={setQuoteContext}
            onSelectModel={handleSelectModel}
            onGenerateQuotes={handleGenerateQuotes}
            onUpdateStyle={handleUpdateStyle}
            onSelectAiPosition={handleSelectAiPosition}
            onCycleAspectRatio={handleCycleAspectRatio}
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
            onBack={() => goBackNav(2)}
            onStartOver={handleStartOver}
          />
        )}
      </main>

      <AlertDialog open={showLeaveConfirm} onOpenChange={setShowLeaveConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Keluar dari editor?</AlertDialogTitle>
            <AlertDialogDescription>
              Perubahan tidak akan tersimpan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmLeaveStep2}>
              Keluar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
