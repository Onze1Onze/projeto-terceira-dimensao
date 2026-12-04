# LENTE 3D — Owlbear Rodeo Extension

Extensão investigativa para Owlbear Rodeo 2.x. Seleciona um prop existente na cena 2D, abre o comando nativo **Inspecionar em 3D** e apresenta um visualizador Three.js com associação de GLB/GLTF, fallback planar 2.5D, inspeção de componentes, marcadores de evidência e publicação controlada de pistas.

## Estado da implementação

| Subsistema | Estado |
|---|---|
| `OBR.contextMenu.create` para seleção única da layer `PROP` | Implementado |
| `OBR.modal.open` fullscreen com `propId` | Implementado |
| Resolver de asset por metadado do item | Implementado |
| GLB / GLTF via `GLTFLoader` | Implementado; exige CORS quando remoto |
| Imagem do prop em modo 2.5D explícito | Implementado |
| Orbit, pan, zoom, vistas, projeção, auto-rotação | Implementado |
| Iluminação, exposição, wireframe e plano de corte | Implementado |
| Exploded view e visibilidade de meshes | Implementado |
| Reprodução de AnimationClips GLTF | Implementado quando o modelo fornece clips |
| Hotspots em coordenadas locais do modelo | Implementado |
| Rascunhos e notas privadas do mestre em IndexedDB local | Implementado |
| Publicação/ocultação de evidências em metadata do prop | Implementado |
| Medição de distância e calibração manual | Implementado |
| Captura PNG e relatório Markdown público | Implementado |
| Broadcast transitório de perspectiva | Implementado |
| Publicação automática em CDN | Workflow publica o build na branch `gh-pages`; instalação via jsDelivr, sem ativar GitHub Pages |

A transformação do modelo é independente da transformação do item 2D do Owlbear. Mover, rotacionar ou escalar no visualizador não altera posição, rotação ou escala no mapa 2D. O mestre pode clicar em **Salvar transformação** para persistir a transformação 3D no metadata público do prop.

Se o prop tiver somente uma imagem PNG/JPG/WebP sem GLB/GLTF associado, a extensão manipula apenas um plano 2.5D. Para manejar volume, faces traseiras e geometria reais, é necessário associar um modelo GLB/GLTF.

Alguns recursos avançados do prompt mestre não fazem parte desta primeira entrega: decoders Draco/Meshopt/KTX2, visualização de normais/UV, shader térmico/UV, anexos multimídia, histórico de revisão de configuração, autenticação/backend de storage e testes automatizados dentro de uma sala Owlbear real. Não existe conversão automática de imagem 2D para malha 3D.

## Requisitos

- Node.js 22.12+ (ou 24 LTS) e npm.
- Dependências fixadas: SDK Owlbear 2.3.0, Three.js/@types 0.187.0, Vite 6.4.6, Vitest 5.1.2 e TypeScript 5.9.3 (ver `package.json`).
- Owlbear Rodeo 2.x.
- Hospedagem HTTPS estática para instalação multiplayer.
- Modelos remotos em `.glb` ou `.gltf` servidos por HTTPS com CORS permitindo a origem da extensão.

## Desenvolvimento local

```sh
npm install
npm run dev
```

Acesse a página do manifest no servidor local em `http://localhost:5173/manifest.json` e adicione esse endereço ao perfil de extensões do Owlbear Rodeo. Ative a extensão na sala de teste. O painel de associação fica no botão da extensão; a inspeção real parte da seleção de um único item `PROP` e do menu contextual nativo.

## Build e testes

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

O diretório de publicação é `dist/`. O `manifest.json` e os SVGs de ícone são copiados de `public/`. A build mantém URLs relativas dentro dos HTMLs para os bundles Vite, mas reescreve os campos de recurso do manifesto para URLs HTTPS absolutas sob uma tag de release. O host de produção é rawcdn.githack.com, que entrega arquivos HTML com Content-Type: text/html e arquivos JS/CSS com seus MIME types próprios. O jsDelivr foi removido da cadeia de hospedagem das páginas porque serve HTML como text/plain.

## Publicação e instalação

O workflow `.github/workflows/deploy.yml` executa auditoria de dependências, typecheck, testes e build. Em seguida publica o conteúdo compilado numa branch versionada e cria uma tag Git imutável que é usada pelo CDN de produção.

**URL do manifest para cadastrar no Owlbear Rodeo:**

`https://rawcdn.githack.com/Onze1Onze/projeto-terceira-dimensao/v1.1.4/manifest.json`

