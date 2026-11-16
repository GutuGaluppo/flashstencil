import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleWorkerClient } from "../../core/imaging/client";
import { renderToRgba } from "../../core/imaging/filters";
import { DEFAULT_PARAMS, type StyleId, type StyleParams } from "../../core/imaging/pipeline";
import { canvasToFile, makeSampleImage } from "./sample";

const COLORS = [
  { name: "Preto", hex: "#14131a" },
  { name: "Vermelho", hex: "#e5484d" },
  { name: "Azul", hex: "#2f6fed" },
  { name: "Violeta", hex: "#7b5cff" },
  { name: "Verde", hex: "#1fa463" },
];

interface Item {
  id: number;
  name: string;
  source: ImageData;
  out?: ImageData;
  ms?: number;
  error?: string;
  approved: boolean;
}

async function decode(file: File, maxSide: number): Promise<ImageData> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D indisponível.");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return ctx.getImageData(0, 0, w, h);
}

function Pixels({ image, label }: { image: ImageData; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")?.putImageData(image, 0, 0);
  }, [image]);
  return <canvas ref={ref} role="img" aria-label={label} />;
}

function Slider(props: {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  const { id, label, min, max, step, value, onChange, format } = props;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output htmlFor={id}>{format ? format(value) : value}</output>
    </div>
  );
}

