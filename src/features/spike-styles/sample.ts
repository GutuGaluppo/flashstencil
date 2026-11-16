/** Imagem sintética para testar o pipeline sem foto: esfera sombreada, cilindro e chão. */
export function makeSampleImage(size = 900): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D indisponível.");

  const bg = ctx.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, "#e9e9ee");
  bg.addColorStop(1, "#cfcfd6");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.84, size * 0.34, size * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();

  const sphere = ctx.createRadialGradient(
    size * 0.4,
    size * 0.34,
    size * 0.02,
    size * 0.46,
    size * 0.44,
    size * 0.3,
  );
  sphere.addColorStop(0, "#ffffff");
  sphere.addColorStop(0.55, "#8d8d96");
  sphere.addColorStop(1, "#1d1d24");
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(size * 0.46, size * 0.44, size * 0.27, 0, Math.PI * 2);
  ctx.fill();

  const cyl = ctx.createLinearGradient(size * 0.66, 0, size * 0.88, 0);
  cyl.addColorStop(0, "#d6d6dc");
  cyl.addColorStop(0.5, "#6a6a74");
  cyl.addColorStop(1, "#202028");
  ctx.fillStyle = cyl;
  ctx.fillRect(size * 0.66, size * 0.5, size * 0.22, size * 0.33);
  ctx.fillStyle = "#e4e4ea";
  ctx.beginPath();
  ctx.ellipse(size * 0.77, size * 0.5, size * 0.11, size * 0.03, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#17171d";
  ctx.lineWidth = size * 0.006;
  ctx.stroke();

  ctx.strokeStyle = "#17171d";
  ctx.lineWidth = size * 0.008;
  ctx.beginPath();
  ctx.moveTo(size * 0.1, size * 0.9);
  ctx.bezierCurveTo(size * 0.3, size * 0.8, size * 0.6, size * 0.95, size * 0.92, size * 0.88);
  ctx.stroke();
  return canvas;
}

export async function canvasToFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao gerar PNG."))), "image/png"),
  );
  return new File([blob], name, { type: "image/png" });
}
