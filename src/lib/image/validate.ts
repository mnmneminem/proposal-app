import sharp from "sharp";
import { ApiError } from "../server/api";

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const allowedFormats = new Set(["jpeg", "png", "webp"]);
const mimeByFormat: Record<string, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp"
};

export async function validatePhotoUpload(file: File) {
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES) {
    throw new ApiError(413, "Each photo must be smaller than 3 MB.");
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new ApiError(415, "Upload a JPEG, PNG or WebP photo.");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    metadata = await sharp(buffer, { limitInputPixels: 40_000_000, failOn: "error" }).metadata();
  } catch {
    throw new ApiError(415, "The uploaded file is not a readable image.");
  }
  if (!metadata.format || !allowedFormats.has(metadata.format) || !metadata.width || !metadata.height) {
    throw new ApiError(415, "The uploaded file is not a supported image.");
  }
  if (mimeByFormat[metadata.format] !== file.type) {
    throw new ApiError(415, "The file type does not match the image content.");
  }
  if (metadata.width > 6000 || metadata.height > 6000 || metadata.width * metadata.height > 40_000_000) {
    throw new ApiError(413, "Photo dimensions are too large.");
  }
  return { buffer, mimeType: mimeByFormat[metadata.format], width: metadata.width, height: metadata.height };
}
