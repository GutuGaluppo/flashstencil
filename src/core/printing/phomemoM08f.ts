import { mmToPx } from "../units";
import { PHOMEMO_M08F } from "./profiles";
import { escPosRasterBands, type Packed1Bit } from "./raster";

/**
 * Encoder de impressão da Phomemo M08F.
 *
 * Confirmado em 16 nov 2026, firmware 1.2.1: a M08F imprime com os dois dialetos abaixo, escritos
 * em blocos pela característica FF02 e com raster GS v 0. Os cabeçalhos vêm do phomemo-tools.
 * Ainda não foi testada a impressão sem nenhum cabeçalho.
 */

export type M08fDialect = "m110" | "m02";

export interface M08fJobOptions {
  dialect: M08fDialect;
  /** Velocidade de 1 (lenta) a 5 (rápida). Só vale no dialeto m110. */
  speed: number;
  /** Densidade de 1 (clara) a 15 (escura). Só vale no dialeto m110. */
  density: number;
  /** Linhas por comando de raster, de 1 a 255. */
  bandRows: number;
  /**
   * Papel em branco ao final, em mm. A M08F para de puxar a folha ao acabar o raster e deixa 1 a
   * 2 cm presos dentro; linhas vazias empurram a folha para fora sem gastar tinta.
   */
  tailFeedMm: number;
}

export const DEFAULT_M08F_JOB: M08fJobOptions = {
  dialect: "m110",
  speed: 5,
  density: 15,
  bandRows: 64,
  tailFeedMm: 20,
};

function assertRange(name: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} precisa ser um inteiro entre ${min} e ${max}.`);
  }
}

/** Início do trabalho. */
export function m08fHeader(o: M08fJobOptions): Uint8Array<ArrayBuffer> {
  if (o.dialect === "m02") {
    return new Uint8Array([0x1b, 0x40, 0x1b, 0x61, 0x01, 0x1f, 0x11, 0x02, 0x04]);
  }
  assertRange("Velocidade", o.speed, 1, 5);
  assertRange("Densidade", o.density, 1, 15);
  return new Uint8Array([0x1b, 0x4e, 0x0d, o.speed, 0x1b, 0x4e, 0x04, o.density]);
}

/** Fim do trabalho. */
export function m08fFooter(dialect: M08fDialect): Uint8Array<ArrayBuffer> {
  if (dialect === "m02") {
    return new Uint8Array([
      0x1b, 0x64, 0x02, 0x1b, 0x64, 0x02, 0x1f, 0x11, 0x08, 0x1f, 0x11, 0x0e, 0x1f, 0x11, 0x07,
      0x1f, 0x11, 0x09,
    ]);
  }
  return new Uint8Array([0x1f, 0xf0, 0x05, 0x00, 0x1f, 0xf0, 0x03, 0x00]);
}

/** Acrescenta linhas em branco ao fim da imagem. */
export function withTailFeed(packed: Packed1Bit, feedMm: number): Packed1Bit {
  const extra = feedMm > 0 ? mmToPx(feedMm, PHOMEMO_M08F.dpi) : 0;
  if (extra === 0) return packed;
  const data = new Uint8Array(packed.data.length + extra * packed.rowBytes);
  data.set(packed.data);
  return { ...packed, heightPx: packed.heightPx + extra, data };
}

/** Monta o fluxo completo de um trabalho: início, faixas de raster e fim. */
export function encodeM08fJob(
  packed: Packed1Bit,
  options: Partial<M08fJobOptions> = {},
): Uint8Array<ArrayBuffer> {
  const o: M08fJobOptions = { ...DEFAULT_M08F_JOB, ...options };
  assertRange("Linhas por faixa", o.bandRows, 1, 255);
  if (!Number.isFinite(o.tailFeedMm) || o.tailFeedMm < 0 || o.tailFeedMm > 100) {
    throw new RangeError("Avanço final precisa estar entre 0 e 100 mm.");
  }
  const header = m08fHeader(o);
  const bands = escPosRasterBands(withTailFeed(packed, o.tailFeedMm), o.bandRows);
  const footer = m08fFooter(o.dialect);

  const total = header.length + bands.reduce((s, b) => s + b.length, 0) + footer.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const part of [header, ...bands, footer]) {
    out.set(part, off);
    off += part.length;
  }
  return out;
}
