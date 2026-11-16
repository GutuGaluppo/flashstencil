import { describe, expect, it } from "vitest";
import { planTiles, type TilePlanInput } from "./tilePlanner";

const A4: Pick<TilePlanInput, "sheetW" | "sheetH" | "margin" | "overlap"> = {
  sheetW: 210,
  sheetH: 297,
  margin: 6,
  overlap: 10,
};

describe("planTiles", () => {
  it("usa uma folha quando o desenho cabe", () => {
    const tiles = planTiles({ ...A4, artW: 100, artH: 150 });
    expect(tiles).toHaveLength(1);
    expect(tiles[0]).toMatchObject({ label: "A1", x: 0, y: 0, w: 100, h: 150 });
  });

  it("usa duas folhas para 34 x 21 cm em A4 retrato", () => {
    const tiles = planTiles({ ...A4, artW: 340, artH: 210 });
    expect(tiles.map((t) => t.label)).toEqual(["A1", "A2"]);
  });

  it("cobre toda a largura e altura do desenho", () => {
    const art = { artW: 600, artH: 800 };
    const tiles = planTiles({ ...A4, ...art });
    const maxRight = Math.max(...tiles.map((t) => t.x + t.w));
    const maxBottom = Math.max(...tiles.map((t) => t.y + t.h));
    expect(maxRight).toBeCloseTo(art.artW, 6);
    expect(maxBottom).toBeCloseTo(art.artH, 6);
  });

  it("sobrepõe folhas vizinhas pela medida pedida", () => {
    const tiles = planTiles({ ...A4, artW: 340, artH: 100 });
    const [a, b] = tiles;
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    if (a && b) expect(a.x + a.w - b.x).toBeCloseTo(A4.overlap, 6);
  });

  it("numera linhas por letra e colunas por número", () => {
    const tiles = planTiles({ ...A4, artW: 340, artH: 600 });
    expect(tiles.map((t) => t.label)).toEqual(["A1", "A2", "B1", "B2", "C1", "C2"]);
  });

  it("recusa área útil inexistente", () => {
    expect(() => planTiles({ ...A4, margin: 120, artW: 100, artH: 100 })).toThrow(RangeError);
    expect(() => planTiles({ ...A4, overlap: 300, artW: 100, artH: 100 })).toThrow(RangeError);
  });

  it("recusa desenho sem tamanho", () => {
    expect(() => planTiles({ ...A4, artW: 0, artH: 100 })).toThrow(RangeError);
  });
});
