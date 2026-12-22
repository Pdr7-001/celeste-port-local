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

## v1.2
O Nexus Circuit é um jogo original que demonstra download automático de pacote próprio via Fetch/ReadableStream, conferência do tamanho e SHA-256, cache e leitura do pacote em memória. As fases são próprias e todos os objetivos têm caminho alcançável. O catálogo consulta somente os dois bancos de recursos já existentes em modo somente leitura. Celeste e Vale Web continuam dependendo da primeira importação local autorizada quando não há cache. Nenhum recurso comercial é distribuído.

## v1.3 — MiSide / Unity WebGL
O cartão abre `miside/`, um adaptador experimental que identifica builds Unity WebGL modernas com quatro arquivos não comprimidos (`.loader.js`, `.framework.js`, `.wasm`, `.data`). A execução ocorre em iframe de origem opaca, sem acesso aos caches do hub. Não converte a instalação Windows e não inclui uma build de MiSide. Há um acesso opcional ao Shadow PC oficial em nova aba para executar uma cópia Windows adquirida separadamente; requer assinatura e disponibilidade regional. O jogo não foi testado. Builds com StreamingAssets, threads, compressão ou armazenamento persistente não são suportadas por este protótipo.

### MiSide — importação ZIP/RAR
O adaptador importa ZIP clássico (store/deflate), RAR4/RAR5 de volume único ou pasta. Usa o descompactador UnRAR WASM local existente; seleciona apenas os quatro arquivos da build Unity WebGL, preservando os caminhos e rejeitando instaladores Windows. ZIP até 4 GiB, RAR até 1 GiB; 1,5 GiB por arquivo e 2 GiB de dados selecionados. Nenhum conteúdo é enviado ao servidor. A importação não converte uma instalação Windows em WebGL.

### MiSide — teste Windows local via v64
A opção experimental gera uma ISO 9660/Joliet de dados usando os arquivos locais (hierarquia de pastas preservada, até 4 GiB por arquivo e 8 GiB no total). O gestor v64 abre separado, sem exigir um PC remoto, mas necessita de um disco virtual Windows pré-instalado e driver VMware SVGA II. O NEXUS não distribui o sistema, drivers ou jogo; a jogabilidade do MiSide no v64 ainda não foi testada. A ISO de ZIP/RAR contém o arquivo original e exige descompactação no convidado. A build WebGL continua disponível.

### Acesso rápido MiSide
A página prioriza um link para o catálogo de streaming WARPLAY.CLOUD, que anuncia MiSide para proprietários da versão Steam, e o protocolo local `steam://rungameid/2527500`. Não há login, upload ou pagamento intermediado pelo NEXUS. O streaming é externo e não foi testado; o atalho Steam inicia a edição nativa fora do navegador. Os modos experimentais locais continuam disponíveis.

### Execução sem conta
Removidas as opções de login e streaming do MiSide. O acesso prioritário agora abre o WebWindows, um tradutor x86/x64 para WASM com Wine; o teste de Notepad x64 foi observado funcionando no navegador. A pasta original do jogo pode ser selecionada no runtime e o NEXUS mantém as alternativas WebGL e v64. A compatibilidade específica com MiSide não foi verificada.

### Leitor genérico Unity 3D
`nexus/unity/` indexa arquivos serializados v22, tabelas de tipos e objetos, referências externas e cabeçalhos PE/IL2CPP, a partir de pasta ou ZIP/RAR local. Não executa scripts, renderiza conteúdo comercial ou reproduz jogos/níveis. A extração compartilha os leitores existentes sem alterar a seleção padrão WebGL.

### Builds WebGL comprimidas
O importador aceita arquivos .data, .wasm e .framework.js crus ou comprimidos em .gz/.br, inclusive dentro de ZIP/RAR. Normaliza localmente antes da execução no iframe isolado, usando a API DecompressionStream e mantendo os limites de tamanho após descompactar. Brotli depende do suporte do navegador. Não suporta fallback .unityweb, threads ou StreamingAssets externos. A alteração não converte instalações Windows em builds WebGL; MiSide original continua sem execução verificada.
