# Enies Lobby — revisão visual

Export do renderer `MareEniesLiving` em Canvas, com os quatro conjuntos de
arte originais de Enies Lobby, 117 objetos visuais e 320 segmentos de catarata.
O relatório `render-verification.json` registra as câmeras e o estado `ready`.

| Arquivo | Resolução | Enquadramento |
| --- | --- | --- |
| `Enies_Lobby_Visao_Geral.jpg` | 1536 × 2368 | Ilha inteira |
| `Enies_Lobby_Entrada.png` | 1366 × 768 | Câmera de acompanhamento na chegada |
| `Enies_Lobby_Tribunal.png` | 1366 × 900 | Fachada e praça |
| `Enies_Lobby_Torre.png` | 1366 × 900 | Torre e pontes laterais |
| `Enies_Lobby_Portoes.png` | 1366 × 900 | Portões completos |
| `Enies_Lobby_Camera_Mobile.png` | 390 × 844 | Câmera de acompanhamento na ponte |
| `Enies_Lobby_Movimento.mp4` | 1280 × 720 | Geral, ponte, torre e portões |

O vídeo tem **8,000 s, 20 fps e 160 quadros**, confirmados por `ffprobe`.
São parâmetros de codificação; não medem o desempenho interativo do jogo.
As capturas da visão geral, tribunal e câmera móvel, e os quadros do vídeo
em 4,8 s e 6,8 s, foram inspecionados. As rotas têm piso contínuo, as fachadas
e os arcos preservam a leitura do caminho, e os enquadramentos da torre e dos
portões mantêm o topo visível. O contorno suavizado e a catarata contínua
substituem os degraus e barras regulares do primeiro export.

## Reprodução

Na raiz do repositório:

```sh
node --test prototypes/maps/enies-lobby/tests/navigation.test.cjs
node prototypes/maps/enies-lobby/tools/render-preview.cjs --out docs/review/enies-lobby-hd --video
```

Os três testes passaram: navegação da chegada aos marcos centrais, bloqueio
do abismo, cinco encontros com posição preservada e câmera/retorno. As físicas
vêm das instâncias existentes de `MareEniesLobby.worlds`.

**Limite da verificação:** as imagens usam o renderer real com `@napi-rs/canvas`.
Não são capturas de navegador. Não houve playtest de HUD DOM, toque real,
multiplayer ou desempenho de navegador nesta sessão, que não dispõe de um
executável de browser. A prévia navegável está em
`prototypes/maps/enies-lobby/index.html` e deve ser aberta por um servidor HTTP
que sirva a raiz do repositório.
