"use client";

export type StripPreset = "classic" | "romantic" | "analog";
export type StripColorMode = "monochrome" | "color";
export type StripLayout = "portrait" | "square";
export type StripPhoto = { id: string; poseNumber: number; participantId: string };
export type StripPerson = { id: string; role: "creator" | "partner"; nickname: string };
export type StripPhotoCache = Map<string, Promise<Blob>>;

type PresetSettings = {
  paper: string;
  ink: string;
  filter: string;
  colorFilter: string;
  grain: number;
  vignette: number;
  gutter: number;
  caption: string;
};

const presets: Record<StripPreset, PresetSettings> = {
  classic: { paper: "#fffaf3", ink: "#201d1b", filter: "grayscale(1) contrast(1.05)", colorFilter: "contrast(1.05) saturate(1.04)", grain: 0.02, vignette: 0.08, gutter: 22, caption: "A CLASSIC LITTLE MEMORY" },
  romantic: { paper: "#fff4ef", ink: "#704144", filter: "grayscale(1) sepia(.14) contrast(1.02)", colorFilter: "sepia(.12) saturate(1.15) contrast(1.02)", grain: 0.035, vignette: 0.04, gutter: 28, caption: "MADE WITH A LITTLE LOVE" },
  analog: { paper: "#f6edda", ink: "#332720", filter: "grayscale(1) contrast(1.22) brightness(.96)", colorFilter: "sepia(.08) saturate(1.2) contrast(1.22) brightness(.96)", grain: 0.12, vignette: 0.22, gutter: 18, caption: "ONE ROLL · TWO HEARTS" }
};

export function getPhotostripFilter(preset: StripPreset, colorMode: StripColorMode) {
  const settings = presets[preset];
  return colorMode === "color" ? settings.colorFilter : settings.filter;
}

export function getStripDimensions(layout: StripLayout) {
  return layout === "portrait" ? { width: 1320, height: 3500 } : { width: 1600, height: 1600 };
}

