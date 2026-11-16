import { describe, expect, it } from "vitest";
import { cmToMm, inToMm, mmToPx, pxToMm } from "./units";

describe("units", () => {
  it("converte cm e polegadas para mm", () => {
    expect(cmToMm(34)).toBe(340);
    expect(inToMm(1)).toBeCloseTo(25.4, 6);
  });

  it("converte mm em pontos a 203 dpi", () => {
    expect(mmToPx(25.4, 203)).toBe(203);
    expect(mmToPx(100, 203)).toBe(799);
    expect(mmToPx(210, 203)).toBe(1678);
    expect(mmToPx(297, 203)).toBe(2374);
  });

  it("ida e volta mantém a medida dentro de meio ponto", () => {
    const px = mmToPx(123.4, 203);
    expect(Math.abs(pxToMm(px, 203) - 123.4)).toBeLessThan(25.4 / 203 / 2 + 1e-9);
  });
});
