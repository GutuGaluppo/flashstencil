import {
  DEFAULT_ENGRAVING,
  DEFAULT_XDOG,
  engraving,
  type Gray,
  removeSmallComponents,
  shade,
  skeletonize,
  thicken,
  toGray,
  trace,
  xdog,
} from "./filters";

export type StyleId = "trace" | "shade" | "outline" | "engraving";

export interface StyleParams {
  style: StyleId;
  /** Outline: 0 a 1. Mais alto, mais detalhe. */
  detail: number;
  /** Outline: 0 a 1. Mais alto, menos linhas. */
  threshold: number;
  /** Outline: raio de engrossamento em pixels, 0 a 3. */
  thickness: number;
  /** Outline: área mínima de um traço, em pixels. */
  cleanup: number;
  /** Trace: linha de espessura única (afinada e engrossada de novo) em vez do traço original. */
  uniform: boolean;
  /** Engraving: distância entre linhas, em pixels. */
  spacing: number;
  /** Engraving: ângulo das linhas, em graus. */
  angle: number;
  /** Engraving: espessura máxima, 0 a 1 do espaçamento. */
  maxWidth: number;
}

export const DEFAULT_PARAMS: StyleParams = {
  style: "trace",
  uniform: false,
  detail: 0.55,
  threshold: 0.35,
  thickness: 1,
  cleanup: 24,
  spacing: DEFAULT_ENGRAVING.spacing,
  angle: DEFAULT_ENGRAVING.angle,
  maxWidth: DEFAULT_ENGRAVING.maxWidth,
};

/**
 * Os parâmetros em pixels valem para uma imagem cujo lado maior tem `referenceSide` pixels. Em outra
 * resolução eles escalam junto, então o mesmo ajuste dá o mesmo desenho na pré-visualização e na
 * impressão. Sem `referenceSide`, vale o lado da própria imagem até 1100 px.
 */
export const REFERENCE_SIDE = 1100;

export function resolutionScale(width: number, height: number, referenceSide?: number): number {
  const long = Math.max(width, height);
  return long / Math.max(1, referenceSide ?? Math.min(long, REFERENCE_SIDE));
}

/** Mapeia os controles de 0 a 1 para os parâmetros do XDoG. */
export function xdogFromParams(p: StyleParams, scale = 1) {
  return {
    ...DEFAULT_XDOG,
    sigma: (2.2 - p.detail * 1.6) * scale,
    epsilon: 0.005 + p.threshold * 0.115,
  };
}

/** Roda o estilo sobre pixels RGBA. Devolve o mapa de tinta, 1 papel e 0 tinta. */
export function runStyle(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  p: StyleParams,
  referenceSide?: number,
): Gray {
  const gray = toGray(rgba, width, height);
  const scale = resolutionScale(width, height, referenceSide);
  if (p.style === "engraving") {
    return engraving(gray, {
      ...DEFAULT_ENGRAVING,
      spacing: p.spacing * scale,
      angle: p.angle,
      maxWidth: p.maxWidth,
    });
  }
  if (p.style === "shade") {
    return shade(gray, {
      smooth: (1 + (1 - p.detail) * 3) * scale,
      spacing: Math.max(3, 8 - p.detail * 4) * scale,
      angle: p.angle,
      dark: 0.38 - p.threshold * 0.3,
      minArea: Math.max(8, p.cleanup * 4) * scale * scale,
      scale,
      weight: p.thickness,
    });
  }
  if (p.style === "trace") {
    // detalhe alto olha uma vizinhança pequena; o limiar sobe o contraste exigido.
    const ink = trace(gray, {
      window: (16 - p.detail * 9) * scale,
      contrast: 0.05 + p.threshold * 0.3,
      denoise: 0.8 * scale,
    });
    const clean = removeSmallComponents(ink, p.cleanup * scale * scale);
    const shaped = p.uniform ? skeletonize(clean) : clean;
    return thicken(shaped, Math.round(p.thickness * scale));
  }
  const lines = xdog(gray, xdogFromParams(p, scale));
  return thicken(
    removeSmallComponents(lines, p.cleanup * scale * scale),
    Math.round(p.thickness * scale),
  );
}
