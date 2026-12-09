import { describe, expect, it } from "vitest";
import type { Gray } from "../imaging/filters";
import { crop, inkRatio, mirrorX } from "../imaging/gray";
import {
  artPixels,
  artSizeFromHeight,
  planSheets,
  prepareInk,
  rasterWidthPx,
  renderSheet,
} from "./sheets";

function ramp(w: number, h: number): Gray {
  // Cada coluna x vale x/w: serve para saber de onde veio cada pixel depois de espelhar e cortar.
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = x / w;
  return { data, width: w, height: h };
}

describe("tamanho do desenho", () => {
  it("mantém a proporção e converte para pontos a 203 dpi", () => {
    const art = artSizeFromHeight(0.5, 100);
    expect(art).toEqual({ widthMm: 50, heightMm: 100 });
    const px = artPixels(art);
    expect(px.height).toBe(799);
    expect(px.width).toBe(400);
  });
  it("o raster da M08F tem 1632 pontos, múltiplo de 8", () => {
    expect(rasterWidthPx()).toBe(1632);
  });
});

describe("folhas", () => {
  it("um desenho pequeno cabe numa folha só", () => {
    const plan = planSheets({ widthMm: 100, heightMm: 150 }, false);
    expect(plan.tiles).toHaveLength(1);
    expect(plan.tiles[0]?.label).toBe("A1");
  });
  it("um desenho alto usa mais de uma folha", () => {
    const plan = planSheets({ widthMm: 120, heightMm: 400 }, false);
    expect(plan.rows).toBe(2);
    expect(plan.cols).toBe(1);
  });
  it("com espelho, a numeração segue o desenho visto na pele", () => {
    const art = { widthMm: 300, heightMm: 100 };
    const plain = planSheets(art, false).tiles.map((t) => t.label);
    const mirrored = planSheets(art, true).tiles.map((t) => t.label);
    expect(plain).toEqual(["A1", "A2"]);
    expect(mirrored).toEqual(["A2", "A1"]);
  });
});

describe("raster da folha", () => {
  const profileW = rasterWidthPx();

  it("tem a largura da impressora e margem em volta do recorte", () => {
    const ink: Gray = { data: new Float32Array(400 * 600).fill(1), width: 400, height: 600 };
    const tile = planSheets({ widthMm: 50, heightMm: 75 }, false).tiles[0];
    if (!tile) throw new Error("sem folha");
    const sheet = renderSheet(ink, tile, false, null);
    expect(sheet.image.width).toBe(profileW);
    expect(sheet.image.height).toBeGreaterThan(600);
    // As cruzes de registro são a única tinta numa folha em branco.
    expect(inkRatio(sheet.image)).toBeGreaterThan(0);
    expect(inkRatio(sheet.image)).toBeLessThan(0.001);
  });

  it("espelhar duas vezes devolve a imagem original", () => {
    const img = ramp(64, 8);
    expect(mirrorX(mirrorX(img)).data).toEqual(img.data);
    expect(prepareInk(img, false)).toBe(img);
  });

  it("o recorte de um desenho espelhado vem do lado certo", () => {
    const img = ramp(100, 4);
    const m = mirrorX(img);
    // No espelho, a coluna 0 guarda o que era a última coluna.
    expect(m.data[0]).toBeCloseTo(0.99, 5);
    const c = crop(m, 90, 0, 10, 4);
    expect(c.data[0]).toBeCloseTo(0.09, 5);
  });
});
