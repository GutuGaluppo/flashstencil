import { describe, expect, it } from "vitest";
import {
  DEFAULT_ENGRAVING,
  DEFAULT_XDOG,
  engraving,
  type Gray,
  gaussianBlur,
  removeSmallComponents,
  renderToRgba,
  thicken,
  toGray,
  xdog,
} from "./filters";

function flat(w: number, h: number, v: number): Gray {
  return { data: new Float32Array(w * h).fill(v), width: w, height: h };
}

/** Quadrado escuro (0) no centro de um fundo claro (1). */
function squareImage(size: number, box: number): Gray {
  const img = flat(size, size, 1);
  const from = Math.floor((size - box) / 2);
  for (let y = from; y < from + box; y++) {
    for (let x = from; x < from + box; x++) img.data[y * size + x] = 0;
  }
  return img;
}

describe("toGray", () => {
  it("converte branco e preto", () => {
    const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
    const g = toGray(rgba, 2, 1);
    expect(g.data[0]).toBeCloseTo(1, 3);
    expect(g.data[1]).toBeCloseTo(0, 3);
  });

  it("trata pixel transparente como papel branco", () => {
    const g = toGray(new Uint8ClampedArray([0, 0, 0, 0]), 1, 1);
    expect(g.data[0]).toBeCloseTo(1, 3);
  });
});

describe("gaussianBlur", () => {
  it("mantém uma imagem constante", () => {
    const out = gaussianBlur(flat(16, 16, 0.4), 2);
    for (const v of out.data) expect(v).toBeCloseTo(0.4, 4);
  });

  it("espalha um ponto sem mudar a soma", () => {
    const img = flat(33, 33, 0);
    img.data[16 * 33 + 16] = 1;
    const out = gaussianBlur(img, 1.5);
    const sum = out.data.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 3);
    expect(out.data[16 * 33 + 16] ?? 0).toBeLessThan(1);
  });
});

describe("xdog", () => {
  const size = 64;
  const result = xdog(squareImage(size, 24), DEFAULT_XDOG);
  const at = (x: number, y: number) => result.data[y * size + x] ?? 1;

  it("não desenha linhas em áreas planas distantes", () => {
    expect(at(2, 2)).toBeGreaterThan(0.95);
    expect(at(32, 32)).toBeGreaterThan(0.95);
  });

  it("desenha uma linha na borda do quadrado", () => {
    const from = (size - 24) / 2;
    const near = [-2, -1, 0, 1, 2].map((d) => at(from + d, 32));
    expect(Math.min(...near)).toBeLessThan(0.5);
  });
});

describe("thicken", () => {
  it("engrossa uma linha de 1 pixel", () => {
    const img = flat(9, 9, 1);
    for (let y = 0; y < 9; y++) img.data[y * 9 + 4] = 0;
    const out = thicken(img, 1);
    expect(out.data[4 * 9 + 3]).toBe(0);
    expect(out.data[4 * 9 + 5]).toBe(0);
    expect(out.data[4 * 9 + 1]).toBe(1);
  });
});

describe("removeSmallComponents", () => {
  it("remove ponto isolado e mantém traço grande", () => {
    const img = flat(20, 20, 1);
    img.data[2 * 20 + 2] = 0;
    for (let x = 5; x < 18; x++) img.data[10 * 20 + x] = 0;
    const out = removeSmallComponents(img, 4);
    expect(out.data[2 * 20 + 2]).toBe(1);
    expect(out.data[10 * 20 + 10]).toBe(0);
  });
});

describe("engraving", () => {
  const inkOf = (v: number) => {
    const out = engraving(flat(60, 60, v), DEFAULT_ENGRAVING);
    return out.data.reduce((a, p) => a + (1 - p), 0) / out.data.length;
  };

  it("usa mais tinta em áreas escuras", () => {
    expect(inkOf(0.2)).toBeGreaterThan(inkOf(0.8));
  });

  it("não usa tinta no branco", () => {
    expect(inkOf(1)).toBeCloseTo(0, 3);
  });
});

describe("renderToRgba", () => {
  const img: Gray = { data: new Float32Array([1, 0]), width: 2, height: 1 };

  it("pinta a linha com a cor escolhida sobre o papel", () => {
    const px = renderToRgba(img, { color: "#ff0000", oneBit: false, transparent: false });
    expect([px[0], px[1], px[2]]).toEqual([251, 250, 248]);
    expect([px[4], px[5], px[6]]).toEqual([255, 0, 0]);
  });

  it("no modo 1 bit usa só preto e papel", () => {
    const mid: Gray = { data: new Float32Array([0.4]), width: 1, height: 1 };
    const px = renderToRgba(mid, { color: "#ff0000", oneBit: true, transparent: false });
    expect([px[0], px[1], px[2]]).toEqual([0, 0, 0]);
  });

  it("gera alfa quando transparente", () => {
    const px = renderToRgba(img, { color: "#000000", oneBit: false, transparent: true });
    expect(px[3]).toBe(0);
    expect(px[7]).toBe(255);
  });
});
