# Relatório de validação — LENTE 3D

Data: 2026-12-04 (America/Fortaleza)

## Diagnóstico e correções da versão 1.1.3

- Confirmada a existência da origem do erro no formato de URL mencionado: a estrutura `/project/version/file.js` é usada pelo CDN OpenFPCDN/FingerprintJS. Essa mensagem não está no código nem nas dependências declaradas da LENTE 3D. Não é o formato de manifesto do Owlbear.
- O link de instalação do Owlbear deve apontar para um arquivo HTTPS `manifest.json`, conforme a documentação oficial.
- Identificada uma fragilidade real de implantação: o manifesto distribuído usava caminhos relativos nos campos de recurso. O build agora converte `icon`, `background_url`, `action.icon` e `action.popover` para URLs HTTPS absolutas da mesma release versionada.
- Criada validação de build para impedir URLs de recurso fora do diretório da release ou arquivos ausentes.
- Adicionados testes específicos do manifesto e resolução de recursos.
- Campo de associação de modelos não aceita mais manifestos JSON, páginas, scripts ou imagens como se fossem GLB/GLTF.
- Corrigido refresh do painel admin para preservar as edições ainda não salvas quando outros itens são atualizados.
- Tratamento de erro incluído no armazenamento de anotações locais.
- Novo SVG original de 128 × 128 para o ícone da extensão, mais o SVG do menu contextual.

## Última validação de CI anterior à 1.1.3

O workflow anterior executado no GitHub (run `47251763527`) concluiu com sucesso:
- Typecheck: sucesso.
- Testes existentes: 9 passaram.
- Build Vite: sucesso.
- Publicação da branch `gh-pages`: sucesso.
- Artefato de build: upload concluído.

## Validação da versão 1.1.3

O workflow novo agora executa:
1. npm install;
2. npm audit com falha para vulnerabilidades altas/críticas;
3. TypeScript typecheck;
4. Vitest (inclui os testes específicos do manifesto);
5. Vite build + normalização do manifesto para URLs absolutas;
6. verificação dos caminhos e arquivos presentes no dist;
7. upload de artefato;
8. publicação nas branches `gh-pages` e `lente3d-v1.1.3`.

O resultado da execução da versão 1.1.3 deve ser anotado após a conclusão do GitHub Actions. A ausência de erro no código local não substitui o teste de publicação.

## Limites da validação

- Ainda é necessário instalar a URL do manifesto numa sala Owlbear Rodeo real e verificar o ícone, popover, background, menu contextual, modal, GLB remoto, permissões e sincronização entre jogadores.
- O acesso HTTP direto ao CDN não pôde ser testado neste ambiente por restrição de resolução DNS. A existência e o conteúdo da branch publicada podem ser verificados pela API do GitHub.
- O projeto não inclui backend; notas privadas e previews locais ficam no navegador do mestre.
- O upload local aceita GLB autocontido. GLTF com recursos externos precisa de HTTPS, caminhos relativos e CORS.
- Decoders Draco/Meshopt/KTX2 e alguns modos avançados de shader não estão implementados.
- O armazenamento das dependências transitivas ainda não está fixado por package-lock.
