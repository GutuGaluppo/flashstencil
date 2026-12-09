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

describe("traço fiel", () => {
  function sheet(w: number, h: number) {
    const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const line = x >= 20 && x < 23;
        const block = x >= 60 && x < 110 && y >= 20 && y < 70;
        if (line || block) rgba.fill(15, o, o + 3);
      }
    }
    return rgba;
  }
  const params = {
    ...DEFAULT_PARAMS,
    style: "trace" as const,
    uniform: false,
    thickness: 0,
    cleanup: 0,
  };

  it("mantém a linha fina e esvazia o miolo de áreas pretas", () => {
    const ink = runStyle(sheet(140, 90), 140, 90, params);
    expect(ink.data[45 * 140 + 21]).toBeLessThan(0.5);
    expect(ink.data[45 * 140 + 85]).toBeGreaterThan(0.5);
    expect(ink.data[45 * 140 + 60]).toBeLessThan(0.5);
  });

  it("no modo uniforme cada traço vira uma linha estreita", () => {
    const ink = runStyle(sheet(140, 90), 140, 90, { ...params, uniform: true });
    let n = 0;
    for (let x = 15; x < 30; x++) if ((ink.data[45 * 140 + x] ?? 1) < 0.5) n++;
    expect(n).toBeLessThanOrEqual(2);
    expect(n).toBeGreaterThan(0);
  });
});

describe("sombreado definido", () => {
  const w = 160;
  const h = 120;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 30; y < 90; y++) {
    for (let x = 40; x < 120; x++) {
      const o = (y * w + x) * 4;
      const v = x > 70 && x < 110 && y > 45 && y < 75 ? 20 : 170;
      rgba.fill(v, o, o + 3);
    }
  }
  const ink = runStyle(rgba, w, h, {
    ...DEFAULT_PARAMS,
    style: "shade",
    detail: 0.7,
    threshold: 0.35,
    thickness: 0,
    cleanup: 10,
  });

  it("contorna a silhueta e marca a sombra cheia sem preenchê-la", () => {
    let edge = 1;
    for (let x = 30; x < 46; x++) edge = Math.min(edge, ink.data[60 * w + x] ?? 1);
    expect(edge).toBeLessThan(0.5);
    let inside = 0;
    for (let y = 48; y < 72; y++)
      for (let x = 74; x < 106; x++) if ((ink.data[y * w + x] ?? 1) < 0.5) inside++;
    expect(inside).toBeGreaterThan(0);
    expect(inside).toBeLessThan(24 * 32 * 0.3);
  });
});
