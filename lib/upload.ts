/**
 * Strict server-side image validation using file magic bytes (not client MIME or extension).
 * Blocks SVG/HTML XSS uploads and oversized files.
 */

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ValidatedImageUpload {
  buffer: Buffer;
  contentType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  extension: "jpg" | "png" | "webp" | "gif";
}

function detectImageTypeFromMagicBytes(
  buf: Buffer
): { contentType: ValidatedImageUpload["contentType"]; extension: ValidatedImageUpload["extension"] } | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { contentType: "image/png", extension: "png" };
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { contentType: "image/webp", extension: "webp" };
  }

  // GIF: "GIF87a" or "GIF89a"
  const gifHeader = buf.subarray(0, 6).toString("ascii");
  if (gifHeader === "GIF87a" || gifHeader === "GIF89a") {
    return { contentType: "image/gif", extension: "gif" };
  }

  return null;
}

export async function validateImageFile(
  file: File,
  maxBytes = MAX_IMAGE_UPLOAD_BYTES
): Promise<
  | { ok: true; data: ValidatedImageUpload }
  | { ok: false; error: string }
> {
  if (file.size <= 0) {
    return { ok: false, error: "Uploaded file is empty." };
  }

  if (file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return { ok: false, error: `Image exceeds maximum size limit of ${maxMb}MB.` };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = detectImageTypeFromMagicBytes(buffer);

  if (!detected) {
    return {
      ok: false,
      error: "Unsupported file format. Only JPEG, PNG, WebP, and GIF images are allowed.",
    };
  }

  return {
    ok: true,
    data: {
      buffer,
      contentType: detected.contentType,
      extension: detected.extension,
    },
  };
}
