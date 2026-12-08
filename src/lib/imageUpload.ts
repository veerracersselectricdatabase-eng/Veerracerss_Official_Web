import type { SupabaseClient } from "@supabase/supabase-js";

export interface ImageUploadOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  maxSizeBytes?: number;
}

export const MAX_IMAGE_UPLOAD_BYTES = 1 * 1024 * 1024; // 1 MB strict cap
export const UPLOAD_IMAGE_HINT =
  "Upload an image within 1 MB (larger images are auto-compressed to WebP before upload).";

const FOLDER_DIMENSIONS: Record<string, { maxWidth: number; maxHeight: number }> = {
  "domain-members": { maxWidth: 800, maxHeight: 800 },
  faculty: { maxWidth: 800, maxHeight: 800 },
  council: { maxWidth: 800, maxHeight: 800 },
  alumni: { maxWidth: 800, maxHeight: 800 },
  sponsors: { maxWidth: 800, maxHeight: 800 },
  cars: { maxWidth: 1600, maxHeight: 1600 },
  about: { maxWidth: 1600, maxHeight: 1600 },
  achievements: { maxWidth: 1600, maxHeight: 1600 },
};

function renderScaledCanvasBlob(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  quality: number
): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((result) => resolve(result), "image/webp", quality);
  });
}

/**
 * Compresses and resizes raster images (PNG/JPEG/WebP) to WebP in the browser
 * before uploading to Supabase Storage, iteratively reducing quality/dimensions
 * if needed so the final output stays strictly within `maxSizeBytes` (default 1 MB).
 */
export async function compressImageToWebP(
  file: File,
  options: ImageUploadOptions = {}
): Promise<File> {
  if (
    typeof window === "undefined" ||
    !file.type.startsWith("image/") ||
    file.type === "image/svg+xml" ||
    file.type === "image/gif"
  ) {
    return file;
  }

  const maxWidth = options.maxWidth ?? 1200;
  const maxHeight = options.maxHeight ?? 1200;
  const targetMaxBytes = options.maxSizeBytes ?? MAX_IMAGE_UPLOAD_BYTES;
  const initialQuality = options.quality ?? 0.84;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Failed to decode image for optimization."));
      image.src = objectUrl;
    });

    const baseScale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
    let currentW = Math.max(1, Math.round(img.naturalWidth * baseScale));
    let currentH = Math.max(1, Math.round(img.naturalHeight * baseScale));

    const qualitySteps = [initialQuality, 0.72, 0.6, 0.48];
    let bestBlob: Blob | null = null;

    // 1. Try stepping down WebP quality at target dimensions
    for (const q of qualitySteps) {
      const candidate = await renderScaledCanvasBlob(img, currentW, currentH, q);
      if (!candidate) break;
      bestBlob = candidate;
      if (candidate.size <= targetMaxBytes) break;
    }

    // 2. If still above 1 MB, progressively downscale dimensions
    let downscalePass = 0;
    while (bestBlob && bestBlob.size > targetMaxBytes && downscalePass < 3) {
      downscalePass++;
      currentW = Math.max(320, Math.round(currentW * 0.75));
      currentH = Math.max(320, Math.round(currentH * 0.75));
      const candidate = await renderScaledCanvasBlob(img, currentW, currentH, 0.68);
      if (!candidate) break;
      bestBlob = candidate;
    }

    if (!bestBlob) return file;

    // Only keep original if it is already WebP, already <= 1 MB, and smaller than re-encoded blob
    if (
      file.type === "image/webp" &&
      file.size <= targetMaxBytes &&
      file.size <= bestBlob.size &&
      baseScale === 1
    ) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([bestBlob], `${baseName}.webp`, {
      type: bestBlob.type || "image/webp",
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Compresses raster images to WebP (<= 1 MB) and uploads to Supabase Storage
 * with a 1-year immutable Cache-Control header (`31536000` seconds).
 */
export async function uploadOptimizedToStorage(
  supabase: SupabaseClient,
  file: File,
  bucket: string,
  folder: string = "",
  options: ImageUploadOptions = {}
): Promise<string> {
  const isRasterImage =
    file.type.startsWith("image/") &&
    file.type !== "image/svg+xml" &&
    file.type !== "image/gif";

  const folderPreset = folder ? FOLDER_DIMENSIONS[folder] : undefined;
  const maxImageBytes = options.maxSizeBytes ?? MAX_IMAGE_UPLOAD_BYTES;

  const processedFile = isRasterImage
    ? await compressImageToWebP(file, {
        maxWidth: options.maxWidth ?? folderPreset?.maxWidth ?? (bucket === "alumni-images" ? 800 : 1200),
        maxHeight: options.maxHeight ?? folderPreset?.maxHeight ?? (bucket === "alumni-images" ? 800 : 1200),
        quality: options.quality ?? 0.84,
        maxSizeBytes: maxImageBytes,
      })
    : file;

  const maxAllowedBytes = isRasterImage
    ? maxImageBytes
    : options.maxSizeBytes ?? (bucket === "member-images" ? 2 * 1024 * 1024 : 5 * 1024 * 1024);

  if (processedFile.size > maxAllowedBytes) {
    const maxMb = (maxAllowedBytes / (1024 * 1024)).toFixed(1);
    throw new Error(`File exceeds maximum allowed size (${maxMb} MB after optimization)`);
  }

  const cleanExt = (processedFile.name.split(".").pop() || "bin").toLowerCase();
  const cleanName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${cleanExt}`;
  const storagePath = folder ? `${folder}/${cleanName}` : cleanName;

  const { error } = await supabase.storage.from(bucket).upload(storagePath, processedFile, {
    cacheControl: "31536000",
    upsert: true,
    contentType: processedFile.type || "application/octet-stream",
  });

  if (error) throw error;

  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(storagePath);
  return pub.publicUrl;
}
