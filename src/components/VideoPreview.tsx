"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, SlidersHorizontal, Volume2, VolumeX } from "lucide-react";
import { FILTER_OPTIONS, FONT_OPTIONS } from "@/lib/presets";
import type { TextStyleState, VideoSourceInfo } from "@/lib/types";
import { TEXT_BOX_WIDTH_RATIO } from "@/lib/video/canvas-renderer";

interface VideoPreviewProps {
  video: VideoSourceInfo;
  quote: string;
  style: TextStyleState;
  interactiveDrag?: boolean;
  onChangePosition?: (x: number, y: number) => void;
  onOpenAdjust?: () => void;
  compact?: boolean;
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.45;
}

export function VideoPreview({
  video,
  quote,
  style,
  interactiveDrag = false,
  onChangePosition,
  onOpenAdjust,
  compact = false,
}: VideoPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [containerWidth, setContainerWidth] = useState(260);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  const filterOption = FILTER_OPTIONS[style.filterId] ?? FILTER_OPTIONS.original;
  const fontOption = FONT_OPTIONS[style.fontId];

  // Track container width so font size matches 1080x1920 Canvas 1:1
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setContainerWidth(rect.width);
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Keep video playback within [trimStart, trimStart + clipDuration]
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    const handleTimeUpdate = () => {
      const end = video.trimStart + video.clipDuration;
      if (vid.currentTime < video.trimStart || vid.currentTime >= end - 0.08) {
        vid.currentTime = video.trimStart;
      }
    };

    const handleLoaded = () => {
      vid.currentTime = video.trimStart;
      vid.play().catch(() => setIsPlaying(false));
    };

    vid.addEventListener("timeupdate", handleTimeUpdate);
    vid.addEventListener("loadeddata", handleLoaded);

    if (vid.readyState >= 2) {
      vid.currentTime = video.trimStart;
      vid.play().catch(() => setIsPlaying(false));
    }

    return () => {
      vid.removeEventListener("timeupdate", handleTimeUpdate);
      vid.removeEventListener("loadeddata", handleLoaded);
    };
  }, [video.objectUrl, video.trimStart, video.clipDuration]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().then(() => setIsPlaying(true)).catch(() => undefined);
    } else {
      vid.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const next = !isMuted;
    vid.muted = next;
    setIsMuted(next);
  };

  const updatePointerCoords = (clientX: number, clientY: number) => {
    if (!containerRef.current || !onChangePosition) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const rawX = ((clientX - rect.left) / rect.width) * 100;
    const rawY = ((clientY - rect.top) / rect.height) * 100;

    // Keep text comfortably inside frame
    const clampedX = Math.round(Math.min(72, Math.max(28, rawX)));
    const clampedY = Math.round(Math.min(86, Math.max(12, rawY)));
    onChangePosition(clampedX, clampedY);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveDrag || !onChangePosition) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updatePointerCoords(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !interactiveDrag) return;
    e.preventDefault();
    updatePointerCoords(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDragging(false);
  };

  const scaleRatio = containerWidth / 1080;
  const computedFontSize = Math.max(
    11,
    Math.round(style.fontSize * fontOption.scaleFactor * scaleRatio * 10) / 10
  );
  const darkText = isDarkHex(style.textColor);

  return (
    <div className="flex w-full justify-center">
      <div
        ref={containerRef}
        className={`relative aspect-[9/16] overflow-hidden rounded-2xl bg-black shadow-2xl ring-1 ring-white/15 ${
          compact ? "w-[200px] sm:w-[225px]" : "w-[240px] sm:w-[270px]"
        }`}
      >
        <video
          ref={videoRef}
          src={video.objectUrl}
          muted={isMuted}
          playsInline
          loop
          onClick={interactiveDrag ? undefined : togglePlay}
          className="h-full w-full object-cover"
          style={{
            filter: filterOption.cssFilter === "none" ? undefined : filterOption.cssFilter,
          }}
        />

        {/* Color wash overlay matching Canvas renderer */}
        {filterOption.overlayColor && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ backgroundColor: filterOption.overlayColor }}
          />
        )}

        {/* Vignette overlay matching Canvas renderer */}
        {filterOption.vignette && filterOption.vignette > 0 ? (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 35%, rgba(0,0,0,${filterOption.vignette}) 100%)`,
            }}
          />
        ) : null}

        {/* Subtle Reels safe-zone guide shown only while adjusting */}
        {interactiveDrag && (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[20%] border-t border-dashed border-amber-300/50 bg-black/25">
              <span className="absolute bottom-1.5 left-2 text-[10px] font-medium text-amber-200/80">
                Area caption Reels
              </span>
            </div>
            <div className="pointer-events-none absolute right-0 top-0 bottom-[20%] w-[15%] border-l border-dashed border-amber-300/50 bg-black/20" />
          </>
        )}

        {/* Live Quote Overlay */}
        {quote.trim().length > 0 && (
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`absolute select-none transition-shadow ${
              interactiveDrag
                ? "cursor-grab touch-none rounded-xl ring-2 ring-[#E6A96B]/85 active:cursor-grabbing"
                : "pointer-events-none"
            }`}
            style={{
              left: `${style.x}%`,
              top: `${style.y}%`,
              transform: "translate(-50%, -50%)",
              width: `${TEXT_BOX_WIDTH_RATIO * 100}%`,
              textAlign: style.align,
            }}
          >
            <div
              className="inline-block max-w-full whitespace-pre-wrap break-words"
              style={{
                fontFamily: fontOption.fontFamily,
                fontWeight: fontOption.weight,
                fontSize: `${computedFontSize}px`,
                lineHeight: fontOption.lineHeight,
                color: style.textColor,
                textShadow:
                  style.backdrop === "shadow"
                    ? darkText
                      ? "0 1px 6px rgba(255,255,255,0.7)"
                      : "0 2px 8px rgba(0,0,0,0.8)"
                    : "none",
                backgroundColor:
                  style.backdrop === "soft-box"
                    ? darkText
                      ? "rgba(255, 255, 255, 0.72)"
                      : "rgba(10, 10, 14, 0.48)"
                    : "transparent",
                padding:
                  style.backdrop === "soft-box"
                    ? `${Math.max(4, Math.round(20 * scaleRatio))}px ${Math.max(6, Math.round(28 * scaleRatio))}px`
                    : "2px 4px",
                borderRadius:
                  style.backdrop === "soft-box"
                    ? `${Math.max(6, Math.round(24 * scaleRatio))}px`
                    : undefined,
              }}
            >
              {quote}
            </div>
          </div>
        )}

        {/* Top-right Secondary "Sesuaikan" Button */}
        {onOpenAdjust && !interactiveDrag && (
          <button
            type="button"
            onClick={onOpenAdjust}
            className="absolute right-2.5 top-2.5 z-10 flex min-h-[36px] items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md ring-1 ring-white/20 active:scale-95"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#E6A96B]" />
            <span>Sesuaikan</span>
          </button>
        )}

        {/* Bottom-left Play & Mute Controls */}
        <div className="absolute bottom-2.5 left-2.5 z-10 flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Jeda video" : "Putar video"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md ring-1 ring-white/15"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? "Nyalakan suara" : "Matikan suara"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md ring-1 ring-white/15"
          >
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
