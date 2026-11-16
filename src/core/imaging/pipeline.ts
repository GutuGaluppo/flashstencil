import {
  DEFAULT_ENGRAVING,
  DEFAULT_XDOG,
  engraving,
  type Gray,
  removeSmallComponents,
  thicken,
  toGray,
  xdog,
} from "./filters";

export type StyleId = "outline" | "engraving";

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
  /** Engraving: distância entre linhas, em pixels. */
  spacing: number;
  /** Engraving: ângulo das linhas, em graus. */
  angle: number;
  /** Engraving: espessura máxima, 0 a 1 do espaçamento. */
  maxWidth: number;
}

export const DEFAULT_PARAMS: StyleParams = {
  style: "outline",
  detail: 0.55,
  threshold: 0.35,
  thickness: 1,
  cleanup: 24,
  spacing: DEFAULT_ENGRAVING.spacing,
  angle: DEFAULT_ENGRAVING.angle,
  maxWidth: DEFAULT_ENGRAVING.maxWidth,
};

/** Mapeia os controles de 0 a 1 para os parâmetros do XDoG. */
export function xdogFromParams(p: StyleParams) {
  return {
    ...DEFAULT_XDOG,
    sigma: 2.2 - p.detail * 1.6,
    epsilon: 0.005 + p.threshold * 0.115,
  };
}

/** Roda o estilo sobre pixels RGBA. Devolve o mapa de tinta, 1 papel e 0 tinta. */
export function runStyle(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  p: StyleParams,
): Gray {
  const gray = toGray(rgba, width, height);
  if (p.style === "engraving") {
    return engraving(gray, {
      ...DEFAULT_ENGRAVING,
      spacing: p.spacing,
      angle: p.angle,
      maxWidth: p.maxWidth,
    });
  }
  const lines = xdog(gray, xdogFromParams(p));
  return thicken(removeSmallComponents(lines, p.cleanup), Math.round(p.thickness));
}
