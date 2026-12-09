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

export interface TraceOptions {
  /** Raio, em pixels, da vizinhança usada para decidir o que é traço. Menor dá mais detalhe. */
  window: number;
  /** Quanto o pixel precisa ser mais escuro que a vizinhança para virar tinta, de 0 a 1. */
  contrast: number;
  /** Desfoque que tira o ruído de JPEG antes de decidir, em pixels. */
  denoise: number;
}

/** Estica os níveis para que o percentil 1 vire 0 e o 99 vire 1. Fotos opacas passam a ter contraste. */
export function stretchLevels(gray: Gray): Gray {
  const hist = new Uint32Array(256);
  for (const v of gray.data) {
    const k = Math.min(255, Math.max(0, Math.round(v * 255)));
    hist[k] = (hist[k] ?? 0) + 1;
  }
  const total = gray.data.length;
  const at = (q: number) => {
    let acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i] ?? 0;
      if (acc >= total * q) return i / 255;
    }
    return 1;
  };
  const lo = at(0.01);
  const hi = Math.max(lo + 0.1, at(0.99));
  const data = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    data[i] = Math.min(1, Math.max(0, ((gray.data[i] ?? 0) - lo) / (hi - lo)));
  }
  return { data, width: gray.width, height: gray.height };
}

/**
 * Traço fiel ao desenho: o pixel vira tinta quando é mais escuro que a média da vizinhança.
 * Traços finos são mantidos como estão e áreas pretas grandes viram contorno, o que é o certo
 * para um stencil. Devolve 0 na tinta e 1 no papel, com borda suave.
 */
export function trace(gray: Gray, opts: TraceOptions): Gray {
  const stretched = stretchLevels(gray);
  const base = opts.denoise > 0 ? gaussianBlur(stretched, opts.denoise) : stretched;
  const local = gaussianBlur(stretched, opts.window);
  const out = new Float32Array(gray.data.length);
  const soft = 0.025;
  for (let i = 0; i < out.length; i++) {
    const l = local.data[i] ?? 1;
    // contraste relativo: uma tatuagem em pele (0,2 contra 0,5) pesa tanto quanto tinta sobre papel
    const d = l - (base.data[i] ?? 1) - opts.contrast * Math.max(0.35, l);
    const t = Math.min(1, Math.max(0, (d + soft) / (2 * soft)));
    out[i] = 1 - t * t * (3 - 2 * t);
  }
  return { data: out, width: gray.width, height: gray.height };
}

/** Afinamento de Zhang-Suen sobre o limiar de 0,5. Cada traço vira uma linha de 1 pixel. */
export function skeletonize(src: Gray): Gray {
  const { width: w, height: h } = src;
  const px = new Uint8Array(w * h);
  for (let i = 0; i < px.length; i++) px[i] = (src.data[i] ?? 1) < 0.5 ? 1 : 0;
  const drop: number[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (let step = 0; step < 2; step++) {
      drop.length = 0;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          if (!px[i]) continue;
          const p2 = px[i - w] ?? 0;
          const p3 = px[i - w + 1] ?? 0;
          const p4 = px[i + 1] ?? 0;
          const p5 = px[i + w + 1] ?? 0;
          const p6 = px[i + w] ?? 0;
          const p7 = px[i + w - 1] ?? 0;
          const p8 = px[i - 1] ?? 0;
          const p9 = px[i - w - 1] ?? 0;
          const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (b < 2 || b > 6) continue;
          const a =
            (!p2 && p3 ? 1 : 0) +
            (!p3 && p4 ? 1 : 0) +
            (!p4 && p5 ? 1 : 0) +
            (!p5 && p6 ? 1 : 0) +
            (!p6 && p7 ? 1 : 0) +
            (!p7 && p8 ? 1 : 0) +
            (!p8 && p9 ? 1 : 0) +
            (!p9 && p2 ? 1 : 0);
          if (a !== 1) continue;
          if (step === 0) {
            if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue;
          } else if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) continue;
          drop.push(i);
        }
      }
      for (const i of drop) px[i] = 0;
      if (drop.length > 0) changed = true;
    }
  }
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = px[i] ? 0 : 1;
  return { data: out, width: w, height: h };
}

