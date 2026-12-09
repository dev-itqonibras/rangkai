"use client";

import { useEffect, useRef, useState } from "react";
import {
  Blend,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Ratio,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { FILTER_OPTIONS, FONT_OPTIONS } from "@/lib/presets";
import {
  ASPECT_RATIOS,
  hasAspectMismatch,
  type TextStyleState,
  type VideoSourceInfo,
} from "@/lib/types";
import {
  drawQuoteText,
  isDarkHexColor,
  TEXT_BOX_WIDTH_RATIO,
} from "@/lib/video/canvas-renderer";

interface VideoPreviewProps {
  video: VideoSourceInfo;
  quote: string;
  placeholderQuote?: string;
  style: TextStyleState;
  interactiveDrag?: boolean;
  isTextSelected?: boolean;
  onSelectText?: () => void;
  onChangePosition?: (x: number, y: number) => void;
  onCycleAspectRatio?: () => void;
  onToggleVideoFit?: () => void;
  fillHeight?: boolean;
  isTrimming?: boolean;
  trimPreviewTime?: number | null;
  trimRevision?: number;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

/**
 * Lightweight low-res blurred background canvas synced directly to the active <video>
 * so there is zero playback desync and zero extra hardware video decoder overhead on mobile.
 */
function BlurredVideoBackdrop({
  videoRef,
  cssFilter,
  active,
}: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cssFilter: string;
  active: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    let rafId = 0;

    const paint = () => {
      const vid = videoRef.current;
      const canvas = canvasRef.current;
      if (vid && canvas && vid.readyState >= 2 && vid.videoWidth > 0) {
        const ctx = canvas.getContext("2d", { alpha: false });
        if (ctx) {
          const cw = canvas.width;
          const ch = canvas.height;
          const vw = vid.videoWidth;
          const vh = vid.videoHeight;
          const srcRatio = vw / vh;
          const dstRatio = cw / ch;

          let sx = 0;
          let sy = 0;
          let sw = vw;
          let sh = vh;
          if (srcRatio > dstRatio) {
            sw = vh * dstRatio;
            sx = (vw - sw) / 2;
          } else {
            sh = vw / dstRatio;
            sy = (vh - sh) / 2;
          }
          ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, cw, ch);
        }
      }
      rafId = window.requestAnimationFrame(paint);
    };

    rafId = window.requestAnimationFrame(paint);
    return () => window.cancelAnimationFrame(rafId);
  }, [videoRef, active]);

  if (!active) return null;

  const baseFilter = cssFilter !== "none" ? `${cssFilter} ` : "";

  return (
    <canvas
      ref={canvasRef}
      width={120}
      height={214}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover"
      style={{
        filter: `${baseFilter}blur(16px) brightness(0.72)`,
      }}
    />
  );
}

/**
 * Renders the exact Canvas 2D Instagram merged-backdrop + quote text onto a DPR-scaled
 * overlay canvas so live preview matches exported MP4 1:1 with zero seams or gaps.
 */
function SoftBoxCanvasOverlay({
  text,
  style,
  stageWidth,
  stageHeight,
}: {
  text: string;
  style: TextStyleState;
  stageWidth: number;
  stageHeight: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || stageWidth <= 0 || stageHeight <= 0) return;

    const render = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(stageWidth * dpr);
      const h = Math.round(stageHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      drawQuoteText(ctx, text, style, w, h);
    };

    render();
    let active = true;
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => {
        if (active) render();
      });
    }
    return () => {
      active = false;
    };
  }, [text, style, stageWidth, stageHeight]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}

