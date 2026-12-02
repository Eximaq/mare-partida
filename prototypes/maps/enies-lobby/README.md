# Enies Lobby — explorar a ilha

Sirva a raiz do repositório com `python -m http.server 8000` e abra
`http://localhost:8000/prototypes/maps/enies-lobby/index.html`.

Clique/toque no piso, use WASD ou as setas, ou escolha um marco e pressione
**Seguir rota**. A câmera inicia em 100%, aceita zoom de 90% a 110% e oferece
uma visão geral da ilha vertical. O minimapa acompanha a posição e cede espaço
aos controles nas telas baixas. **Ambiente** pausa as animações do cenário;
a preferência de movimento reduzido é respeitada na carga e quando muda.

O seletor de encontros troca entre Fukurou, Kalifa, Jabra, Blueno e Kaku,
utilizando as instâncias existentes e preservando a posição do marcador. A
prévia serve para explorar o cenário: não carrega combate ou contas, não
escreve saves e não concede itens.

## Fonte

O renderer é `MareEniesLiving`. Nenhuma arte de outro mapa é carregada pela
prévia. A física é a mesma de `MareEniesLobby.worlds` e `MareWorld.Navigation`;
os IDs, níveis, marcos e a chegada vêm do catálogo atual.

## Verificar e exportar

- `npm --prefix prototypes/maps/enies-lobby test`: rotas reais, bloqueio do abismo, seleção das cinco instâncias, câmera e retorno.
- `node prototypes/maps/enies-lobby/tools/render-preview.cjs --out docs/review/enies-lobby-hd --video`: capturas de visão geral, entrada, tribunal, torre, portões e câmera móvel, além de vídeo de oito segundos.
- O exportador usa `@napi-rs/canvas` e `ffmpeg`; `CANVAS_MODULE` e `FFMPEG_PATH` permitem informar instalações próprias.

Os três testes de navegação passaram, incluindo o trajeto da chegada até os
Portões da Justiça e a preservação da posição ao trocar os cinco encontros.
O export final carregou os quatro conjuntos originais, desenhou 117 objetos
e produziu seis imagens. `ffprobe` confirmou o vídeo de 8 s a 1280 × 720,
20 fps e 160 quadros; esses valores descrevem a exportação, não o desempenho
do jogo no navegador. Visão geral, tribunal, câmera móvel e quadros da torre
e dos portões foram inspecionados visualmente.
Entrada e câmera móvel usam o enquadramento do controlador; tribunal, torre e
portões recebem enquadramento fixo de revisão para preservar suas fachadas.

As capturas são renderizações do cenário real em Canvas. Elas não constituem
playtest de navegador e não verificam o HUD DOM ou multiplayer. O relatório
`render-verification.json` mantém essa distinção. Não há navegador executável
nesta sessão; essa limitação já foi confirmada, sem nova tentativa de instalação.
