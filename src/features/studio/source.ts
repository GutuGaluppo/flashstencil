/** Entrada de imagem do Studio: decodifica uma vez e rasteriza na resolução que for preciso. */

export interface Photo {
  id: number;
  name: string;
  bitmap: ImageBitmap;
  aspect: number;
  /** Lado maior da foto original, em pixels. Define o quanto de detalhe ela realmente tem. */
  nativeSide: number;
  /** Resolução de referência dos ajustes: a da foto, até 1100 px. */
  referenceSide: number;
}

let nextId = 1;

export async function openPhoto(file: Blob, name: string): Promise<Photo> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const nativeSide = Math.max(bitmap.width, bitmap.height);
  return {
    id: nextId++,
    name,
    bitmap,
    aspect: bitmap.width / bitmap.height,
    nativeSide,
    referenceSide: Math.min(nativeSide, 1100),
  };
}

/** Pixels da foto com o lado maior em `longSide`. Nunca aumenta além do original sem avisar. */
export function rasterize(photo: Photo, longSide: number): ImageData {
  const { bitmap } = photo;
  const scale = longSide / Math.max(bitmap.width, bitmap.height);
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D indisponível.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

/** Primeira imagem de um evento de colar ou soltar, se houver. */
export function imageFromTransfer(items: DataTransfer | null): File | null {
  if (!items) return null;
  for (const file of Array.from(items.files)) if (file.type.startsWith("image/")) return file;
  return null;
}
