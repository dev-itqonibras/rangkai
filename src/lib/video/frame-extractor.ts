import { ASPECT_RATIOS, type AspectRatioId } from "@/lib/types";

const MAX_DATA_URL_LENGTH = 195_000; // ~145 KB binary JPEG

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const clamped = Math.max(0, Math.min(timeSec, Math.max(0, (video.duration || 0) - 0.05)));
    if (Math.abs(video.currentTime - clamped) < 0.05 && video.readyState >= 2) {
      resolve();
      return;
    }

    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Gagal membaca frame video."));
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 4000);

    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };

    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = clamped;
  });
}

function captureCenterCroppedFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  frameWidth: number,
  frameHeight: number
): string {
  const vw = video.videoWidth || frameWidth;
  const vh = video.videoHeight || frameHeight;
  const targetRatio = frameWidth / frameHeight;
  const sourceRatio = vw / vh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (sourceRatio > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else if (sourceRatio < targetRatio) {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, frameWidth, frameHeight);
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, frameWidth, frameHeight);

  let dataUrl = canvas.toDataURL("image/jpeg", 0.72);
  if (dataUrl.length > MAX_DATA_URL_LENGTH) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.55);
  }
  return dataUrl;
}

/**
 * Extracts 1–2 compressed JPEG frames (< 150 KB each) cropped to the active aspect ratio
 * from a local video URL for AI Vision analysis (Auto-Placement & AI Quote).
 */
export async function extractVideoFrames(
  objectUrl: string,
  trimStart: number,
  clipDuration: number,
  aspectRatio: AspectRatioId = "9:16"
): Promise<string[]> {
  const { frameWidth, frameHeight } = ASPECT_RATIOS[aspectRatio];
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = objectUrl;

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Tidak dapat memuat video untuk analisis."));
    };
    const cleanup = () => {
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("loadeddata", onLoaded, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.load();
  });

  const canvas = document.createElement("canvas");
  canvas.width = frameWidth;
  canvas.height = frameHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    video.src = "";
    return [];
  }

  const timestamps =
    clipDuration >= 2.5
      ? [trimStart + clipDuration * 0.2, trimStart + clipDuration * 0.65]
      : [trimStart + clipDuration * 0.3];

  const frames: string[] = [];
  try {
    for (const ts of timestamps) {
      await seekVideo(video, ts);
      frames.push(
        captureCenterCroppedFrame(video, canvas, ctx, frameWidth, frameHeight)
      );
    }
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  return frames;
}

/**
 * Extracts lightweight filmstrip thumbnails evenly spaced across the full video
 * for the CapCut-style VideoTrimBar.
 */
export async function extractTimelineThumbnails(
  objectUrl: string,
  duration: number,
  count = 8
): Promise<string[]> {
  if (!Number.isFinite(duration) || duration <= 0) return [];

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = objectUrl;

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Gagal memuat video untuk thumbnail timeline."));
    };
    const cleanup = () => {
      video.removeEventListener("loadeddata", onLoaded);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("loadeddata", onLoaded, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.load();
  });

  const thumbW = 72;
  const thumbH = 96;
  const canvas = document.createElement("canvas");
  canvas.width = thumbW;
  canvas.height = thumbH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    video.src = "";
    return [];
  }

  const thumbs: string[] = [];
  try {
    const vw = video.videoWidth || thumbW;
    const vh = video.videoHeight || thumbH;
    const targetRatio = thumbW / thumbH;
    const sourceRatio = vw / vh;

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;
    if (sourceRatio > targetRatio) {
      sw = vh * targetRatio;
      sx = (vw - sw) / 2;
    } else if (sourceRatio < targetRatio) {
      sh = vw / targetRatio;
      sy = (vh - sh) / 2;
    }

    for (let i = 0; i < count; i += 1) {
      const ts = ((i + 0.5) / count) * duration;
      await seekVideo(video, ts);
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, thumbW, thumbH);
      thumbs.push(canvas.toDataURL("image/jpeg", 0.55));
    }
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
  }

  return thumbs;
}

/**
 * Reads video metadata (duration, width, height) from a local Object URL.
 */
export async function readVideoMetadata(objectUrl: string): Promise<{
  duration: number;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const cleanup = () => {
      video.removeAttribute("src");
      video.load();
    };

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const width = video.videoWidth || 1080;
      const height = video.videoHeight || 1920;
      cleanup();
      resolve({ duration, width, height });
    };

    video.onerror = () => {
      cleanup();
      reject(new Error("Format video tidak didukung oleh browser ini."));
    };

    video.src = objectUrl;
  });
}
