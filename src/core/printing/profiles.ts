import { PAPER_A4, type PaperSize } from "../units";

export interface PrinterProfile {
  id: string;
  name: string;
  dpi: number;
  paper: PaperSize;
  /** Largura útil de impressão em mm. Valor inicial até a medição na Fase 0. */
  printableWidthMm: number;
  /** Margem segura por folha, em mm. */
  marginMm: number;
  /** Espessura mínima de linha, em mm. 2 pontos a 203 dpi. */
  minLineMm: number;
  /** Preto puro em 1 bit, sem cinza. */
  oneBit: boolean;
  /** Espelhar por padrão, para transferência de stencil. */
  mirrorByDefault: boolean;
  /** Fator de calibração: 100 dividido pela medida real do quadrado de teste. */
  scaleFactor: number;
}

/** Phomemo M08F, modelo A4. Todos os valores abaixo são a confirmar na Fase 0. */
export const PHOMEMO_M08F: PrinterProfile = {
  id: "phomemo-m08f",
  name: "Phomemo M08F (A4)",
  dpi: 203,
  paper: PAPER_A4,
  printableWidthMm: 204,
  marginMm: 6,
  minLineMm: 0.25,
  oneBit: true,
  mirrorByDefault: true,
  scaleFactor: 1,
};
