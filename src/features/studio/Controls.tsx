import { type ReactNode, useEffect, useState } from "react";
import type { StyleParams } from "../../core/imaging/pipeline";
import type { SheetPlan } from "../../core/studio/sheets";
import { Pixels } from "./Pixels";
import { matchPreset, PRESETS } from "./presets";

function Section({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="rail-section">
      <h3 className="rail-title">
        <span className="mono">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

export function Slider(props: {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}) {
  const { id, label, min, max, step, value, onChange, format } = props;
  const p = ((value - min) / (max - min)) * 100;
  return (
    <div className="slider">
      <div className="slider-top">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="mono">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ ["--p" as string]: `${p}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

const WEIGHTS = ["Fina", "Média", "Grossa", "Extra"];

interface StyleProps {
  params: StyleParams;
  onParams: (p: StyleParams, fromPreset: boolean) => void;
  thumbs: Map<string, ImageData>;
  thumbAspect: number;
}

export function StylePanel({ params, onParams, thumbs, thumbAspect }: StyleProps) {
  const active = matchPreset(params);
  const set = <K extends keyof StyleParams>(k: K, v: StyleParams[K]) =>
    onParams({ ...params, [k]: v }, false);
  return (
    <Section n="01" title="Traço">
      <fieldset className="presets">
        <legend className="sr-only">Estilo do traço</legend>
        {PRESETS.map((preset) => {
          const thumb = thumbs.get(preset.id);
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active?.id === preset.id}
              className="preset"
              onClick={() => onParams(preset.params, true)}
            >
              <span
                className="preset-thumb"
                style={{ aspectRatio: `${Math.min(1.2, Math.max(0.8, thumbAspect))}` }}
              >
                {thumb ? <Pixels image={thumb} label="" /> : <span className="shimmer" />}
              </span>
              <span className="preset-name">{preset.name}</span>
              <span className="preset-hint">{preset.hint}</span>
            </button>
          );
        })}
      </fieldset>

      <div className="sliders">
        {params.style !== "engraving" ? (
          <>
            <Slider
              id="s-detail"
              label="Detalhe"
              min={0}
              max={1}
              step={0.01}
              value={params.detail}
              onChange={(v) => set("detail", v)}
              format={(v) => `${Math.round(v * 100)}`}
            />
            <Slider
              id="s-lines"
              label="Quantidade de linhas"
              min={0.02}
              max={0.98}
              step={0.01}
              value={1 - params.threshold}
              onChange={(v) => set("threshold", Number((1 - v).toFixed(2)))}
              format={(v) => `${Math.round(v * 100)}`}
            />
            <Slider
              id="s-weight"
              label="Espessura do traço"
              min={0}
              max={3}
              step={1}
              value={params.thickness}
              onChange={(v) => set("thickness", v)}
              format={(v) => WEIGHTS[v] ?? ""}
            />
            <Slider
              id="s-clean"
              label="Limpeza de ruído"
              min={0}
              max={200}
              step={2}
              value={params.cleanup}
              onChange={(v) => set("cleanup", v)}
              format={(v) => `${v}`}
            />
          </>
        ) : (
          <>
            <Slider
              id="s-space"
              label="Espaço entre linhas"
              min={3}
              max={16}
              step={1}
              value={params.spacing}
              onChange={(v) => set("spacing", v)}
              format={(v) => `${v}`}
            />
            <Slider
              id="s-angle"
              label="Ângulo"
              min={0}
              max={175}
              step={5}
              value={params.angle}
              onChange={(v) => set("angle", v)}
              format={(v) => `${v}°`}
            />
            <Slider
              id="s-max"
              label="Peso nas sombras"
              min={0.3}
              max={1}
              step={0.05}
              value={params.maxWidth}
              onChange={(v) => set("maxWidth", v)}
              format={(v) => `${Math.round(v * 100)}`}
            />
          </>
        )}
      </div>
    </Section>
  );
}

const CHIPS = [5, 8, 10, 15, 20, 30];

interface SizeProps {
  heightCm: number;
  aspect: number;
  onHeight: (cm: number) => void;
  plan: SheetPlan;
  /** Maior altura, em cm, com que o desenho ainda cabe numa folha só. */
  fitCm: number;
}

function NumberField({
  id,
  label,
  value,
  onCommit,
}: {
  id: string;
  label: string;
  value: number;
  onCommit: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(Number.isInteger(value) ? String(value) : value.toFixed(1)), [value]);
  const commit = () => {
    const v = Number(text.replace(",", "."));
    if (Number.isFinite(v) && v >= 1 && v <= 120) onCommit(v);
    else setText(Number.isInteger(value) ? String(value) : value.toFixed(1));
  };
  return (
    <div className="num">
      <label htmlFor={id}>{label}</label>
      <div className="num-box">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const d = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 5 : 0.5);
              const next = Math.min(120, Math.max(1, Number((value + d).toFixed(1))));
              onCommit(next);
            }
          }}
        />
        <span className="mono">cm</span>
      </div>
    </div>
  );
}

export function SizePanel({ heightCm, aspect, onHeight, plan, fitCm }: SizeProps) {
  const widthCm = heightCm * aspect;
  const n = plan.tiles.length;
  return (
    <Section n="02" title="Tamanho na pele">
      <div className="num-row">
        <NumberField id="h-cm" label="Altura" value={heightCm} onCommit={onHeight} />
        <span className="times mono" aria-hidden="true">
          ×
        </span>
        <NumberField
          id="w-cm"
          label="Largura"
          value={Number(widthCm.toFixed(1))}
          onCommit={(w) => onHeight(w / aspect)}
        />
      </div>
      <fieldset className="chips">
        <legend className="sr-only">Tamanhos comuns</legend>
        {CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            className="chip mono"
            aria-pressed={Math.abs(heightCm - c) < 0.05}
            onClick={() => onHeight(c)}
          >
            {c}
          </button>
        ))}
      </fieldset>
      <p className="size-note">
        {n === 1 ? (
          <>
            Cabe em <b>1 folha</b> A4.
          </>
        ) : (
          <>
            <b>{n} folhas</b> A4 em {plan.cols}×{plan.rows}, com cruzes de registro para alinhar.
          </>
        )}
      </p>
      {n > 1 && fitCm >= 1 && fitCm >= heightCm * 0.7 ? (
        <button type="button" className="fit" onClick={() => onHeight(fitCm)}>
          Reduzir para {fitCm.toString().replace(".", ",")} cm e caber em 1 folha
        </button>
      ) : null}
    </Section>
  );
}

interface PrintProps {
  mirror: boolean;
  onMirror: (v: boolean) => void;
  density: number;
  onDensity: (v: number) => void;
  plan: SheetPlan;
  activeSheet: string;
  onSheet: (label: string) => void;
  done: ReadonlySet<string>;
  status: "unsupported" | "off" | "connecting" | "ready" | "printing";
  printerName: string | null;
  error: string | null;
  disabled: boolean;
  estimateSeconds: number;
  onConnect: () => void;
  onPrint: () => void;
  onDownload: () => void;
}

export function PrintPanel(p: PrintProps) {
  const many = p.plan.tiles.length > 1;
  const ready = p.status === "ready";
  const connecting = p.status === "connecting";
  const busy = p.status === "printing";
  return (
    <Section n="03" title="Imprimir">
      <div className="switch-row">
        <div>
          <label htmlFor="mirror" className="switch-label">
            Espelhar para transferir
          </label>
          <p className="hint">
            O stencil sai invertido. Na pele, o desenho fica no sentido da foto.
          </p>
        </div>
        <button
          id="mirror"
          type="button"
          role="switch"
          aria-checked={p.mirror}
          className="switch"
          onClick={() => p.onMirror(!p.mirror)}
        >
          <span />
        </button>
      </div>

      <Slider
        id="s-density"
        label="Escuridão do traço"
        min={1}
        max={15}
        step={1}
        value={p.density}
        onChange={p.onDensity}
        format={(v) => `${v}`}
      />

      {many ? (
        <fieldset className="sheet-pick">
          <legend className="sr-only">Folha a imprimir</legend>
          {p.plan.tiles.map((t) => (
            <button
              key={t.label}
              type="button"
              aria-pressed={p.activeSheet === t.label}
              className="chip mono"
              data-done={p.done.has(t.label)}
              onClick={() => p.onSheet(t.label)}
            >
              {t.label}
              {p.done.has(t.label) ? " ✓" : ""}
            </button>
          ))}
        </fieldset>
      ) : null}

      {ready || busy ? (
        <button
          type="button"
          className="primary cta"
          disabled={p.disabled || busy}
          onClick={p.onPrint}
        >
          {busy ? "Imprimindo…" : many ? `Imprimir folha ${p.activeSheet}` : "Imprimir"}
        </button>
      ) : (
        <button
          type="button"
          className="primary cta"
          disabled={p.status === "unsupported" || connecting}
          onClick={p.onConnect}
        >
          {connecting ? "Procurando…" : "Conectar impressora"}
        </button>
      )}

      <p className="hint print-note" aria-live="polite">
        {p.status === "unsupported"
          ? "Bluetooth direto só funciona no Chrome. Abra por lá ou baixe o PNG da folha."
          : ready
            ? `${p.printerName ?? "Impressora"} conectada · cerca de ${formatEta(p.estimateSeconds)} por folha cheia`
            : "Ligue a M08F e escolha-a na lista do Chrome."}
      </p>
      {p.error ? (
        <p className="hint error" role="alert">
          {p.error}
        </p>
      ) : null}
      <button type="button" className="link" onClick={p.onDownload} disabled={p.disabled}>
        Baixar PNG 1 bit da folha {p.activeSheet}
      </button>
    </Section>
  );
}

function formatEta(s: number): string {
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return m > 0 ? `${m} min ${r.toString().padStart(2, "0")} s` : `${r} s`;
}
