/**
 * Filtros de imagem puros, sem DOM, para o spike de estilos (F0).
 * Convenção: imagens em Float32Array de 0 a 1, linha por linha. 1 é papel, 0 é tinta.
 */

export interface Gray {
  data: Float32Array;
  width: number;
  height: number;
}

/** RGBA 8 bits para luminância de 0 a 1 (Rec. 709, sobre branco quando há alfa). */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Gray {
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) {
    const o = i * 4;
    const a = (rgba[o + 3] ?? 255) / 255;
    const r = ((rgba[o] ?? 0) / 255) * a + (1 - a);
    const g = ((rgba[o + 1] ?? 0) / 255) * a + (1 - a);
    const b = ((rgba[o + 2] ?? 0) / 255) * a + (1 - a);
    data[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return { data, width, height };
}

function gaussianKernel(sigma: number): Float32Array {
  const radius = Math.max(1, Math.ceil(sigma * 3));
  const kernel = new Float32Array(radius * 2 + 1);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = v;
    sum += v;
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] = (kernel[i] ?? 0) / sum;
  return kernel;
}

/** Desfoque gaussiano separável com borda replicada. */
export function gaussianBlur(src: Gray, sigma: number): Gray {
  const { width: w, height: h } = src;
  if (sigma <= 0) return { data: src.data.slice(), width: w, height: h };
  const kernel = gaussianKernel(sigma);
  const radius = (kernel.length - 1) / 2;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k));
        acc += (src.data[row + xx] ?? 0) * (kernel[k + radius] ?? 0);
      }
      tmp[row + x] = acc;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const yy = Math.min(h - 1, Math.max(0, y + k));
        acc += (tmp[yy * w + x] ?? 0) * (kernel[k + radius] ?? 0);
      }
      out[y * w + x] = acc;
    }
  }
  return { data: out, width: w, height: h };
}

export interface XDoGOptions {
  /** Desvio do desfoque fino, em pixels. Menor gera mais detalhe. */
  sigma: number;
  /** Razão entre o desfoque grosso e o fino. Costuma ficar perto de 1,6. */
  k: number;
  /** Peso do desfoque grosso. Perto de 1, quanto menor mais tinta nas áreas escuras. */
  tau: number;
  /** Limiar: quanto maior, menos linhas. */
  epsilon: number;
  /** Nitidez da transição entre papel e tinta. */
  phi: number;
}

export const DEFAULT_XDOG: XDoGOptions = { sigma: 1.4, k: 1.6, tau: 1, epsilon: 0.03, phi: 40 };

/** Diferença de gaussianas estendida. Devolve 1 no papel e valores menores nas linhas. */
export function xdog(gray: Gray, opts: XDoGOptions): Gray {
  const fine = gaussianBlur(gray, opts.sigma);
  const coarse = gaussianBlur(gray, opts.sigma * opts.k);
  const out = new Float32Array(gray.data.length);
  for (let i = 0; i < out.length; i++) {
    const d = (fine.data[i] ?? 0) - opts.tau * (coarse.data[i] ?? 0);
    out[i] = d >= -opts.epsilon ? 1 : 1 + Math.tanh(opts.phi * (d + opts.epsilon));
  }
  return { data: out, width: gray.width, height: gray.height };
}

/** Filtro de mínimo quadrado. Engrossa as linhas, que são os valores baixos. */
export function thicken(src: Gray, radius: number): Gray {
  if (radius <= 0) return src;
  const { width: w, height: h } = src;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let k = -radius; k <= radius; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k));
        m = Math.min(m, src.data[y * w + xx] ?? 1);
      }
      tmp[y * w + x] = m;
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let m = 1;
      for (let k = -radius; k <= radius; k++) {
        const yy = Math.min(h - 1, Math.max(0, y + k));
        m = Math.min(m, tmp[yy * w + x] ?? 1);
      }
      out[y * w + x] = m;
    }
  }
  return { data: out, width: w, height: h };
}

/**
 * Remove componentes de tinta menores que minArea pixels.
 * Trabalha sobre o limiar de 0,5 e devolve a imagem com as ilhas pintadas de papel.
 */
