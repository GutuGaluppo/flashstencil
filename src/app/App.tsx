import { useEffect, useState } from "react";
import { SpikeBluetooth } from "../features/spike-bluetooth/SpikeBluetooth";
import { SpikeStyles } from "../features/spike-styles/SpikeStyles";

type Page = "estilos" | "bluetooth";

const PAGES: { id: Page; label: string }[] = [
  { id: "estilos", label: "Spike de estilos" },
  { id: "bluetooth", label: "Spike Bluetooth" },
];

function pageFromHash(): Page {
  return window.location.hash === "#bluetooth" ? "bluetooth" : "estilos";
}

function Logo() {
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label="FlashStencil">
      <rect x="2" y="2" width="60" height="60" rx="16" style={{ fill: "var(--accent)" }} />
      <path
        d="M36 9 18 35h12l-3 20 19-28H34z"
        style={{ fill: "none", stroke: "var(--accent-ink)" }}
        strokeWidth="3.2"
        strokeLinejoin="round"
        strokeDasharray="6 4.5"
      />
    </svg>
  );
}

export function App() {
  const [page, setPage] = useState<Page>(pageFromHash);

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = (next: Page) => {
    window.location.hash = next;
    setPage(next);
  };

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <Logo />
          <div>
            <h1>FlashStencil</h1>
            <span className="muted mono">Fase 0 · spikes</span>
          </div>
        </div>
        <nav className="tabs" aria-label="Páginas de spike">
          {PAGES.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-current={page === p.id ? "page" : undefined}
              onClick={() => go(p.id)}
            >
              {p.label}
            </button>
          ))}
        </nav>
      </header>
      <main>{page === "estilos" ? <SpikeStyles /> : <SpikeBluetooth />}</main>
    </div>
  );
}
