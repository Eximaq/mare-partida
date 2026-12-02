# Câmera da Vila Dawn V3

A prévia começa acompanhando o personagem em **100% de zoom**. O módulo `camera-profile.js` reproduz o perfil retangular de enquadramento auditado no Kaizoku Idle: dimensões visíveis calculadas em pixels CSS, zoom manual de 90% a 110%, suavização e limites finitos. A visão geral da vila é uma escolha separada pelo botão **Visão geral** ou pela tecla M.

## Fonte da comparação

A auditoria consultou o main de `Eximaq/mare-partida` no commit **`cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec`**. O perfil é baseado no código do jogo, não em uma suposição a partir da imagem do mapa.

| Fonte real | Contrato observado |
|---|---|
| [game.js](https://github.com/Eximaq/mare-partida/blob/cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec/game.js) — `resizeViewport()` | Largura e altura de mundo são o tamanho CSS do Canvas dividido pelo zoom, com arredondamento |
| [world-system.js](https://github.com/Eximaq/mare-partida/blob/cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec/world-system.js) — `Camera.update()` | Seguimento com `1−exp(−9·dt)`, limites pela cobertura visual e proteção da posição visível do ator |
| [hud-telemetry.js](https://github.com/Eximaq/mare-partida/blob/cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec/hud-telemetry.js) | Zoom inicial 1, mínimo 0,9, máximo 1,1, incrementos de 0,05 |
| [ui-hud.css](https://github.com/Eximaq/mare-partida/blob/cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec/ui-hud.css) | Canvas ocupa a área CSS inteira; HUDs são sobrepostos |
| [dawn-village-map-data.js](https://github.com/Eximaq/mare-partida/blob/cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec/dawn-village-map-data.js) | Mundo 3072 × 2304, cobertura retangular completa e retorno explícito ao porto |

## Cálculo do enquadramento

Para zoom `z` e viewport CSS `largura × altura`:

```js
W = Math.round(largura / z);
H = Math.round(altura / z);
xAlvo = clamp(personagem.x - W / 2, 0, 3072 - W);
yAlvo = clamp(personagem.y - H / 2, 0, 2304 - H);
```

As fórmulas de limite acima valem quando a área visível cabe no mundo. Se o viewport for maior que o mapa, o perfil centraliza os limites finitos; não estica o cenário nem cria terreno navegável adicional.

Em movimento normal, a posição aproxima-se do alvo com `1−exp(−9·dt)`, usando `dt` em segundos. Reposicionamentos, entradas e mudanças de tamanho usam atualização imediata. Perto das bordas, a câmera para e o personagem continua se deslocando dentro da tela.

### Área visível em unidades de mundo

| Viewport CSS | Zoom 90% | Zoom 100% | Zoom 110% |
|---|---|---|---|
| 1920 × 1080 | 2133 × 1200 | 1920 × 1080 | 1745 × 982 |
| 1366 × 768 | 1518 × 853 | 1366 × 768 | 1242 × 698 |

### Limites da câmera em 100%

| Viewport CSS | Intervalo de `camera.x` | Intervalo de `camera.y` | Câmera na chegada `(1536,1808)` |
|---|---|---|---|
| 1920 × 1080 | 0…1152 | 0…1224 | `(576,1224)` |
| 1366 × 768 | 0…1706 | 0…1536 | `(853,1424)` |

Em 1920 × 1080, a chegada mostra o retângulo `x=576…2496`, `y=1224…2304`. Em 1366 × 768, mostra `x=853…2219`, `y=1424…2192`. A vila é maior que esses recortes; caminhar revela as outras regiões.

Os valores foram calculados a partir do código auditado, com a cobertura retangular da Dawn. Eles não são medições de um playtest de navegador.

## O que a prévia aproxima e o que ainda difere

A V3 usa o mesmo intervalo de zoom, arredondamento, fator de seguimento e limites retangulares. `DawnCameraProfile.fitOverview()` é uma ferramenta própria da prévia: encaixa o mapa inteiro com margem e pode usar zoom fora do intervalo manual.

O jogo real aplica `phoneMenuInset` e `nameplateCameraFocus()` em telas de retrato estreitas, deslocando o foco para acomodar seu menu e as informações do personagem. **Esse ajuste do HUD mobile real não foi reproduzido na prévia.** O foco especial da habilidade Hoya e a solução de cobertura irregular de outros mapas também pertencem ao jogo completo.

O DPR não muda a área de mundo visível. A prévia usa um backing store proporcional ao DPR, limitado a 2, enquanto o `resizeViewport()` do jogo auditado usa diretamente W e H. Portanto, o contrato de enquadramento não implica igualdade de tratamento de pixels, nitidez ou HUD em todo dispositivo.

## Norte, oeste e continuidade do mapa

**A V3 mantém o mundo finito em 3072 × 2304.** Norte e oeste continuam limitados por `y=0` e `x=0`. A aparência de terra além do recorte não cria uma extensão física, e uma trilha aberta não muda automaticamente para outro mapa.

No jogo auditado, `Navigation.walkable()` rejeita posições fora dos limites considerando o raio dos pés. A Dawn declara um retorno explícito; viagens usam `world.travel` e `world.return`. Não foi criada uma transição norte/oeste nesta prévia.

As trilhas próximas dessas extremidades ainda precisam de uma decisão de integração: terminar ou curvar dentro do mapa, com floresta/encosta/rochas e colisão coerentes, ou acompanhar uma expansão real da área. **Esse fechamento visual e físico não foi implementado na V3.** A câmera, sozinha, não elimina um término abrupto de estrada.

O limite norte também exige margem para a altura do personagem. Com a câmera em `y=0`, levar os pés quase até o topo pode cortar a cabeça; o teste de navegabilidade não avalia esse recorte visual. O acabamento futuro precisa considerar as formas de personagem e os três níveis de zoom.

## Renderizações de revisão

`Vila_Dawn_Camera_Cais.png` e `Vila_Dawn_Camera_Vila.png` foram geradas e inspecionadas em **1366 × 768, zoom 100%**, mostrando chegada e vila no perfil de acompanhamento. A visão geral continua disponível como inspeção complementar.

O vídeo `Vila_Dawn_Mar_Animado.mp4` usa um enquadramento próprio de demonstração: câmera `(1560,750)`, área de mundo 1440 × 900 e zoom `8/9`, resultando em 1280 × 800 pixels. Esse enquadramento de exportação mostra costa e árvores; não é o zoom manual inicial da exploração. As evidências de exportação estão em `VERIFICACAO.md` e `verification/video-verification.json`.

Esta comparação documenta a preparação do protótipo. Nenhuma alteração da câmera, geometria ou arte foi enviada ao jogo online.
