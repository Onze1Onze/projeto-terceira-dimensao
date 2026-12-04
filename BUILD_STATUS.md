# Relatório de validação — LENTE 3D

Data: 2026-12-04 (America/Fortaleza)

## Diagnóstico do erro persistente

A string literal `Invalid URL. The URL structure is /project/version/file.js` não está no código-fonte nem nas dependências declaradas da extensão. O formato `/project/version/file.js` é documentado pelo CDN OpenFPCDN/FingerprintJS; não corresponde ao formato do manifesto do Owlbear nem à rota jsDelivr desta extensão.

Owlbear instala extensões apontando para um arquivo HTTPS `manifest.json`. O manifesto descreve os recursos `icon`, `background_url` e `action.popover`. O link de manifesto não é um modelo 3D e não deve ser inserido no campo de associação de GLB/GLTF.

## Correções implementadas na versão 1.1.3

- Build reescreve `icon`, `background_url`, `action.icon` e `action.popover` para URLs HTTPS absolutas com a mesma base de release.
- Build valida que os quatro recursos pertencem à pasta da release e que os arquivos existem em `dist/`.
- Branch de release e base de URLs são derivadas dinamicamente da versão declarada no `package.json`.
- Campo GLB/GLTF rejeita manifestos JSON, documentos HTML, scripts, folhas de estilo, SVGs e imagens; mensagem de erro orienta quando recebe um manifesto JSON.
- Painel admin mantém edições não salvas durante atualizações de cena e atualiza sua base de metadata persistido para reduzir sobrescritas concorrentes.
- Erros ao salvar anotações privadas são reportados na interface.
- Ícone SVG original 128 × 128 da LENTE 3D e SVG contextual atualizados.

## CI validado no GitHub Actions

Execução confirmada: run `47254645466` — conclusão `success`.
- `npm install --no-audit --no-fund`: sucesso.
- `npm audit --audit-level=high`: sucesso; zero vulnerabilidades reportadas.
- `npm run typecheck`: sucesso.
- `npm test`: 15 testes passaram em 3 arquivos (5 manifesto, 5 schema, 5 geometria).
- `npm run build`: sucesso, incluindo a normalização do manifesto para LENTE 3D 1.1.3.
- Verificação dos URLs absolutos e arquivos de entrada em `dist/`: sucesso.
- Upload do artefato: sucesso.
- Publicação das branches `gh-pages` e `lente3d-v1.1.3`: sucesso.

## Verificação do conteúdo publicado

- Branch `lente3d-v1.1.3` contém `manifest.json`, `index.html`, `background.html`, `viewer.html), `lente3d.svg`, `inspect.svg` e 12 bundles em `assets/`.
- Todos os quatro URLs do manifesto apontam para a base exata `https://cdn.jsdelivr.net/gh/Onze1Onze/projeto-terceira-dimensao@lente3d-v1.1.3/`.
- O manifesto distribuído informa nome LENTE 3D, versão 1.1.3, e URLs absolutos.
- ZIP de build baixado do artefato do CI e validado com `unzip -t`: sem erros de integridade.

## Limites que ainda não podem ser certificados aqui

- A requisição HTTP ao domínio jsDelivr não pôde ser executada a partir deste ambiente por restrição de DNS. A árvore da branch publicada e o conteúdo de cada arquivo foram confirmados via API do GitHub; isso não equivale a um teste HTTP externo 200.
- A instalação, ícone, popover, background, menu contextual, modal, modelo GLB remoto, permissões e sincronização ainda precisam de um teste funcional dentro de uma sala Owlbear Rodeo real. Não vou declarar essa validação como executada.
- O projeto não tem backend; notas privadas e previews locais permanecem no navegador do mestre.
- GLTF com arquivos externos depende de HTTPS, caminhos relativos e CORS; o preview local aceita GLB autocontido.
- Decoders Draco/Meshopt/KTX2, modos UV/térmico/normais e anexos multimídia permanecem fora do escopo da release.
- As dependências diretas são fixadas no `package.json`, mas ainda não há `package-lock.json` para travar integralmente as dependências transitivas.