export function VideoPreview({
  video,
  quote,
  placeholderQuote,
  style,
  interactiveDrag = false,
  isTextSelected = false,
  onSelectText,
  onChangePosition,
  onCycleAspectRatio,
  onToggleVideoFit,
  fillHeight = false,
  isTrimming = false,
  trimPreviewTime = null,
  trimRevision = 0,
}: VideoPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fullscreenStageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fullscreenVideoRef = useRef<HTMLVideoElement>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const fullscreenScrubberRef = useRef<HTMLDivElement>(null);

  const [containerSize, setContainerSize] = useState({ width: 240, height: 427 });
  const [fullscreenSize, setFullscreenSize] = useState({ width: 360, height: 640 });
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isDraggingText, setIsDraggingText] = useState(false);
  const [snappedCenter, setSnappedCenter] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentOffset, setCurrentOffset] = useState(0);

  const filterOption = FILTER_OPTIONS[style.filterId] ?? FILTER_OPTIONS.original;
  const fontOption = FONT_OPTIONS[style.fontId];
  const ratioSpec = ASPECT_RATIOS[style.aspectRatio] ?? ASPECT_RATIOS["9:16"];
  const ratioMismatch = hasAspectMismatch(
    video.width,
    video.height,
    style.aspectRatio
  );
  const useBlurFill = style.videoFit === "blur-fill" && ratioMismatch;
  const clipDuration = Math.max(0.1, video.clipDuration);

  // Measure normal preview container size for 1:1 font & backdrop scaling
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Measure fullscreen stage size when open
  useEffect(() => {
    if (!isFullscreen) return;
    const el = fullscreenStageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFullscreenSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isFullscreen]);

  // Close fullscreen on Escape
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  // Sync normal vs fullscreen video playback
  useEffect(() => {
    const activeVid = isFullscreen ? fullscreenVideoRef.current : videoRef.current;
    const inactiveVid = isFullscreen ? videoRef.current : fullscreenVideoRef.current;

    if (inactiveVid && !inactiveVid.paused) {
      inactiveVid.pause();
    }

    if (!activeVid) return;

    const targetTime = video.trimStart + currentOffset;
    if (Math.abs(activeVid.currentTime - targetTime) > 0.15) {
      activeVid.currentTime = targetTime;
    }
    activeVid.muted = isMuted;

    if (isPlaying && !isScrubbing) {
      activeVid.play().catch(() => setIsPlaying(false));
    } else {
      activeVid.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen]);

  const prevTrimmingRef = useRef(false);

  // Pause & scrub live while dragging trimmer; restart from 0:00 (trimStart) once released
  useEffect(() => {
    const vid = isFullscreen ? fullscreenVideoRef.current : videoRef.current;
    if (!vid) {
      prevTrimmingRef.current = isTrimming;
      return;
    }

    if (isTrimming) {
      if (!vid.paused) vid.pause();
      if (typeof trimPreviewTime === "number") {
        vid.currentTime = trimPreviewTime;
        setCurrentOffset(
          Math.max(0, Math.min(clipDuration, trimPreviewTime - video.trimStart))
        );
      }
    } else if (prevTrimmingRef.current) {
      vid.currentTime = video.trimStart;
      setCurrentOffset(0);
      vid
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }

    prevTrimmingRef.current = isTrimming;
  }, [isTrimming, trimPreviewTime, video.trimStart, clipDuration, isFullscreen]);

  // Restart from 0:00 (trimStart) when auto-duration button (15d/30d/60d/90d) is pressed
  useEffect(() => {
    if (trimRevision === 0 || isTrimming) return;
    const vid = isFullscreen ? fullscreenVideoRef.current : videoRef.current;
    if (!vid) return;
    vid.currentTime = video.trimStart;
    setCurrentOffset(0);
    vid
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimRevision]);

  // Keep active video looping inside [trimStart, trimStart + clipDuration] & track time
  useEffect(() => {
    const vid = isFullscreen ? fullscreenVideoRef.current : videoRef.current;
    if (!vid) return;

    const handleTimeUpdate = () => {
      if (isScrubbing || isTrimming) return;
      const end = video.trimStart + clipDuration;
      if (vid.currentTime < video.trimStart || vid.currentTime >= end - 0.08) {
        vid.currentTime = video.trimStart;
        setCurrentOffset(0);
      } else {
        setCurrentOffset(Math.max(0, vid.currentTime - video.trimStart));
      }
    };

    const handleLoaded = () => {
      vid.currentTime = video.trimStart + currentOffset;
      vid.muted = isMuted;
      if (isPlaying && !isTrimming) {
        vid.play().catch(() => setIsPlaying(false));
      }
    };

    vid.addEventListener("timeupdate", handleTimeUpdate);
    vid.addEventListener("loadeddata", handleLoaded);

    if (vid.readyState >= 2 && !isScrubbing && !isTrimming) {
      const end = video.trimStart + clipDuration;
      if (vid.currentTime < video.trimStart || vid.currentTime >= end) {
        vid.currentTime = video.trimStart;
        setCurrentOffset(0);
      }
    }

    return () => {
      vid.removeEventListener("timeupdate", handleTimeUpdate);
      vid.removeEventListener("loadeddata", handleLoaded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    video.objectUrl,
    video.trimStart,
    clipDuration,
    isFullscreen,
    isScrubbing,
    isTrimming,
  ]);

  const getActiveVideo = () =>
    isFullscreen ? fullscreenVideoRef.current : videoRef.current;

  const togglePlay = () => {
    const vid = getActiveVideo();
    if (!vid) return;
    if (vid.paused) {
      vid.play().then(() => setIsPlaying(true)).catch(() => undefined);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (videoRef.current) videoRef.current.muted = next;
    if (fullscreenVideoRef.current) fullscreenVideoRef.current.muted = next;
  };

  const seekToRatio = (ratio: number) => {
    const clamped = Math.min(1, Math.max(0, ratio));
    const nextOffset = clamped * clipDuration;
    setCurrentOffset(nextOffset);
    const vid = getActiveVideo();
    if (vid) {
      vid.currentTime = video.trimStart + nextOffset;
    }
  };

  const makeScrubberHandlers = (
    ref: React.RefObject<HTMLDivElement | null>
  ) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      const el = ref.current;
      if (!el) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setIsScrubbing(true);
      const vid = getActiveVideo();
      if (vid && !vid.paused) vid.pause();
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        seekToRatio((e.clientX - rect.left) / rect.width);
      }
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isScrubbing) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        seekToRatio((e.clientX - rect.left) / rect.width);
      }
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isScrubbing) return;
      e.currentTarget.releasePointerCapture(e.pointerId);
      setIsScrubbing(false);
      const vid = getActiveVideo();
      if (vid && isPlaying) {
        vid.play().catch(() => undefined);
      }
    },
  });

  const updatePointerCoords = (clientX: number, clientY: number) => {
    if (!containerRef.current || !onChangePosition) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const rawX = ((clientX - rect.left) / rect.width) * 100;
    const rawY = ((clientY - rect.top) / rect.height) * 100;

    const snapX = Math.abs(rawX - 50) <= 2.5;
    const snapY = Math.abs(rawY - 50) <= 2.5;
    setSnappedCenter({ x: snapX, y: snapY });

    const clampedX = snapX ? 50 : Math.round(Math.min(72, Math.max(28, rawX)));
    const clampedY = snapY ? 50 : Math.round(Math.min(86, Math.max(12, rawY)));
    onChangePosition(clampedX, clampedY);
  };

  const handleTextPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveDrag || !onChangePosition) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelectText?.();
    setIsDraggingText(true);
    updatePointerCoords(e.clientX, e.clientY);
  };

  const handleTextPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingText || !interactiveDrag) return;
    e.preventDefault();
    updatePointerCoords(e.clientX, e.clientY);
  };

  const handleTextPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingText) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDraggingText(false);
    setSnappedCenter({ x: false, y: false });
  };

  const darkText = isDarkHexColor(style.textColor);
  const progressPercent = Math.min(100, Math.max(0, (currentOffset / clipDuration) * 100));

  const renderQuoteOverlay = (
    stageWidth: number,
    stageHeight: number,
    allowDrag: boolean
  ) => {
    const hasRealQuote = quote.trim().length > 0;
    const displayText = hasRealQuote ? quote : placeholderQuote?.trim() ?? "";
    if (displayText.length === 0) return null;

    const isPlaceholder = !hasRealQuote;
    const scaleRatio = stageWidth / 1080;
    const computedFontSize = Math.max(
      5,
      Math.round(style.fontSize * fontOption.scaleFactor * scaleRatio * 10) / 10
    );
    const strokeWidthPx = Math.max(1.2, Math.round(computedFontSize * 0.085 * 10) / 10);
    const strokeColor = darkText
      ? "rgba(255, 255, 255, 0.92)"
      : "rgba(0, 0, 0, 0.92)";

    const posX = isPlaceholder ? 50 : style.x;
    const posY = isPlaceholder ? 50 : style.y;
    const textAlign = isPlaceholder ? "center" : style.align;
    const canDrag = allowDrag && !isPlaceholder;
    const useCanvasSoftBox = style.backdrop === "soft-box";
    const effectiveStyle: TextStyleState = isPlaceholder
      ? { ...style, x: 50, y: 50, align: "center" }
      : style;

    const handleTextKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (!canDrag || !onChangePosition) return;
      const step = 2;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onSelectText?.();
        onChangePosition(Math.max(28, Math.round(style.x - step)), style.y);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onSelectText?.();
        onChangePosition(Math.min(72, Math.round(style.x + step)), style.y);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        onSelectText?.();
        onChangePosition(style.x, Math.max(12, Math.round(style.y - step)));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        onSelectText?.();
        onChangePosition(style.x, Math.min(86, Math.round(style.y + step)));
      }
    };

    return (
      <>
        {useCanvasSoftBox && (
          <SoftBoxCanvasOverlay
            text={displayText}
            style={effectiveStyle}
            stageWidth={stageWidth}
            stageHeight={stageHeight}
          />
        )}

        <div
          role={canDrag ? "group" : undefined}
          tabIndex={canDrag ? 0 : undefined}
          aria-label={
            canDrag
              ? "Posisi teks quote. Geser atau tekan tombol panah untuk memindahkan."
              : undefined
          }
          onKeyDown={canDrag ? handleTextKeyDown : undefined}
          onPointerDown={canDrag ? handleTextPointerDown : undefined}
          onPointerMove={canDrag ? handleTextPointerMove : undefined}
          onPointerUp={canDrag ? handleTextPointerUp : undefined}
          onPointerCancel={canDrag ? handleTextPointerUp : undefined}
          className={`absolute select-none outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring ${
            canDrag
              ? isDraggingText
                ? "cursor-grabbing touch-none ring-1 ring-primary"
                : isTextSelected
                  ? "cursor-grab touch-none ring-1 ring-primary/85"
                  : "cursor-grab touch-none"
              : "pointer-events-none"
          }`}
          style={{
            left: `${posX}%`,
            top: `${posY}%`,
            transform: "translate(-50%, -50%)",
            width: `${TEXT_BOX_WIDTH_RATIO * 100}%`,
            textAlign,
          }}
        >
          <div
            className={`max-w-full whitespace-pre-wrap break-words ${
              useCanvasSoftBox ? "opacity-0" : ""
            }`}
            style={{
              fontFamily: fontOption.fontFamily,
              fontWeight: fontOption.weight,
              fontSize: `${computedFontSize}px`,
              lineHeight: fontOption.lineHeight,
              color: style.textColor,
              WebkitTextStroke:
                style.backdrop === "outline"
                  ? `${strokeWidthPx}px ${strokeColor}`
                  : undefined,
              paintOrder:
                style.backdrop === "outline" ? "stroke fill" : undefined,
              textShadow:
                style.backdrop === "shadow"
                  ? darkText
                    ? "0 1px 6px rgba(255,255,255,0.7)"
                    : "0 2px 8px rgba(0,0,0,0.8)"
                  : "none",
              padding: "2px 4px",
            }}
          >
            {displayText}
          </div>
        </div>
      </>
    );
  };

  const renderScrubberAndControls = (
    scrubberTargetRef: React.RefObject<HTMLDivElement | null>,
    inFullscreen: boolean
  ) => {
    const handlers = makeScrubberHandlers(scrubberTargetRef);
    return (
      <div className="flex w-full flex-col gap-1.5">
        {/* CapCut-style thin line scrubber */}
        <div
          ref={scrubberTargetRef}
          role="slider"
          tabIndex={0}
          aria-label="Geser waktu video"
          aria-valuemin={0}
          aria-valuemax={Math.round(clipDuration)}
          aria-valuenow={Math.round(currentOffset)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              seekToRatio((currentOffset + 1) / clipDuration);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              seekToRatio((currentOffset - 1) / clipDuration);
            }
          }}
          {...handlers}
          className="group relative flex w-full cursor-pointer touch-none items-center py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="relative h-[3px] w-full bg-white/20">
            <div
              className="absolute inset-y-0 left-0 bg-primary"
              style={{ width: `${progressPercent}%` }}
            />
            <div
              className="absolute top-1/2 h-3 w-[2px] -translate-x-1/2 -translate-y-1/2 bg-foreground transition-transform group-active:scale-y-125"
              style={{ left: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Playback Controls: Pause + Mute Button Group (left) & Fullscreen (right) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              role="group"
              aria-label="Kontrol pemutaran video"
              className="inline-flex items-center overflow-hidden rounded-md border border-border bg-secondary divide-x divide-border"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={isPlaying ? "Jeda video" : "Putar video"}
                onClick={togglePlay}
                className="h-9 w-10 rounded-none text-foreground hover:bg-accent"
              >
                {isPlaying ? (
                  <Pause aria-hidden="true" />
                ) : (
                  <Play aria-hidden="true" />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={isMuted ? "Nyalakan suara" : "Matikan suara"}
                onClick={toggleMute}
                className="h-9 w-10 rounded-none text-foreground hover:bg-accent"
              >
                {isMuted ? (
                  <VolumeX aria-hidden="true" />
                ) : (
                  <Volume2 aria-hidden="true" />
                )}
              </Button>
            </div>

            <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
              {formatTime(currentOffset)} / {formatTime(clipDuration)}
            </span>
          </div>

          <div
            role="group"
            aria-label="Kontrol tampilan dan rasio"
            className="inline-flex items-center overflow-hidden rounded-md border border-border bg-secondary divide-x divide-border"
          >
            {onToggleVideoFit && !inFullscreen && ratioMismatch && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={
                  useBlurFill
                    ? "Mode latar blur aktif, ketuk untuk potong penuh"
                    : "Mode potong penuh aktif, ketuk untuk latar blur"
                }
                onClick={onToggleVideoFit}
                className={`h-9 gap-1 rounded-none px-2.5 text-xs font-medium hover:bg-accent ${
                  useBlurFill ? "text-primary" : "text-foreground"
                }`}
              >
                <Blend className="size-3.5" aria-hidden="true" />
                <span>{useBlurFill ? "Blur" : "Penuh"}</span>
              </Button>
            )}
            {onCycleAspectRatio && !inFullscreen && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Ubah rasio video, saat ini ${ratioSpec.label}`}
                onClick={onCycleAspectRatio}
                className="h-9 gap-1 rounded-none px-2.5 text-xs font-medium tabular-nums text-foreground hover:bg-accent"
              >
                <Ratio className="size-3.5 text-primary" aria-hidden="true" />
                <span>{ratioSpec.label}</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={inFullscreen ? "Keluar layar penuh" : "Layar penuh"}
              onClick={() => setIsFullscreen(!inFullscreen)}
              className="h-9 w-10 rounded-none text-foreground hover:bg-accent"
            >
              {inFullscreen ? (
                <Minimize2 aria-hidden="true" />
              ) : (
                <Maximize2 aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div
        className={`flex w-full flex-col items-center gap-2 ${
          fillHeight ? "h-full min-h-0" : ""
        }`}
      >
        <div
          className={
            fillHeight
              ? "flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden"
              : "w-[250px] sm:w-[270px]"
          }
        >
          {/* Square-cornered video stage matching active aspect ratio */}
          <div
            ref={containerRef}
            style={{ aspectRatio: ratioSpec.cssAspect }}
            className={`relative overflow-hidden rounded-none border border-border bg-black ${
              fillHeight
                ? style.aspectRatio === "1:1"
                  ? "max-h-full w-full max-w-[300px]"
                  : "h-full max-h-full max-w-full"
                : "w-full"
            }`}
          >
            <BlurredVideoBackdrop
              videoRef={videoRef}
              cssFilter={filterOption.cssFilter}
              active={useBlurFill && !isFullscreen}
            />

            <video
              ref={videoRef}
              src={video.objectUrl}
              width={ratioSpec.width}
              height={ratioSpec.height}
              muted={isMuted}
              playsInline
              loop
              onClick={interactiveDrag ? undefined : togglePlay}
              className={`relative h-full w-full ${
                useBlurFill ? "object-contain" : "object-cover"
              }`}
              style={{
                filter:
                  filterOption.cssFilter === "none"
                    ? undefined
                    : filterOption.cssFilter,
              }}
            />

            {filterOption.overlayColor && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{ backgroundColor: filterOption.overlayColor }}
              />
            )}

            {filterOption.vignette && filterOption.vignette > 0 ? (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 35%, rgba(0,0,0,${filterOption.vignette}) 100%)`,
                }}
              />
            ) : null}

            {/* Center horizontal & vertical snap guides + bottom caption safe-zone while dragging */}
            {isDraggingText && (
              <>
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors ${
                    snappedCenter.x ? "bg-primary" : "bg-white/30"
                  }`}
                />
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 transition-colors ${
                    snappedCenter.y ? "bg-primary" : "bg-white/30"
                  }`}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[20%] border-t border-dashed border-amber-300/50 bg-black/25"
                >
                  <span className="absolute bottom-1.5 left-2 text-[10px] font-medium text-amber-200/80">
                    Area caption
                  </span>
                </div>
              </>
            )}

            {renderQuoteOverlay(containerSize.width, containerSize.height, interactiveDrag)}
          </div>
        </div>

        <div className="w-full shrink-0">
          {renderScrubberAndControls(scrubberRef, false)}
        </div>
      </div>

      {/* Fullscreen Video Preview Modal */}
      {isFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preview video layar penuh"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-black px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]"
        >
          <div className="flex w-full max-w-md flex-1 items-center justify-center overflow-hidden">
            <div
              ref={fullscreenStageRef}
              style={{ aspectRatio: ratioSpec.cssAspect }}
              className="relative max-h-[calc(100dvh-108px)] max-w-full overflow-hidden rounded-none bg-black"
            >
              <BlurredVideoBackdrop
                videoRef={fullscreenVideoRef}
                cssFilter={filterOption.cssFilter}
                active={useBlurFill && isFullscreen}
              />

              <video
                ref={fullscreenVideoRef}
                src={video.objectUrl}
                width={ratioSpec.width}
                height={ratioSpec.height}
                muted={isMuted}
                playsInline
                loop
                onClick={togglePlay}
                className={`relative h-full w-full ${
                  useBlurFill ? "object-contain" : "object-cover"
                }`}
                style={{
                  filter:
                    filterOption.cssFilter === "none"
                      ? undefined
                      : filterOption.cssFilter,
                }}
              />

              {filterOption.overlayColor && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{ backgroundColor: filterOption.overlayColor }}
                />
              )}

              {filterOption.vignette && filterOption.vignette > 0 ? (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 35%, rgba(0,0,0,${filterOption.vignette}) 100%)`,
                  }}
                />
              ) : null}

              {renderQuoteOverlay(fullscreenSize.width, fullscreenSize.height, false)}
            </div>
          </div>

          <div className="w-full max-w-md pt-3">
            {renderScrubberAndControls(fullscreenScrubberRef, true)}
          </div>
        </div>
      )}
    </>
  );
}
