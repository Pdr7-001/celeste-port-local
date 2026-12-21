# NEXUS | Game Hub v1.1
Launcher estático, modular e independente para projetos autorizados. Os dois projetos são mantidos nos seus repositórios originais e abertos por um adaptador de aplicação web externa. Nenhum código ou asset de jogo comercial é copiado.

## Implementação
- `dist/catalog.js`: catálogo de projetos revisados e contrato de adaptadores.
- `dist/app.js`: navegação, seleção, favoritos, histórico local, diagnóstico e player.
- `dist/index.html` / `app.css`: interface responsiva.
- `node --test tests/*.test.mjs`: testes do catálogo.

## Limitações
O player incorporado usa iframe externo e não executa EXEs, APKs, ROMs, DLLs ou código nativo. O próprio jogo gerencia arquivos, controles e saves. O armazenamento do iframe pode ser particionado; abrir diretamente em nova aba preserva a origem existente. Uma publicação bem-sucedida do GitHub Pages não equivale à confirmação de jogabilidade com arquivos comerciais. Nenhum arquivo comercial foi usado nos testes.

O deploy GitHub Pages fica em /celeste-port-local/nexus/; somente o código do hub é publicado. Recursos de jogos permanecem no armazenamento local.
