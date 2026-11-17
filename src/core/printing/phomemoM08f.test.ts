import { describe, expect, it } from "vitest";
import {
  DEFAULT_M08F_JOB,
  encodeM08fJob,
  m08fFooter,
  m08fHeader,
  withTailFeed,
} from "./phomemoM08f";
import { packBits } from "./raster";

const packed = packBits({ data: new Float32Array(16 * 130).fill(0), width: 16, height: 130 });
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(" ");

describe("m08fHeader", () => {
  it("dialeto m110 leva velocidade e densidade", () => {
    expect(hex(m08fHeader({ ...DEFAULT_M08F_JOB, speed: 3, density: 9 }))).toBe(
      "1b 4e 0d 03 1b 4e 04 09",
    );
  });

  it("padrão é velocidade 5 e densidade 15", () => {
    expect(hex(m08fHeader(DEFAULT_M08F_JOB))).toBe("1b 4e 0d 05 1b 4e 04 0f");
  });

  it("dialeto m02 é fixo", () => {
    expect(hex(m08fHeader({ ...DEFAULT_M08F_JOB, dialect: "m02" }))).toBe(
      "1b 40 1b 61 01 1f 11 02 04",
    );
  });

  it("recusa valores fora da faixa", () => {
    expect(() => m08fHeader({ ...DEFAULT_M08F_JOB, speed: 0 })).toThrow(RangeError);
    expect(() => m08fHeader({ ...DEFAULT_M08F_JOB, speed: 6 })).toThrow(RangeError);
    expect(() => m08fHeader({ ...DEFAULT_M08F_JOB, density: 16 })).toThrow(RangeError);
    expect(() => m08fHeader({ ...DEFAULT_M08F_JOB, density: 1.5 })).toThrow(RangeError);
  });
});

describe("m08fFooter", () => {
  it("m110 termina com 1f f0", () => {
    expect(hex(m08fFooter("m110"))).toBe("1f f0 05 00 1f f0 03 00");
  });

  it("m02 avança o papel e fecha com 1f 11", () => {
    const f = hex(m08fFooter("m02"));
    expect(f.startsWith("1b 64 02")).toBe(true);
    expect(f.endsWith("1f 11 09")).toBe(true);
  });
});

describe("encodeM08fJob", () => {
  it("monta início, faixas e fim na ordem certa", () => {
    const job = encodeM08fJob(packed, { bandRows: 64 });
    const header = m08fHeader(DEFAULT_M08F_JOB);
    const footer = m08fFooter("m110");
    expect(hex(job.subarray(0, header.length))).toBe(hex(header));
    expect(hex(job.subarray(job.length - footer.length))).toBe(hex(footer));
    // Primeira faixa logo após o cabeçalho: GS v 0, 2 bytes por linha, 64 linhas.
    const b = header.length;
    expect(hex(job.subarray(b, b + 8))).toBe("1d 76 30 00 02 00 40 00");
  });

  it("o tamanho total soma cabeçalho, 3 faixas e rodapé", () => {
    // 130 linhas em faixas de 64: 64 + 64 + 2.
    const job = encodeM08fJob(packed, { bandRows: 64, tailFeedMm: 0 });
    const expected = 8 + (8 + 2 * 64) + (8 + 2 * 64) + (8 + 2 * 2) + 8;
    expect(job.length).toBe(expected);
  });

  it("aceita faixas de até 255 linhas e recusa mais", () => {
    expect(() => encodeM08fJob(packed, { bandRows: 255 })).not.toThrow();
    expect(() => encodeM08fJob(packed, { bandRows: 256 })).toThrow(RangeError);
    expect(() => encodeM08fJob(packed, { bandRows: 0 })).toThrow(RangeError);
  });

  it("usa o dialeto m02 quando pedido", () => {
    const job = encodeM08fJob(packed, { dialect: "m02" });
    expect(hex(job.subarray(0, 9))).toBe("1b 40 1b 61 01 1f 11 02 04");
  });
});

describe("withTailFeed", () => {
  it("acrescenta linhas em branco proporcionais aos mm", () => {
    const out = withTailFeed(packed, 20);
    expect(out.heightPx).toBe(130 + 160);
    expect(out.data.length).toBe(out.heightPx * out.rowBytes);
    expect(out.data.subarray(130 * out.rowBytes).every((b) => b === 0)).toBe(true);
  });

  it("zero não muda a imagem", () => {
    expect(withTailFeed(packed, 0)).toBe(packed);
  });

  it("o trabalho padrão leva o avanço final", () => {
    const withFeed = encodeM08fJob(packed);
    const without = encodeM08fJob(packed, { tailFeedMm: 0 });
    expect(withFeed.length).toBeGreaterThan(without.length);
    expect(() => encodeM08fJob(packed, { tailFeedMm: 101 })).toThrow(RangeError);
  });
});
