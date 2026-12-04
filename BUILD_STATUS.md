# Relatório de validação — LENTE 3D

Data: 2026-12-04 (America/Fortaleza)

## Diagnóstico e correção do HTML exibido como texto

A causa foi confirmada pelo comportamento documentado do jsDelivr: arquivos `.html` são entregues com `Content-Type: text/plain`. O Vite gerava um HTML válido e os bundles existiam; porém, como o CDN dizia ao Chromium que o corpo era texto simples, o iframe do Owlbear exibia as tags literalmente.

A versão 1.1.4 migrou todos os recursos da extensão para rawcdn.githack.com, com release imutável via tag Git:
`https://rawcdn.githack.com/Onze1Onze/projeto-terceira-dimensao/v1.1.4/manifest.json`

O rawcdn serve HTML com `text/html`, módulos JavaScript com MIME JavaScript, CSS com `text/css`, SVG com `image/svg+xml`, JSON com `application/json`, além de `Access-Control-Allow-Origin: *`.

## CI final validado

Execução: [GitHub Actions run 47256160320](https://github.com/Onze1Onze/projeto-terceira-dimensao/actions/runs/47256160320) — conclusão `success`.

- `npm install --no-audit --no-fund`: sucesso.
- `npm audit --audit-level=high`: sucesso; zero vulnerabilidades reportadas.
- `npm run typecheck`: sucesso.
- `npm test`: 15 testes em 3 arquivos, todos aprovados.
- `npm run build`: sucesso, manifesto gerado para a tag `v1.1.4`.
- Validação dos 4 campos de recurso do manifesto e existência dos arquivos no build: sucesso.
- Upload do artefato: sucesso.
- Publicação da branch `lente3d-v1.1.4`: sucesso.
- Tag imutável `v1.1.4`: existente e conferida; sua árvore de arquivos é idêntica à da branch de release.
- Testes HTTP de produção: sucesso.

### Content-Types recebidos no CDN de produção

O workflow executou requisições HTTP reais com `curl` e validou:

| Recurso | Content-Type recebido | Resultado |
|---|---|---|
| `manifest.json` | `application/json; charset=utf-8` | Passou |
| `index.html` | `text/html; charset=utf-8` | Passou |
| `background.html` | `text/html; charset=utf-8` | Passou |
| `viewer.html` | `text/html; charset=utf-8` | Passou |
| `lente3d.svg` | `image/svg+xml` | Passou |

O workflow usa `curl --fail`; portanto, respostas HTTP 4xx/5xx também fazem o gate falhar. A falha anterior do jsDelivr seria detectada automaticamente por essa checagem.

## Limites restantes

- Não foi feita instalação manual dentro de uma sala Owlbear real neste ambiente. O problema de MIME do host foi testado diretamente por HTTP, mas a inspeção visual e o ciclo completo do SDK ainda requerem teste numa sala.
- rawcdn.githack é um CDN comunitário gratuito sem garantias de disponibilidade/SLA.
- O projeto não tem backend; notas privadas e previews locais permanecem no navegador do mestre.
- GLTF com arquivos externos depende de CORS; o preview local aceita GLB autocontido.
- Decoders Draco/Meshopt/KTX2, modos UV/térmico/normais e anexos multimídia permanecem fora do escopo.
- As dependências diretas estão fixadas no `package.json`, mas ainda não há `package-lock.json` para travar todas as transitivas.
