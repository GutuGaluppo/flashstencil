import { useEffect, useState } from "react";
import { SpikeBluetooth } from "../features/spike-bluetooth/SpikeBluetooth";
import { SpikeStyles } from "../features/spike-styles/SpikeStyles";
import { Studio } from "../features/studio/Studio";
import { PrinterProvider, usePrinter } from "../features/studio/usePrinter";

type Page = "studio" | "estilos" | "bluetooth";

function pageFromHash(): Page {
  const h = window.location.hash;
  if (h === "#estilos") return "estilos";
  if (h === "#bluetooth") return "bluetooth";
  return "studio";
}

function Logo() {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="FlashStencil">
      <rect x="2" y="2" width="60" height="60" rx="17" style={{ fill: "var(--accent)" }} />
      <path
        d="M36 9 18 35h12l-3 20 19-28H34z"
        style={{ fill: "none", stroke: "var(--accent-ink)" }}
        strokeWidth="3.4"
        strokeLinejoin="round"
        strokeDasharray="6 4.5"
      />
    </svg>
  );
}

const STATUS_LABEL = {
  unsupported: "Sem Bluetooth",
  off: "Conectar impressora",
  connecting: "Procurando…",
  ready: "Conectada",
  printing: "Imprimindo",
} as const;

function PrinterChip() {
  const { status, name, connect, disconnect } = usePrinter();
  const clickable = status === "off" || status === "ready";
  return (
    <button
      type="button"
      className="chip-printer"
      data-status={status}
      disabled={!clickable}
      onClick={() => (status === "ready" ? disconnect() : void connect())}
      title={status === "ready" ? "Clique para desconectar" : undefined}
    >
      <span className="dot" aria-hidden="true" />
      <span>{status === "ready" && name ? name : STATUS_LABEL[status]}</span>
    </button>
  );
}

const LAB_TITLE: Record<Exclude<Page, "studio">, string> = {
  estilos: "Laboratório · estilos",
  bluetooth: "Laboratório · Bluetooth",
};

export function App() {
  const [page, setPage] = useState<Page>(pageFromHash);

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <PrinterProvider>
      <div className="shell">
        <header className="topbar">
          <a className="brand" href="#studio" aria-label="FlashStencil, início">
            <Logo />
            <div>
              <h1>FlashStencil</h1>
              <span className="muted mono">{page === "studio" ? "Studio" : LAB_TITLE[page]}</span>
            </div>
          </a>
          <div className="topbar-end">
            {page === "studio" ? null : (
              <a className="back" href="#studio">
                ← Voltar ao Studio
              </a>
            )}
            <PrinterChip />
          </div>
        </header>
        <main>
          {page === "studio" ? (
            <Studio />
          ) : page === "estilos" ? (
            <SpikeStyles />
          ) : (
            <SpikeBluetooth />
          )}
        </main>
        <footer className="footer">
          <span>Tudo roda no seu computador. Nenhuma foto é enviada.</span>
          <span>
            Laboratório: <a href="#estilos">estilos</a> · <a href="#bluetooth">Bluetooth</a>
          </span>
        </footer>
      </div>
    </PrinterProvider>
  );
}
