import { type Gray, renderToRgba } from "../../core/imaging/filters";
import { encodeM08fJob } from "../../core/printing/phomemoM08f";
import { PHOMEMO_M08F } from "../../core/printing/profiles";
import { packBits } from "../../core/printing/raster";
import { prepareInk, renderSheet, type SheetRaster } from "../../core/studio/sheets";
import { mmToPx } from "../../core/units";
import type { Tile } from "../print/tilePlanner";

/** Rótulo da folha (A1, B2…) como imagem de 1 bit, para sair impresso na margem. */
export function makeLabel(text: string): Gray {
  const h = Math.max(12, mmToPx(PHOMEMO_M08F.marginMm - 1.5, PHOMEMO_M08F.dpi));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D indisponível.");
  ctx.font = `800 ${h}px "Inter Variable", system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + 4;
  canvas.width = w;
  canvas.height = h;
  ctx.font = `800 ${h * 0.92}px "Inter Variable", system-ui, sans-serif`;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#000";
  ctx.fillText(text, 2, h * 0.84);
  const { data } = ctx.getImageData(0, 0, w, h);
  const out = new Float32Array(w * h).fill(1);
  for (let i = 0; i < out.length; i++) if ((data[i * 4 + 3] ?? 0) > 110) out[i] = 0;
  return { data: out, width: w, height: h };
}

export function sheetFor(
  ink: Gray,
  tile: Tile,
  mirror: boolean,
  label: string,
): { raster: SheetRaster; packed: ReturnType<typeof packBits> } {
  const raster = renderSheet(prepareInk(ink, mirror), tile, mirror, makeLabel(label));
  return { raster, packed: packBits(raster.image) };
}

export function jobBytes(packed: ReturnType<typeof packBits>, density: number) {
  return encodeM08fJob(packed, { density });
}

/** A folha como imagem para mostrar na tela: preto sobre papel, do jeito que a térmica imprime. */
export function sheetToImageData(img: Gray): ImageData {
  const rgba = renderToRgba(img, { color: "#000000", oneBit: true, transparent: false });
  return new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, img.width, img.height);
}

/** PNG de 1 bit (preto e branco) da folha, para quem imprime por outro caminho. */
export function sheetToPngBlob(img: Gray): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  canvas.getContext("2d")?.putImageData(sheetToImageData(img), 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