export function SpikeStyles() {
  const [params, setParams] = useState<StyleParams>(DEFAULT_PARAMS);
  const [color, setColor] = useState(COLORS[0]?.hex ?? "#14131a");
  const [oneBit, setOneBit] = useState(false);
  const [maxSide, setMaxSide] = useState(1100);
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const client = useRef<StyleWorkerClient | null>(null);
  const runId = useRef(0);
  const nextItem = useRef(1);

  useEffect(() => {
    client.current = new StyleWorkerClient();
    return () => client.current?.terminate();
  }, []);

  const set = <K extends keyof StyleParams>(key: K, value: StyleParams[K]) =>
    setParams((p) => ({ ...p, [key]: value }));

  const addFiles = useCallback(
    async (files: File[]) => {
      const added: Item[] = [];
      for (const file of files) {
        try {
          const source = await decode(file, maxSide);
          added.push({ id: nextItem.current++, name: file.name, source, approved: false });
        } catch {
          added.push({
            id: nextItem.current++,
            name: file.name,
            source: new ImageData(1, 1),
            error: "Não consegui abrir este arquivo como imagem.",
            approved: false,
          });
        }
      }
      setItems((prev) => [...prev, ...added]);
    },
    [maxSide],
  );

  // Reprocessa tudo quando os parâmetros ou a lista mudam. Um trabalho por vez, no worker.
  const sources = useMemo(
    () => items.map((i) => `${i.id}:${i.error ? "x" : "ok"}`).join(","),
    [items],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: `sources` resume a lista de itens.
  useEffect(() => {
    const worker = client.current;
    if (!worker || items.length === 0) return;
    const myRun = ++runId.current;
    const timer = setTimeout(async () => {
      setBusy(true);
      for (const item of items) {
        if (runId.current !== myRun) return;
        if (item.error) continue;
        try {
          const { ink, ms } = await worker.run(item.source, params);
          if (runId.current !== myRun) return;
          const rgba = renderToRgba(ink, { color, oneBit, transparent: false });
          const out = new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, ink.width, ink.height);
          setItems((prev) => prev.map((p) => (p.id === item.id ? { ...p, out, ms } : p)));
        } catch (e) {
          setItems((prev) =>
            prev.map((p) =>
              p.id === item.id ? { ...p, error: e instanceof Error ? e.message : "Erro." } : p,
            ),
          );
        }
      }
      if (runId.current === myRun) setBusy(false);
    }, 180);
    return () => clearTimeout(timer);
  }, [params, color, oneBit, sources]);

  const loadSample = async () => {
    const file = await canvasToFile(makeSampleImage(), "amostra-sintetica.png");
    await addFiles([file]);
  };

  const download = (item: Item) => {
    if (!item.out) return;
    const canvas = document.createElement("canvas");
    canvas.width = item.out.width;
    canvas.height = item.out.height;
    canvas.getContext("2d")?.putImageData(item.out, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${item.name.replace(/\.[^.]+$/, "")}-${params.style}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, "image/png");
  };

  const done = items.filter((i) => i.out);
  const approved = items.filter((i) => i.approved).length;
  const avgMs = done.length ? done.reduce((s, i) => s + (i.ms ?? 0), 0) / done.length : 0;

  return (
    <div className="grid two">
      <div className="panel">
        <h2>Spike de estilos</h2>
        <p className="muted">
          Teste o motor de linhas com suas fotos. Meta da F0: aprovar pelo menos 8 de 12 em menos de
          20 s cada.
        </p>

        <div className="field">
          <span className="label">Fotos</span>
          <div className="row">
            <label className="btn" htmlFor="files">
              Escolher fotos
            </label>
            <input
              id="files"
              className="sr-only"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                void addFiles(files);
              }}
            />
            <button type="button" onClick={() => void loadSample()}>
              Usar amostra sintética
            </button>
            <button type="button" disabled={items.length === 0} onClick={() => setItems([])}>
              Limpar
            </button>
          </div>
        </div>

        <div className="field">
          <span className="label">Estilo</span>
          <div className="tabs" role="tablist" aria-label="Estilo">
            {(
              [
                ["outline", "Outline (XDoG)"],
                ["engraving", "Engraving simples"],
              ] as [StyleId, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={params.style === id}
                onClick={() => set("style", id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {params.style === "outline" ? (
          <>
            <Slider
              id="detail"
              label="Detalhe"
              min={0}
              max={1}
              step={0.01}
              value={params.detail}
              onChange={(v) => set("detail", v)}
              format={(v) => v.toFixed(2)}
            />
            <Slider
              id="threshold"
              label="Limiar (menos linhas)"
              min={0}
              max={1}
              step={0.01}
              value={params.threshold}
              onChange={(v) => set("threshold", v)}
              format={(v) => v.toFixed(2)}
            />
            <Slider
              id="thickness"
              label="Espessura"
              min={0}
              max={3}
              step={1}
              value={params.thickness}
              onChange={(v) => set("thickness", v)}
              format={(v) => `${v} px`}
            />
            <Slider
              id="cleanup"
              label="Limpeza de ruído"
              min={0}
              max={200}
              step={2}
              value={params.cleanup}
              onChange={(v) => set("cleanup", v)}
              format={(v) => `${v} px²`}
            />
          </>
        ) : (
          <>
            <Slider
              id="spacing"
              label="Espaçamento"
              min={3}
              max={16}
              step={1}
              value={params.spacing}
              onChange={(v) => set("spacing", v)}
              format={(v) => `${v} px`}
            />
            <Slider
              id="angle"
              label="Ângulo"
              min={0}
              max={175}
              step={5}
              value={params.angle}
              onChange={(v) => set("angle", v)}
              format={(v) => `${v}°`}
            />
            <Slider
              id="maxwidth"
              label="Espessura máxima"
              min={0.3}
              max={1}
              step={0.05}
              value={params.maxWidth}
              onChange={(v) => set("maxWidth", v)}
              format={(v) => v.toFixed(2)}
            />
          </>
        )}

        <div className="field">
          <span className="label">Cor da linha</span>
          <div className="row">
            {COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                className="swatch"
                aria-label={c.name}
                aria-pressed={color === c.hex && !oneBit}
                style={{ background: c.hex }}
                onClick={() => {
                  setColor(c.hex);
                  setOneBit(false);
                }}
              />
            ))}
          </div>
        </div>

        <div className="field">
          <label
            className="row"
            htmlFor="onebit"
            style={{ textTransform: "none", letterSpacing: 0, fontSize: 13, color: "var(--fg)" }}
          >
            <input
              id="onebit"
              type="checkbox"
              checked={oneBit}
              onChange={(e) => setOneBit(e.target.checked)}
            />
            Modo térmico: preto puro em 1 bit
          </label>
        </div>

        <div className="field">
          <label htmlFor="maxside">Resolução de trabalho</label>
          <select id="maxside" value={maxSide} onChange={(e) => setMaxSide(Number(e.target.value))}>
            <option value={800}>800 px (rápido)</option>
            <option value={1100}>1100 px</option>
            <option value={1600}>1600 px</option>
            <option value={2400}>2400 px</option>
          </select>
          <span className="muted">Vale para as próximas fotos adicionadas.</span>
        </div>
      </div>

      <div className="panel" aria-live="polite">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2>Resultados</h2>
          <div className="row">
            <span className={`pill ${approved >= 8 ? "ok" : "warn"}`}>
              Aprovadas {approved} de {items.length}
            </span>
            <span className="pill">
              {done.length ? `${avgMs.toFixed(0)} ms em média` : "sem medida"}
            </span>
            {busy ? <span className="pill warn">Processando…</span> : null}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="empty">
            Escolha até 12 fotos de teste: retrato, animal, ilustração, flor, objeto, foto escura e
            foto com fundo complexo. Ou use a amostra sintética para ver o pipeline funcionando.
          </div>
        ) : (
          <div className="results">
            {items.map((item) => (
              <article className="card" key={item.id}>
                <div className="frames">
                  <Pixels image={item.source} label={`Original: ${item.name}`} />
                  {item.out ? (
                    <Pixels image={item.out} label={`Stencil: ${item.name}`} />
                  ) : (
                    <div className="empty" style={{ padding: 8, fontSize: 12 }}>
                      {item.error ?? "Aguardando"}
                    </div>
                  )}
                </div>
                <div className="meta">
                  <span title={item.name}>{item.name.slice(0, 28)}</span>
                  <span>{item.ms ? `${item.ms.toFixed(0)} ms` : ""}</span>
                </div>
                <div className="row">
                  <label className="row" htmlFor={`ok-${item.id}`} style={{ fontSize: 13 }}>
                    <input
                      id={`ok-${item.id}`}
                      type="checkbox"
                      checked={item.approved}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((p) =>
                            p.id === item.id ? { ...p, approved: e.target.checked } : p,
                          ),
                        )
                      }
                    />
                    Aprovada
                  </label>
                  <button type="button" disabled={!item.out} onClick={() => download(item)}>
                    Baixar PNG
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
