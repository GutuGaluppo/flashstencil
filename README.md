# FlashStencil

App pessoal e local-first que transforma uma foto em stencil de tatuagem, imprime em tamanho
real e organiza clientes e sessões. Plano completo em `docs/`.

Este repositório está na **Fase 0**: duas páginas de spike para decidir o motor de estilos e a
impressão direta pela Phomemo M08F.

## Rodar

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm validate   # tipos, lint, testes e build
```

Use o **Chrome**: Web Bluetooth só existe nele.

## Spikes

| Página    | Hash         | O que valida                                                                                     |
| --------- | ------------ | ------------------------------------------------------------------------------------------------ |
| Estilos   | `#estilos`   | Outline (XDoG) e Engraving simples em até 12 fotos. Meta: aprovar 8 de 12 em menos de 20 s cada. |
| Bluetooth | `#bluetooth` | Descoberta GATT da M08F, envio de bytes e folha de teste de escala de 100 mm.                    |

Detalhes e critérios em [`docs/F0-spikes.md`](docs/F0-spikes.md).

## Estrutura

```
src/
  app/                 shell e navegação
  core/imaging/        filtros puros, pipeline, worker e cliente
  core/printing/       raster 1 bit, Web Bluetooth, perfil da M08F
  core/units.ts        mm, cm, polegadas e pontos
  features/
    spike-styles/      página do spike de estilos
    spike-bluetooth/   página do spike Bluetooth
    print/             planejador de folhas
public/_headers        cabeçalhos do Cloudflare Pages
```

## Deploy

Cloudflare Pages, só arquivos estáticos: `pnpm build` e publicar `dist/`. O arquivo
`public/_headers` aplica isolamento de origem e CSP.
