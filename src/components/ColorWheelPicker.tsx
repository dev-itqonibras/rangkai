"use client";

import { useEffect, useRef, useState } from "react";
import { Slider } from "@/components/ui/slider";

interface ColorWheelPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return { h: 0, s: 0, v: 1 };
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  if ([r, g, b].some((n) => Number.isNaN(n))) return { h: 0, s: 0, v: 1 };

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === r) {
      h = ((g - b) / d) % 6;
    } else if (max === g) {
      h = (b - r) / d + 2;
    } else {
      h = (r - g) / d + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;

  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }

  const toHex = (n: number) =>
    Math.round(Math.min(255, Math.max(0, (n + m) * 255)))
      .toString(16)
      .padStart(2, "0");

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

const WHEEL_SIZE = 128;

export function ColorWheelPicker({ value, onChange }: ColorWheelPickerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const isDraggingRef = useRef(false);

  // Sync external color changes (e.g., when tapping a preset or quick swatch)
  useEffect(() => {
    if (isDraggingRef.current) return;
    setHsv(hexToHsv(value));
  }, [value]);

  // Draw HSV color wheel canvas at 2x resolution
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const sizePx = Math.round(WHEEL_SIZE * dpr);
    canvas.width = sizePx;
    canvas.height = sizePx;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const radius = sizePx / 2;
    const image = ctx.createImageData(sizePx, sizePx);
    const data = image.data;

    for (let y = 0; y < sizePx; y += 1) {
      for (let x = 0; x < sizePx; x += 1) {
        const dx = x - radius;
        const dy = y - radius;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > radius) continue;

        let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        if (angle < 0) angle += 360;
        const sat = Math.min(1, dist / radius);
        const c = hsv.v * sat;
        const xVal = c * (1 - Math.abs(((angle / 60) % 2) - 1));
        const m = hsv.v - c;

        let r = 0;
        let g = 0;
        let b = 0;
        if (angle < 60) {
          r = c;
          g = xVal;
        } else if (angle < 120) {
          r = xVal;
          g = c;
        } else if (angle < 180) {
          g = c;
          b = xVal;
        } else if (angle < 240) {
          g = xVal;
          b = c;
        } else if (angle < 300) {
          r = xVal;
          b = c;
        } else {
          r = c;
          b = xVal;
        }

        const idx = (y * sizePx + x) * 4;
        data[idx] = Math.round((r + m) * 255);
        data[idx + 1] = Math.round((g + m) * 255);
        data[idx + 2] = Math.round((b + m) * 255);
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(image, 0, 0);
  }, [hsv.v]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.min(radius, Math.sqrt(dx * dx + dy * dy));

    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    const sat = radius > 0 ? dist / radius : 0;

    const next = { h: angle, s: sat, v: hsv.v };
    setHsv(next);
    onChange(hsvToHex(next.h, next.s, next.v));
  };

  const rad = (hsv.h * Math.PI) / 180;
  const thumbRadius = (WHEEL_SIZE / 2) * hsv.s;
  const thumbX = WHEEL_SIZE / 2 + Math.cos(rad) * thumbRadius;
  const thumbY = WHEEL_SIZE / 2 + Math.sin(rad) * thumbRadius;

  return (
    <div className="flex items-center gap-4 rounded-lg border border-border bg-background p-3">
      <div
        className="relative shrink-0 touch-none select-none rounded-full ring-1 ring-border"
        style={{ width: WHEEL_SIZE, height: WHEEL_SIZE }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          isDraggingRef.current = true;
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!isDraggingRef.current) return;
          e.preventDefault();
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (!isDraggingRef.current) return;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          isDraggingRef.current = false;
        }}
        onPointerCancel={() => {
          isDraggingRef.current = false;
        }}
      >
        <canvas
          ref={canvasRef}
          aria-label="Roda pilih warna teks"
          className="h-full w-full cursor-crosshair rounded-full"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-md ring-1 ring-black/60"
          style={{
            left: `${thumbX}px`,
            top: `${thumbY}px`,
            backgroundColor: value,
          }}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-5 w-5 shrink-0 rounded-full border border-white/30"
              style={{ backgroundColor: value }}
            />
            <span className="font-mono text-xs font-medium text-foreground">
              {value.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Kecerahan</span>
            <span className="tabular-nums text-foreground">
              {Math.round(hsv.v * 100)}%
            </span>
          </div>
          <Slider
            aria-label="Kecerahan warna teks"
            min={10}
            max={100}
            step={1}
            value={[Math.round(hsv.v * 100)]}
            onValueChange={([val]) => {
              if (typeof val !== "number") return;
              const nextV = val / 100;
              const next = { ...hsv, v: nextV };
              setHsv(next);
              onChange(hsvToHex(next.h, next.s, next.v));
            }}
          />
        </div>
      </div>
    </div>
  );
}
