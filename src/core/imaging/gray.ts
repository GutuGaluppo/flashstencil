import type { Gray } from "./filters";

/** Espelha na horizontal. Stencil de transferência sai espelhado para ficar certo na pele. */
export function mirrorX(src: Gray): Gray {
  const { width: w, height: h } = src;
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) data[row + x] = src.data[row + (w - 1 - x)] ?? 1;
  }
  return { data, width: w, height: h };
}

/** Recorta um retângulo. O que cair fora da imagem vira papel em branco (1). */
export function crop(src: Gray, x0: number, y0: number, w: number, h: number): Gray {
  const data = new Float32Array(w * h).fill(1);
  for (let y = 0; y < h; y++) {
    const sy = y0 + y;
    if (sy < 0 || sy >= src.height) continue;
    for (let x = 0; x < w; x++) {
      const sx = x0 + x;
      if (sx < 0 || sx >= src.width) continue;
      data[y * w + x] = src.data[sy * src.width + sx] ?? 1;
    }
  }
  return { data, width: w, height: h };
}

/** Cola `src` em `dst` na posição dada, sem mexer onde `src` é papel. Altera `dst`. */
export function stamp(dst: Gray, src: Gray, x0: number, y0: number): void {
  for (let y = 0; y < src.height; y++) {
    const dy = y0 + y;
    if (dy < 0 || dy >= dst.height) continue;
    for (let x = 0; x < src.width; x++) {
      const dx = x0 + x;
      if (dx < 0 || dx >= dst.width) continue;
      const v = src.data[y * src.width + x] ?? 1;
      if (v < (dst.data[dy * dst.width + dx] ?? 1)) dst.data[dy * dst.width + dx] = v;
    }
  }
}

/** Cruz de registro centrada em (cx, cy). Altera `img`. */
export function drawCross(img: Gray, cx: number, cy: number, arm: number, thickness: number): void {
  const t = Math.max(1, thickness);
  const put = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < img.width && y < img.height) img.data[y * img.width + x] = 0;
  };
  for (let d = -arm; d <= arm; d++) {
    for (let k = 0; k < t; k++) {
      put(cx + d, cy + k - (t >> 1));
      put(cx + k - (t >> 1), cy + d);
    }
  }
}

/** Fração de pixels de tinta (< 0,5). Serve para saber se uma folha está em branco. */
export function inkRatio(img: Gray): number {
  let n = 0;
  for (const v of img.data) if (v < 0.5) n++;
  return n / Math.max(1, img.data.length);
}