export function coverCrop(sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number) {
  const scale = Math.max(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const width = targetWidth / scale;
  const height = targetHeight / scale;
  return {
    x: (sourceWidth - width) / 2,
    y: (sourceHeight - height) / 2,
    width,
    height
  };
}

export function containFit(sourceWidth: number, sourceHeight: number, targetWidth: number, targetHeight: number) {
  const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return {
    x: (targetWidth - width) / 2,
    y: (targetHeight - height) / 2,
    width,
    height
  };
}

async function fetchPhotoBlob(id: string): Promise<Blob> {
  const response = await fetch(`/api/media/${id}`, { cache: "no-store", credentials: "same-origin" });
  if (!response.ok) throw new Error("A private photo could not be loaded. Refresh and try again.");
  return response.blob();
}

function getPhotoBlob(id: string, cache: StripPhotoCache): Promise<Blob> {
  const cached = cache.get(id);
  if (cached) return cached;
  const pending = fetchPhotoBlob(id);
  cache.set(id, pending);
  void pending.catch(() => {
    if (cache.get(id) === pending) cache.delete(id);
  });
  return pending;
}

async function loadPhoto(id: string, cache?: StripPhotoCache): Promise<ImageBitmap> {
  const blob = cache ? await getPhotoBlob(id, cache) : await fetchPhotoBlob(id);
  return createImageBitmap(blob, { imageOrientation: "from-image" });
}

export function applyMonochromePixels(pixels: Uint8ClampedArray) {
  for (let index = 0; index < pixels.length; index += 4) {
    const luminance = Math.round(pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114);
    pixels[index] = luminance;
    pixels[index + 1] = luminance;
    pixels[index + 2] = luminance;
  }
}

function drawGrain(context: CanvasRenderingContext2D, width: number, height: number, amount: number) {
  const count = Math.floor(width * height * amount / 100);
  let seed = 19841;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  context.save();
  for (let index = 0; index < count; index += 1) {
    const alpha = random() * 0.1;
    context.fillStyle = random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    context.fillRect(random() * width, random() * height, 1.5, 1.5);
  }
  context.restore();
}

export async function renderPhotostrip(input: {
  photos: StripPhoto[];
  participants: StripPerson[];
  message: string | null;
  date: Date;
  preset: StripPreset;
  colorMode: StripColorMode;
  layout: StripLayout;
  poseOrder: number[];
  swapPositions: boolean;
  photoCache?: StripPhotoCache;
}): Promise<Blob> {
  const { photos, participants, message, date, preset, colorMode, layout, poseOrder, swapPositions, photoCache } = input;
  if (photos.length !== 8) throw new Error("A complete memory needs all eight original photos.");
  const creator = participants.find((person) => person.role === "creator");
  const partner = participants.find((person) => person.role === "partner");
  if (!creator || !partner) throw new Error("Both participants must finish before making the strip.");
  if (poseOrder.length !== 4 || new Set(poseOrder).size !== 4 || poseOrder.some((pose) => ![1, 2, 3, 4].includes(pose))) {
    throw new Error("The photo strip order must contain each pose exactly once.");
  }
  const byParticipantAndPose = new Map(photos.map((photo) => [`${photo.participantId}:${photo.poseNumber}`, photo]));
  const pairs = poseOrder.map((pose) => {
    const creatorPhoto = byParticipantAndPose.get(`${creator.id}:${pose}`);
    const partnerPhoto = byParticipantAndPose.get(`${partner.id}:${pose}`);
    if (!creatorPhoto || !partnerPhoto) throw new Error("One or more matching photos are missing.");
    return [creatorPhoto, partnerPhoto] as const;
  });
  const ordered = layout === "portrait"
    ? pairs.flatMap(([creatorPhoto, partnerPhoto]) => swapPositions ? [partnerPhoto, creatorPhoto] : [creatorPhoto, partnerPhoto])
    : [
        ...pairs.map(([creatorPhoto, partnerPhoto]) => swapPositions ? partnerPhoto : creatorPhoto),
        ...pairs.map(([creatorPhoto, partnerPhoto]) => swapPositions ? creatorPhoto : partnerPhoto)
      ];
  const images = await Promise.all(ordered.map((photo) => loadPhoto(photo.id, photoCache)));
  const settings = presets[preset];
  const dimensions = getStripDimensions(layout);
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not create the photostrip.");
  context.fillStyle = settings.paper;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.textAlign = "center";
  context.fillStyle = settings.ink;
  context.font = "700 22px Arial";
  context.fillText("OTHER HALF", canvas.width / 2, 65);
  context.font = "italic 40px Georgia";
  context.fillText(`${creator.nickname}  +  ${partner.nickname}`, canvas.width / 2, 125);

  const margin = layout === "portrait" ? 52 : 56;
  const gap = settings.gutter;
  const columns = layout === "portrait" ? 2 : 4;
  const rows = layout === "portrait" ? 4 : 2;
  const photoWidth = (canvas.width - margin * 2 - gap * (columns - 1)) / columns;
  const photoHeight = layout === "portrait" ? 760 : 510;
  const rowGap = layout === "portrait" ? 24 : 28;
  const firstY = layout === "portrait" ? 166 : 180;
  images.forEach((image, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const x = margin + column * (photoWidth + gap);
    const y = firstY + row * (photoHeight + rowGap);
    context.save();
    context.fillStyle = "#fff";
    context.fillRect(x - 5, y - 5, photoWidth + 10, photoHeight + 10);
    context.fillStyle = settings.paper;
    context.fillRect(x, y, photoWidth, photoHeight);
    const fit = containFit(image.width, image.height, photoWidth, photoHeight);
    const imageWidth = fit.width;
    const imageHeight = fit.height;
    const imageX = x + fit.x;
    const imageY = y + fit.y;
    const supportsCanvasFilter = typeof context.filter === "string";
    if (supportsCanvasFilter) context.filter = getPhotostripFilter(preset, colorMode);
    context.drawImage(image, imageX, imageY, imageWidth, imageHeight);
    if (supportsCanvasFilter) context.filter = "none";
    else if (colorMode === "monochrome") {
      const pixels = context.getImageData(imageX, imageY, imageWidth, imageHeight);
      applyMonochromePixels(pixels.data);
      context.putImageData(pixels, imageX, imageY);
    }
    if (settings.vignette) {
      const gradient = context.createRadialGradient(
        x + photoWidth / 2, y + photoHeight / 2, photoHeight * 0.2,
        x + photoWidth / 2, y + photoHeight / 2, photoWidth * 0.72
      );
      gradient.addColorStop(0, "rgba(0,0,0,0)");
      gradient.addColorStop(1, `rgba(0,0,0,${settings.vignette})`);
      context.fillStyle = gradient;
      context.fillRect(x, y, photoWidth, photoHeight);
    }
    context.restore();
  });
  drawGrain(context, canvas.width, canvas.height, settings.grain);
  const footerY = firstY + rows * (photoHeight + rowGap) + 10;
  context.fillStyle = settings.ink;
  context.textAlign = "center";
  context.font = "italic 23px Georgia";
  if (message?.trim()) context.fillText(`“${message.trim().slice(0, 65)}”`, canvas.width / 2, footerY);
  context.font = "700 15px Arial";
  context.fillText(settings.caption, canvas.width / 2, footerY + 36);
  context.font = "13px Arial";
  context.fillText(date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }), canvas.width / 2, footerY + 62);

  images.forEach((image) => image.close());
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Your browser could not export the photostrip.")), "image/png");
  });
}
