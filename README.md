# FlashStencil

Transforma uma foto em stencil de tatuagem e imprime em tamanho real numa impressora térmica
Phomemo M08F, direto do Chrome, sem driver.

É um app pessoal e local-first: as fotos não saem do computador. O plano completo também prevê
organizar clientes e sessões.

![Studio: foto e stencil lado a lado, com divisor arrastável e régua em cm](docs/screenshots/estudio.png)

## Como funciona

1. **Solte a foto** (arraste, escolha ou cole com ⌘V). Nada sai do computador.
2. **Escolha o traço** olhando miniaturas da _sua_ foto em cada estilo, e ajuste com poucos controles.
3. **Defina o tamanho em cm.** A régua mostra a escala e o app divide em folhas A4 quando precisa.
4. **Imprima.** O stencil sai espelhado para transferir, com cruzes de registro e o rótulo de cada folha.

![Visão de folhas: desenho dividido em A4 com sobreposição, espelhado como sai da impressora](docs/screenshots/folhas.png)

## Destaques

- **O que você vê é o que sai.** Os ajustes escalam com a resolução, então a pré-visualização e a
  impressão a 203 dpi geram o mesmo desenho.
- **Impressão por Web Bluetooth.** O protocolo da M08F não é documentado. Ele foi mapeado com o
  nRF Connect e com o dialeto de outros modelos Phomemo. O app gera um raster de 1 bit e envia em
  blocos pela característica `FF02`. A tela de impressão mostra a folha saindo no ritmo real dos
  bytes enviados.
- **Folhas A4 com alinhamento.** Sobreposição de 10 mm, cruzes de registro nos cantos e
  numeração que segue o desenho como ele fica na pele, mesmo espelhado.
- **Processamento no navegador.** Os filtros rodam em Web Workers, em TypeScript puro, sem
  servidor. Cada pré-visualização leva menos de 100 ms.
- **Testado.** Filtros, escala, folhas, raster, encoder da M08F e Bluetooth têm testes com Vitest.

![Impressão em andamento: a folha é revelada conforme os bytes chegam à impressora](docs/screenshots/impressao.png)

## Status

O Studio funciona de ponta a ponta. Ainda faltam, da Fase 0: aprovar 8 de 12 fotos no teste de
estilos e registrar as decisões em `docs/adr/`. O teste de Bluetooth já passou (6 de 6). Detalhes,
protocolo descoberto e próximos testes em [`docs/F0-spikes.md`](docs/F0-spikes.md).

As duas páginas de teste da Fase 0 continuam disponíveis como laboratório: `#estilos` (lote de
fotos com aprovação) e `#bluetooth` (descoberta GATT e folha de calibração).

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
  core/studio/         folhas A4, espelho e raster por folha
  core/units.ts        mm, cm, polegadas e pontos
  features/
    studio/            tela principal: foto, traço, tamanho e impressão
    spike-styles/      laboratório de estilos (#estilos)
    spike-bluetooth/   laboratório Bluetooth (#bluetooth)
    print/             planejador de folhas
public/_headers        cabeçalhos para o Cloudflare Pages
vercel.json            build e cabeçalhos do Vercel
```

## Deploy

O Vercel roda `pnpm build` e publica `dist/`. O `vercel.json` aplica isolamento de origem e CSP.
No Cloudflare Pages, o `public/_headers` faz o mesmo.
