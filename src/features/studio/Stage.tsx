import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { type Gray, renderToRgba } from "../../core/imaging/filters";
import type { ArtSize, SheetPlan } from "../../core/studio/sheets";
import { Pixels } from "./Pixels";
import { Ruler } from "./Ruler";

export type View = "compare" | "stencil" | "sheets";

interface Props {
  original: ImageData | null;
  ink: Gray | null;
  art: ArtSize;
  aspect: number;
  view: View;
  onView: (v: View) => void;
  thermal: boolean;
  onThermal: (v: boolean) => void;
  mirror: boolean;
  plan: SheetPlan;
  /** Muda quando o desenho muda por escolha (nova foto, outro preset): dispara a varredura. */
  revealKey: number;
  busy: boolean;
  ms: number | null;
  activeSheet: string | null;
  donesheets: ReadonlySet<string>;
}

const VIEWS: { id: View; label: string }[] = [
  { id: "compare", label: "Comparar" },
  { id: "stencil", label: "Stencil" },
  { id: "sheets", label: "Folhas" },
];

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Stage(p: Props) {
  const [pos, setPos] = useState(50);
  const [dragging, setDragging] = useState(false);
  const art = useRef<HTMLDivElement>(null);
  const stencil = useRef<HTMLCanvasElement>(null);
  const scan = useRef<HTMLSpanElement>(null);
  const lastReveal = useRef(p.revealKey);
  const anims = useRef<Animation[]>([]);

  const stencilImage = useMemo(() => {
    if (!p.ink) return null;
    const rgba = renderToRgba(p.ink, { color: "#17141f", oneBit: p.thermal, transparent: true });
    return new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, p.ink.width, p.ink.height);
  }, [p.ink, p.thermal]);

  // A cabeça térmica "desenha" o stencil de cima para baixo, uma vez por escolha do usuário.
  // Arrastar slider não dispara: ali o resultado tem que acompanhar a mão, sem teatro.
  // biome-ignore lint/correctness/useExhaustiveDependencies: roda quando chega um novo stencil.
  useEffect(() => {
    if (!stencilImage || p.revealKey === lastReveal.current) return;
    lastReveal.current = p.revealKey;
    const canvas = stencil.current;
    const bar = scan.current;
    const box = art.current;
    if (!canvas || !bar || !box || reduceMotion()) return;
    for (const a of anims.current) a.cancel();
    const ease = "cubic-bezier(0.23, 1, 0.32, 1)";
    const duration = 520;
    anims.current = [
      canvas.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0 0 0 0)" }], {
        duration,
        easing: ease,
      }),
      bar.animate(
        [
          { transform: "translateY(0)", opacity: 1 },
          { transform: `translateY(${box.clientHeight}px)`, opacity: 1, offset: 0.9 },
          { transform: `translateY(${box.clientHeight}px)`, opacity: 0 },
        ],
        { duration, easing: ease },
      ),
    ];
  }, [stencilImage]);

  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    const box = art.current?.getBoundingClientRect();
    if (!box) return;
    setPos(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)));
  };

  const compare = p.view === "compare";
  const clip = compare ? `inset(0 0 0 ${pos}%)` : "inset(0 0 0 0%)";
  const flipped = p.view === "sheets" && p.mirror;
  const wMm = p.art.widthMm;
  const hMm = p.art.heightMm;
  const fs = Math.max(4, Math.min(12, Math.min(wMm, hMm) / 7));

  return (
    <section className="stage" aria-label="Pré-visualização">
      <div className="stage-bar">
        <div className="seg" role="tablist" aria-label="Visão">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={p.view === v.id}
              onClick={() => p.onView(v.id)}
            >
              {v.label}
            </button>
          ))}
        </div>
        <div className="stage-meta mono">
          <label className="toggle">
            <input
              type="checkbox"
              checked={p.thermal}
              onChange={(e) => p.onThermal(e.target.checked)}
            />
            <span>Prévia 1 bit</span>
          </label>
          <span className="meta-ms" data-busy={p.busy}>
            {p.busy ? "gerando" : p.ms ? `${p.ms.toFixed(0)} ms` : ""}
          </span>
        </div>
      </div>

      <div className="canvas-frame">
        <div className="ruler-corner mono">cm</div>
        <div className="ruler-x-wrap">
          <Ruler lengthMm={wMm} axis="x" />
        </div>
        <div className="ruler-y-wrap">
          <Ruler lengthMm={hMm} axis="y" />
        </div>

        <div
          ref={art}
          className="art"
          data-view={p.view}
          data-dragging={dragging}
          data-flip={flipped}
          style={{ ["--aspect" as string]: p.aspect }}
          onPointerDown={(e) => {
            if (!compare) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            scrub(e);
          }}
          onPointerMove={(e) => {
            if (dragging) scrub(e);
          }}
          onPointerUp={() => setDragging(false)}
          onPointerCancel={() => setDragging(false)}
        >
          {p.original ? (
            <Pixels image={p.original} label="Foto original" className="layer original" />
          ) : null}
          <div className="layer stencil-wrap" style={{ clipPath: clip }}>
            <div className="paper" />
            {stencilImage ? (
              <Pixels
                ref={stencil}
                image={stencilImage}
                label="Stencil gerado"
                className="stencil"
              />
            ) : null}
            <span ref={scan} className="scanbar" />
          </div>

          {p.view === "sheets" ? (
            <svg
              className="tiles"
              viewBox={`0 0 ${wMm} ${hMm}`}
              role="img"
              aria-label={`${p.plan.tiles.length} folha(s) A4`}
            >
              {p.plan.tiles.map((t, i) => {
                const x = p.mirror ? wMm - t.x - t.w : t.x;
                const active = t.label === p.activeSheet;
                const done = p.donesheets.has(t.label);
                return (
                  <g
                    key={t.label}
                    className="tile"
                    data-active={active}
                    data-done={done}
                    style={{ ["--i" as string]: i }}
                  >
                    <rect x={x} y={t.y} width={t.w} height={t.h} />
                    <text x={x + fs * 0.45} y={t.y + fs * 1.25} fontSize={fs}>
                      {t.label}
                      {done ? " ✓" : ""}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : null}

          {compare ? (
            <div className="divider" style={{ left: `${pos}%` }} data-dragging={dragging}>
              <button
                type="button"
                className="grip"
                role="slider"
                aria-label="Comparar foto e stencil"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(pos)}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 10 : 2;
                  if (e.key === "ArrowLeft") setPos((v) => Math.max(0, v - step));
                  if (e.key === "ArrowRight") setPos((v) => Math.min(100, v + step));
                }}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path
                    d="M9 6 3 12l6 6M15 6l6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          ) : null}
          {p.view === "compare" ? (
            <>
              <span className="tag tag-l mono">Foto</span>
              <span className="tag tag-r mono">Stencil</span>
            </>
          ) : null}
          {flipped ? <span className="tag tag-r mono">Espelhado</span> : null}
        </div>
      </div>
    </section>
  );
}
