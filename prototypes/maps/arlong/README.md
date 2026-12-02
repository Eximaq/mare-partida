# Arlong Park — prévia do cenário

Sirva a raiz do repositório e abra `/prototypes/maps/arlong/index.html`.

A prévia desenha os mesmos módulos `MareArlongPark` consumidos pelo jogo. A navegação utiliza `MareMapExports.build('arlong')` e `MareWorld.Navigation`, conservando a geometria atual do parque, os canais bloqueados e o ponto de chegada.

## Controles

- **Pátio** e **Porto** posicionam o personagem nesses locais para facilitar a revisão.
- **Visão geral** enquadra o mapa inteiro; **Acompanhar** volta à câmera do personagem.
- **WASD**, **setas**, clique/toque no terreno ou no minimapa permitem caminhar.
- O direcional aparece em telas estreitas. **Esc** interrompe o caminho; **M** alterna a visão geral.
- O zoom acompanha o padrão de 90% a 110%.
- **Ambiente** pausa e retoma a animação na pose atual. Movimento reduzido inicia o ambiente pausado; a aba oculta não acumula tempo de movimento.

O Luffy já existente serve como referência de escala e movimento. Toda a arte do cenário vem de `assets/arlong-park/living-park/`; a prévia não importa objetos, materiais ou plantas de outros mapas.

Esta página é uma revisão visual independente. Não carrega `game.js`, não usa contas, não grava saves e não é uma sessão multiplayer. Os botões de observação alteram apenas a posição do personagem nesta prévia.

## Verificação

`node prototypes/maps/arlong/tests/browser.cjs` executa os controles e a navegação em Chromium com Playwright, captura telas desktop/mobile e verifica erros, recursos ausentes, movimento reduzido, limites de zoom e sobreposição dos controles. O comando requer Playwright e um binário Chromium; `CHROMIUM_PATH` define um executável alternativo. O relatório distingue a execução real do navegador das exportações Canvas.

`node tools/render-arlong-park.cjs --out <diretório>` exporta a visão geral e detalhes com o renderer real em Canvas, sem afirmar teste de navegador. Para vídeo, use `node --expose-gc tools/render-arlong-park.cjs --out <diretório> --video`: oito segundos a 20 fps, com duas threads de codificação e liberação periódica de buffers. Requer `ffmpeg`.
