import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
} from "mediabunny";
import { FILTER_OPTIONS, FONT_OPTIONS } from "@/lib/presets";
import {
  ASPECT_RATIOS,
  EXPORT_FPS,
  EXPORT_VIDEO_BITRATE,
  hasAspectMismatch,
  type ExportResult,
  type RenderProgress,
  type TextStyleState,
  type VideoSourceInfo,
} from "@/lib/types";
import {
  drawQuoteText,
  ensureCanvasFontReady,
  renderCompositeFrame,
} from "./canvas-renderer";

interface ExportParams {
  video: VideoSourceInfo;
  quote: string;
  style: TextStyleState;
  onProgress: (progress: RenderProgress) => void;
}

function buildFileName(extension: "mp4" | "webm"): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
    "-",
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
  ].join("");
  return `rangkai-reels-${stamp}.${extension}`;
}

function isWebCodecsSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof VideoEncoder !== "undefined" &&
    typeof VideoDecoder !== "undefined"
  );
}

async function exportWithMediabunny(
  params: ExportParams,
  resolvedFontFamily: string
): Promise<ExportResult> {
  const { video, quote, style, onProgress } = params;
  const filterOption = FILTER_OPTIONS[style.filterId] ?? FILTER_OPTIONS.original;
  const { width: exportW, height: exportH } = ASPECT_RATIOS[style.aspectRatio];

  onProgress({
    phase: "preparing",
    percent: 6,
    message: "Menyiapkan mesin render HD...",
  });

  const canvas = document.createElement("canvas");
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Canvas 2D tidak tersedia.");
  }

  const input = new Input({
    source: new BlobSource(video.file),
    formats: ALL_FORMATS,
  });

  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });

  const useBlurFill =
    style.videoFit === "blur-fill" &&
    hasAspectMismatch(video.width, video.height, style.aspectRatio);

  // Small reusable offscreen canvas for fast blur background compositing on mobile
  const blurCanvas = useBlurFill ? document.createElement("canvas") : null;
  const blurW = 180;
  const blurH = Math.round((blurW * exportH) / exportW);
  if (blurCanvas) {
    blurCanvas.width = blurW;
    blurCanvas.height = blurH;
  }
  const blurCtx = blurCanvas?.getContext("2d", { alpha: false }) ?? null;
  const baseFilter =
    filterOption.cssFilter && filterOption.cssFilter !== "none"
      ? filterOption.cssFilter
      : "";

  const trimEnd = Math.min(video.duration, video.trimStart + video.clipDuration);

  try {
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      showWarnings: false,
      trim: {
        start: video.trimStart,
        end: trimEnd > video.trimStart ? trimEnd : undefined,
      },
      video: {
        ...(useBlurFill
          ? {}
          : { width: exportW, height: exportH, fit: "cover" as const }),
        allowTransformationMetadata: false,
        frameRate: EXPORT_FPS,
        codec: "avc",
        bitrate: EXPORT_VIDEO_BITRATE,
        forceTranscode: true,
        processedWidth: exportW,
        processedHeight: exportH,
        process: (sample) => {
          ctx.save();
          ctx.fillStyle = "#000000";
          ctx.fillRect(0, 0, exportW, exportH);

          if (useBlurFill) {
            const sw = sample.displayWidth || video.width || exportW;
            const sh = sample.displayHeight || video.height || exportH;
            const srcRatio = sw / sh;
            const dstRatio = exportW / exportH;

            // 1. Blurred, slightly dimmed cover background via fast small offscreen canvas
            if (blurCanvas && blurCtx) {
              let bgW = blurW;
              let bgH = blurH;
              if (srcRatio > dstRatio) {
                bgW = blurH * srcRatio;
              } else {
                bgH = blurW / srcRatio;
              }
              const bgX = (blurW - bgW) / 2;
              const bgY = (blurH - bgH) / 2;
              blurCtx.save();
              blurCtx.fillStyle = "#000000";
              blurCtx.fillRect(0, 0, blurW, blurH);
              blurCtx.filter = `${baseFilter ? `${baseFilter} ` : ""}blur(10px) brightness(0.72)`;
              sample.draw(blurCtx, bgX - 16, bgY - 16, bgW + 32, bgH + 32);
              blurCtx.restore();
              ctx.drawImage(blurCanvas, 0, 0, exportW, exportH);
            }

            // 2. Crisp contained foreground video centered
            let fgW = exportW;
            let fgH = exportH;
            if (srcRatio > dstRatio) {
              fgH = exportW / srcRatio;
            } else {
              fgW = exportH * srcRatio;
            }
            const fgX = (exportW - fgW) / 2;
            const fgY = (exportH - fgH) / 2;

            if (baseFilter) {
              ctx.filter = baseFilter;
            }
            sample.draw(ctx, fgX, fgY, fgW, fgH);
            ctx.filter = "none";
          } else {
            if (baseFilter) {
              ctx.filter = baseFilter;
            }
            sample.draw(ctx, 0, 0, exportW, exportH);
            ctx.filter = "none";
          }

          if (filterOption.overlayColor) {
            ctx.fillStyle = filterOption.overlayColor;
            ctx.fillRect(0, 0, exportW, exportH);
          }

          if (filterOption.vignette && filterOption.vignette > 0) {
            const grad = ctx.createRadialGradient(
              exportW * 0.5,
              exportH * 0.5,
              exportW * 0.28,
              exportW * 0.5,
              exportH * 0.5,
              exportH * 0.68
            );
            grad.addColorStop(0, "rgba(0, 0, 0, 0)");
            grad.addColorStop(1, `rgba(0, 0, 0, ${filterOption.vignette})`);
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, exportW, exportH);
          }
          ctx.restore();

          drawQuoteText(
            ctx,
            quote,
            style,
            exportW,
            exportH,
            resolvedFontFamily
          );

          return canvas;
        },
      },
      audio: {
        codec: "aac",
        bitrate: 128_000,
      },
    });

    if (!conversion.isValid) {
      throw new Error("Konfigurasi WebCodecs tidak valid untuk video ini.");
    }

    conversion.onProgress = (ratio) => {
      const pct = Math.min(96, Math.max(8, Math.round(8 + ratio * 88)));
      onProgress({
        phase: "rendering",
        percent: pct,
        message: `Merender video HD...`,
      });
    };

    await conversion.execute();

    onProgress({
      phase: "finalizing",
      percent: 98,
      message: "Menyelesaikan file MP4...",
    });

    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error("Hasil render MP4 kosong.");
    }

    const blob = new Blob([buffer], { type: "video/mp4" });
    const url = URL.createObjectURL(blob);

    onProgress({
      phase: "done",
      percent: 100,
      message: "Video siap disimpan!",
    });

    return {
      blob,
      url,
      fileName: buildFileName("mp4"),
      mimeType: "video/mp4",
      engine: "webcodecs",
      sizeBytes: blob.size,
    };
  } finally {
    input.dispose();
  }
}

