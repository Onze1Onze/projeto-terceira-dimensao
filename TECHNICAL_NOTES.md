# LENTE 3D — Notas técnicas

## Decisões arquiteturais

1. **SDK como fronteira de integração.** `background.ts` registra somente o Context Menu oficial. O callback valida a seleção e lê o item por ID via `OBR.scene.items.getItems`. O modal é aberto com `OBR.modal.open`; nenhum DOM interno do Owlbear é acessado.
2. **Três páginas independentes.** `background.html` mantém o menu, `index.html` contém o popover administrativo e `viewer.html` é carregado no modal. Cada iframe inicializa sua própria integração via `OBR.onReady`.
3. **Three.js direto.** A primeira implementação usa `WebGLRenderer`, `OrbitControls` e `GLTFLoader` sem React Three Fiber. A cena é isolada em `SceneController`, com loop de render, resize observer e limpeza explícita.
4. **Identidade por item ID.** A configuração reside no metadata namespaced do prop, evitando associação por nome visual. Alterações de posição/rotação 2D não alteram a geometria nem a câmera do visualizador.
5. **Privacidade por armazenamento separado.** Metadata de item é considerado compartilhado. Apenas evidências publicadas vão para metadata; rascunhos/notas/arquivos privados ficam no IndexedDB local.
6. **Asset remoto vs local.** URL HTTPS representa o caminho multiplayer. Um arquivo local é armazenado no IndexedDB e não é anunciado como disponível aos jogadores.
7. **Fallback honesto.** Um item IMAGE pode ser carregado como plano com textura e nomeado 2.5D. Sem asset há estado vazio acionável; imagem plana nunca é chamada de modelo 3D.
8. **Atualização de metadata parcial.** Escritas usam o filtro de item de `OBR.scene.items.updateItems` e aplicam mutações sobre o metadata corrente para evitar sobrescrever campos independentes com snapshots antigos.
9. **Sincronização de viewers abertos.** Ouvintes de `OBR.scene.items.onChange` aplicam configuração, evidências e transformações recebidas; recarregam o controlador apenas quando a referência do asset muda.

## Toolchain fixada (dezembro de 2026)

- Node.js: `>=22.12.0`.
- `@owlbear-rodeo/sdk`: `2.3.0`, incluindo as APIs de broadcast usadas para compartilhar a perspectiva.
- `three` e `@types/three`: `0.187.0`, com versões alinhadas.
- Vite: `6.4.6`; Vitest: `5.1.2`. Vitest 5 exige Vite 6.4 ou superior e Node 22.12 ou superior.
- TypeScript: `5.9.3`, mantido fixo para a primeira entrega.

As versões diretas são exatas no `package.json`. Não há `package-lock.json` neste pacote, pois o registry npm não pôde ser acessado durante a implementação; portanto, as dependências transitivas ainda não estão travadas.

## Manipulação direta do objeto 3D

- O `TransformControls` do Three.js é anexado a um grupo de transformação que envolve o modelo 3D e os marcadores.
- Os modos `translate`, `rotate` e `scale` controlam o objeto (não a câmera); os eixos X/Y/Z e o espaço local/mundo são configuráveis.
- `OrbitControls` continua controlando somente a câmera. O evento `dragging-changed` desativa temporariamente o orbit enquanto um gizmo está sendo arrastado.
- O pivô do grupo é calculado pelo centro real do bounding box do modelo; a hierarquia GLTF não é achatada.
- Ao aplicar uma transformação persistida, a câmera desloca junto com o centro mundial do objeto e conserva a distância/orientação relativas.
- Vistas superior e inferior definem um vetor up alternativo para evitar degeneração da câmera quando a direção de visão fica paralela ao eixo Y.
- A explosão de componentes converte os deslocamentos entre coordenadas do modelo e do pai de cada mesh, preservando hierarquias aninhadas.
- Os hotspots continuam em coordenadas locais do item, pois o grupo de manipulação envolve a estrutura interna sem mudar o referencial dos marcadores.
- `modelTransform` persiste posição, rotação Euler em graus e escala no metadata público. Somente o mestre pode salvar a transformação para a mesa.
- O visualizador não grava as transformações no item 2D do Owlbear. O prop original no mapa fica intacto.
- Imagem 2D continua sendo plano 2.5D; transformação volumétrica exige GLB/GLTF.

## Persistência

- Namespace: `com.onze1onze.lente3d/prop` em metadata do item.
- Schema atual: `1`.
- A gravação atualiza apenas a chave da extensão no objeto `metadata`, preservando namespaces externos.
- Private Store: IndexedDB local, database `lente3d-private-v1`, stores `records` e `assets`.
- Não há backend remoto nem sincronização de dados privados.

## Segurança

- URLs de asset precisam usar HTTPS e não podem incluir usuário/senha.
- Broadcast recebe JSON de tamanho limitado pelo Owlbear e é validado por versão, tipo, `propId` e arrays numéricos finitos.
- O conteúdo do item, anotações, títulos e IDs é inserido no DOM usando escape textual nos pontos de HTML dinâmico.
- O front-end não envia arquivos pesados em broadcast e não inclui credenciais.
- Permissões de jogadores são aplicadas para a abertura, publicação de evidência e controle de câmera. As verificações da extensão são UX/controle de fluxo; o estado secreto não é armazenado em metadata compartilhado.

## Limitações conhecidas

- Sem backend, as notas privadas e o preview local não migram para outro navegador/dispositivo.
- Upload local aceita somente GLB autocontido. GLTF com binários/texturas separados deve ser carregado por URL HTTPS com recursos relativos acessíveis e CORS.
- Draco, Meshopt e KTX2 não foram habilitados. Arquivos que dependam desses decoders podem não carregar.
- O carregamento remoto depende dos timeouts/retries internos do browser e do GLTFLoader; ainda não há timeout de rede configurável nem pré-validação de MIME/tamanho via HEAD.
- O menu contextual depende do comportamento real do cliente Owlbear e precisa de validação manual numa sala 2.x.
- A política de inspeção é lida do metadata compartilhado. A sala deve permitir ao jogador ler/abrir o item conforme permissões do Owlbear.
- A perspectiva compartilhada é um evento transitório. Clientes que entram depois não recebem um snapshot automático.
- O renderer foi preparado para recuperação via recarga modal em caso de perda de contexto WebGL, mas não existe restauração automática do contexto.
- Modos de visualização UV, térmico, UV-simulado, normal e anexos ainda não estão implementados.

## QA realizado neste ambiente

- Sintaxe dos 11 arquivos TypeScript transpilada com o compilador TypeScript global: sem erros de parsing.
- `package.json`, `tsconfig.json` e `public/manifest.json`: parsing JSON válido.
- Instalação das dependências tentada com `npm install`; não concluída porque o ambiente não conseguiu resolver `registry.npmjs.org` (falha DNS).
- Por causa da indisponibilidade do registry, `npm run typecheck`, `npm test` e `npm run build` não puderam ser executados aqui. O workflow do GitHub repetirá essas etapas num runner com acesso ao npm.
- Não foi possível instalar a extensão numa sala Owlbear real neste ambiente. Menu contextual, comportamento multiplayer e renderização dentro do iframe ainda precisam de validação manual.
- O `package-lock.json` ainda não está versionado. As versões diretas em `package.json` são exatas; o runner executa `npm install`. A auditoria de dependências agora é impressa no log do CI para facilitar a identificação de advisories transitivos.

- Os limites geométricos usados para enquadramento, preservação de câmera e explosão ignoram grupos de marcadores e meshes de evidência.
