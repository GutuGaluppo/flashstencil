import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleWorkerClient } from "../../core/imaging/client";
import type { Gray } from "../../core/imaging/filters";
import type { StyleParams } from "../../core/imaging/pipeline";
import { DEFAULT_M08F_JOB } from "../../core/printing/phomemoM08f";
import { PHOMEMO_M08F } from "../../core/printing/profiles";
import { artPixels, artSizeFromHeight, planSheets, rasterWidthPx } from "../../core/studio/sheets";
import { mmToPx } from "../../core/units";
import { canvasToFile, makeSampleImage } from "../spike-styles/sample";
import { PrintPanel, SizePanel, StylePanel } from "./Controls";
import { Dropzone } from "./Dropzone";
import { PrintHud } from "./PrintHud";
import { DEFAULT_PRESET, PRESETS } from "./presets";
import { jobBytes, sheetFor, sheetToImageData, sheetToPngBlob } from "./printJob";
import { Stage, type View } from "./Stage";
import { imageFromTransfer, openPhoto, type Photo, rasterize } from "./source";
import { usePersisted } from "./usePersisted";
import { SEND, usePrinter } from "./usePrinter";

interface Settings {
  params: StyleParams;
  heightCm: number;
  mirror: boolean;
  density: number;
  thermal: boolean;
}

