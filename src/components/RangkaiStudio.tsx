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
  hasAspectMismatch,
  MAX_VIDEO_DURATION_SEC,
  type AspectRatioId,
  type ExportResult,
  type PlacementOptionIndex,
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
import { InstantFormStep, InstantPreviewStep } from "./InstantFlowSteps";
import { StepHeader, type AppScreen } from "./StepHeader";
import {
  StyleAndQuoteStep,
  type EditorToolId,
} from "./StyleAndQuoteStep";
import { VideoUploadStep } from "./VideoUploadStep";

const INITIAL_PRESET = DEFAULT_PRESET;

const DEFAULT_STYLE: TextStyleState = {
  presetId: INITIAL_PRESET.id,
  aspectRatio: "9:16",
  videoFit: "cover",
  filterId: INITIAL_PRESET.filterId,
  fontId: INITIAL_PRESET.fontId,
  textColor: INITIAL_PRESET.textColor,
  backdrop: INITIAL_PRESET.backdrop,
  fontSize: 42,
  x: 50,
  y: 28,
  align: "center",
};

export function RangkaiStudio() {
  const [screenStack, setScreenStack] = useState<AppScreen[]>(["home"]);
  const screen: AppScreen = screenStack[screenStack.length - 1] ?? "home";
  const [activeTool, setActiveTool] = useState<EditorToolId | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  // Instant AI form state
  const [instantFile, setInstantFile] = useState<File | null>(null);
  const [instantThumbnailUrl, setInstantThumbnailUrl] = useState<string | null>(
    null
  );
  const [instantContext, setInstantContext] = useState("");
  const [isInstantProcessing, setIsInstantProcessing] = useState(false);
  const [instantError, setInstantError] = useState<string | null>(null);

  // Video & extracted vision frames
  const [video, setVideo] = useState<VideoSourceInfo | null>(null);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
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
  const isExportingRef = useRef(false);
  const isInstantProcessingRef = useRef(false);
  const stackRef = useRef<AppScreen[]>(["home"]);
  const activeToolRef = useRef<EditorToolId | null>(null);
  const hasInstantDraftRef = useRef(false);
  const hasManualPositionRef = useRef(false);
  const historyDepthRef = useRef(0);
  const ignorePopCountRef = useRef(0);
  const pendingLeaveConfirmRef = useRef(false);
  const placementCacheRef = useRef<Partial<Record<AspectRatioId, PlacementResult>>>({});
  const framesCacheRef = useRef<Partial<Record<AspectRatioId, string[]>>>({});
  const seenQuotesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    isExportingRef.current = isExporting;
  }, [isExporting]);

  useEffect(() => {
    isInstantProcessingRef.current = isInstantProcessing;
  }, [isInstantProcessing]);

  useEffect(() => {
    stackRef.current = screenStack;
  }, [screenStack]);

  useEffect(() => {
    activeToolRef.current = activeTool;
  }, [activeTool]);

  useEffect(() => {
    hasInstantDraftRef.current =
      instantFile !== null || instantContext.trim().length > 0;
  }, [instantFile, instantContext]);

  const pushHistoryEntry = useCallback(() => {
    if (typeof window === "undefined") return;
    const nextDepth = historyDepthRef.current + 1;
    historyDepthRef.current = nextDepth;
    const baseState =
      window.history.state && typeof window.history.state === "object"
        ? window.history.state
        : {};
    window.history.pushState({ ...baseState, rangkaiDepth: nextDepth }, "");
  }, []);

  const rewindHistory = useCallback((steps: number) => {
    if (typeof window === "undefined" || steps <= 0) return;
    const clamped = Math.min(steps, historyDepthRef.current);
    if (clamped <= 0) return;
    historyDepthRef.current -= clamped;
    ignorePopCountRef.current += 1;
    window.history.go(-clamped);
  }, []);

  const resetInstantForm = useCallback(() => {
    setInstantFile(null);
    setInstantThumbnailUrl(null);
    setInstantContext("");
    setInstantError(null);
  }, []);

  const handleSelectInstantFile = useCallback(async (file: File) => {
    setInstantFile(file);
    setInstantThumbnailUrl(null);
    setInstantError(null);

    const tempUrl = URL.createObjectURL(file);
    try {
      const meta = await readVideoMetadata(tempUrl);
      if (meta.duration > 0) {
        const thumbs = await extractTimelineThumbnails(tempUrl, meta.duration, 1);
        if (thumbs[0]) {
          setInstantThumbnailUrl(thumbs[0]);
        }
      }
    } catch {
      // Non-fatal: fallback icon shows cleanly in card
    } finally {
      URL.revokeObjectURL(tempUrl);
    }
  }, []);

  const commitPopOneScreen = useCallback(() => {
    const currentStack = stackRef.current;
    if (currentStack.length <= 1) return;
    const top = currentStack[currentStack.length - 1];
    const nextStack = currentStack.slice(0, -1);
    const nextTop = nextStack[nextStack.length - 1] ?? "home";
    if (top === "instant-form" && nextTop === "home") {
      resetInstantForm();
    }
    stackRef.current = nextStack;
    setScreenStack(nextStack);
    activeToolRef.current = null;
    setActiveTool(null);
  }, [resetInstantForm]);

  // 1-to-1 gesture-backed SPA history stack (immune to Chrome Back Button Intervention)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const handlePopState = () => {
      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        return;
      }

      historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);

      // Block accidental Back while rendering or running Instant AI
      if (isExportingRef.current || isInstantProcessingRef.current) {
        pushHistoryEntry();
        return;
      }

      // If leave dialog was already open and user pressed hardware Back again, treat as leave
      if (pendingLeaveConfirmRef.current) {
        pendingLeaveConfirmRef.current = false;
        setShowLeaveConfirm(false);
        commitPopOneScreen();
        return;
      }

      const currentStack = stackRef.current;
      const top = currentStack[currentStack.length - 1] ?? "home";

      // 1. Close open bottom tool panel without calling pushState in popstate
      if (top === "editor" && activeToolRef.current !== null) {
        activeToolRef.current = null;
        setActiveTool(null);
        return;
      }

      // 2. Guard leaving Editor (to Home), Instant Preview, or filled Instant Form
      // Browser is already 1 step back; Batal restores entry inside a real user tap.
      if (
        (top === "editor" &&
          currentStack.length === 2 &&
          currentStack[0] === "home") ||
        top === "instant-preview" ||
        (top === "instant-form" && hasInstantDraftRef.current)
      ) {
        pendingLeaveConfirmRef.current = true;
        setShowLeaveConfirm(true);
        return;
      }

      // 3. Normal screen pop (no pushState inside popstate)
      commitPopOneScreen();
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [commitPopOneScreen, pushHistoryEntry]);

  const pushScreen = useCallback(
    (nextScreen: AppScreen, alreadyPushedHistory = false) => {
      const nextStack = [...stackRef.current, nextScreen];
      stackRef.current = nextStack;
      setScreenStack(nextStack);
      activeToolRef.current = null;
      setActiveTool(null);
      if (!alreadyPushedHistory) {
        pushHistoryEntry();
      }
    },
    [pushHistoryEntry]
  );

  const handleSelectTool = useCallback(
    (nextTool: EditorToolId | null) => {
      const currentTool = activeToolRef.current;
      if (nextTool === currentTool) return;

      // Opening a panel from closed state pushes 1 real gesture-backed history entry
      if (currentTool === null && nextTool !== null) {
        pushHistoryEntry();
        activeToolRef.current = nextTool;
        setActiveTool(nextTool);
        return;
      }

      // Closing an open panel via UI rewinds that 1 history entry so hardware Back stays synced
      if (currentTool !== null && nextTool === null) {
        if (typeof window !== "undefined" && historyDepthRef.current > 0) {
          window.history.back();
        } else {
          activeToolRef.current = null;
          setActiveTool(null);
        }
        return;
      }

      // Switching directly between two open panels keeps history depth unchanged
      activeToolRef.current = nextTool;
      setActiveTool(nextTool);
    },
    [pushHistoryEntry]
  );

  // Sync ref with state
  useEffect(() => {
    selectedModelRef.current = selectedModel;
  }, [selectedModel]);

  // Track online/offline connectivity reactively for offline PWA mode
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncConnectivity = () => setIsOffline(!navigator.onLine);
    syncConnectivity();
    window.addEventListener("online", syncConnectivity);
    window.addEventListener("offline", syncConnectivity);
    return () => {
      window.removeEventListener("online", syncConnectivity);
      window.removeEventListener("offline", syncConnectivity);
    };
  }, []);

  // Fetch dynamic Groq models list when online
  useEffect(() => {
    if (isOffline) {
      setIsLoadingModels(false);
      return;
    }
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
  }, [isOffline]);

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
    (placement: PlacementResult, index: PlacementOptionIndex = 0) => {
      const target = placement.options[index] ?? placement.options[0];
      if (!target) return;
      setStyle((prev) => ({
        ...prev,
        x: target.x,
        y: target.y,
        align: target.align,
      }));
    },
    []
  );

  const handleSelectAiPosition = useCallback(
    (index: PlacementOptionIndex) => {
      hasManualPositionRef.current = false;
      if (aiPlacement) {
        applyPlacement(aiPlacement, index);
      } else {
        const fallbackList: Array<{
          x: number;
          y: number;
          align: TextStyleState["align"];
        }> = [
          { x: 50, y: 24, align: "center" },
          { x: 42, y: 34, align: "left" },
          { x: 50, y: 68, align: "center" },
        ];
        const target = fallbackList[index] ?? fallbackList[0];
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
        if (typeof navigator !== "undefined" && !navigator.onLine) return;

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
    setIsLoadingVideo(true);

    // Push history entry synchronously inside file-pick change event so Chrome never skips it
    let pushedEntry = false;
    if (stackRef.current.length === 1) {
      pushHistoryEntry();
      pushedEntry = true;
    }

    const nextUrl = URL.createObjectURL(file);
    try {
      const meta = await readVideoMetadata(nextUrl);
      if (meta.duration <= 0) {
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
      hasManualPositionRef.current = false;
      placementCacheRef.current = {};
      framesCacheRef.current = {};
      setStyle({
        ...DEFAULT_STYLE,
        videoFit: hasAspectMismatch(meta.width, meta.height, "9:16")
          ? "blur-fill"
          : "cover",
      });
      setQuote("");
      setQuoteContext("");
      setAiQuotes([]);
      seenQuotesRef.current = new Set();
      setQuoteError(null);
      setExportError(null);
      setAiPlacement(null);
      setTrimThumbnails([]);

      // Kick off Vision Auto-Placement & filmstrip thumbnails in background
      void runBackgroundAnalysis(nextUrl, 0, clipDuration, "9:16", true);
      const currentVersion = analysisVersionRef.current;
      void extractTimelineThumbnails(nextUrl, meta.duration, 8)
        .then((thumbs) => {
          if (analysisVersionRef.current === currentVersion) {
            setTrimThumbnails(thumbs);
          }
        })
        .catch(() => undefined);

      const nextStack: AppScreen[] = ["home", "editor"];
      stackRef.current = nextStack;
      setScreenStack(nextStack);
      activeToolRef.current = null;
      setActiveTool(null);
    } catch (err) {
      URL.revokeObjectURL(nextUrl);
      if (pushedEntry) {
        rewindHistory(1);
      }
      setVideoError(
        err instanceof Error
          ? err.message
          : "Gagal membuka video. Coba pilih video MP4 lain dari galeri."
      );
    } finally {
      setIsLoadingVideo(false);
    }
  };

  const handleRunInstantAi = async () => {
    if (!instantFile || isInstantProcessing) return;
    if (isOffline || (typeof navigator !== "undefined" && !navigator.onLine)) {
      setInstantError(
        "Sedang offline. Fitur AI membutuhkan koneksi internet."
      );
      return;
    }
    setInstantError(null);
    setIsInstantProcessing(true);

    // Push history entry synchronously inside tap BEFORE await so Chrome never skips it
    pushHistoryEntry();

    const nextUrl = URL.createObjectURL(instantFile);
    let urlTransferred = false;
    try {
      const meta = await readVideoMetadata(nextUrl);
      if (meta.duration <= 0) {
        throw new Error("Video tidak memiliki durasi yang valid.");
      }

      const clipDuration = Math.min(meta.duration, MAX_VIDEO_DURATION_SEC);
      const extracted = await extractVideoFrames(
        nextUrl,
        0,
        clipDuration,
        "9:16"
      );

      if (extracted.length === 0) {
        throw new Error("Gagal membaca cuplikan gambar dari video.");
      }

      const res = await fetch("/api/ai/instant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frames: extracted,
          context: instantContext.trim(),
          model: selectedModelRef.current,
        }),
      });

      const data = (await res.json()) as {
        presetId?: string;
        quotes?: string[];
        placement?: PlacementResult;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(
          data.error ?? "Gagal memproses video dengan AI. Silakan coba lagi."
        );
      }

      if (video?.objectUrl) {
        URL.revokeObjectURL(video.objectUrl);
      }
      if (exportResult?.url) {
        URL.revokeObjectURL(exportResult.url);
        setExportResult(null);
      }

      const nextVideo: VideoSourceInfo = {
        file: instantFile,
        objectUrl: nextUrl,
        duration: meta.duration,
        width: meta.width,
        height: meta.height,
        trimStart: 0,
        clipDuration,
      };

      const chosenPreset = getPresetById(data.presetId ?? "");
      const placement = data.placement ?? null;

      urlTransferred = true;
      setVideo(nextVideo);
      hasManualPositionRef.current = false;
      placementCacheRef.current = placement ? { "9:16": placement } : {};
      framesCacheRef.current = { "9:16": extracted };
      setFrames(extracted);
      setAiPlacement(placement);
      setQuoteContext(instantContext.trim());
      setQuoteError(null);
      setExportError(null);
      setTrimThumbnails([]);

      const primaryOption = placement?.options[0];
      setStyle({
        presetId: chosenPreset.id,
        aspectRatio: "9:16",
        videoFit: hasAspectMismatch(meta.width, meta.height, "9:16")
          ? "blur-fill"
          : "cover",
        filterId: chosenPreset.filterId,
        fontId: chosenPreset.fontId,
        textColor: chosenPreset.textColor,
        backdrop: chosenPreset.backdrop,
        fontSize: 42,
        x: primaryOption?.x ?? 50,
        y: primaryOption?.y ?? 24,
        align: primaryOption?.align ?? "center",
      });

      if (Array.isArray(data.quotes) && data.quotes.length > 0) {
        setAiQuotes(data.quotes);
        setQuote(data.quotes[0]);
        seenQuotesRef.current = new Set(data.quotes);
      } else {
        setAiQuotes([]);
        setQuote("");
        seenQuotesRef.current = new Set();
      }

      const currentVersion = ++analysisVersionRef.current;
      void extractTimelineThumbnails(nextUrl, meta.duration, 8)
        .then((thumbs) => {
          if (analysisVersionRef.current === currentVersion) {
            setTrimThumbnails(thumbs);
          }
        })
        .catch(() => undefined);

      pushScreen("instant-preview", true);
    } catch (err) {
      if (!urlTransferred) {
        URL.revokeObjectURL(nextUrl);
      }
      rewindHistory(1);
      setInstantError(
        err instanceof Error
          ? err.message
          : "Gagal memproses video dengan AI. Silakan coba lagi."
      );
    } finally {
      setIsInstantProcessing(false);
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
    const nextVideoFit =
      video && hasAspectMismatch(video.width, video.height, nextRatio)
        ? "blur-fill"
        : "cover";

    setStyle((prev) => ({
      ...prev,
      aspectRatio: nextRatio,
      videoFit: nextVideoFit,
    }));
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

  const handleToggleVideoFit = () => {
    setStyle((prev) => ({
      ...prev,
      videoFit: prev.videoFit === "blur-fill" ? "cover" : "blur-fill",
    }));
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

  const handleGenerateQuotes = async (replaceCurrentQuote = false): Promise<boolean> => {
    if (!video) return false;
    if (isOffline || (typeof navigator !== "undefined" && !navigator.onLine)) {
      setQuoteError("Sedang offline. Fitur AI membutuhkan koneksi internet.");
      return false;
    }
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

      const excludeQuotes = Array.from(seenQuotesRef.current);

      const res = await fetch("/api/ai/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: quoteContext,
          frames: currentFrames,
          model: selectedModel,
          excludeQuotes,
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

      for (const q of data.quotes) {
        seenQuotesRef.current.add(q);
      }

      setAiQuotes(data.quotes);
      if (replaceCurrentQuote || !quote.trim()) {
        setQuote(data.quotes[0]);
        if (exportResult) {
          URL.revokeObjectURL(exportResult.url);
          setExportResult(null);
        }
      }
      return true;
    } catch (err) {
      setQuoteError(
        err instanceof Error
          ? err.message
          : "Gagal menghubungi AI. Silakan coba lagi atau tulis sendiri."
      );
      return false;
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

  const resetWorkspaceToHome = useCallback(
    (shouldRewindHistory: boolean) => {
      if (video?.objectUrl) URL.revokeObjectURL(video.objectUrl);
      if (exportResult?.url) URL.revokeObjectURL(exportResult.url);
      setVideo(null);
      resetInstantForm();
      setFrames([]);
      setTrimThumbnails([]);
      placementCacheRef.current = {};
      framesCacheRef.current = {};
      setQuote("");
      setQuoteContext("");
      setAiQuotes([]);
      seenQuotesRef.current = new Set();
      setQuoteError(null);
      setStyle(DEFAULT_STYLE);
      setAiPlacement(null);
      setExportResult(null);
      setExportError(null);
      setProgress(null);
      activeToolRef.current = null;
      setActiveTool(null);
      stackRef.current = ["home"];
      setScreenStack(["home"]);
      if (shouldRewindHistory && historyDepthRef.current > 0) {
        rewindHistory(historyDepthRef.current);
      }
    },
    [exportResult?.url, resetInstantForm, rewindHistory, video?.objectUrl]
  );

  const handleStartOver = () => {
    resetWorkspaceToHome(true);
  };

  const handleHeaderBack = () => {
    if (isExporting || isInstantProcessing) return;
    if (typeof window !== "undefined" && historyDepthRef.current > 0) {
      window.history.back();
      return;
    }
    commitPopOneScreen();
  };

  const handleCancelLeave = () => {
    setShowLeaveConfirm(false);
    if (pendingLeaveConfirmRef.current) {
      pendingLeaveConfirmRef.current = false;
      // Restore the popped history entry synchronously inside the user's Batal tap
      pushHistoryEntry();
    }
  };

  const handleConfirmLeave = () => {
    pendingLeaveConfirmRef.current = false;
    setShowLeaveConfirm(false);
    if (screen === "instant-preview" || screen === "instant-form") {
      commitPopOneScreen();
      return;
    }
    // Leaving Editor directly back to Home: browser is already at depth 0
    resetWorkspaceToHome(false);
  };

  const isLockedViewport =
    screen === "instant-form" ||
    ((screen === "editor" ||
      screen === "instant-preview" ||
      screen === "export") &&
      video !== null);

  return (
    <div
      className={`bg-background text-foreground ${
        isLockedViewport ? "flex h-dvh flex-col overflow-hidden" : "min-h-dvh"
      }`}
    >
      <StepHeader
        screen={screen}
        collapsed={screen === "editor" && activeTool !== null}
        disableBack={isExporting || isInstantProcessing}
        disableActions={isGeneratingQuotes}
        onBack={handleHeaderBack}
        onExport={() => pushScreen("export")}
        onAdjustInEditor={() => pushScreen("editor")}
        onContinueToExport={() => pushScreen("export")}
      />

      <main
        className={
          isLockedViewport
            ? "mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col overflow-hidden"
            : "mx-auto w-full max-w-md px-4 pt-4"
        }
      >
        {screen === "home" && (
          <VideoUploadStep
            isLoadingVideo={isLoadingVideo}
            isOffline={isOffline}
            videoError={videoError}
            onSelectFile={handleSelectFile}
            onOpenInstantFlow={() => {
              setInstantError(null);
              pushScreen("instant-form");
            }}
          />
        )}

        {screen === "instant-form" && (
          <InstantFormStep
            selectedFile={instantFile}
            thumbnailUrl={instantThumbnailUrl}
            context={instantContext}
            aiModels={aiModels}
            defaultModel={defaultModel}
            selectedModel={selectedModel}
            isLoadingModels={isLoadingModels}
            isProcessing={isInstantProcessing}
            isOffline={isOffline}
            error={instantError}
            onSelectFile={handleSelectInstantFile}
            onChangeContext={setInstantContext}
            onSelectModel={handleSelectModel}
            onSubmit={handleRunInstantAi}
          />
        )}

        {screen === "instant-preview" && video && (
          <InstantPreviewStep
            video={video}
            quote={quote}
            quoteContext={quoteContext}
            aiQuotes={aiQuotes}
            aiModels={aiModels}
            defaultModel={defaultModel}
            selectedModel={selectedModel}
            isLoadingModels={isLoadingModels}
            isGeneratingQuotes={isGeneratingQuotes}
            isOffline={isOffline}
            quoteError={quoteError}
            style={style}
            onSelectQuote={handleChangeQuote}
            onChangeQuoteContext={(ctx) => {
              setQuoteContext(ctx);
              setInstantContext(ctx);
            }}
            onSelectModel={handleSelectModel}
            onRegenerateQuotes={() => handleGenerateQuotes(true)}
          />
        )}

        {screen === "editor" && video && (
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
            isOffline={isOffline}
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
            onGenerateQuotes={() => void handleGenerateQuotes(false)}
            onUpdateStyle={handleUpdateStyle}
            onSelectAiPosition={handleSelectAiPosition}
            onCycleAspectRatio={handleCycleAspectRatio}
            onToggleVideoFit={handleToggleVideoFit}
          />
        )}

        {screen === "export" && video && (
          <ExportStep
            video={video}
            quote={quote}
            style={style}
            isExporting={isExporting}
            progress={progress}
            exportResult={exportResult}
            exportError={exportError}
            onStartExport={handleStartExport}
            onStartOver={handleStartOver}
          />
        )}
      </main>

      <AlertDialog
        open={showLeaveConfirm}
        onOpenChange={(open) => {
          if (!open) {
            handleCancelLeave();
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {screen === "instant-preview"
                ? "Kembali ke formulir?"
                : screen === "instant-form"
                  ? "Keluar dari halaman ini?"
                  : "Keluar dari editor?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {screen === "instant-preview"
                ? "Hasil preview AI saat ini tidak akan tersimpan."
                : "Perubahan tidak akan tersimpan."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelLeave}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmLeave}>
              Keluar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