function pickMediaRecorderMimeType(): { mimeType: string; ext: "mp4" | "webm" } {
  const candidates: Array<{ mimeType: string; ext: "mp4" | "webm" }> = [
    { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
    { mimeType: "video/mp4", ext: "mp4" },
    { mimeType: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mimeType: "video/webm", ext: "webm" },
  ];

  for (const candidate of candidates) {
    if (
      typeof MediaRecorder !== "undefined" &&
      MediaRecorder.isTypeSupported(candidate.mimeType)
    ) {
      return candidate;
    }
  }

  return { mimeType: "", ext: "webm" };
}

async function exportWithMediaRecorder(
  params: ExportParams,
  resolvedFontFamily: string
): Promise<ExportResult> {
  const { video, quote, style, onProgress } = params;

  if (typeof MediaRecorder === "undefined") {
    throw new Error("Browser ini belum mendukung perekaman video di perangkat.");
  }

  onProgress({
    phase: "preparing",
    percent: 8,
    message: "Menyiapkan mode perekaman cadangan...",
  });

  const { width: exportW, height: exportH } = ASPECT_RATIOS[style.aspectRatio];
  const canvas = document.createElement("canvas");
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Canvas 2D tidak tersedia.");
  }

  const videoEl = document.createElement("video");
  videoEl.src = video.objectUrl;
  videoEl.playsInline = true;
  videoEl.muted = false;
  videoEl.preload = "auto";
  videoEl.crossOrigin = "anonymous";

  await new Promise<void>((resolve, reject) => {
    videoEl.onloadeddata = () => resolve();
    videoEl.onerror = () => reject(new Error("Gagal memuat video untuk export."));
    videoEl.load();
  });

  const trimStart = video.trimStart;
  const trimEnd = Math.min(video.duration, trimStart + video.clipDuration);
  videoEl.currentTime = trimStart;

  await new Promise<void>((resolve) => {
    const onSeeked = () => resolve();
    videoEl.addEventListener("seeked", onSeeked, { once: true });
    window.setTimeout(resolve, 600);
  });

  const canvasStream = canvas.captureStream(EXPORT_FPS);
  let audioCtx: AudioContext | null = null;
  const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  try {
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    audioCtx = new AudioCtxClass();
    const sourceNode = audioCtx.createMediaElementSource(videoEl);
    const destNode = audioCtx.createMediaStreamDestination();
    sourceNode.connect(destNode);
    for (const track of destNode.stream.getAudioTracks()) {
      combinedTracks.push(track);
    }
  } catch {
    // Proceed with video-only if audio graph cannot attach
  }

  const combinedStream = new MediaStream(combinedTracks);
  const { mimeType, ext } = pickMediaRecorderMimeType();
  const recorder = new MediaRecorder(combinedStream, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: EXPORT_VIDEO_BITRATE,
    audioBitsPerSecond: 128_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  let rafId = 0;

  try {
    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const finalType = mimeType || (ext === "mp4" ? "video/mp4" : "video/webm");
        resolve(new Blob(chunks, { type: finalType }));
      };
      recorder.onerror = () => {
        reject(new Error("Perekaman video gagal di tengah jalan."));
      };
    });

    recorder.start(250);
    if (audioCtx && audioCtx.state === "suspended") {
      await audioCtx.resume().catch(() => undefined);
    }
    try {
      await videoEl.play();
    } catch {
      // Android Chrome may block unmuted play() after an async fallback gap
      videoEl.muted = true;
      await videoEl.play();
    }

    const drawLoop = () => {
      const vw = videoEl.videoWidth || exportW;
      const vh = videoEl.videoHeight || exportH;

      renderCompositeFrame(
        ctx,
        videoEl,
        vw,
        vh,
        exportW,
        exportH,
        quote,
        style,
        resolvedFontFamily
      );

      const elapsed = Math.max(0, videoEl.currentTime - trimStart);
      const ratio = video.clipDuration > 0 ? Math.min(1, elapsed / video.clipDuration) : 1;
      onProgress({
        phase: "rendering",
        percent: Math.min(96, Math.max(10, Math.round(10 + ratio * 86))),
        message: "Merekam video & audio asli...",
      });

      if (videoEl.ended || videoEl.currentTime >= trimEnd - 0.04) {
        videoEl.pause();
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
        return;
      }

      rafId = window.requestAnimationFrame(drawLoop);
    };

    rafId = window.requestAnimationFrame(drawLoop);

    const blob = await stoppedPromise;

    onProgress({
      phase: "done",
      percent: 100,
      message: "Video siap disimpan!",
    });

    const url = URL.createObjectURL(blob);
    return {
      blob,
      url,
      fileName: buildFileName(ext),
      mimeType: blob.type || (ext === "mp4" ? "video/mp4" : "video/webm"),
      engine: "mediarecorder",
      sizeBytes: blob.size,
    };
  } finally {
    window.cancelAnimationFrame(rafId);
    videoEl.pause();
    videoEl.removeAttribute("src");
    videoEl.load();
    combinedStream.getTracks().forEach((t) => t.stop());
    if (audioCtx) {
      audioCtx.close().catch(() => undefined);
    }
  }
}

export async function exportVideoWithOverlay(
  params: ExportParams
): Promise<ExportResult> {
  const { style, onProgress } = params;
  const fontOption = FONT_OPTIONS[style.fontId];

  onProgress({
    phase: "preparing",
    percent: 3,
    message: "Memastikan huruf & gaya siap...",
  });

  const resolvedFontFamily = await ensureCanvasFontReady(
    fontOption,
    style.fontSize * fontOption.scaleFactor
  );

  if (isWebCodecsSupported()) {
    try {
      return await exportWithMediabunny(params, resolvedFontFamily);
    } catch (err) {
      console.warn(
        "[Rangkai Export] WebCodecs/mediabunny gagal, beralih ke MediaRecorder:",
        err
      );
    }
  }

  return exportWithMediaRecorder(params, resolvedFontFamily);
}