export interface ShadeOptions {
  /** Desfoque que suaviza os tons antes de decidir o que é sombra, em pixels. */
  smooth: number;
  /** Distância entre as linhas de hachura, em pixels. */
  spacing: number;
  /** Ângulo da hachura, em graus. */
  angle: number;
  /** Abaixo deste tom (0 a 1) a área é preto puro e recebe contorno leve e X. */
  dark: number;
  /** Área mínima, em pixels, de uma mancha para existir. */
  minArea: number;
  /** Escala de resolução: comprimento dos tracejados, tamanho dos X e raio das linhas. */
  scale: number;
  /** Raio extra do contorno sólido, em pixels de referência. */
  weight: number;
}

/** Região de tinta (valor 0) sem ilhas nem buracos menores que minArea. */
function cleanMask(mask: Gray, minArea: number): Gray {
  const noIslands = removeSmallComponents(mask, minArea);
  const inverted: Gray = {
    data: noIslands.data.map((v) => 1 - v),
    width: mask.width,
    height: mask.height,
  };
  const noHoles = removeSmallComponents(inverted, minArea);
  return { data: noHoles.data.map((v) => 1 - v), width: mask.width, height: mask.height };
}

function insideMask(gray: Gray, below: number): Gray {
  const data = new Float32Array(gray.data.length);
  for (let i = 0; i < data.length; i++) data[i] = (gray.data[i] ?? 1) < below ? 0 : 1;
  return { data, width: gray.width, height: gray.height };
}

/** Pixels de borda de uma região (valor 0). A borda da imagem não conta como borda. */
function edgeOf(mask: Gray): Uint8Array {
  const { width: w, height: h } = mask;
  const edge = new Uint8Array(w * h);
  const out = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h && (mask.data[y * w + x] ?? 1) >= 0.5;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((mask.data[y * w + x] ?? 1) >= 0.5) continue;
      if (out(x - 1, y) || out(x + 1, y) || out(x, y - 1) || out(x, y + 1)) edge[y * w + x] = 1;
    }
  }
  return edge;
}

/** Distância de cada pixel de tinta (valor 0) até o papel mais próximo, aproximada. */
function distanceInside(mask: Gray): Float32Array {
  const { width: w, height: h } = mask;
  const d = new Float32Array(w * h);
  const big = 1e6;
  for (let i = 0; i < d.length; i++) d[i] = (mask.data[i] ?? 1) < 0.5 ? big : 0;
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : (d[y * w + x] ?? 0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if ((d[i] ?? 0) === 0) continue;
      d[i] = Math.min(
        d[i] ?? big,
        at(x - 1, y) + 1,
        at(x, y - 1) + 1,
        at(x - 1, y - 1) + 1.414,
        at(x + 1, y - 1) + 1.414,
      );
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if ((d[i] ?? 0) === 0) continue;
      d[i] = Math.min(
        d[i] ?? big,
        at(x + 1, y) + 1,
        at(x, y + 1) + 1,
        at(x + 1, y + 1) + 1.414,
        at(x - 1, y + 1) + 1.414,
      );
    }
  }
  return d;
}

function drawX(out: Uint8Array, w: number, h: number, cx: number, cy: number, half: number) {
  const r = Math.max(1, Math.round(half));
  for (let k = -r; k <= r; k++) {
    for (const [x, y] of [
      [cx + k, cy + k],
      [cx + k, cy - k],
    ] as const) {
      if (x >= 0 && y >= 0 && x < w && y < h) out[y * w + x] = 1;
    }
  }
}

