# Relatório de validação — LENTE 3D

Data: 2026-12-04 (America/Fortaleza)

## Diagnóstico do erro persistente

A string literal `Invalid URL. The URL structure is /project/version/file.js` não está no código-fonte nem nas dependências declaradas da extensão. O formato `/project/version/file.js` é documentado pelo CDN OpenFPCDN/FingerprintJS e não corresponde ao formato de instalação do Owlbear ou à rota jsDelivr do manifesto.

Owlbear instala extensões apontando para um arquivo HTTPS `manifest.json`. O manifesto declara `icon`, `background_url` e `action.popover`. O link do manifesto não é um modelo 3D e não deve ser colado no campo de associação GLB/GLTF da extensão.

Também foi encontrado um defeito real de deploy: o workflow publicava a branch `lente3d-v1.1.3`, mas inicialmente gerava URLs com `@1.1.3`. A verificação interna repetia a mesma base errada, permitindo que o pipeline passasse mesmo com uma referência que não correspondia à branch. O workflow foi corrigido para usar a mesma string `lente3d-v<versão>` tanto na geração do manifesto quanto na publicação da branch.

## Correções da versão 1.1.3

- Build reescreve `icon`, `background_url`, `action.icon` e `action.popover` para URLs HTTPS absolutas da release versionada.
- Build valida que os recursos pertencem ao diretório da release e existem em `dist/`.
- A base CDN e a branch da release são derivadas da versão do `package.json`, usando o mesmo prefixo em ambas.
- Campo GLB/GLTF rejeita manifestos JSON, documentos HTML, scripts, folhas de estilo, SVGs e imagens; mostra mensagem específica para manifesto JSON.
- Painel admin preserva edições não salvas durante atualizações de cena e atualiza sua base de metadata persistido para reduzir sobrescritas concorrentes.
- Falhas ao salvar anotações privadas são reportadas pela interface.
- Ícone SVG original 128 × 128 da LENTE 3D e SVG contextual atualizados.

## CI final validado

Execução final confirmada: [GitHub Actions run 47254944398](https://github.com/Onze1Onze/projeto-terceira-dimensao/actions/runs/47254944398) — conclusão `success`.

- `npm install --no-audit --no-fund`: sucesso.
- `npm audit --audit-level=high`: sucesso; zero vulnerabilidades reportadas.
- `npm run typecheck`: sucesso.
- `npm test`: 15 testes passaram em 3 arquivos (5 manifesto, 5 schema, 5 geometria).
- `npm run build`: sucesso, incluindo normalização do manifesto.
- Verificação de URLs absolutos, prefixo da branch versionada e arquivos de entrada: sucesso.
- Upload do artefato: sucesso.
- Publicação das branches `gh-pages` e `lente3d-v1.1.3`: sucesso.

## Verificação do conteúdo publicado

- Branch `lente3d-v1.1.3` contém `manifest.json`, `index.html`, `background.html`, `viewer.html`, `lente3d.svg`, `inspect.svg` e 12 bundles em `assets/`.
- Todos os quatro URLs do manifesto usam a base exata `https://cdn.jsdelivr.net/gh/Onze1Onze/projeto-terceira-dimensao@lente3d-v1.1.3/`.
- Manifesto publicado: LENTE 3D, versão 1.1.3.
- ZIP de build baixado do artefato final do CI e validado com `unzip -t`: sem erros de integridade.

## Limites da validação

- A requisição HTTP direta ao domínio jsDelivr não pôde ser executada a partir deste ambiente por restrição de DNS. A branch, o manifesto e os arquivos foram verificados via API do GitHub; isso não equivale a um teste HTTP externo 200.
- A instalação e o funcionamento ainda precisam ser confirmados numa sala Owlbear Rodeo real: ícone, popover, background, menu contextual, modal, GLB remoto, permissões e sincronização. Não declaro essa validação manual como executada.
- O projeto não tem backend; notas privadas e previews locais permanecem no navegador do mestre.
- GLTF com arquivos externos depende de HTTPS, caminhos relativos e CORS; o preview local aceita GLB autocontido.
- Draco/Meshopt/KTX2, modos UV/térmico/normais e anexos multimídia permanecem fora do escopo desta release.
- As dependências diretas estão fixadas no `package.json`, mas ainda não há `package-lock.json` para travar todas as transitivas.
