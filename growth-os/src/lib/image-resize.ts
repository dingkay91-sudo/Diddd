"use client";

/**
 * Downscale an image in the browser and return base64 JPEG/PNG data.
 * Keeps dashboards legible (max 2000px) while staying well under request limits.
 */
export async function resizeImage(file: File, maxSide = 2000): Promise<{ media_type: "image/jpeg" | "image/png"; data: string; previewUrl: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  const media_type = "image/jpeg" as const;
  const dataUrl = canvas.toDataURL(media_type, 0.9);
  return { media_type, data: dataUrl.split(",")[1], previewUrl: dataUrl };
}
