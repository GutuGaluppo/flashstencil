/** Divisão de um desenho em folhas com sobreposição. Tudo em mm. */

export interface TilePlanInput {
  /** Tamanho final do desenho. */
  artW: number;
  artH: number;
  /** Folha: A4 retrato é 210 por 297. */
  sheetW: number;
  sheetH: number;
  /** Margem segura por folha. */
  margin: number;
  /** Sobreposição entre folhas vizinhas. */
  overlap: number;
}

export interface Tile {
  col: number;
  row: number;
  /** Canto superior esquerdo do recorte, em mm no desenho. */
  x: number;
  y: number;
  /** Tamanho do recorte, em mm. */
  w: number;
  h: number;
  /** Rótulo impresso na folha: A1, A2, B1… */
  label: string;
}

export function planTiles(i: TilePlanInput): Tile[] {
  const usableW = i.sheetW - 2 * i.margin;
  const usableH = i.sheetH - 2 * i.margin;
  const stepX = usableW - i.overlap;
  const stepY = usableH - i.overlap;
  if (usableW <= 0 || usableH <= 0 || stepX <= 0 || stepY <= 0) {
    throw new RangeError("Margem e sobreposição não deixam área útil na folha.");
  }
  if (i.artW <= 0 || i.artH <= 0) {
    throw new RangeError("O desenho precisa ter largura e altura maiores que zero.");
  }

  const cols = Math.max(1, Math.ceil((i.artW - i.overlap) / stepX));
  const rows = Math.max(1, Math.ceil((i.artH - i.overlap) / stepY));
  const tiles: Tile[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = col * stepX;
      const y = row * stepY;
      tiles.push({
        col,
        row,
        x,
        y,
        w: Math.min(usableW, i.artW - x),
        h: Math.min(usableH, i.artH - y),
        label: String.fromCharCode(65 + row) + (col + 1),
      });
    }
  }
  return tiles;
}
