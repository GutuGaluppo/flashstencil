# FlashStencil

Transforma uma foto em stencil de tatuagem e imprime em tamanho real numa impressora térmica
Phomemo M08F, direto do Chrome, sem driver.

É um app pessoal e local-first: as fotos não saem do computador. O plano completo também prevê
organizar clientes e sessões.

![Spike de estilos: fotos de tatuagens e o traço gerado ao lado](docs/screenshots/estilos.png)

## Status

O projeto está na **Fase 0**, com duas páginas de spike para validar as partes mais arriscadas
antes de construir o app.

| Spike     | Pergunta                                          | Resultado                                                                                  |
| --------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Bluetooth | A M08F imprime direto pelo Chrome?                | **Aprovado (6 de 6).** A folha de teste saiu inteira, e o quadrado de 100 mm mediu 100 mm. |
| Estilos   | O motor de linhas chega perto de um stencil real? | Em teste. Outline (XDoG) e Engraving prontos. Meta: 8 de 12 fotos aprovadas.               |

Detalhes, protocolo descoberto e próximos testes em [`docs/F0-spikes.md`](docs/F0-spikes.md).

## Destaques

- **Impressão por Web Bluetooth.** O protocolo da M08F não é documentado. Ele foi mapeado com o
  nRF Connect e com o dialeto de outros modelos Phomemo. O app gera um raster de 1 bit a 203 dpi
  e envia em blocos pela característica `FF02`.
- **Escala real.** As medidas são em milímetros, com fator de calibração por impressora. Desenhos
  maiores que uma folha A4 são divididos em várias folhas, com sobreposição para alinhar.
- **Processamento no navegador.** Os filtros rodam num Web Worker, em TypeScript puro, sem
  servidor e sem dependências de visão computacional. Cada foto leva menos de 100 ms.
- **Testado.** Filtros, raster, encoder da M08F, Bluetooth, unidades e planejador de folhas têm
  testes com Vitest.

![Spike Bluetooth: descoberta GATT, envio de bytes e checklist do gate](docs/screenshots/bluetooth.png)

## Stack

React 19, TypeScript, Vite, Web Bluetooth, Web Workers, Vitest e Biome. O deploy é estático, no
Vercel.

## Rodar

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm validate   # tipos, lint, testes e build
```

Use o **Chrome**: Web Bluetooth só existe nele. A página de estilos funciona em qualquer navegador.

## Estrutura

```
src/
  app/                 shell e navegação
  core/imaging/        filtros puros, pipeline, worker e cliente
  core/printing/       raster 1 bit, Web Bluetooth, encoder e perfil da M08F
  core/units.ts        mm, cm, polegadas e pontos
  features/
    spike-styles/      página do spike de estilos (#estilos)
    spike-bluetooth/   página do spike Bluetooth (#bluetooth)
    print/             planejador de folhas
public/_headers        cabeçalhos para o Cloudflare Pages
vercel.json            build e cabeçalhos do Vercel
```

## Deploy

O Vercel roda `pnpm build` e publica `dist/`. O `vercel.json` aplica isolamento de origem e CSP.
No Cloudflare Pages, o `public/_headers` faz o mesmo.
