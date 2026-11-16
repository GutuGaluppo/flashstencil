import { describe, expect, it } from "vitest";
import type { Gray } from "../imaging/filters";
import { mmToPx } from "../units";
import {
  bytesToHex,
  chunkBytes,
  escPosRasterBand,
  escPosRasterBands,
  hexToBytes,
  packBits,
  testPattern,
} from "./raster";

function row(bits: string): Gray {
  const data = Float32Array.from(bits, (c) => (c === "1" ? 0 : 1));
  return { data, width: bits.length, height: 1 };
}

describe("packBits", () => {
  it("empacota com o bit mais alto à esquerda", () => {
    const p = packBits(row("10100000"));
    expect(p.rowBytes).toBe(1);
    expect(p.data[0]).toBe(0b10100000);
  });

  it("completa a última linha com papel quando a largura não é múltipla de 8", () => {
    const p = packBits(row("1111111111"));
    expect(p.rowBytes).toBe(2);
    expect(Array.from(p.data)).toEqual([0xff, 0b11000000]);
  });
});

describe("escPosRasterBand", () => {
  const packed = packBits({
    data: new Float32Array(16 * 3).fill(0),
    width: 16,
    height: 3,
  });

  it("monta o cabeçalho GS v 0 com largura e altura em bytes little endian", () => {
    const cmd = escPosRasterBand(packed, 0, 3);
    expect(Array.from(cmd.subarray(0, 8))).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 3, 0]);
    expect(cmd.length).toBe(8 + 2 * 3);
  });

  it("divide em faixas e a última leva o resto", () => {
    const bands = escPosRasterBands(packed, 2);
    expect(bands).toHaveLength(2);
    expect(bands[1]?.[6]).toBe(1);
  });

  it("recusa faixa fora da imagem", () => {
    expect(() => escPosRasterBand(packed, 5, 2)).toThrow(RangeError);
  });
});

describe("hex", () => {
  it("lê formatos comuns", () => {
    expect(Array.from(hexToBytes("1d 76"))).toEqual([0x1d, 0x76]);
    expect(Array.from(hexToBytes("0x1d,0x76"))).toEqual([0x1d, 0x76]);
    expect(Array.from(hexToBytes("1D76"))).toEqual([0x1d, 0x76]);
    expect(hexToBytes("").length).toBe(0);
  });

  it("recusa entrada inválida", () => {
    expect(() => hexToBytes("1d7")).toThrow(SyntaxError);
    expect(() => hexToBytes("zz")).toThrow(SyntaxError);
  });

  it("formata e abrevia", () => {
    expect(bytesToHex(new Uint8Array([1, 255]))).toBe("01 ff");
    expect(bytesToHex(new Uint8Array(10), 4)).toContain("+6 bytes");
  });
});

describe("chunkBytes", () => {
  it("fatia com a sobra no fim", () => {
    const parts = chunkBytes(new Uint8Array(300), 128);
    expect(parts.map((p) => p.length)).toEqual([128, 128, 44]);
  });

  it("recusa bloco vazio", () => {
    expect(() => chunkBytes(new Uint8Array(1), 0)).toThrow(RangeError);
  });
});

describe("testPattern", () => {
  const dpi = 203;
  const pattern = testPattern({ widthPx: mmToPx(210, dpi), heightPx: mmToPx(150, dpi), dpi });
  const at = (x: number, y: number) => pattern.data[y * pattern.width + x] ?? 1;

  it("tem moldura preta e miolo branco", () => {
    expect(at(0, 0)).toBe(0);
    expect(at(pattern.width - 1, pattern.height - 1)).toBe(0);
    expect(at(pattern.width - 20, pattern.height - 20)).toBe(1);
  });

  it("desenha um quadrado de 100 mm", () => {
    const side = mmToPx(100, dpi);
    const left = Math.round((pattern.width - side) / 2);
    const top = mmToPx(25, dpi);
    expect(at(left, top + 40)).toBe(0);
    expect(at(left + side - 1, top + 40)).toBe(0);
    expect(at(left + 40, top + side - 1)).toBe(0);
    expect(at(left - 4, top + 40)).toBe(1);
  });
});
