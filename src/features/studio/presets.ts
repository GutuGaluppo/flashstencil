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
    id: "fina",
    name: "Linha fina",
    hint: "Muito detalhe, traço delicado",
    params: { ...base, style: "outline", detail: 0.85, threshold: 0.1, thickness: 0, cleanup: 12 },
  },
  {
    id: "firme",
    name: "Traço firme",
    hint: "Contorno marcado para blackwork",
    params: { ...base, style: "outline", detail: 0.8, threshold: 0.12, thickness: 2, cleanup: 10 },
  },
  {
    id: "limpo",
    name: "Contorno limpo",
    hint: "Só o essencial da forma",
    params: { ...base, style: "outline", detail: 0.55, threshold: 0.22, thickness: 1, cleanup: 50 },
  },
  {
    id: "gravura",
    name: "Gravura",
    hint: "Sombras em linhas paralelas",
    params: { ...base, style: "engraving", spacing: 6, angle: 35, maxWidth: 0.85 },
  },
];

export const DEFAULT_PRESET = PRESETS[1] as Preset;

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
    a.detail === b.detail &&
    a.threshold === b.threshold &&
    a.thickness === b.thickness &&
    a.cleanup === b.cleanup
  );
}