export function removeSmallComponents(src: Gray, minArea: number): Gray {
  if (minArea <= 1) return src;
  const { width: w, height: h } = src;
  const n = w * h;
  const out = src.data.slice();
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);

  for (let start = 0; start < n; start++) {
    if (seen[start] || (src.data[start] ?? 1) >= 0.5) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    while (head < tail) {
      const p = queue[head++] ?? 0;
      const x = p % w;
      const y = (p - x) / w;
      const neighbours = [
        x > 0 ? p - 1 : -1,
        x < w - 1 ? p + 1 : -1,
        y > 0 ? p - w : -1,
        y < h - 1 ? p + w : -1,
      ];
      for (const q of neighbours) {
        if (q < 0 || seen[q] || (src.data[q] ?? 1) >= 0.5) continue;
        seen[q] = 1;
        queue[tail++] = q;
      }
    }
    if (tail < minArea) {
      for (let i = 0; i < tail; i++) out[queue[i] ?? 0] = 1;
    }
  }
  return { data: out, width: w, height: h };
}

export interface EngravingOptions {
  /** Distância entre linhas, em pixels. */
  spacing: number;
  /** Ângulo das linhas, em graus. */
  angle: number;
  /** Espessura máxima como fração do espaçamento, de 0 a 1. */
  maxWidth: number;
  /** Contraste do mapa tonal. Acima de 1 escurece as sombras. */
  gamma: number;
}

export const DEFAULT_ENGRAVING: EngravingOptions = {
  spacing: 6,
  angle: 35,
  maxWidth: 0.85,
  gamma: 1.2,
};

/**
 * Halftone de linhas paralelas com espessura pela luminância.
 * Versão simples do estilo Engraving: as linhas não seguem o fluxo da forma.
 */
export function engraving(gray: Gray, opts: EngravingOptions): Gray {
  const { width: w, height: h } = gray;
  const tone = gaussianBlur(gray, Math.max(0.8, opts.spacing / 3));
  const out = new Float32Array(w * h);
  const rad = (opts.angle * Math.PI) / 180;
  const nx = -Math.sin(rad);
  const ny = Math.cos(rad);
  const s = opts.spacing;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dark = (1 - Math.min(1, Math.max(0, tone.data[y * w + x] ?? 1))) ** opts.gamma;
      const half = (opts.maxWidth * s * dark) / 2;
      const u = x * nx + y * ny;
      const t = ((u % s) + s) % s;
      const dist = Math.abs(t - s / 2);
      // Borda suave de 1 pixel para evitar serrilhado.
      // Linhas finas demais desaparecem de forma contínua em vez de virar um fio fantasma.
      const cover = Math.min(1, Math.max(0, half - dist + 0.5)) * Math.min(1, half * 2);
      out[y * w + x] = 1 - cover;
    }
  }
  return { data: out, width: w, height: h };
}

export interface RenderOptions {
  /** Cor da linha em HEX. */
  color: string;
  /** Preto puro em 1 bit, sem tons de cinza. Para impressora térmica. */
  oneBit: boolean;
  /** Papel opaco ou fundo transparente. */
  transparent: boolean;
}

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const v = Number.parseInt(m?.[1] ?? "000000", 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Converte o mapa de tinta em pixels RGBA para o canvas. */
export function renderToRgba(img: Gray, opts: RenderOptions): Uint8ClampedArray {
  const out = new Uint8ClampedArray(img.width * img.height * 4);
  const [lr, lg, lb] = opts.oneBit ? [0, 0, 0] : hexToRgb(opts.color);
  const paper = [251, 250, 248] as const;
  for (let i = 0; i < img.data.length; i++) {
    let ink = 1 - (img.data[i] ?? 1);
    if (opts.oneBit) ink = ink >= 0.5 ? 1 : 0;
    const o = i * 4;
    if (opts.transparent) {
      out[o] = lr;
      out[o + 1] = lg;
      out[o + 2] = lb;
      out[o + 3] = Math.round(ink * 255);
    } else {
      out[o] = Math.round(paper[0] * (1 - ink) + lr * ink);
      out[o + 1] = Math.round(paper[1] * (1 - ink) + lg * ink);
      out[o + 2] = Math.round(paper[2] * (1 - ink) + lb * ink);
      out[o + 3] = 255;
    }
  }
  return out;
}