const DEFAULTS: Settings = {
  params: DEFAULT_PRESET.params,
  heightCm: 15,
  mirror: PHOMEMO_M08F.mirrorByDefault,
  density: DEFAULT_M08F_JOB.density,
  thermal: false,
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function Studio() {
  const printer = usePrinter();
  const [settings, setSettings] = usePersisted<Settings>("studio", DEFAULTS);
  const { params, heightCm, mirror, density, thermal } = settings;

  const [photo, setPhoto] = useState<Photo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<View>("compare");
  const [ink, setInk] = useState<{ gray: Gray; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [revealKey, setRevealKey] = useState(0);
  const [thumbs, setThumbs] = useState<Map<string, ImageData>>(new Map());
  const [sheet, setSheet] = useState("A1");
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [preparing, setPreparing] = useState(false);
  const [hud, setHud] = useState<{
    label: string;
    position: string;
    image: ImageData;
    eta: number;
  } | null>(null);

  const preview = useRef<StyleWorkerClient | null>(null);
  const thumbWorker = useRef<StyleWorkerClient | null>(null);
  const printWorker = useRef<StyleWorkerClient | null>(null);
  const runId = useRef(0);
  const progress = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const fullInk = useRef<{ key: string; gray: Gray } | null>(null);

  useEffect(() => {
    preview.current = new StyleWorkerClient();
    thumbWorker.current = new StyleWorkerClient();
    printWorker.current = new StyleWorkerClient();
    return () => {
      preview.current?.terminate();
      thumbWorker.current?.terminate();
      printWorker.current?.terminate();
    };
  }, []);

  const aspect = photo?.aspect ?? 1;
  const art = useMemo(() => artSizeFromHeight(aspect, heightCm * 10), [aspect, heightCm]);
  const plan = useMemo(() => planSheets(art, mirror), [art, mirror]);
  const fitCm = useMemo(() => {
    const usableW = PHOMEMO_M08F.paper.widthMm - 2 * PHOMEMO_M08F.marginMm;
    const usableH = PHOMEMO_M08F.paper.heightMm - 2 * PHOMEMO_M08F.marginMm;
    return Math.floor(Math.min(usableH, usableW / aspect)) / 10;
  }, [aspect]);
  const previewSide = useMemo(() => {
    const px = artPixels(art);
    return clamp(Math.max(px.width, px.height), 320, 1400);
  }, [art]);

  const source = useMemo(
    () => (photo ? rasterize(photo, previewSide) : null),
    [photo, previewSide],
  );

  // O que o usuário pode ter impresso deixa de valer quando o desenho muda.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reinicia a cada mudança de desenho.
  useEffect(() => {
    setDone(new Set());
    fullInk.current = null;
  }, [photo, params, heightCm, mirror]);

  useEffect(() => {
    if (!plan.tiles.some((t) => t.label === sheet)) setSheet(plan.tiles[0]?.label ?? "A1");
  }, [plan, sheet]);

  // Stencil da pré-visualização. Um trabalho por vez no worker; resultados velhos são descartados.
  useEffect(() => {
    const worker = preview.current;
    if (!worker || !source) return;
    const mine = ++runId.current;
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await worker.run(source, params, photo?.referenceSide);
        if (runId.current === mine) setInk({ gray: r.ink, ms: r.ms });
      } catch {
        // O worker foi encerrado com a página. Nada a mostrar.
      } finally {
        if (runId.current === mine) setBusy(false);
      }
    }, 90);
    return () => clearTimeout(timer);
  }, [source, params, photo]);

  // Miniaturas dos presets, com a foto do próprio usuário.
  useEffect(() => {
    const worker = thumbWorker.current;
    if (!worker || !photo) return;
    let alive = true;
    setThumbs(new Map());
    const small = rasterize(photo, 420);
    (async () => {
      for (const preset of PRESETS) {
        try {
          const { ink: gray } = await worker.run(small, preset.params, photo.referenceSide);
          if (!alive) return;
          const rgba = new Uint8ClampedArray(gray.width * gray.height * 4);
          for (let i = 0; i < gray.data.length; i++) {
            const v = gray.data[i] ?? 1;
            const o = i * 4;
            rgba[o] = 236 * v + 23 * (1 - v);
            rgba[o + 1] = 230 * v + 20 * (1 - v);
            rgba[o + 2] = 216 * v + 31 * (1 - v);
            rgba[o + 3] = 255;
          }
          const image = new ImageData(rgba, gray.width, gray.height);
          setThumbs((prev) => new Map(prev).set(preset.id, image));
        } catch {
          return;
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [photo]);

  const loadFile = useCallback(async (file: Blob, name: string) => {
    setLoadError(null);
    try {
      const next = await openPhoto(file, name);
      setInk(null);
      setView("compare");
      setPhoto((old) => {
        old?.bitmap.close();
        return next;
      });
      setRevealKey((k) => k + 1);
    } catch {
      setLoadError("Não consegui abrir esse arquivo como imagem. Tente PNG, JPG ou WebP.");
    }
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = imageFromTransfer(e.clipboardData);
      if (file) {
        e.preventDefault();
        void loadFile(file, file.name || "colada.png");
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadFile]);

  const loadSample = async () => {
    const file = await canvasToFile(makeSampleImage(1000), "exemplo.png");
    await loadFile(file, "Exemplo");
  };

  const setParams = (next: StyleParams, fromPreset: boolean) => {
    setSettings((s) => ({ ...s, params: next }));
    if (fromPreset) setRevealKey((k) => k + 1);
  };
  const setHeight = (cm: number) =>
    setSettings((s) => ({ ...s, heightCm: clamp(Number(cm.toFixed(1)), 1, 120) }));

  const tile = plan.tiles.find((t) => t.label === sheet) ?? plan.tiles[0];

  const estimateSeconds = useMemo(() => {
    if (!tile) return 0;
    const rows = mmToPx(tile.h + 2 * PHOMEMO_M08F.marginMm + DEFAULT_M08F_JOB.tailFeedMm, 203);
    return ((rasterWidthPx() / 8) * rows) / SEND.bytesPerSecond;
  }, [tile]);

  /** Gera o stencil na resolução exata da impressora e monta a folha. */
  const buildSheet = async () => {
    if (!photo || !tile) throw new Error("Escolha uma foto.");
    const px = artPixels(art);
    const key = `${photo.id}|${JSON.stringify(params)}|${px.width}x${px.height}`;
    if (fullInk.current?.key !== key) {
      const src = rasterize(photo, Math.max(px.width, px.height));
      const worker = printWorker.current;
      if (!worker) throw new Error("Worker indisponível.");
      const r = await worker.run(src, params, photo.referenceSide);
      fullInk.current = { key, gray: r.ink };
    }
    return sheetFor(fullInk.current.gray, tile, mirror, tile.label);
  };

  const print = async () => {
    if (!tile) return;
    setPreparing(true);
    try {
      const { raster, packed } = await buildSheet();
      const bytes = jobBytes(packed, density);
      const eta = bytes.length / SEND.bytesPerSecond;
      progress.current = 0;
      abort.current = new AbortController();
      setHud({
        label: tile.label,
        position: `${plan.tiles.indexOf(tile) + 1} de ${plan.tiles.length}`,
        image: sheetToImageData(raster.image),
        eta,
      });
      setPreparing(false);
      await printer.send(
        bytes,
        (sent, total) => {
          progress.current = sent / total;
        },
        abort.current.signal,
      );
      progress.current = 1;
      setDone((prev) => new Set(prev).add(tile.label));
      const next = plan.tiles.find((t) => t.label !== tile.label && !done.has(t.label));
      if (next) setSheet(next.label);
    } catch {
      // O motivo já foi guardado no estado da impressora e aparece no painel.
    } finally {
      setHud(null);
      setPreparing(false);
    }
  };

  const download = async () => {
    if (!tile) return;
    const { raster } = await buildSheet();
    const blob = await sheetToPngBlob(raster.image);
    if (!blob) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `stencil-${tile.label}-${Math.round(heightCm)}cm${mirror ? "-espelhado" : ""}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  if (!photo) {
    return (
      <Dropzone
        onFile={(f) => void loadFile(f, f.name)}
        onSample={() => void loadSample()}
        error={loadError}
      />
    );
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: soltar outra foto em qualquer lugar é um atalho; "Trocar foto" é o caminho acessível.
    <div
      className="studio"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = imageFromTransfer(e.dataTransfer);
        if (f) void loadFile(f, f.name);
      }}
    >
      <Stage
        original={source}
        ink={ink?.gray ?? null}
        art={art}
        aspect={aspect}
        view={view}
        onView={setView}
        thermal={thermal}
        onThermal={(v) => setSettings((s) => ({ ...s, thermal: v }))}
        mirror={mirror}
        plan={plan}
        revealKey={revealKey}
        busy={busy}
        ms={ink?.ms ?? null}
        activeSheet={view === "sheets" ? sheet : null}
        donesheets={done}
      />

      <aside className="rail" aria-label="Ajustes">
        <div className="rail-file">
          <span className="mono" title={photo.name}>
            {photo.name.length > 28 ? `${photo.name.slice(0, 27)}…` : photo.name}
          </span>
          <button
            type="button"
            className="link"
            onClick={() => {
              setPhoto(null);
              setInk(null);
            }}
          >
            Trocar foto
          </button>
        </div>
        <StylePanel params={params} onParams={setParams} thumbs={thumbs} thumbAspect={aspect} />
        <SizePanel
          heightCm={heightCm}
          aspect={aspect}
          onHeight={setHeight}
          plan={plan}
          fitCm={fitCm}
        />
        <PrintPanel
          mirror={mirror}
          onMirror={(v) => setSettings((s) => ({ ...s, mirror: v }))}
          density={density}
          onDensity={(v) => setSettings((s) => ({ ...s, density: v }))}
          plan={plan}
          activeSheet={tile?.label ?? "A1"}
          onSheet={(l) => {
            setSheet(l);
            setView("sheets");
          }}
          done={done}
          status={preparing ? "printing" : printer.status}
          printerName={printer.name}
          error={printer.error}
          disabled={!ink || busy || preparing}
          estimateSeconds={estimateSeconds}
          onConnect={() => void printer.connect()}
          onPrint={() => void print()}
          onDownload={() => void download()}
        />
      </aside>

      {hud ? (
        <PrintHud
          label={hud.label}
          position={hud.position}
          image={hud.image}
          progress={progress}
          etaSeconds={hud.eta}
          onCancel={() => abort.current?.abort()}
        />
      ) : null}
    </div>
  );
}
