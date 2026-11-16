/** Todo cálculo interno é em milímetros. Conversões só na borda: interface e exportação. */

export const MM_PER_INCH = 25.4;

export const cmToMm = (cm: number): number => cm * 10;
export const inToMm = (inches: number): number => inches * MM_PER_INCH;
export const mmToCm = (mm: number): number => mm / 10;
export const mmToIn = (mm: number): number => mm / MM_PER_INCH;

/** Milímetros para pixels em uma resolução, arredondado ao ponto mais próximo. */
export const mmToPx = (mm: number, dpi: number): number => Math.round((mm / MM_PER_INCH) * dpi);

export const pxToMm = (px: number, dpi: number): number => (px / dpi) * MM_PER_INCH;

export interface PaperSize {
  id: string;
  name: string;
  widthMm: number;
  heightMm: number;
}

export const PAPER_A4: PaperSize = { id: "a4", name: "A4", widthMm: 210, heightMm: 297 };
