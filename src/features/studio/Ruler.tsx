/** Régua em cm sobre o desenho. As posições são porcentagens, então não precisa medir a tela. */
export function Ruler({ lengthMm, axis }: { lengthMm: number; axis: "x" | "y" }) {
  const cm = lengthMm / 10;
  const labelEvery = cm > 36 ? 5 : cm > 16 ? 2 : 1;
  const ticks: { at: number; kind: "cm" | "half"; label?: number }[] = [];
  for (let mm = 0; mm <= lengthMm + 0.01; mm += 5) {
    const isCm = mm % 10 === 0;
    const n = mm / 10;
    ticks.push({
      at: (mm / lengthMm) * 100,
      kind: isCm ? "cm" : "half",
      label: isCm && n % labelEvery === 0 ? n : undefined,
    });
  }
  return (
    <div className={`ruler ruler-${axis}`} aria-hidden="true">
      {ticks.map((t) => (
        <span
          key={t.at}
          className={`tick ${t.kind}`}
          style={axis === "x" ? { left: `${t.at}%` } : { top: `${t.at}%` }}
        >
          {t.label !== undefined ? <i>{t.label}</i> : null}
        </span>
      ))}
    </div>
  );
}
