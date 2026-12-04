# LENTE 3D — Notas técnicas

## Decisões arquiteturais

1. **SDK como fronteira de integração.** `background.ts` registra o Context Menu oficial. O callback valida a seleção e lê o item por ID via `OBR.scene.items.getItems`. O modal abre com `OBR.modal.open`; nenhum DOM interno do Owlbear é acessado.
2. **Três páginas independentes.** `background.html` mantém o menu, `index.html` contém o popover administrativo e `viewer.html` é carregado no modal. Cada iframe inicializa sua própria integração via `OBR.onReady`.
3. **Three.js direto.** A implementação usa `WebGLRenderer`, `OrbitControls` e `GLTFLoader`. A cena é isolada em `SceneController`, com loop de render, resize observer e limpeza explícita.
4. **Identidade por item ID.** A configuração reside no metadata namespaced do prop, evitando associação por nome visual.
5. **Privacidade por armazenamento separado.** Metadata do item é compartilhado. Evidências privadas e notas do mestre ficam no IndexedDB local; apenas conteúdo publicado vai para metadata.
6. **Asset remoto vs local.** URL HTTPS representa o caminho multiplayer. Arquivo local é armazenado no IndexedDB do mestre e não é anunciado como compartilhado.
7. **Fallback honesto.** Um item IMAGE pode ser carregado como plano 2.5D. Sem asset há estado vazio; uma imagem plana nunca é chamada de modelo 3D.
8. **Atualização de metadata parcial.** Escritas usam `OBR.scene.items.updateItems` e aplicam mutações sobre o metadata corrente.
9. **Sincronização de viewers abertos.** Listeners de `OBR.scene.items.onChange` aplicam configuração, evidências e transformações; recarregam controlador apenas quando muda o asset.
10. **Manifesto de distribuição determinístico.** O build valida o schema Owlbear e converte os quatro campos de recurso do manifesto para URLs HTTPS absolutas sob a mesma base versionada. Os HTMLs gerados pelo Vite preservam paths relativos para seus próprios bundles. A extensão é distribuída por branch versionada do GitHub e tag Git imutável via rawcdn.githack.com. jsDelivr não pode hospedar documentos HTML desta extensão porque entrega `.html` como `text/plain`, fazendo o navegador mostrar o fonte.

## Toolchain fixada

- Node.js: `>=22.12.0`.
- `@owlbear-rodeo/sdk`: `2.3.0`.
- `three` e `@types/three`: `0.187.0`.
- Vite: `6.4.6`; Vitest: `5.1.2`.
- TypeScript: `5.9.3`.
- Dependências diretas fixadas por versão no `package.json`; pacote ainda não tem lockfile.

## Deploy do Owlbear

Manifest de instalação 1.1.3:
`https://cdn.jsdelivr.net/gh/Onze1Onze/projeto-terceira-dimensao@lente3d-v1.1.3/manifest.json`

O manifesto é o único endereço que deve ser inserido no fluxo de instalação de extensões Owlbear. Não deve ser inserido no campo de asset 3D. O campo de asset recebe uma URL direta HTTPS para GLB/GLTF. A validação rejeita extensões de documento, script e imagem, mantendo endpoints sem extensão permitidos. O CI também testa Content-Type HTTP de manifest, index.html, background.html, viewer.html e SVG antes de aprovar a publicação.

A expressão `/project/version/file.js` pertence a um padrão de CDN de scripts (OpenFPCDN/FingerprintJS), não ao formato de instalação Owlbear. O código da extensão não contém essa mensagem nem depende de FingerprintJS/OpenFPCDN.

## Manipulação direta do objeto 3D

- `TransformControls` envolve o modelo e os marcadores; modos mover, girar e escalar são independentes de `OrbitControls`.
- Eixos X/Y/Z, espaço local/mundo e gizmos configuráveis.
- Pivô calculado pelo centro do bounding box.
- Alteração de transform persistida no metadata público sem alterar item 2D.
- Câmera acompanha deslocamento do objeto.
- Cálculos de exploded view respeitam hierarquias aninhadas.
- Marcadores de evidência não contaminam os bounding boxes.
- Imagem 2D continua plano 2.5D; transformação volumétrica exige GLB/GLTF.

## Hospedagem estática e MIME types\n\n- O jsDelivr entrega arquivos HTML com `Content-Type: text/plain`; isso provoca a exibição literal do fonte HTML em iframes e não é um erro de Vite ou de Owlbear.\n- rawcdn.githack.com entrega MIME types apropriados e `Access-Control-Allow-Origin: *` para seus recursos. O manifesto e recursos são fixados na tag `v1.1.4`.\n- O workflow cria a tag apontando para o commit do branch `lente3d-v1.1.4`, e testa as respostas HTTP reais antes de finalizar.\n- Limitação operacional: rawcdn.githack é um CDN comunitário gratuito, sem SLA ou garantia de uptime.\n\n## Persistência

- Namespace: `com.onze1onze.lente3d/prop`.
- Schema: `1`.
- Metadata público contém referência de asset, política de acesso e evidências publicadas.
- Private Store IndexedDB `lente3d-private-v1` contém notas, rascunhos e arquivos locais.
- Sem backend remoto ou sincronização de dados privados.

## Segurança e qualidade

- Asset remoto exige HTTPS, sem user/password e rejeita extensões comuns não-modelo.
- Broadcast valida versão, tipo, `propId` e vetores numéricos finitos.
- HTML dinâmico usa escaping nos pontos de inserção.
- A tela admin preserva valores não salvos quando chegam updates irrelevantes da cena.
- O IndexedDB espera a conclusão da transação para confirmar a escrita.

## Limitações conhecidas

- Sem backend, notas privadas e preview local não migram para outros navegadores/dispositivos.
- GLTF externo depende de CORS e recursos acessíveis. GLB autocontido é aceito no preview local.
- Draco, Meshopt e KTX2 não estão habilitados.
- Sem timeout customizável para requisições de GLTF.
- A perspectiva enviada pelo broadcast é transitória, sem snapshot para novos participantes.
- Perda de contexto WebGL exige recarregar o visualizador.
- Menu contextual e modal exigem validação numa sala Owlbear real.
- Modos UV/térmico/normais e anexos multimídia não estão implementados.

## QA

A validação automatizada da versão 1.1.3 é executada no GitHub Actions. Deve incluir typecheck, testes unitários, geração do manifesto absoluto, verificação de arquivos, npm audit e publicação de build. A confirmação HTTP do jsDelivr e o teste funcional no Owlbear ainda devem ser tratados separadamente da aprovação do CI.
