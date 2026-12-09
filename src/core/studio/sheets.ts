import { planTiles, type Tile } from "../../features/print/tilePlanner";
import type { Gray } from "../imaging/filters";
import { crop, drawCross, mirrorX, stamp } from "../imaging/gray";
import { PHOMEMO_M08F, type PrinterProfile } from "../printing/profiles";
import { mmToPx } from "../units";

/** Sobreposição entre folhas vizinhas, em mm. As cruzes de registro caem nessa faixa. */
export const OVERLAP_MM = 10;

export interface ArtSize {
  widthMm: number;
  heightMm: number;
}

/** Tamanho do desenho a partir da altura desejada, mantendo a proporção da foto. */
export function artSizeFromHeight(aspect: number, heightMm: number): ArtSize {
  return { widthMm: heightMm * aspect, heightMm };
}

/** Tamanho do desenho a partir da largura desejada. */
export function artSizeFromWidth(aspect: number, widthMm: number): ArtSize {
  return { widthMm, heightMm: widthMm / aspect };
}

/** Pixels do desenho na grade da impressora. Esta é a resolução em que o stencil é gerado. */
export function artPixels(art: ArtSize, profile: PrinterProfile = PHOMEMO_M08F) {
  return {
    width: Math.max(1, mmToPx(art.widthMm, profile.dpi)),
    height: Math.max(1, mmToPx(art.heightMm, profile.dpi)),
  };
}

/** Largura do raster em pontos, múltipla de 8 como exige o formato de 1 bit. */
export function rasterWidthPx(profile: PrinterProfile = PHOMEMO_M08F): number {
  return Math.ceil(mmToPx(profile.printableWidthMm, profile.dpi) / 8) * 8;
}

export interface SheetPlan {
  cols: number;
  rows: number;
  tiles: Tile[];
}

/**
 * Divide o desenho em folhas A4. Com o espelho ligado, a numeração segue o desenho como ele
 * ficará na pele (não como sai da impressora), então A1 é sempre o canto superior esquerdo visto.
 */
export function planSheets(
  art: ArtSize,
  mirror: boolean,
  profile: PrinterProfile = PHOMEMO_M08F,
): SheetPlan {
  const tiles = planTiles({
    artW: art.widthMm,
    artH: art.heightMm,
    sheetW: profile.paper.widthMm,
    sheetH: profile.paper.heightMm,
    margin: profile.marginMm,
    overlap: OVERLAP_MM,
  });
  const cols = Math.max(...tiles.map((t) => t.col)) + 1;
  const rows = Math.max(...tiles.map((t) => t.row)) + 1;
  const labelled = tiles.map((t) => ({
    ...t,
    label: String.fromCharCode(65 + t.row) + (mirror ? cols - t.col : t.col + 1),
  }));
  return { cols, rows, tiles: labelled };
}

/** Stencil já na grade da impressora. Espelha se for transferência. */
export function prepareInk(ink: Gray, mirror: boolean): Gray {
  return mirror ? mirrorX(ink) : ink;
}

export interface SheetRaster {
  image: Gray;
  /** Altura da folha impressa, em mm, sem o avanço final. */
  heightMm: number;
}

/**
 * Monta o raster de uma folha: o recorte do desenho centralizado, margem de segurança em volta,
 * cruzes de registro nos cantos do recorte e, se houver, o rótulo no canto superior esquerdo.
 */
export function renderSheet(
  ink: Gray,
  tile: Tile,
  mirror: boolean,
  label: Gray | null,
  profile: PrinterProfile = PHOMEMO_M08F,
): SheetRaster {
  const dpi = profile.dpi;
  const rasterW = rasterWidthPx(profile);
  const marginPx = mmToPx(profile.marginMm, dpi);
  const usableWPx = mmToPx(profile.paper.widthMm - 2 * profile.marginMm, dpi);
  const xOff = Math.max(0, Math.floor((rasterW - usableWPx) / 2));

  // Num desenho espelhado, a faixa de recorte do plano (feito no sentido da pele) inverte o x.
  const artWPx = ink.width;
  const tileXpx = mmToPx(tile.x, dpi);
  const tileWpx = Math.min(mmToPx(tile.w, dpi), artWPx);
  const srcX = mirror ? artWPx - tileXpx - tileWpx : tileXpx;
  const cropped = crop(ink, srcX, mmToPx(tile.y, dpi), tileWpx, mmToPx(tile.h, dpi));

  const height = cropped.height + 2 * marginPx;
  const out: Gray = { data: new Float32Array(rasterW * height).fill(1), width: rasterW, height };
  stamp(out, cropped, xOff + (mirror ? usableWPx - tileWpx : 0), marginPx);

  const arm = mmToPx(2.5, dpi);
  const t = Math.max(1, mmToPx(0.3, dpi));
  const left = xOff + (mirror ? usableWPx - tileWpx : 0);
  const right = left + cropped.width;
  const top = marginPx;
  const bottom = marginPx + cropped.height;
  for (const [cx, cy] of [
    [left, top],
    [right - 1, top],
    [left, bottom - 1],
    [right - 1, bottom - 1],
  ] as const) {
    drawCross(out, cx, cy, arm, t);
  }
  if (label) stamp(out, label, xOff, Math.max(0, Math.floor((marginPx - label.height) / 2)));
  return { image: out, heightMm: (height / dpi) * 25.4 };
}
