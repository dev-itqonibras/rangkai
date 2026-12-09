"use client";

import { useRef, useState } from "react";
import { MAX_VIDEO_DURATION_SEC } from "@/lib/types";

interface VideoTrimBarProps {
  totalDuration: number;
  trimStart: number;
  clipDuration: number;
  thumbnails: string[];
  onChangeRange: (nextStart: number, nextDuration: number) => void;
  onTrimDragChange?: (isDragging: boolean, previewTimeSec: number | null) => void;
}

type DragMode = "move" | "start" | "end";

export function VideoTrimBar({
  totalDuration,
  trimStart,
  clipDuration,
  thumbnails,
  onChangeRange,
  onTrimDragChange,
}: VideoTrimBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragMode, setDragMode] = useState<DragMode | null>(null);
  const dragOriginRef = useRef<{
    clientX: number;
    start: number;
    end: number;
    duration: number;
    trackWidth: number;
  } | null>(null);

  const safeTotal = Math.max(1, totalDuration);
  const minLen = Math.min(1, safeTotal);
  const maxLen = Math.min(MAX_VIDEO_DURATION_SEC, safeTotal);
  const trimEnd = Math.min(safeTotal, trimStart + clipDuration);

  const startPct = Math.min(100, Math.max(0, (trimStart / safeTotal) * 100));
  const widthPct = Math.min(
    100 - startPct,
    Math.max(4, ((trimEnd - trimStart) / safeTotal) * 100)
  );

  const beginDrag = (
    mode: DragMode,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    const track = trackRef.current;
    if (!track) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const rect = track.getBoundingClientRect();
    dragOriginRef.current = {
      clientX: e.clientX,
      start: trimStart,
      end: trimEnd,
      duration: trimEnd - trimStart,
      trackWidth: Math.max(1, rect.width),
    };
    setDragMode(mode);
    onTrimDragChange?.(true, mode === "end" ? trimEnd : trimStart);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragMode || !dragOriginRef.current) return;
    e.preventDefault();

    const origin = dragOriginRef.current;
    const deltaSec = ((e.clientX - origin.clientX) / origin.trackWidth) * safeTotal;

    if (dragMode === "move") {
      const nextStart = Math.max(
        0,
        Math.min(safeTotal - origin.duration, origin.start + deltaSec)
      );
      onChangeRange(nextStart, origin.duration);
      onTrimDragChange?.(true, nextStart);
      return;
    }

    if (dragMode === "start") {
      let nextStart = Math.max(
        0,
        Math.min(origin.end - minLen, origin.start + deltaSec)
      );
      let nextEnd = origin.end;
      if (nextEnd - nextStart > maxLen) {
        nextEnd = Math.min(safeTotal, nextStart + maxLen);
      }
      if (nextEnd - nextStart < minLen) {
        nextStart = Math.max(0, nextEnd - minLen);
      }
      onChangeRange(nextStart, nextEnd - nextStart);
      onTrimDragChange?.(true, nextStart);
      return;
    }

    if (dragMode === "end") {
      let nextEnd = Math.max(
        origin.start + minLen,
        Math.min(safeTotal, origin.end + deltaSec)
      );
      let nextStart = origin.start;
      if (nextEnd - nextStart > maxLen) {
        nextStart = Math.max(0, nextEnd - maxLen);
      }
      if (nextEnd - nextStart < minLen) {
        nextEnd = Math.min(safeTotal, nextStart + minLen);
      }
      onChangeRange(nextStart, nextEnd - nextStart);
      onTrimDragChange?.(true, nextEnd);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragMode) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragOriginRef.current = null;
    setDragMode(null);
    onTrimDragChange?.(false, null);
  };

  return (
    <div
      ref={trackRef}
      role="group"
      aria-label="Timeline potong video"
      className="relative h-12 w-full select-none overflow-hidden rounded-md border border-border bg-secondary touch-none"
    >
      {/* Filmstrip Thumbnails */}
      {thumbnails.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex h-full w-full"
        >
          {thumbnails.map((src, idx) => (
            <img
              key={idx}
              src={src}
              alt=""
              width={72}
              height={96}
              draggable={false}
              className="h-full min-w-0 flex-1 object-cover"
            />
          ))}
        </div>
      )}

      {/* Dimmed excluded areas left & right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-black/70"
        style={{ width: `${startPct}%` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 bg-black/70"
        style={{ width: `${Math.max(0, 100 - startPct - widthPct)}%` }}
      />

      {/* Selected Draggable Window */}
      <div
        style={{ left: `${startPct}%`, width: `${widthPct}%` }}
        className="absolute inset-y-0 flex items-stretch"
      >
        {/* Left Handle (Start) */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Geser titik mulai"
          aria-valuemin={0}
          aria-valuemax={Math.round(trimEnd - minLen)}
          aria-valuenow={Math.round(trimStart)}
          onPointerDown={(e) => beginDrag("start", e)}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              const nextStart = Math.max(0, trimStart - 1);
              onChangeRange(nextStart, Math.min(maxLen, trimEnd - nextStart));
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              const nextStart = Math.min(trimEnd - minLen, trimStart + 1);
              onChangeRange(nextStart, trimEnd - nextStart);
            }
          }}
          className="relative z-10 flex w-3.5 shrink-0 cursor-ew-resize items-center justify-center rounded-l-sm bg-primary outline-none before:absolute before:-inset-x-3 before:inset-y-0 before:content-[''] focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="h-4 w-0.5 rounded-full bg-primary-foreground/80" />
        </div>

        {/* Middle Draggable Body (Moves Start + End Together) */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Geser seluruh rentang potong"
          aria-valuemin={0}
          aria-valuemax={Math.round(Math.max(0, safeTotal - clipDuration))}
          aria-valuenow={Math.round(trimStart)}
          onPointerDown={(e) => beginDrag("move", e)}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              onChangeRange(Math.max(0, trimStart - 1), clipDuration);
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              onChangeRange(
                Math.min(safeTotal - clipDuration, trimStart + 1),
                clipDuration
              );
            }
          }}
          className={`flex-1 border-y-2 border-primary outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
            dragMode === "move"
              ? "cursor-grabbing bg-primary/20"
              : "cursor-grab bg-transparent"
          }`}
        />

        {/* Right Handle (End) */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Geser titik selesai"
          aria-valuemin={Math.round(trimStart + minLen)}
          aria-valuemax={Math.round(safeTotal)}
          aria-valuenow={Math.round(trimEnd)}
          onPointerDown={(e) => beginDrag("end", e)}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              const nextEnd = Math.max(trimStart + minLen, trimEnd - 1);
              onChangeRange(trimStart, nextEnd - trimStart);
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              const nextEnd = Math.min(safeTotal, trimEnd + 1);
              const nextStart =
                nextEnd - trimStart > maxLen ? nextEnd - maxLen : trimStart;
              onChangeRange(nextStart, nextEnd - nextStart);
            }
          }}
          className="relative z-10 flex w-3.5 shrink-0 cursor-ew-resize items-center justify-center rounded-r-sm bg-primary outline-none before:absolute before:-inset-x-3 before:inset-y-0 before:content-[''] focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="h-4 w-0.5 rounded-full bg-primary-foreground/80" />
        </div>
      </div>
    </div>
  );
}
