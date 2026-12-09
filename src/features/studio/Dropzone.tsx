import { useRef, useState } from "react";
import { imageFromTransfer } from "./source";

interface Props {
  onFile: (file: File) => void;
  onSample: () => void;
  error: string | null;
}

/** Tela inicial. A própria página é o alvo do arrastar, e ⌘V cola do clipboard. */
export function Dropzone({ onFile, onSample, error }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: soltar a foto na página é um atalho; o botão "Escolher foto" é o caminho acessível.
    <section
      className="hero"
      data-over={over}
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current++;
        setOver(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        depth.current = 0;
        setOver(false);
        const file = imageFromTransfer(e.dataTransfer);
        if (file) onFile(file);
      }}
    >
      <div className="hero-copy">
        <p className="eyebrow mono">Stencil térmico · tamanho real</p>
        <h2 className="hero-title">
          Da foto ao <em>stencil</em>,<br />
          em tamanho de pele.
        </h2>
        <p className="hero-sub">
          Solte a referência, ajuste o traço e imprima direto na M08F. Sem driver, sem enviar nada
          para fora do seu computador.
        </p>
      </div>

      <div className="drop">
        <span className="mark tl" />
        <span className="mark tr" />
        <span className="mark bl" />
        <span className="mark br" />
        <div className="drop-inner">
          <p className="drop-title">{over ? "Pode soltar" : "Solte a foto aqui"}</p>
          <p className="drop-hint">PNG, JPG ou WebP · ou cole com ⌘V</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button type="button" className="primary" onClick={() => input.current?.click()}>
              Escolher foto
            </button>
            <button type="button" onClick={onSample}>
              Ver com um exemplo
            </button>
          </div>
          {error ? (
            <p className="drop-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <input
          ref={input}
          className="sr-only"
          type="file"
          accept="image/*"
          aria-label="Escolher foto"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) onFile(file);
          }}
        />
      </div>

      <ol className="steps mono">
        <li>
          <b>01</b> Traço
        </li>
        <li>
          <b>02</b> Escala em cm
        </li>
        <li>
          <b>03</b> Folhas A4 com marcas
        </li>
        <li>
          <b>04</b> Impressão
        </li>
      </ol>
    </section>
  );
}
