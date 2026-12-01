# Arquivos do Google Drive — v0.5.3
A interface não exige mais Client ID, chave API ou configuração do Google Cloud.
- Se o Google Drive estiver integrado ao seletor de arquivos do dispositivo, use Selecionar ZIP do Drive e escolha o arquivo diretamente.
- Caso contrário, Abra Google Drive em outra aba, baixe seu ZIP privado, volte ao jogo e clique Importar ZIP. Não extraia manualmente.
- O jogo guarda os recursos necessários em IndexedDB, sujeito à quota e à limpeza de dados. Modo Visitante e navegação privada podem apagar os dados ao encerrar a sessão.
- Uma página não consegue ler um arquivo privado escolhido em outra aba. Importação realmente direta pela API exigiria OAuth e configuração de um projeto Google; não tornamos arquivos privados públicos nem usamos proxies.
- O ZIP deve conter Content/Maps. Suportados ZIP clássico, store/deflate, até 1 GiB, recursos até 768 MiB e 96 MiB por arquivo. Não suportados RAR, 7z, ZIP64 ou arquivos protegidos.
- Os recursos e saves ficam no navegador; não são enviados ao GitHub. Saves não são sincronizados automaticamente.
Referência: https://developers.google.com/workspace/drive/picker/guides/web-picker
