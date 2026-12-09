import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type CharInfo,
  discover,
  isBluetoothAvailable,
  pickDefaultWritable,
  requestPrinter,
  writeChunks,
} from "../../core/printing/bluetooth";

export type PrinterStatus = "unsupported" | "off" | "connecting" | "ready" | "printing";

/** Valores com os quais a M08F imprimiu inteira em 16 nov 2026 (ver docs/F0-spikes.md). */
export const SEND = { chunkSize: 128, delayMs: 20, bytesPerSecond: 5600 } as const;

interface PrinterApi {
  status: PrinterStatus;
  name: string | null;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  send: (
    bytes: Uint8Array<ArrayBuffer>,
    onProgress: (sent: number, total: number) => void,
    signal: AbortSignal,
  ) => Promise<void>;
}

const Ctx = createContext<PrinterApi | null>(null);

function messageOf(e: unknown): string {
  if (e instanceof DOMException) {
    if (e.name === "NotFoundError") return "Nenhuma impressora escolhida.";
    if (e.name === "AbortError") return "Impressão cancelada.";
    return e.message;
  }
  return e instanceof Error ? e.message : String(e);
}

export function PrinterProvider({ children }: { children: ReactNode }) {
  const supported = isBluetoothAvailable();
  const [status, setStatus] = useState<PrinterStatus>(supported ? "off" : "unsupported");
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const device = useRef<BluetoothDevice | null>(null);
  const writer = useRef<CharInfo | null>(null);

  useEffect(
    () => () => {
      device.current?.gatt?.disconnect();
    },
    [],
  );

  const connect = useCallback(async () => {
    setError(null);
    setStatus("connecting");
    try {
      const dev = await requestPrinter([]);
      dev.addEventListener("gattserverdisconnected", () => {
        writer.current = null;
        device.current = null;
        setName(null);
        setStatus("off");
      });
      const found = await discover(dev);
      const i = pickDefaultWritable(found.characteristics);
      const chosen = found.characteristics[i];
      if (!chosen) throw new Error("Esta impressora não aceita escrita. Tente outra.");
      device.current = dev;
      writer.current = chosen;
      setName(dev.name ?? "Impressora");
      setStatus("ready");
    } catch (e) {
      setStatus("off");
      // Fechar o seletor do Chrome sem escolher nada não é erro de verdade.
      if (!(e instanceof DOMException && e.name === "NotFoundError")) setError(messageOf(e));
    }
  }, []);

  const disconnect = useCallback(() => {
    device.current?.gatt?.disconnect();
  }, []);

  const send = useCallback<PrinterApi["send"]>(async (bytes, onProgress, signal) => {
    const target = writer.current;
    if (!target) throw new Error("Conecte a impressora antes de imprimir.");
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    for (let i = 0; i < bytes.length; i += SEND.chunkSize)
      chunks.push(bytes.slice(i, i + SEND.chunkSize));
    setStatus("printing");
    setError(null);
    try {
      await writeChunks(
        target.characteristic,
        chunks,
        { chunkSize: SEND.chunkSize, delayMs: SEND.delayMs, withResponse: false },
        onProgress,
        signal,
      );
    } catch (e) {
      // Cancelar é escolha do usuário, não falha.
      if (!(e instanceof DOMException && e.name === "AbortError")) setError(messageOf(e));
      throw e;
    } finally {
      setStatus(device.current?.gatt?.connected ? "ready" : "off");
    }
  }, []);

  const value = useMemo(
    () => ({ status, name, error, connect, disconnect, send }),
    [status, name, error, connect, disconnect, send],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrinter(): PrinterApi {
  const api = useContext(Ctx);
  if (!api) throw new Error("usePrinter fora do PrinterProvider.");
  return api;
}
