import { useEffect, useMemo, useRef, useState } from "react";
import {
  type CharInfo,
  dataViewBytes,
  discover,
  isBluetoothAvailable,
  pickDefaultWritable,
  requestPrinter,
  writeChunks,
} from "../../core/printing/bluetooth";
import { DEFAULT_M08F_JOB, encodeM08fJob, type M08fDialect } from "../../core/printing/phomemoM08f";
import { PHOMEMO_M08F } from "../../core/printing/profiles";
import {
  bytesToHex,
  chunkBytes,
  escPosRasterBands,
  hexToBytes,
  packBits,
  testPattern,
} from "../../core/printing/raster";
import { mmToPx } from "../../core/units";

interface Line {
  id: number;
  kind: "info" | "ok" | "err" | "tx";
  text: string;
}

const CHECKLIST = [
  "Apareceu no seletor do Chrome como dispositivo BLE",
  "Conectou ao GATT e listou serviços",
  "Há uma característica com escrita (write ou writeWithoutResponse)",
  "Os bytes enviados chegaram à impressora (algo saiu ou ela reagiu)",
  "A folha de teste saiu inteira, sem cortes nem lixo",
  "O quadrado de 100 mm mede 100 mm na régua",
] as const;

/** Sequências documentadas no phomemo-tools para outros modelos. Nada disso está confirmado no M08F. */
const PRESETS = [
  {
    id: "m110",
    label: "Estilo M110",
    prefix: "1b 4e 0d 05 1b 4e 04 0f",
    suffix: "1f f0 05 00 1f f0 03 00",
    note: "Velocidade 5, densidade 15 no início. Rodapé 1f f0 05 00 1f f0 03 00.",
  },
  {
    id: "m02",
    label: "Estilo M02",
    prefix: "1b 40 1b 61 01 1f 11 02 04",
    suffix: "1b 64 02 1b 64 02 1f 11 08 1f 11 0e 1f 11 07 1f 11 09",
    note: "Reset, centralizar e 1f 11 02 04 no início. Avanço de papel e 1f 11 xx no fim.",
  },
] as const;

