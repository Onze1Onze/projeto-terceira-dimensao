# Changelog

## 1.1.5

- Visualizador do prop simplificado para ocupar toda a tela, com apenas o botão “Voltar”.
- Removidas barras, painéis, abas, dicas, indicadores e ferramentas do visualizador; a inspeção usa somente os controles naturais de câmera por mouse/toque.
- Removidos os marcadores visuais de evidências do viewport e o GridHelper do Three.js.
- Botão “Voltar” fecha o modal de inspeção do Owlbear e retorna à mesa.


## 1.1.4

- Corrigida a renderização do popover no Owlbear: arquivos HTML saem agora por um CDN que devolve o MIME correto `text/html`.
- Removido jsDelivr como host das páginas HTML, pois ele entrega arquivos .html como `text/plain` e os navegadores mostram o código-fonte em vez de renderizar a interface.
- Build passa a gerar todas as URLs do manifesto contra a tag Git imutável `v1.1.4` no rawcdn.githack.com.
- Workflow publica a branch de release, cria uma tag Git correspondente e testa os Content-Types HTTP reais do manifesto, das três páginas HTML e do SVG.
- O gate de publicação falha caso uma página HTML volte a ser entregue como texto simples.

## 1.1.3

- Corrigida a publicação do manifesto: icon, background_url, action.icon e action.popover são reescritos para URLs HTTPS absolutas dentro da release versionada.
- Adicionada etapa de build que valida o schema Owlbear e confirma que os recursos declarados existem no diretório dist.
- Adicionados testes de caminhos relativos, isolamento da release, bloqueio de path traversal e validação do manifesto.
- O painel administrativo não descarta mais edições não salvas quando a cena atualiza itens não relacionados.
- URLs JSON/manifest, HTML, scripts e imagens são rejeitadas no campo de modelos GLB/GLTF; o visualizador mostra orientação específica quando recebe um manifesto.
- Tratamento de erro no salvamento das anotações privadas.
- Novo ícone SVG original da LENTE 3D e ícone correspondente para o menu contextual.
- Workflow deriva o nome da branch de release e a base de URLs do package.json.
- Atualização de itens no Owlbear preserva o formulário em edição e atualiza a base de metadata.

## 1.1.2

- Bounds de câmera e de explosão agora ignoram grupos/marcadores de evidência, evitando que hotspots distantes desloquem o centro do modelo.
- Adicionados testes de regressão para bounding boxes com marcadores fora do modelo.

## 1.1.1

- Corrigido teste de validação de hotspots para fornecer todos os campos obrigatórios do schema.
- Corrigido reenquadramento da câmera após aplicar transformações 3D salvas; a câmera acompanha o novo centro do objeto.
- Corrigidos os vetores de orientação das vistas superior/inferior e o reset da câmera.
- Corrigido deslocamento de componentes em hierarquias GLTF aninhadas.
- Sincronizadas alterações de transformação, configuração e evidências em visualizadores já abertos.
- Atualizações de metadata agora partem do item corrente e aplicam alterações parciais para reduzir sobrescritas concorrentes.
- IndexedDB agora confirma gravações somente após o fim da transação.
- Arquivos locais foram versionados por revisão; troca e remoção do preview preservam o arquivo anterior até a gravação do novo metadata.
- Upload local restrito a GLB autocontido; GLTF remoto continua disponível por HTTPS.
- Corrigido descarte de modelos/texturas que terminam de carregar após o fechamento do visualizador.
- Corrigido descarte de recursos GPU e materiais duplicados.

## 1.1.0 — 2026-12-03

- Adicionado modo de transformação direta do objeto 3D via Three.js TransformControls.
- Gizmos para mover, rotacionar até 360° e escalar nos eixos X/Y/Z.
- Alternância entre espaço local e mundo e habilitação individual de eixos.
- Separação entre órbita da câmera e transformação do modelo.
- Persistência opcional da transformação 3D para todos os participantes, sem alterar o prop 2D.

## 1.0.0 — 2026-12-03

- Primeira implementação do LENTE 3D.
- Menu contextual nativo Inspecionar em 3D para um item da layer PROP.
- Modal de inspeção Three.js com GLB/GLTF e fallback 2.5D.
- Orbit/pan/zoom, presets de câmera, iluminação, wireframe e clipping.
- Exploded view, visibilidade de meshes e AnimationClips.
- Hotspots, medição, calibração, relatório Markdown e screenshot PNG.
- Separação entre metadata público e IndexedDB privado local.
- Painel administrativo para associação de modelo e políticas de acesso.
- Workflow inicial de GitHub Pages.
