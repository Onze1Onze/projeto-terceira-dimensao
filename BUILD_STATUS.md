# Relatório de validação — LENTE 3D

Data: 2026-12-04 (America/Fortaleza)

## Diagnóstico definitivo da tela mostrando HTML como texto

A causa foi identificada no Content-Type do host, não no HTML do painel. O bundle Vite foi construído normalmente, mas o serviço jsDelivr entrega arquivos `.html` com `Content-Type: text/plain` por política de segurança. Nesse cenário, o Chromium/Owlbear trata o corpo da resposta como texto e exibe as tags em vez de criar o documento e executar o módulo da página.

Correção 1.1.4:
- Hospedagem alterada para rawcdn.githack.com, que entrega `text/html` para `.html`, `application/javascript` para `.js`, `text/css` para `.css`, `application/json` para `.json` e `image/svg+xml` para SVG.
- O serviço fornece `Access-Control-Allow-Origin: *`, necessário para os módulos JavaScript carregados no iframe.
- Todas as URLs do manifesto usam uma tag Git imutável `v1.1.4`.
- O workflow publica o build numa branch de release, cria a tag apontando para aquele commit e então executa smoke tests HTTP reais verificando Content-Type do manifest, das páginas HTML e do SVG.
- O CI falha caso `index.html`, `background.html` ou `viewer.html` sejam novamente servidos como texto simples.

## CI anterior

O último CI completo da versão 1.1.3 concluiu com sucesso, mas não testava os Content-Types do host. Esse foi o ponto cego da validação anterior: havia verificação de arquivos na branch e build correto, mas não havia verificação de como o CDN entregava a resposta HTTP ao navegador.

## Validação da versão 1.1.4

O workflow agora executa:
1. npm install;
2. npm audit com nível alto como gate;
3. typecheck;
4. testes de schema, geometria e resolução do manifesto;
5. build com URLs absolutas da release rawcdn;
6. validação local dos recursos declarados;
7. upload de artefato;
8. publicação da branch versionada;
9. criação da tag imutável v1.1.4;
10. smoke tests HTTP de Content-Type da resposta de produção.

Registrar o resultado do workflow 1.1.4 depois de sua conclusão. O resultado de build/teste não deve ser confundido com teste da hospedagem até o passo 10 passar.

## Limites

- Ainda é necessário abrir a extensão dentro de uma sala Owlbear real para confirmar o popover visual, o iframe background, o menu contextual e a operação multiplayer.
- rawcdn.githack é serviço de terceiros gratuito sem garantias de disponibilidade; a release usa tag imutável para cache previsível.
- Não há backend; notas privadas e previews locais permanecem no navegador do mestre.
- GLTF com arquivos externos depende de CORS; o preview local aceita GLB autocontido.
- Decoders Draco/Meshopt/KTX2, modos UV/térmico/normais e anexos multimídia permanecem fora do escopo.
- As dependências diretas estão fixadas no package.json, mas ainda não há package-lock.json para travar todas as transitivas.