O workflow gera URLs absolutas no manifesto (icon, background_url, action.icon e action.popover), todas fixadas na tag `v1.1.4`. A branch `lente3d-v1.1.4` recebe o build e a tag `v1.1.4` aponta para o commit compilado. A URL do instalador e todos os recursos usam a mesma versão imutável.

**Importante:** este link é somente o link de instalação da extensão. Não o cole no campo **URL pública HTTPS (GLB / glTF)** dentro do painel da LENTE 3D. Esse campo recebe o endereço direto de um modelo 3D. A versão 1.1.4 bloqueia manifestos JSON, páginas HTML, scripts e imagens para impedir que um link de instalação seja confundido com um modelo 3D.

O workflow também mantém um artefato `lente3d-dist` na execução para diagnóstico/recuperação.

## Diagnóstico da tela exibindo o código HTML

O problema não estava no HTML do painel nem no bundle Vite: o jsDelivr entrega arquivos `.html` com `Content-Type: text/plain` por política de segurança. O navegador, portanto, exibia o conteúdo do `index.html` como texto dentro do popover. O deploy 1.1.4 usa rawcdn.githack.com, que fornece `text/html` para HTML, `application/javascript` para JavaScript e `text/css` para CSS; também envia `Access-Control-Allow-Origin: *` para os recursos da extensão. O workflow agora testa os tipos HTTP reais de `manifest.json`, `index.html`, `background.html` e `viewer.html` antes de marcar a release como aprovada.

O CDN rawcdn.githack é um serviço de terceiros sem garantia de disponibilidade. A release é fixada numa tag Git para manter os assets coerentes e permitir cache imutável. Se for necessário SLA/controle total do domínio, migre futuramente para hospedagem própria ou GitHub Pages com domínio controlado.

## Associação de modelos

No Owlbear, abra o popover **Configurar LENTE 3D**. Selecione o prop e use uma das opções:

- **URL HTTPS**: opção compartilhável. O host deve permitir requisições CORS dos clientes da sala. O carregador GLTF resolve texturas relativas conforme a URL original.
- **Preview local**: aceita somente GLB autocontido de até 100 MB e guarda o `Blob` no IndexedDB do navegador do mestre. O preview é exclusivo desse navegador/dispositivo. GLTF/GLB remoto por HTTPS continua aceito, desde que os recursos relativos estejam acessíveis e o servidor permita CORS.
- **Imagem 2D**: quando não existe modelo 3D válido, um item `IMAGE` pode ser apresentado em modo 2.5D planar. O sistema não inventa faces, profundidade ou geometria.

Não use `OBR.assets.uploadImages` como storage de GLB. O vínculo remoto fica no metadata namespaced do próprio prop.

## Dados e privacidade

Namespace: `com.onze1onze.lente3d`.

- `item.metadata["com.onze1onze.lente3d/prop"]`: configuração pública, referência do asset, política de acesso e evidências já reveladas. Como o metadata do item é compartilhado pela cena, nunca grave segredos nessa estrutura.
- IndexedDB `lente3d-private-v1`: rascunhos, notas privadas, tags e arquivo local de preview. É local ao navegador/dispositivo do mestre e não sincroniza entre dispositivos.
`OBR.scene.items.onChange` atualiza os visualizadores abertos quando o metadata público muda (transformação, configuração e evidências). `OBR.broadcast` usa o canal namespaced para enviar estado transitório da câmera; nunca envia modelos ou notas privadas.

A publicação de vestígios copia somente título, categoria, descrição e coordenadas para metadata público. A nota privada fica no banco local. O relatório exportado inclui apenas evidências públicas.

Por segurança, a inspeção de jogadores começa desativada em props ainda não configurados. O mestre habilita a permissão explicitamente no painel administrativo de cada prop.

## Compatibilidade e diagnóstico

- O menu usa um filtro `max: 1` e `layer === PROP`. O callback revalida a seleção e o item pelo ID antes de abrir o modal.
- O visualizador volta a buscar o item pela API de scene items. Alterações e remoção do item são observadas durante a sessão.
- GLB/GLTF remoto depende de CORS e de todos os recursos externos estarem acessíveis.
- O upload local aceita apenas GLB autocontido; o preview é local, não storage compartilhado.
- O modo de imagem é explicitamente identificado como 2.5D.
- Para investigar erros, consulte o console do iframe do background/admin/viewer e o diagnóstico de asset mostrado sob o viewport.

## Estrutura

```text
public/
  manifest.json
  icons (SVG)
  models/
src/
  admin.ts
  background.ts
  viewer.ts
  core/       schema, SDK adapter, IndexedDB privado
  three/      geometria e controlador WebGL/GLTF
  styles/
tests/
```

## Licença

Código original do projeto LENTE 3D. As dependências mantêm suas próprias licenças.
