"use client";

export interface ImageOptimizeOptions {
  maxDimension?: number;
  quality?: number;
}

export interface OptimizedImageResult {
  file: File;
  originalBytes: number;
  optimizedBytes: number;
  wasOptimized: boolean;
}

/**
 * Resizes oversized photos and converts them to crisp WebP in the browser
 * before uploading to Supabase Storage. Preserves animated GIFs and falls
 * back safely to the original file if Canvas WebP encoding is unsupported.
 */
export async function optimizeImageForUpload(
  file: File,
  options: ImageOptimizeOptions = {}
): Promise<OptimizedImageResult> {
  const maxDimension = options.maxDimension ?? 1600;
  const quality = options.quality ?? 0.86;
  const originalBytes = file.size;

  // Skip animated GIFs or very small already-WebP files
  if (
    typeof window === "undefined" ||
    file.type === "image/gif" ||
    (file.type === "image/webp" && file.size < 250 * 1024)
  ) {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      wasOptimized: false,
    };
  }

  let bitmap: ImageBitmap | null = null;
  let objectUrl: string | null = null;

  try {
    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawSource: CanvasImageSource;

    if (typeof createImageBitmap === "function") {
      bitmap = await createImageBitmap(file);
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
      drawSource = bitmap;
    } else {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not decode image"));
        el.src = objectUrl!;
      });
      sourceWidth = img.naturalWidth;
      sourceHeight = img.naturalHeight;
      drawSource = img;
    }

    if (!sourceWidth || !sourceHeight) {
      return {
        file,
        originalBytes,
        optimizedBytes: originalBytes,
        wasOptimized: false,
      };
    }

    const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        file,
        originalBytes,
        optimizedBytes: originalBytes,
        wasOptimized: false,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", quality)
    );

    if (!blob || blob.type !== "image/webp") {
      return {
        file,
        originalBytes,
        optimizedBytes: originalBytes,
        wasOptimized: false,
      };
    }

    // Keep original if WebP somehow ended up larger and dimensions did not shrink
    if (scale === 1 && blob.size >= originalBytes) {
      return {
        file,
        originalBytes,
        optimizedBytes: originalBytes,
        wasOptimized: false,
      };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "upload";
    const optimizedFile = new File([blob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });

    return {
      file: optimizedFile,
      originalBytes,
      optimizedBytes: optimizedFile.size,
      wasOptimized: true,
    };
  } catch {
    return {
      file,
      originalBytes,
      optimizedBytes: originalBytes,
      wasOptimized: false,
    };
  } finally {
    if (bitmap) bitmap.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export const MAX_SERVER_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB post-optimization server cap
const MAX_RAW_CLIENT_BYTES = 25 * 1024 * 1024; // 25 MB pre-compression safety cap
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export function validateClientImageFile(
  file: File
): { ok: true } | { ok: false; error: string } {
  if (!file || file.size <= 0) {
    return { ok: false, error: "Selected file is empty." };
  }

  const lowerName = file.name.toLowerCase();
  const lowerType = (file.type || "").toLowerCase();

  if (
    lowerType === "image/heic" ||
    lowerType === "image/heif" ||
    lowerName.endsWith(".heic") ||
    lowerName.endsWith(".heif")
  ) {
    return {
      ok: false,
      error:
        "iPhone HEIC photos aren't supported directly — please export or save as JPG or PNG first.",
    };
  }

  if (!ALLOWED_IMAGE_MIMES.has(lowerType)) {
    return {
      ok: false,
      error: "Unsupported file format. Please upload a JPG, PNG, WebP, or GIF image.",
    };
  }

  if (file.size > MAX_RAW_CLIENT_BYTES) {
    return {
      ok: false,
      error: "Image is too large (over 25 MB). Please choose a smaller photo.",
    };
  }

  return { ok: true };
}

export function formatFileBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
