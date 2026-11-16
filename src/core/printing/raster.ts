import type { Gray } from "../imaging/filters";
import { mmToPx } from "../units";

/** Raster de 1 bit, uma linha por rowBytes bytes. Bit 1 é ponto preto, bit mais alto à esquerda. */
export interface Packed1Bit {
  widthPx: number;
  heightPx: number;
  rowBytes: number;
  data: Uint8Array<ArrayBuffer>;
}

export function packBits(img: Gray, threshold = 0.5): Packed1Bit {
  const rowBytes = Math.ceil(img.width / 8);
  const data = new Uint8Array(rowBytes * img.height);
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if ((img.data[y * img.width + x] ?? 1) < threshold) {
        const i = y * rowBytes + (x >> 3);
        data[i] = (data[i] ?? 0) | (0x80 >> (x & 7));
      }
    }
  }
  return { widthPx: img.width, heightPx: img.height, rowBytes, data };
}

/**
 * Comando ESC/POS de raster, GS v 0. É o comando comum em impressoras térmicas portáteis.
 * EXPERIMENTAL: o protocolo da Phomemo M08F ainda não foi confirmado. Use só para teste.
 */
export function escPosRasterBand(
  packed: Packed1Bit,
  fromRow: number,
  rows: number,
): Uint8Array<ArrayBuffer> {
  const count = Math.min(rows, packed.heightPx - fromRow);
  if (count <= 0) throw new RangeError("Faixa fora da imagem.");
  if (packed.rowBytes > 0xffff || count > 0xffff) throw new RangeError("Faixa grande demais.");
  const header = [
    0x1d,
    0x76,
    0x30,
    0x00,
    packed.rowBytes & 0xff,
    packed.rowBytes >> 8,
    count & 0xff,
    count >> 8,
  ];
  const out = new Uint8Array(header.length + packed.rowBytes * count);
  out.set(header, 0);
  const start = fromRow * packed.rowBytes;
  out.set(packed.data.subarray(start, start + packed.rowBytes * count), header.length);
  return out;
}

/** Divide a imagem em faixas, cada uma um comando GS v 0 completo. */
export function escPosRasterBands(packed: Packed1Bit, bandRows: number): Uint8Array<ArrayBuffer>[] {
  const bands: Uint8Array<ArrayBuffer>[] = [];
  for (let row = 0; row < packed.heightPx; row += bandRows) {
    bands.push(escPosRasterBand(packed, row, bandRows));
  }
  return bands;
}

/** Aceita "1d 76", "0x1d,0x76" ou "1d76". */
export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex
    .replace(/0x/gi, "")
    .replace(/[\s,;:-]/g, "")
    .toLowerCase();
  if (clean === "") return new Uint8Array(0);
  if (!/^[0-9a-f]+$/.test(clean) || clean.length % 2 !== 0) {
    throw new SyntaxError("Hexadecimal inválido: use pares de dígitos 0 a 9 e a a f.");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(bytes: Uint8Array, limit = 64): string {
  const parts = Array.from(bytes.subarray(0, limit), (b) => b.toString(16).padStart(2, "0"));
  return parts.join(" ") + (bytes.length > limit ? ` … (+${bytes.length - limit} bytes)` : "");
}

/** Fatia em blocos de no máximo size bytes, como exigem as escritas BLE. */
export function chunkBytes(
  bytes: Uint8Array<ArrayBuffer>,
  size: number,
): Uint8Array<ArrayBuffer>[] {
  if (size < 1) throw new RangeError("Tamanho de bloco precisa ser maior que zero.");
  const out: Uint8Array<ArrayBuffer>[] = [];
  for (let i = 0; i < bytes.length; i += size) out.push(bytes.slice(i, i + size));
  return out;
}

export interface TestPatternOptions {
  widthPx: number;
  heightPx: number;
  dpi: number;
}

/**
 * Folha de teste de escala: moldura, quadrado de 100 mm, régua de 10 em 10 mm e diagonais.
 * Mede-se o quadrado com régua e o fator de calibração é 100 dividido pela medida.
 */
export function testPattern({ widthPx, heightPx, dpi }: TestPatternOptions): Gray {
  const data = new Float32Array(widthPx * heightPx).fill(1);
  const put = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < widthPx && y < heightPx) data[y * widthPx + x] = 0;
  };
  const rect = (x0: number, y0: number, w: number, h: number, t: number) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const edge = x < x0 + t || x >= x0 + w - t || y < y0 + t || y >= y0 + h - t;
        if (edge) put(x, y);
      }
    }
  };
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s++) {
      put(Math.round(x0 + ((x1 - x0) * s) / steps), Math.round(y0 + ((y1 - y0) * s) / steps));
    }
  };

  const t = Math.max(1, mmToPx(0.4, dpi));
  rect(0, 0, widthPx, heightPx, t * 2);

  const side = mmToPx(100, dpi);
  const left = Math.round((widthPx - side) / 2);
  const top = mmToPx(25, dpi);
  rect(left, top, side, side, t);
  line(left, top, left + side - 1, top + side - 1);
  line(left + side - 1, top, left, top + side - 1);

  // Régua acima do quadrado: marcas a cada 10 mm, mais longa a cada 50 mm.
  const rulerY = top - mmToPx(6, dpi);
  for (let mm = 0; mm <= 100; mm += 10) {
    const x = left + Math.min(side - 1, mmToPx(mm, dpi));
    const len = mm % 50 === 0 ? mmToPx(5, dpi) : mmToPx(3, dpi);
    for (let dx = 0; dx < t; dx++) line(x + dx, rulerY, x + dx, rulerY + len);
  }
  return { data, width: widthPx, height: heightPx };
}
