# celeste-port-local
Celeste Web — Independent Port


## Importar sua cópia do jogo (v0.5.4)

- **Importar ZIP:** selecione o ZIP local da sua instalação; o navegador extrai os recursos automaticamente.
- **Selecionar pasta:** escolha a pasta original com `Content/Maps`.
- Os recursos necessários ficam no IndexedDB, sujeitos à disponibilidade de espaço e à limpeza de dados. O modo Visitante pode apagar os dados ao sair.
- Não são enviados arquivos proprietários ao GitHub. Os saves permanecem locais.

O ZIP deve ser clássico, sem senha, com compressão store/deflate; até 1 GiB, com recursos extraídos limitados a 768 MiB e 96 MiB por arquivo. RAR é suportado a partir da v0.6.4. 7z e ZIP64 não são suportados.


## v0.5.5 — Animações e diálogos
- Sequências de sprites do atlas local com cadência por estado, NPCs animados quando há frames disponíveis, efeitos de dash e itens/decorações animados.
- Retratos opcionais do atlas local, identificação de quem fala, legendas com quebra de linha e revelação progressiva. Pressione continuar para completar o texto antes de avançar.
- Recursos ausentes têm fallback; a reconstrução não reproduz o motor original nem todas as cenas. Nenhum recurso original incluído.


## v0.5.6 — Cabelo da Madeline
Camada de cabelo separada, com cinco nós, seguimento do movimento e cor ligada ao dash. Usa a textura local de cabelo quando encontrada, com desenho pixelado como alternativa. Posição e física visual aproximadas; não modifica colisões nem o progresso.


## v0.5.7 — Ajuste do cabelo
Ancoragem na parte superior do sprite local, silhueta mais compacta, ponta elevada e remoção da franja artificial que sobrepunha o rosto. Aproximação visual, sem alterações de física ou saves.


## v0.5.8 — Volume do cabelo
Cabelo mais cheio e comprido com raiz calculada a partir do topo da cabeça, cobertura pixelada da parte superior do sprite e uma mecha traseira de cinco segmentos. Mantém a face visível e as cores do dash. Aproximação visual, não reprodução do cabelo original do motor.


## v0.5.9 — Inicialização e tela cheia
Botão global de tela cheia, diagnóstico de falha de inicialização e arquivos de release isolados do cache anterior. Os fontes na raiz são canônicos. Em futuras versões, copie todos os módulos e CSS para uma pasta de release nova, preserve o bootstrap, atualize HTML e manifesto de cache do SW. O WASM permanece na raiz.


## v0.6.0 — Tela cheia limpa e retrato
O retrato alternativo de Madeline recebe a mesma camada de cabelo da personagem. Retratos originais continuam prioritários. Durante tela cheia, apenas o canvas é mostrado (proporção 16:9 preservada); diálogos internos continuam visíveis. F alterna tela cheia, P pausa, Options no controle pausa; o menu de pausa aparece no canvas. Esc sai da tela cheia pelo navegador. Controles HTML de toque ficam ocultos nesse modo.


## v0.6.1 — Morangos
Animações normais e aladas separadas pelo atributo winged do mapa; seleção de idle/flap do Sprites.xml local quando disponível; fallback de frames limitado para evitar animações de coleta durante a espera. Flutuação e colisão compartilham a posição. A fuga ao dash e o sistema original de transporte de morangos não foram alterados nesta atualização visual.


## v0.6.2 — Acesso a salas extras
- Passagens nos quatro lados verificam os limites e a posição segura nas duas salas. Quedas para salas reais abaixo não precisam de direção para baixo; quedas no vazio continuam sendo mortes. A cadeia de quedas mantém o último checkpoint confirmado até aterrissar.
- Menu Explorar salas extras: lista todos os arquivos de mapa importados e suas salas, incluindo variantes B/C se presentes. O botão Verificar todos os mapas e salas informa erros de leitura, posições seguras e conectividade geométrica; não comprova a conclusão dos desafios.
- Na campanha, Selecionar sala permite acesso assistido a qualquer sala com posição segura no capítulo atual. Não concede conclusão normal nem desbloqueia capítulos automaticamente. Salas sem posição segura não são abertas à força.


## v0.6.3 — Passagens secretas na campanha
Removidos o menu de salas extras e o seletor de salas do capítulo. Paredes falsas e blocos de cobertura se revelam ao entrar; blocos de dash alinhados ao grid usam colisões e se quebram ao contato com dash, respeitando a opção de permanência. Usa posições e tiletype dos mapas locais. Mantém as ligações geométricas das salas. Blocos fora do grid, outros mecanismos e a completabilidade de todos os mapas ainda não foram verificados; não há garantia de fidelidade integral.

## v0.6.4 — Importação RAR
O botão Importar ZIP / RAR aceita RAR 4/5 de volume único, sem senha, com descompactação local em worker WebAssembly. Os mesmos filtros de recursos e limites do ZIP são aplicados (1 GiB de entrada, 768 MiB de recursos, 96 MiB por arquivo). O descompactador faz parte do cache offline, sem CDN. Importação por pasta e ZIP, saves e jogabilidade permanecem inalterados. Arquivos divididos ou protegidos por senha devem ser extraídos localmente antes de importar a pasta.
