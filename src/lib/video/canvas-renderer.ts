import { FILTER_OPTIONS, FONT_OPTIONS } from "@/lib/presets";
import type {
  FilterOption,
  FontOption,
  TextStyleState,
  VideoFitMode,
} from "@/lib/types";

export const TEXT_BOX_WIDTH_RATIO = 0.7;

export function resolveCanvasFontFamily(font: FontOption): string {
  if (typeof window === "undefined") {
    return font.fallbackStack;
  }
  const computed = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue(font.cssVar)
    .trim();

  if (computed) {
    return `${computed}, ${font.fallbackStack}`;
  }
  return `"${font.name}", ${font.fallbackStack}`;
}

export async function ensureCanvasFontReady(
  font: FontOption,
  fontSizePx: number
): Promise<string> {
  const resolvedFamily = resolveCanvasFontFamily(font);
  if (typeof document !== "undefined" && "fonts" in document) {
    await document.fonts.ready;
    try {
      await document.fonts.load(`${font.weight} ${Math.round(fontSizePx)}px ${resolvedFamily}`);
    } catch {
      // Fall back gracefully if browser rejects composite family string
    }
    await document.fonts.ready;
  }
  return resolvedFamily;
}

export function drawCenterCroppedFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  filterOption: FilterOption,
  videoFit: VideoFitMode = "cover"
): void {
  const targetRatio = targetWidth / targetHeight;
  const sourceRatio = sourceWidth / sourceHeight;
  const hasMismatch = Math.abs(sourceRatio / targetRatio - 1) > 0.08;
  const baseFilter =
    filterOption.cssFilter && filterOption.cssFilter !== "none"
      ? filterOption.cssFilter
      : "";

  ctx.save();
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  if (videoFit === "blur-fill" && hasMismatch) {
    // 1. Blurred, slightly dimmed cover-cropped background
    let bgSx = 0;
    let bgSy = 0;
    let bgSw = sourceWidth;
    let bgSh = sourceHeight;
    if (sourceRatio > targetRatio) {
      bgSw = sourceHeight * targetRatio;
      bgSx = (sourceWidth - bgSw) / 2;
    } else {
      bgSh = sourceWidth / targetRatio;
      bgSy = (sourceHeight - bgSh) / 2;
    }

    const blurPx = Math.max(14, Math.round(targetWidth * 0.028));
    const bleed = Math.round(blurPx * 2);
    ctx.save();
    ctx.filter = `${baseFilter ? `${baseFilter} ` : ""}blur(${blurPx}px) brightness(0.72)`;
    ctx.drawImage(
      source,
      bgSx,
      bgSy,
      bgSw,
      bgSh,
      -bleed,
      -bleed,
      targetWidth + bleed * 2,
      targetHeight + bleed * 2
    );
    ctx.restore();

    // 2. Crisp contained foreground video centered
    let fgW = targetWidth;
    let fgH = targetHeight;
    if (sourceRatio > targetRatio) {
      fgH = targetWidth / sourceRatio;
    } else {
      fgW = targetHeight * sourceRatio;
    }
    const fgX = (targetWidth - fgW) / 2;
    const fgY = (targetHeight - fgH) / 2;

    if (baseFilter) {
      ctx.filter = baseFilter;
    }
    ctx.drawImage(source, 0, 0, sourceWidth, sourceHeight, fgX, fgY, fgW, fgH);
    ctx.filter = "none";
  } else {
    let sx = 0;
    let sy = 0;
    let sw = sourceWidth;
    let sh = sourceHeight;

    if (sourceRatio > targetRatio) {
      sw = sourceHeight * targetRatio;
      sx = (sourceWidth - sw) / 2;
    } else if (sourceRatio < targetRatio) {
      sh = sourceWidth / targetRatio;
      sy = (sourceHeight - sh) / 2;
    }

    if (baseFilter) {
      ctx.filter = baseFilter;
    }
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
    ctx.filter = "none";
  }

  if (filterOption.overlayColor) {
    ctx.fillStyle = filterOption.overlayColor;
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }

  if (filterOption.vignette && filterOption.vignette > 0) {
    const grad = ctx.createRadialGradient(
      targetWidth * 0.5,
      targetHeight * 0.5,
      targetWidth * 0.28,
      targetWidth * 0.5,
      targetHeight * 0.5,
      targetHeight * 0.68
    );
    grad.addColorStop(0, "rgba(0, 0, 0, 0)");
    grad.addColorStop(1, `rgba(0, 0, 0, ${filterOption.vignette})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }

  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const trimmed = paragraph.trim();
    if (!trimmed) {
      lines.push("");
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = words[0] ?? "";

    for (let i = 1; i < words.length; i += 1) {
      const word = words[i];
      const testLine = `${currentLine} ${word}`;
      if (ctx.measureText(testLine).width <= maxWidth) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}

export function isDarkHexColor(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

interface LineRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Draws a contiguous group of per-line rectangles as ONE closed path with
 * rounded outer corners AND smooth concave inner fillets (Instagram Story style).
 * Filling once guarantees zero darker alpha seams and zero inter-line gaps.
 */
function drawInstagramMergedGroup(
  ctx: CanvasRenderingContext2D,
  group: LineRect[],
  cornerRadius: number
): void {
  if (group.length === 0) return;

  // Snap nearly-equal adjacent edges so tiny width differences don't create jagged micro-steps
  const snapThreshold = cornerRadius * 1.4;
  const snapped = group.map((r) => ({ ...r }));
  let changed = true;
  let guard = 0;
  while (changed && guard < 8) {
    changed = false;
    guard += 1;
    for (let i = 0; i < snapped.length - 1; i += 1) {
      const a = snapped[i];
      const b = snapped[i + 1];
      if (a.left !== b.left && Math.abs(a.left - b.left) < snapThreshold) {
        const minLeft = Math.min(a.left, b.left);
        a.left = minLeft;
        b.left = minLeft;
        changed = true;
      }
      if (a.right !== b.right && Math.abs(a.right - b.right) < snapThreshold) {
        const maxRight = Math.max(a.right, b.right);
        a.right = maxRight;
        b.right = maxRight;
        changed = true;
      }
    }
  }

  // Build clockwise rectilinear contour vertices
  const rawPts: Array<{ x: number; y: number }> = [];
  const first = snapped[0];
  const last = snapped[snapped.length - 1];

  rawPts.push({ x: first.left, y: first.top });
  rawPts.push({ x: first.right, y: first.top });

  for (let i = 0; i < snapped.length; i += 1) {
    const cur = snapped[i];
    rawPts.push({ x: cur.right, y: cur.bottom });
    if (i < snapped.length - 1) {
      const next = snapped[i + 1];
      if (next.right !== cur.right) {
        rawPts.push({ x: next.right, y: cur.bottom });
      }
    }
  }

  rawPts.push({ x: last.left, y: last.bottom });

  for (let i = snapped.length - 1; i >= 0; i -= 1) {
    const cur = snapped[i];
    rawPts.push({ x: cur.left, y: cur.top });
    if (i > 0) {
      const prev = snapped[i - 1];
      if (prev.left !== cur.left) {
        rawPts.push({ x: prev.left, y: cur.top });
      }
    }
  }

  // Remove consecutive duplicate points
  const deduped: Array<{ x: number; y: number }> = [];
  for (const pt of rawPts) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.abs(prev.x - pt.x) > 0.5 || Math.abs(prev.y - pt.y) > 0.5) {
      deduped.push(pt);
    }
  }
  if (
    deduped.length > 1 &&
    Math.abs(deduped[0].x - deduped[deduped.length - 1].x) <= 0.5 &&
    Math.abs(deduped[0].y - deduped[deduped.length - 1].y) <= 0.5
  ) {
    deduped.pop();
  }

  // Remove collinear intermediate vertices
  const pts: Array<{ x: number; y: number }> = [];
  const n = deduped.length;
  for (let i = 0; i < n; i += 1) {
    const prev = deduped[(i - 1 + n) % n];
    const cur = deduped[i];
    const next = deduped[(i + 1) % n];
    const sameX = Math.abs(prev.x - cur.x) <= 0.5 && Math.abs(cur.x - next.x) <= 0.5;
    const sameY = Math.abs(prev.y - cur.y) <= 0.5 && Math.abs(cur.y - next.y) <= 0.5;
    if (!sameX && !sameY) {
      pts.push(cur);
    }
  }

  if (pts.length < 4) return;

  const count = pts.length;
  const startMidX = (pts[count - 1].x + pts[0].x) / 2;
  const startMidY = (pts[count - 1].y + pts[0].y) / 2;

  ctx.beginPath();
  ctx.moveTo(startMidX, startMidY);
  for (let i = 0; i < count; i += 1) {
    const prev = pts[(i - 1 + count) % count];
    const cur = pts[i];
    const next = pts[(i + 1) % count];
    const d1 = Math.hypot(cur.x - prev.x, cur.y - prev.y);
    const d2 = Math.hypot(next.x - cur.x, next.y - cur.y);
    const r = Math.min(cornerRadius, d1 / 2, d2 / 2);
    ctx.arcTo(cur.x, cur.y, next.x, next.y, r);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawQuoteText(
  ctx: CanvasRenderingContext2D,
  quote: string,
  style: TextStyleState,
  targetWidth: number,
  targetHeight: number,
  resolvedFontFamily?: string
): void {
  const trimmed = quote.trim();
  if (!trimmed) return;

  const fontOption = FONT_OPTIONS[style.fontId];
  const family = resolvedFontFamily ?? resolveCanvasFontFamily(fontOption);
  const scaleRatio = targetWidth / 1080;
  const fontSizePx =
    Math.round(style.fontSize * fontOption.scaleFactor * scaleRatio * 10) / 10;
  const lineHeightPx = Math.round(fontSizePx * fontOption.lineHeight * 10) / 10;
  const maxBoxWidth = targetWidth * TEXT_BOX_WIDTH_RATIO;

  ctx.save();
  ctx.font = `${fontOption.weight} ${fontSizePx}px ${family}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = style.align;

  const lines = wrapTextLines(ctx, trimmed, maxBoxWidth);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const totalHeight = lines.length * lineHeightPx;
  const halfBoxW = maxBoxWidth / 2;
  const halfBlockH = totalHeight / 2;

  const rawCenterX = (style.x / 100) * targetWidth;
  const rawCenterY = (style.y / 100) * targetHeight;

  const padX = targetWidth * 0.04;
  const padY = targetHeight * 0.04;

  const centerX = Math.min(
    targetWidth - padX - halfBoxW,
    Math.max(padX + halfBoxW, rawCenterX)
  );
  const centerY = Math.min(
    targetHeight - padY - halfBlockH,
    Math.max(padY + halfBlockH, rawCenterY)
  );

  const darkText = isDarkHexColor(style.textColor);

  if (style.backdrop === "soft-box") {
    const padXPerLine = Math.round(24 * scaleRatio);
    const padYOuter = Math.round(12 * scaleRatio);
    const cornerRadius = Math.round(18 * scaleRatio);
    const firstBoxLineY = centerY - halfBlockH + lineHeightPx / 2;

    // Split into contiguous groups separated by blank lines; adjacent lines in a group
    // share the exact vertical seam so there is zero gap and zero overlap.
    const groups: LineRect[][] = [];
    let currentGroup: LineRect[] = [];

    for (let i = 0; i < lines.length; i += 1) {
      const lineText = lines[i];
      if (!lineText.trim()) {
        if (currentGroup.length > 0) {
          groups.push(currentGroup);
          currentGroup = [];
        }
        continue;
      }

      const measuredW = Math.min(maxBoxWidth, ctx.measureText(lineText).width);
      const pillW = measuredW + padXPerLine * 2;
      let left = centerX - pillW / 2;
      if (style.align === "left") {
        left = centerX - halfBoxW - padXPerLine;
      } else if (style.align === "right") {
        left = centerX + halfBoxW + padXPerLine - pillW;
      }
      const right = left + pillW;
      const lineCenterY = firstBoxLineY + i * lineHeightPx;
      const top = lineCenterY - lineHeightPx / 2;
      const bottom = lineCenterY + lineHeightPx / 2;

      currentGroup.push({ left, right, top, bottom });
    }
    if (currentGroup.length > 0) {
      groups.push(currentGroup);
    }

    ctx.fillStyle = darkText
      ? "rgba(255, 255, 255, 0.78)"
      : "rgba(10, 10, 14, 0.56)";

    for (const group of groups) {
      // Add subtle vertical breathing room on the top of first line & bottom of last line
      group[0].top -= padYOuter;
      group[group.length - 1].bottom += padYOuter;
      drawInstagramMergedGroup(ctx, group, cornerRadius);
    }
  }

  if (style.backdrop === "shadow") {
    ctx.shadowColor = darkText
      ? "rgba(255, 255, 255, 0.65)"
      : "rgba(0, 0, 0, 0.72)";
    ctx.shadowBlur = Math.round(18 * scaleRatio);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(4 * scaleRatio);
  } else {
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  ctx.fillStyle = style.textColor;

  let textAnchorX = centerX;
  if (style.align === "left") {
    textAnchorX = centerX - halfBoxW;
  } else if (style.align === "right") {
    textAnchorX = centerX + halfBoxW;
  }

  const firstLineY = centerY - halfBlockH + lineHeightPx / 2;
  for (let i = 0; i < lines.length; i += 1) {
    const lineY = firstLineY + i * lineHeightPx;
    if (style.backdrop === "outline") {
      ctx.lineJoin = "round";
      ctx.miterLimit = 2;
      ctx.lineWidth = Math.max(3, Math.round(fontSizePx * 0.085));
      ctx.strokeStyle = darkText
        ? "rgba(255, 255, 255, 0.92)"
        : "rgba(0, 0, 0, 0.92)";
      ctx.strokeText(lines[i], textAnchorX, lineY);
    }
    ctx.fillText(lines[i], textAnchorX, lineY);
  }

  ctx.restore();
}

export function renderCompositeFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
  quote: string,
  style: TextStyleState,
  resolvedFontFamily?: string
): void {
  const filterOption = FILTER_OPTIONS[style.filterId] ?? FILTER_OPTIONS.original;
  drawCenterCroppedFrame(
    ctx,
    source,
    sourceWidth,
    sourceHeight,
    targetWidth,
    targetHeight,
    filterOption,
    style.videoFit
  );
  drawQuoteText(ctx, quote, style, targetWidth, targetHeight, resolvedFontFamily);
}
