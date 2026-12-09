import { describe, expect, it } from "vitest";
import { DEFAULT_PARAMS, REFERENCE_SIDE, resolutionScale, runStyle } from "./pipeline";

describe("escala de resolução", () => {
  it("até 1100 px nada muda", () => {
    expect(resolutionScale(800, 600)).toBe(1);
    expect(resolutionScale(1100, 400)).toBe(1);
  });
  it("acima de 1100 px os ajustes crescem junto com a imagem", () => {
    expect(resolutionScale(2200, 1000)).toBe(2);
  });
  it("com a resolução da foto como referência, ampliar escala os ajustes", () => {
    // Foto de 300 px ampliada para 1200 px: o detalhe real continua sendo o de 300 px.
    expect(resolutionScale(600, 1200, 300)).toBe(4);
  });
  it("a referência padrão é 1100", () => {
    expect(REFERENCE_SIDE).toBe(1100);
  });
});

describe("runStyle", () => {
  function noisy(w: number, h: number) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = x > w / 2 ? 230 : 40; // uma borda vertical nítida
        const o = (y * w + x) * 4;
        rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        rgba[o + 3] = 255;
      }
    }
    return rgba;
  }

  it("acha a borda no mesmo lugar relativo em duas resoluções", () => {
    const small = runStyle(noisy(200, 120), 200, 120, DEFAULT_PARAMS);
    const big = runStyle(noisy(800, 480), 800, 480, DEFAULT_PARAMS, 200);
    const colOfInk = (g: { data: Float32Array; width: number; height: number }) => {
      const sums = new Array<number>(g.width).fill(0);
      for (let y = 0; y < g.height; y++) {
        for (let x = 0; x < g.width; x++)
          if ((g.data[y * g.width + x] ?? 1) < 0.5) sums[x] = (sums[x] ?? 0) + 1;
      }
      return sums.indexOf(Math.max(...sums)) / g.width;
    };
    expect(colOfInk(small)).toBeCloseTo(colOfInk(big), 1);
  });
});
