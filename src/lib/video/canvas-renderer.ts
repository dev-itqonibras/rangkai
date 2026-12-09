import { FILTER_OPTIONS, FONT_OPTIONS } from "@/lib/presets";
import type { FilterOption, FontOption, TextStyleState } from "@/lib/types";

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
  filterOption: FilterOption
): void {
  const targetRatio = targetWidth / targetHeight;
  const sourceRatio = sourceWidth / sourceHeight;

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

  ctx.save();
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  if (filterOption.cssFilter && filterOption.cssFilter !== "none") {
    ctx.filter = filterOption.cssFilter;
  }
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
  ctx.filter = "none";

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
    const padYPerLine = Math.round(10 * scaleRatio);
    const radius = Math.round(18 * scaleRatio);
    const firstBoxLineY = centerY - halfBlockH + lineHeightPx / 2;

    // Render per-line rounded rects onto an offscreen canvas at full opacity first,
    // then composite once with target alpha so overlapping lines merge seamlessly like Instagram.
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = targetWidth;
    maskCanvas.height = targetHeight;
    const maskCtx = maskCanvas.getContext("2d");

    const drawPerLinePills = (targetCtx: CanvasRenderingContext2D, fill: string) => {
      targetCtx.fillStyle = fill;
      for (let i = 0; i < lines.length; i += 1) {
        const lineText = lines[i];
        if (!lineText.trim()) continue;
        const measuredW = Math.min(maxBoxWidth, ctx.measureText(lineText).width);
        const pillW = measuredW + padXPerLine * 2;
        const pillH = lineHeightPx + padYPerLine;

        let pillX = centerX - pillW / 2;
        if (style.align === "left") {
          pillX = centerX - halfBoxW - padXPerLine;
        } else if (style.align === "right") {
          pillX = centerX + halfBoxW + padXPerLine - pillW;
        }
        const pillY = firstBoxLineY + i * lineHeightPx - pillH / 2;

        targetCtx.beginPath();
        targetCtx.roundRect(pillX, pillY, pillW, pillH, radius);
        targetCtx.fill();
      }
    };

    if (maskCtx) {
      drawPerLinePills(maskCtx, darkText ? "#FFFFFF" : "#0A0A0E");
      ctx.save();
      ctx.globalAlpha = darkText ? 0.78 : 0.56;
      ctx.drawImage(maskCanvas, 0, 0);
      ctx.restore();
    } else {
      drawPerLinePills(
        ctx,
        darkText ? "rgba(255, 255, 255, 0.78)" : "rgba(10, 10, 14, 0.56)"
      );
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
    filterOption
  );
  drawQuoteText(ctx, quote, style, targetWidth, targetHeight, resolvedFontFamily);
}