/** Um X em cada mancha de sombra cheia, repetido em manchas grandes. */
function marks(dark: Gray, scale: number): Uint8Array {
  const { width: w, height: h } = dark;
  const out = new Uint8Array(w * h);
  const dist = distanceInside(dark);
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const step = Math.max(8, Math.round(60 * scale));
  for (let start = 0; start < dist.length; start++) {
    if ((dark.data[start] ?? 1) >= 0.5 || seen[start]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    let best = start;
    const picks: number[] = [];
    while (head < tail) {
      const p = queue[head++] ?? 0;
      if ((dist[p] ?? 0) > (dist[best] ?? 0)) best = p;
      const x = p % w;
      const y = (p - x) / w;
      if ((dist[p] ?? 0) >= 5 * scale && x % step === 0 && y % step === 0) picks.push(p);
      for (const q of [
        x > 0 ? p - 1 : -1,
        x < w - 1 ? p + 1 : -1,
        y > 0 ? p - w : -1,
        y < h - 1 ? p + w : -1,
      ]) {
        if (q < 0 || seen[q] || (dark.data[q] ?? 1) >= 0.5) continue;
        seen[q] = 1;
        queue[tail++] = q;
      }
    }
    if (picks.length === 0 && (dist[best] ?? 0) >= 3 * scale) picks.push(best);
    for (const p of picks) {
      const x = p % w;
      const y = (p - x) / w;
      drawX(out, w, h, x, y, Math.min((dist[p] ?? 0) - 1, 6 * scale));
    }
  }
  return out;
}

function grow(src: Uint8Array, w: number, h: number, radius: number): Gray {
  const g: Gray = { data: new Float32Array(w * h), width: w, height: h };
  for (let i = 0; i < src.length; i++) g.data[i] = src[i] ? 0 : 1;
  return thicken(g, radius);
}

/**
 * Sombreado definido, como um tatuador marca o stencil: contorno sólido, curvas tracejadas nos
 * tons médios e as áreas de sombra cheia circundadas e marcadas com X para pintar depois.
 */
export function shade(gray: Gray, opts: ShadeOptions): Gray {
  const { width: w, height: h } = gray;
  const stretched = stretchLevels(gray);
  const tones = gaussianBlur(stretched, opts.smooth);
  const soft = gaussianBlur(stretched, opts.smooth * 1.6);
  const s = opts.scale;

  const solid = new Uint8Array(w * h);
  const thinDark = new Uint8Array(w * h);

  // silhueta: traço sólido
  const silhouette = cleanMask(insideMask(tones, 0.93), opts.minArea);
  for (const [i, v] of edgeOf(silhouette).entries()) if (v) solid[i] = 1;

  // preto puro: contorno leve e X, sem hachura
  const darkMask = cleanMask(insideMask(tones, opts.dark), opts.minArea);
  for (const [i, v] of edgeOf(darkMask).entries()) if (v) thinDark[i] = 1;

  // hachura: linhas paralelas. O tom define o desenho: tracejado denso no escuro,
  // tracejado curto no médio, pontilhado no claro e nada no branco.
  const hatch = new Float32Array(w * h).fill(1);
  const rad = (opts.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const lineHalf = Math.max(0.7, 0.55 * s);
  const longPeriod = 15 * s;
  const dotPeriod = 8 * s;
  const range = 0.9 - opts.dark;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = x * cos + y * sin;
      const along = -x * sin + y * cos;
      const row = Math.round(u / opts.spacing);
      if (Math.abs(u - row * opts.spacing) > lineHalf) continue;
      const tone = soft.data[y * w + x] ?? 1;
      if (tone >= 0.9 || tone < opts.dark) continue;
      // o tom é lido no centro de cada traço, para o traço sair inteiro
      const coverage = (0.9 - tone) / range;
      const period = coverage < 0.3 ? dotPeriod : longPeriod;
      const cell = Math.floor(along / period);
      const centre = (cell + 0.5) * period;
      const cu = row * opts.spacing;
      const cx = Math.round(cu * cos - centre * sin);
      const cy = Math.round(cu * sin + centre * cos);
      const cTone =
        soft.data[Math.min(h - 1, Math.max(0, cy)) * w + Math.min(w - 1, Math.max(0, cx))] ?? tone;
      if (cTone < opts.dark) continue;
      const c = Math.min(1, Math.max(0, (0.9 - cTone) / range));
      const phase = along / period - cell;
      const on = c < 0.3 ? 0.2 : 0.35 + 0.6 * c;
      if (phase < on) hatch[y * w + x] = 0;
    }
  }

  const layers = [
    grow(solid, w, h, Math.round((0.4 + 0.5 * opts.weight) * s)),
    grow(thinDark, w, h, Math.round(0.3 * s)),
    { data: hatch, width: w, height: h },
    grow(marks(darkMask, s), w, h, Math.round(0.5 * s)),
  ];
  const out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    let v = 1;
    for (const layer of layers) v = Math.min(v, layer.data[i] ?? 1);
    out[i] = v;
  }
  return { data: out, width: w, height: h };
}
