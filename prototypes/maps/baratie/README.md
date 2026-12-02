# Baratie — explorar o restaurante

Sirva a raiz do repositório (`python -m http.server 8000`) e abra
`http://localhost:8000/prototypes/maps/baratie/index.html`.

O mapa usa os mesmos objetos e renderer do Baratie integrado. Clique/toque no
convés, use WASD/setas ou escolha um dos quatro setores. A câmera inicia em
100%, aceita zoom de 90% a 110% e oferece visão geral. O controle Ambiente
congela o movimento; a preferência de movimento reduzido é respeitada na carga.
O marcador indica sua posição na prévia. Esta página não carrega contas,
combate ou saves e não concede itens.

A navegação consome `MareMapExports.build('baratie')` e `MareWorld.Navigation`.
A arte vem exclusivamente de `MareBaratieLiving`; a página não importa sprites
de outros mapas.

- `npm --prefix prototypes/maps/baratie test`: navegação real, água, câmera e controles.
- `npm --prefix prototypes/maps/baratie run test:browser`: Playwright, desktop e móvel.
- Defina `CHROMIUM_PATH` e, se necessário, `PLAYWRIGHT_MODULE` para o navegador local.
- `BARATIE_REVIEW_DIR` define a pasta das três capturas do teste de navegador.

Os testes de navegação foram executados. O teste de navegador requer Chromium
funcional; sua mera presença em `/usr/bin/chromium` não confirma o binário.

Exportação do cenário sem navegador: `node prototypes/maps/baratie/tools/render-preview.cjs --out /caminho/das/capturas --video`. Gera visão geral, câmera desktop, cozinha, câmera móvel e vídeo de 8 segundos; o relatório distingue Canvas de playtest no navegador.
