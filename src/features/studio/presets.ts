import { DEFAULT_PARAMS, type StyleParams } from "../../core/imaging/pipeline";

export interface Preset {
  id: string;
  name: string;
  hint: string;
  params: StyleParams;
}

const base = DEFAULT_PARAMS;

/** Atalhos na linguagem do estúdio. Cada um é só uma combinação dos mesmos controles. */
export const PRESETS: Preset[] = [
  {
    id: "fiel",
    name: "Fiel",
    hint: "Mantém o desenho como está",
    params: {
      ...base,
      style: "trace",
      uniform: false,
      detail: 0.6,
      threshold: 0.3,
      thickness: 0,
      cleanup: 14,
    },
  },
  {
    id: "fina",
    name: "Linha fina",
    hint: "Traço único e delicado",
    params: {
      ...base,
      style: "trace",
      uniform: true,
      detail: 0.7,
      threshold: 0.3,
      thickness: 1,
      cleanup: 20,
    },
  },
  {
    id: "sombra",
    name: "Definir sombreado",
    hint: "Hachura em tracejado e pontilhado, X no preto",
    params: {
      ...base,
      style: "shade",
      uniform: false,
      detail: 0.7,
      threshold: 0.35,
      thickness: 1,
      cleanup: 30,
    },
  },
  {
    id: "gravura",
    name: "Gravura",
    hint: "Sombras em linhas paralelas",
    params: { ...base, style: "engraving", spacing: 6, angle: 35, maxWidth: 0.85 },
  },
];

export const DEFAULT_PRESET = PRESETS[0] as Preset;

/** Preset cujos parâmetros são exatamente estes, se houver. */
export function matchPreset(p: StyleParams): Preset | undefined {
  return PRESETS.find((preset) => sameParams(preset.params, p));
}

function sameParams(a: StyleParams, b: StyleParams): boolean {
  if (a.style !== b.style) return false;
  if (a.style === "engraving") {
    return a.spacing === b.spacing && a.angle === b.angle && a.maxWidth === b.maxWidth;
  }
  return (
    a.uniform === b.uniform &&
    a.detail === b.detail &&
    a.threshold === b.threshold &&
    a.thickness === b.thickness &&
    a.cleanup === b.cleanup
  );
}
