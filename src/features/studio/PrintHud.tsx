import { type MutableRefObject, useEffect, useRef } from "react";
import { Pixels } from "./Pixels";

interface Props {
  label: string;
  position: string;
  image: ImageData;
  /** 0 a 1, escrito pelo envio de bytes. Lido a cada quadro, sem re-renderizar. */
  progress: MutableRefObject<number>;
  etaSeconds: number;
  onCancel: () => void;
}

/**
 * A folha "sai" na tela na mesma velocidade em que os bytes chegam à impressora. Não é efeito:
 * o recorte acompanha o progresso real do envio.
 */
export function PrintHud({ label, position, image, progress, etaSeconds, onCancel }: Props) {
  const reveal = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLSpanElement>(null);
  const pct = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const p = Math.min(1, Math.max(0, progress.current));
      if (reveal.current) reveal.current.style.clipPath = `inset(0 0 ${(1 - p) * 100}% 0)`;
      if (head.current) head.current.style.top = `${p * 100}%`;
      if (pct.current) pct.current.textContent = `${Math.round(p * 100)}%`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [progress]);

  return (
    <div className="hud" role="dialog" aria-modal="false" aria-label={`Imprimindo folha ${label}`}>
      <div className="hud-card">
        <div className="hud-head">
          <div>
            <p className="eyebrow mono">Imprimindo</p>
            <h3>
              Folha {label} <span className="muted">· {position}</span>
            </h3>
          </div>
          <span className="hud-pct mono" ref={pct}>
            0%
          </span>
        </div>
        <div className="hud-paper" style={{ aspectRatio: `${image.width} / ${image.height}` }}>
          <div className="hud-ghost">
            <Pixels image={image} label="Folha a imprimir" />
          </div>
          <div className="hud-reveal" ref={reveal}>
            <Pixels image={image} label="Parte já enviada" />
          </div>
          <span className="hud-head-line" ref={head} />
        </div>
        <div className="hud-foot">
          <span className="muted mono">cerca de {formatEta(etaSeconds)}</span>
          <button type="button" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}

function formatEta(s: number): string {
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return m > 0 ? `${m} min ${r.toString().padStart(2, "0")} s` : `${r} s`;
}
