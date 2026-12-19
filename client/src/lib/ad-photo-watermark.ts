const WATERMARK_TEXT = "incontridibakeka.com";
const SUPPORTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_DIMENSION = 2048;

function outputTypeFor(file: File): "image/webp" | "image/jpeg" {
  return file.type === "image/png" ? "image/webp" : "image/jpeg";
}

function outputNameFor(file: File, type: string): string {
  const extension = type === "image/webp" ? "webp" : "jpg";
  const base = file.name.replace(/\.[^.]+$/, "") || "foto-annuncio";
  return `${base}-incontridibakeka.${extension}`;
}

function roundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function drawSegmentedText(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  alpha: number,
) {
  const segments = [
    { text: "incontri", color: `rgba(253, 230, 138, ${alpha})` },
    { text: "dibakeka", color: `rgba(253, 164, 175, ${alpha})` },
    { text: ".com", color: `rgba(255, 255, 255, ${alpha})` },
  ];
  const widths = segments.map((segment) => context.measureText(segment.text).width);
  let x = centerX - widths.reduce((sum, width) => sum + width, 0) / 2;

  context.save();
  context.textAlign = "left";
  context.textBaseline = "middle";
  segments.forEach((segment, index) => {
    context.fillStyle = segment.color;
    context.fillText(segment.text, x, centerY);
    x += widths[index];
  });
  context.restore();
}

function drawWatermark(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
) {
  const shortSide = Math.min(width, height);
  const diagonalSize = Math.max(24, Math.min(shortSide * 0.085, width * 0.075));

  context.save();
  context.translate(width / 2, height / 2);
  context.rotate((-18 * Math.PI) / 180);
  context.font = `900 ${diagonalSize}px Arial, Helvetica, sans-serif`;
  context.shadowColor = "rgba(0, 0, 0, 0.9)";
  context.shadowBlur = Math.max(3, diagonalSize * 0.12);
  context.shadowOffsetY = Math.max(1, diagonalSize * 0.04);

  // Tre righe diagonali: anche un ritaglio centrale conserva la firma.
  drawSegmentedText(context, 0, -diagonalSize * 2.15, 0.3);
  drawSegmentedText(context, 0, 0, 0.48);
  drawSegmentedText(context, 0, diagonalSize * 2.15, 0.3);
  context.restore();

  // Firma leggibile in basso al centro, lontana dai bordi facilmente tagliabili.
  const pillFontSize = Math.max(15, Math.min(shortSide * 0.038, 42));
  context.save();
  context.font = `800 ${pillFontSize}px Arial, Helvetica, sans-serif`;
  const textWidth = context.measureText(WATERMARK_TEXT).width;
  const paddingX = pillFontSize * 0.85;
  const pillWidth = textWidth + paddingX * 2;
  const pillHeight = pillFontSize * 1.85;
  const pillX = (width - pillWidth) / 2;
  const pillY = height - pillHeight - Math.max(14, shortSide * 0.035);

  context.shadowColor = "rgba(0, 0, 0, 0.5)";
  context.shadowBlur = pillFontSize * 0.45;
  context.shadowOffsetY = pillFontSize * 0.12;
  roundedRect(context, pillX, pillY, pillWidth, pillHeight, pillHeight / 2);
  context.fillStyle = "rgba(0, 0, 0, 0.58)";
  context.fill();
  context.shadowColor = "transparent";
  context.lineWidth = Math.max(1, pillFontSize * 0.045);
  context.strokeStyle = "rgba(252, 211, 77, 0.55)";
  context.stroke();
  drawSegmentedText(context, width / 2, pillY + pillHeight / 2, 0.96);
  context.restore();
}

async function loadBitmap(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap !== "function") {
    throw new Error("createImageBitmap non disponibile");
  }
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return createImageBitmap(file);
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Applica permanentemente la firma del sito prima dell'upload.
 * In caso di formato/browser non supportato restituisce il file originale:
 * l'overlay React resta comunque visibile su card, dettaglio e galleria.
 */
export async function watermarkAdPhoto(file: File): Promise<File> {
  if (!SUPPORTED_TYPES.has(file.type) || typeof document === "undefined") {
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await loadBitmap(file);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d", { alpha: false });
    if (!context) return file;

    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    drawWatermark(context, width, height);

    const preferredType = outputTypeFor(file);
    let blob = await canvasToBlob(canvas, preferredType, 0.9);
    let type = preferredType;
    if (!blob || (preferredType === "image/webp" && blob.type !== "image/webp")) {
      type = "image/jpeg";
      blob = await canvasToBlob(canvas, type, 0.9);
    }
    if (!blob) return file;

    return new File([blob], outputNameFor(file, type), {
      type,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

export async function watermarkAdPhotos(files: File[]): Promise<File[]> {
  const watermarked: File[] = [];
  for (const file of files) {
    watermarked.push(await watermarkAdPhoto(file));
  }
  return watermarked;
}
