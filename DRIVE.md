# Google Drive — Celeste Port v0.5.1
A importação direta lê somente o ZIP selecionado (escopo drive.file), não lista todo o Drive. O código não altera arquivos no Google Drive. O token OAuth fica apenas na memória da página; os recursos do jogo ficam no IndexedDB existente. O Google Picker é carregado somente quando solicitado. Os saves não são sincronizados automaticamente.

## Configuração inicial (proprietário do projeto)
1. Em https://console.cloud.google.com/ crie um projeto e habilite Google Drive API e Google Picker API.
2. Configure Google Auth Platform / Branding, Audience e Data Access. Se estiver em teste, adicione a sua própria conta como usuário de teste. Escopo: https://www.googleapis.com/auth/drive.file.
3. Em Clients, crie OAuth Client ID do tipo Web application. Authorized JavaScript origins: https://pdr7-001.github.io (sem caminho). Não use o client secret no site.
4. Crie uma chave API. Restrinja a chave às APIs Google Picker e Google Drive e aos sites https://pdr7-001.github.io/* e https://docs.google.com/*.
5. Copie o número do projeto (não o ID textual), o Client ID e a chave API para o painel Importar do Google Drive. Clique Preparar conexão e Escolher ZIP no Drive. Autorize na janela do Google e selecione o ZIP privado da sua instalação.
6. Depois da importação, o cache local permite jogar sem transferir novamente, sujeito à quota e à limpeza dos dados do navegador.

Não é necessário tornar o ZIP público. Não envie senhas, tokens ou client secrets para o GitHub. Não publique os recursos proprietários. Os campos da configuração ficam no navegador; cada dispositivo pode precisar configurá-los. A alternativa Importar ZIP funciona sem Cloud, com o ZIP selecionado localmente, inclusive em uma pasta sincronizada pelo Drive.

Limites: ZIP clássico de até 1 GiB, métodos store/deflate, recursos até 768 MiB e 96 MiB por arquivo; sem RAR, 7z, ZIP64 ou arquivos protegidos. A transferência exige internet e espaço local. Em navegador com restrições de conta, não tente contorná-las; use o ZIP local autorizado.

Referências: https://developers.google.com/workspace/drive/picker/guides/web-picker ; https://developers.google.com/identity/oauth2/web/guides/use-token-model ; https://developers.google.com/workspace/drive/api/guides/manage-downloads .
