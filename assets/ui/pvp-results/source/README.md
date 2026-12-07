# Kaizoku Idle — Resultados PvP

Artes originais criadas com `image_gen.imagegen`; animação exportada por canvas e ImageMagick, preservando transparência. Os prompts completos e a procedência estão no manifest.

## Arquivos para o jogo

- `victory.gif`: entrada de 0,4 s, VITÓRIA verde, brilhos verdes/dourados ascendentes e uma passagem de luz.
- `defeat.gif`: acomodação lenta de 0,6 s, DERROTA rubi, cinzas descendentes e luz vermelha que se apaga.
- `victory.png` e `defeat.png`: estados legíveis sem animação para `prefers-reduced-motion`.

Os GIFs têm 768 × 336 px, 60 quadros, 20 fps e duração de 3 s. Tocam uma vez e deixam o título legível. O fundo é transparente; o escurecimento da arena deve vir da camada de resultado do jogo. As bordas antialias do GIF são ajustadas para uma superfície escura próxima a `#080c10`.

Reabrir um resultado deve criar uma nova instância de imagem decodificada, para que o GIF de execução única reinicie. Um Object URL criado com bytes em cache evita novo download. Revogar o Object URL ao desmontar.

## Reproduzir a exportação

Requer Node.js, `@napi-rs/canvas` e ImageMagick (`magick`). Execute `node assets/ui/pvp-results/source/render-results.cjs` na raiz do jogo. O script lê `source/originals`, grava os quatro assets em `assets/ui/pvp-results` e usa `source/.frames` somente como intermediário. A animação possui uma base persistente e quadros de efeitos com restauração do quadro anterior, evitando rastros e a repetição da textura inteira a cada quadro.

`originals` guarda os PNGs gerados, com 1894 × 830 px e alpha real. Nenhum asset de jogos de referência foi incorporado.