function errorText(e: unknown): string {
  if (e instanceof DOMException) return `${e.name}: ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}

export function SpikeBluetooth() {
  const supported = isBluetoothAvailable();
  const [extra, setExtra] = useState("");
  const [device, setDevice] = useState<BluetoothDevice | null>(null);
  const [chars, setChars] = useState<CharInfo[]>([]);
  const [selected, setSelected] = useState(-1);
  const [lines, setLines] = useState<Line[]>([]);
  const [hex, setHex] = useState("1b 40");
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [useEncoder, setUseEncoder] = useState(true);
  const [dialect, setDialect] = useState<M08fDialect>(DEFAULT_M08F_JOB.dialect);
  const [speed, setSpeed] = useState(DEFAULT_M08F_JOB.speed);
  const [density, setDensity] = useState(DEFAULT_M08F_JOB.density);
  const [chunkSize, setChunkSize] = useState(128);
  const [delayMs, setDelayMs] = useState(20);
  const [bandRows, setBandRows] = useState(64);
  const [tailFeedMm, setTailFeedMm] = useState(DEFAULT_M08F_JOB.tailFeedMm);
  const [heightMm, setHeightMm] = useState(150);
  const [withResponse, setWithResponse] = useState(false);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [checks, setChecks] = useState<boolean[]>(() => CHECKLIST.map(() => false));
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const nextLine = useRef(1);

  const log = (kind: Line["kind"], text: string) =>
    setLines((prev) => [...prev, { id: nextLine.current++, kind, text }].slice(-400));

  // biome-ignore lint/correctness/useExhaustiveDependencies: rola o log a cada nova linha.
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);

  useEffect(() => {
    return () => device?.gatt?.disconnect();
  }, [device]);

  const current = selected >= 0 ? chars[selected] : undefined;
  const writable = current?.properties.some((p) => p.startsWith("write")) ?? false;

  const connect = async () => {
    setBusy(true);
    try {
      log("info", "Abrindo o seletor de dispositivos do Chrome…");
      const dev = await requestPrinter(extra.split(/[\s,;]+/));
      log("ok", `Selecionado: ${dev.name ?? "(sem nome)"} · id ${dev.id.slice(0, 8)}…`);
      dev.addEventListener("gattserverdisconnected", () => log("err", "Dispositivo desconectou."));
      setDevice(dev);
      const found = await discover(dev);
      setChars(found.characteristics);
      log("ok", `Conectado. ${found.characteristics.length} característica(s) encontrada(s).`);
      setSelected(pickDefaultWritable(found.characteristics));
      // As notificações do serviço FF00 trazem as respostas da impressora ao que enviarmos.
      for (const c of found.characteristics) {
        if (c.properties.includes("notify") && /^0000ff0[13]-/i.test(c.uuid)) await subscribe(c);
      }
      if (found.characteristics.length === 0) {
        log(
          "err",
          "Nenhum serviço visível. O Chrome só expõe os serviços declarados: tente adicionar UUIDs do nRF Connect no campo ao lado.",
        );
      }
    } catch (e) {
      log("err", errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const disconnect = () => {
    device?.gatt?.disconnect();
    setChars([]);
    setSelected(-1);
    setDevice(null);
    log("info", "Desconectado.");
  };

  const readChar = async (c: CharInfo) => {
    try {
      const v = await c.characteristic.readValue();
      log("ok", `Leitura de ${c.uuid}: ${bytesToHex(dataViewBytes(v))}`);
    } catch (e) {
      log("err", errorText(e));
    }
  };

  const subscribe = async (c: CharInfo) => {
    try {
      await c.characteristic.startNotifications();
      c.characteristic.addEventListener("characteristicvaluechanged", (ev) => {
        const target = ev.target as BluetoothRemoteGATTCharacteristic;
        const v = target.value;
        if (v) log("ok", `Notificação ${c.uuid}: ${bytesToHex(dataViewBytes(v))}`);
      });
      log("ok", `Ouvindo notificações de ${c.uuid}.`);
    } catch (e) {
      log("err", errorText(e));
    }
  };

  const send = async (bytes: Uint8Array<ArrayBuffer>, label: string) => {
    if (!current) {
      log("err", "Escolha uma característica com escrita.");
      return;
    }
    const chunks = chunkBytes(bytes, chunkSize);
    abort.current = new AbortController();
    setBusy(true);
    setProgress([0, chunks.length]);
    log(
      "tx",
      `${label}: ${bytes.length} bytes em ${chunks.length} bloco(s) de até ${chunkSize}. Início: ${bytesToHex(bytes, 16)}`,
    );
    const t0 = performance.now();
    try {
      await writeChunks(
        current.characteristic,
        chunks,
        { chunkSize, delayMs, withResponse },
        (sent, total) => setProgress([sent, total]),
        abort.current.signal,
      );
      const s = (performance.now() - t0) / 1000;
      log(
        "ok",
        `Enviado em ${s.toFixed(1)} s (${(bytes.length / 1024 / Math.max(s, 0.001)).toFixed(1)} KB/s).`,
      );
    } catch (e) {
      log("err", errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const sendHex = async () => {
    try {
      await send(hexToBytes(hex), "Hex manual");
    } catch (e) {
      log("err", errorText(e));
    }
  };

  const sendTestSheet = async () => {
    try {
      const dpi = PHOMEMO_M08F.dpi;
      const widthPx = Math.floor(mmToPx(PHOMEMO_M08F.printableWidthMm, dpi) / 8) * 8;
      const heightPx = mmToPx(heightMm, dpi);
      const packed = packBits(testPattern({ widthPx, heightPx, dpi }));
      let all: Uint8Array<ArrayBuffer>;
      if (useEncoder) {
        all = encodeM08fJob(packed, { dialect, speed, density, bandRows, tailFeedMm });
      } else {
        const bands = escPosRasterBands(packed, bandRows);
        const head = hexToBytes(prefix);
        const tail = hexToBytes(suffix);
        const total = head.length + tail.length + bands.reduce((s, b) => s + b.length, 0);
        all = new Uint8Array(total);
        let off = 0;
        for (const part of [head, ...bands, tail]) {
          all.set(part, off);
          off += part.length;
        }
      }
      log(
        "info",
        `Folha de teste: ${widthPx}×${heightPx} pontos a ${dpi} dpi, ${packed.rowBytes} bytes por linha.`,
      );
      await send(
        all,
        useEncoder ? `Folha de teste (encoder ${dialect})` : "Folha de teste (manual)",
      );
    } catch (e) {
      log("err", errorText(e));
    }
  };

  const report = useMemo(() => {
    const rows = chars.map(
      (c) => `- serviço ${c.service} · característica ${c.uuid} · ${c.properties.join(", ")}`,
    );
    const items = CHECKLIST.map((t, i) => `- [${checks[i] ? "x" : " "}] ${t}`);
    return [
      "Relatório do spike Bluetooth (F0)",
      `Dispositivo: ${device?.name ?? "não conectado"}`,
      "",
      "Características:",
      ...(rows.length ? rows : ["- nenhuma"]),
      "",
      "Gate:",
      ...items,
    ].join("\n");
  }, [chars, checks, device]);

  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(report);
      log("ok", "Relatório copiado.");
    } catch {
      log("err", "Não consegui copiar. Selecione o texto do relatório abaixo e copie à mão.");
    }
  };

  const passed = checks.filter(Boolean).length;

  return (
    <div className="grid two">
      <div className="panel">
        <h2>Spike Bluetooth</h2>
        <p className="muted">
          Descobre como a Phomemo M08F recebe dados pelo Chrome. Ligue a impressora, clique em
          procurar e escolha-a na lista.
        </p>

        {supported ? (
          <span className="pill ok">Web Bluetooth disponível neste navegador</span>
        ) : (
          <span className="pill warn">Web Bluetooth indisponível. Abra no Chrome.</span>
        )}

        <div className="field">
          <label htmlFor="extra">UUIDs extras de serviço</label>
          <input
            id="extra"
            type="text"
            placeholder="ex: ff00, 0000fee7-0000-1000-8000-00805f9b34fb"
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
          />
          <span className="muted">
            O Chrome só expõe serviços declarados antes. Copie do nRF Connect o que faltar.
          </span>
        </div>

        <div className="row">
          <button
            type="button"
            className="primary"
            disabled={!supported || busy || !!device}
            onClick={() => void connect()}
          >
            Procurar impressora
          </button>
          <button type="button" disabled={!device} onClick={disconnect}>
            Desconectar
          </button>
        </div>

        <div className="field">
          <label htmlFor="hex">Enviar bytes (hex)</label>
          <input id="hex" type="text" value={hex} onChange={(e) => setHex(e.target.value)} />
          <div className="row">
            <button type="button" disabled={!writable || busy} onClick={() => void sendHex()}>
              Enviar
            </button>
            <button type="button" disabled={!busy} onClick={() => abort.current?.abort()}>
              Cancelar
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="chunk">Tamanho do bloco: {chunkSize} bytes</label>
          <input
            id="chunk"
            type="range"
            min={20}
            max={512}
            step={4}
            value={chunkSize}
            onChange={(e) => setChunkSize(Number(e.target.value))}
          />
          <span className="muted">Outros modelos da Phomemo usam 128. Para o M08F é hipótese.</span>
        </div>
        <div className="field">
          <label htmlFor="delay">Pausa entre blocos: {delayMs} ms</label>
          <input
            id="delay"
            type="range"
            min={0}
            max={100}
            step={5}
            value={delayMs}
            onChange={(e) => setDelayMs(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label
            className="row"
            htmlFor="resp"
            style={{ textTransform: "none", letterSpacing: 0, fontSize: 13, color: "var(--fg)" }}
          >
            <input
              id="resp"
              type="checkbox"
              checked={withResponse}
              onChange={(e) => setWithResponse(e.target.checked)}
            />
            Escrever com resposta (mais lento, mais seguro)
          </label>
        </div>

        <h3>Folha de teste de escala</h3>
        <p className="muted">
          Envia uma moldura, um quadrado de 100 mm e uma régua em raster de 1 bit a{" "}
          {PHOMEMO_M08F.dpi} dpi com o comando GS v 0. O M08F imprimiu com os dois dialetos abaixo
          em 16 nov 2026. Os campos manuais servem para testar variações.
        </p>
        <div className="field">
          <label
            className="row"
            htmlFor="enc"
            style={{ textTransform: "none", letterSpacing: 0, fontSize: 13, color: "var(--fg)" }}
          >
            <input
              id="enc"
              type="checkbox"
              checked={useEncoder}
              onChange={(e) => setUseEncoder(e.target.checked)}
            />
            Usar o encoder do app (sequência confirmada no M08F)
          </label>
        </div>
        {useEncoder ? (
          <>
            <div className="field">
              <label htmlFor="dialect">Dialeto</label>
              <select
                id="dialect"
                value={dialect}
                onChange={(e) => setDialect(e.target.value as M08fDialect)}
              >
                <option value="m110">M110: velocidade e densidade ajustáveis</option>
                <option value="m02">M02: sequência fixa, com avanço de papel</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="tailfeed">Avanço final: {tailFeedMm} mm</label>
              <input
                id="tailfeed"
                type="range"
                min={0}
                max={60}
                step={5}
                value={tailFeedMm}
                onChange={(e) => setTailFeedMm(Number(e.target.value))}
              />
              <span className="muted">
                Linhas em branco no fim para a folha sair inteira. Suba se ainda prender.
              </span>
            </div>
            {dialect === "m110" ? (
              <>
                <div className="field">
                  <label htmlFor="speed">Velocidade: {speed}</label>
                  <input
                    id="speed"
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="density">Densidade: {density}</label>
                  <input
                    id="density"
                    type="range"
                    min={1}
                    max={15}
                    step={1}
                    value={density}
                    onChange={(e) => setDensity(Number(e.target.value))}
                  />
                  <span className="muted">
                    Mais alto escurece o traço. Teste valores para achar o melhor no papel Liumate.
                  </span>
                </div>
              </>
            ) : null}
          </>
        ) : null}
        <div className="field">
          <span className="label">Campos manuais, só valem com o encoder desligado</span>
          <div className="row">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.note}
                onClick={() => {
                  setPrefix(p.prefix);
                  setSuffix(p.suffix);
                  log("info", `Preset ${p.label} aplicado. ${p.note}`);
                }}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPrefix("");
                setSuffix("");
              }}
            >
              Limpar
            </button>
          </div>
          <span className="muted">
            Vêm do phomemo-tools para M02 e M110. Para o M08F são só hipóteses a testar.
          </span>
        </div>
        <div className="field">
          <label htmlFor="prefix">Bytes antes do raster (hex)</label>
          <input
            id="prefix"
            type="text"
            value={prefix}
            onChange={(e) => setPrefix(e.target.value)}
            placeholder="ex: 1b 40"
          />
        </div>
        <div className="field">
          <label htmlFor="suffix">Bytes depois do raster (hex)</label>
          <input
            id="suffix"
            type="text"
            value={suffix}
            onChange={(e) => setSuffix(e.target.value)}
            placeholder="ex: 1b 64 02"
          />
        </div>
        <div className="field">
          <label htmlFor="rows">Linhas por faixa: {bandRows}</label>
          <input
            id="rows"
            type="range"
            min={16}
            max={512}
            step={16}
            value={bandRows}
            onChange={(e) => setBandRows(Number(e.target.value))}
          />
        </div>
        <div className="field">
          <label htmlFor="height">Altura da folha de teste: {heightMm} mm</label>
          <input
            id="height"
            type="range"
            min={130}
            max={297}
            step={1}
            value={heightMm}
            onChange={(e) => setHeightMm(Number(e.target.value))}
          />
        </div>
        <button type="button" disabled={!writable || busy} onClick={() => void sendTestSheet()}>
          Enviar folha de teste
        </button>
        {progress ? (
          <div className="field">
            <progress
              value={progress[0]}
              max={progress[1]}
              aria-label="Progresso do envio"
              style={{ width: "100%" }}
            />
            <output>
              {progress[0]} de {progress[1]} blocos
            </output>
          </div>
        ) : null}
      </div>

      <div className="panel">
        <h2>Descoberta</h2>
        {chars.length === 0 ? (
          <div className="empty">
            {device
              ? "Conectado, mas sem características visíveis."
              : "Nenhum dispositivo conectado."}
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Uso</th>
                  <th scope="col">Serviço</th>
                  <th scope="col">Característica</th>
                  <th scope="col">Propriedades</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {chars.map((c, i) => (
                  <tr key={`${c.service}-${c.uuid}`}>
                    <td>
                      <input
                        type="radio"
                        name="char"
                        aria-label={`Usar ${c.uuid}`}
                        checked={selected === i}
                        onChange={() => setSelected(i)}
                      />
                    </td>
                    <td className="mono">{c.service}</td>
                    <td className="mono">{c.uuid}</td>
                    <td>{c.properties.join(", ") || "nenhuma"}</td>
                    <td>
                      <div className="row">
                        {c.properties.includes("read") ? (
                          <button type="button" onClick={() => void readChar(c)}>
                            Ler
                          </button>
                        ) : null}
                        {c.properties.includes("notify") || c.properties.includes("indicate") ? (
                          <button type="button" onClick={() => void subscribe(c)}>
                            Ouvir
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <h3>Log</h3>
        <div className="log" ref={logRef} role="log" aria-live="polite">
          {lines.length === 0 ? <span className="muted">Sem eventos ainda.</span> : null}
          {lines.map((l) => (
            <div key={l.id} className={l.kind === "info" ? undefined : l.kind}>
              {l.text}
            </div>
          ))}
        </div>

        <h3>
          Gate da F0{" "}
          <span className={`pill ${passed === CHECKLIST.length ? "ok" : "warn"}`}>
            {passed} de {CHECKLIST.length}
          </span>
        </h3>
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 6 }}>
          <legend className="sr-only">Critérios do gate Bluetooth</legend>
          {CHECKLIST.map((text, i) => (
            <label key={text} className="row" htmlFor={`gate-${i}`} style={{ fontSize: 13 }}>
              <input
                id={`gate-${i}`}
                type="checkbox"
                checked={checks[i] ?? false}
                onChange={(e) =>
                  setChecks((prev) => prev.map((v, j) => (j === i ? e.target.checked : v)))
                }
              />
              {text}
            </label>
          ))}
        </fieldset>
        <div className="row">
          <button type="button" onClick={() => void copyReport()}>
            Copiar relatório
          </button>
        </div>
        <textarea readOnly rows={8} value={report} aria-label="Relatório do spike" />
      </div>
    </div>
  );
}
