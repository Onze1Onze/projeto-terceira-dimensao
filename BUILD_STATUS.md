# Relatório de validação — LENTE 3D

Data: 2026-12-03 (America/Fortaleza)

## Verificações concluídas neste ambiente

- Commit `a3d2d0e`: interface de manipulação direta do objeto com TransformControls, modos mover/rotacionar/escalar, eixos X/Y/Z, espaço local/mundo e persistência opcional da transformação 3D.

- Implementado modo de manipulação direta do modelo 3D com gizmos de mover, rotacionar e escalar nos eixos X/Y/Z; órbita da câmera permanece independente.

- TypeScript: 10 arquivos `.ts` passaram pela análise sintática/transpilação com o compilador TypeScript global, sem diagnóstico de parsing. Isto não equivale a typecheck semântico.
- JSON: `package.json`, `tsconfig.json` e `public/manifest.json` foram analisados pelo parser JSON, todos válidos.
- Empacotamento: `LENTE-3D-Owlbear-Extension.zip` foi testado com `unzip -t`, sem erros de integridade.

## Verificações não concluídas

- `npm run typecheck`, `npm test` e `npm run build` não foram executados com sucesso. A instalação das dependências não pôde ser concluída porque este ambiente não conseguiu resolver `registry.npmjs.org` por DNS.
- `package-lock.json` não foi gerado; as dependências diretas estão fixadas por versão exata em `package.json`, mas a árvore transitiva ainda não está travada por lockfile.
- A extensão ainda não foi instalada numa sala Owlbear Rodeo real. O menu contextual, o modal, permissões e multiplayer requerem validação dentro do host.

## Próxima validação automatizada

O workflow `.github/workflows/deploy.yml` executa instalação npm, typecheck, testes e build num runner GitHub Actions com rede, e em seguida publica `dist/` no GitHub Pages. A publicação exige habilitar GitHub Actions como fonte em `Settings → Pages`.
