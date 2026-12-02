# Cidade das Conchas — contrato de integração

## Escopo deste pacote

Este diretório contém uma prévia modular e animada da Cidade das Conchas para avaliação no PR #422, seguindo o padrão visual da Vila Dawn V4. O mapa, as colisões locais, as animações e o personagem demonstrativo são executados pela própria prévia. Adicionar este pacote ao PR não substitui o mapa usado pelo jogo online.

O pacote não altera os módulos de produção, os encontros, os saves, as recompensas ou o estado do servidor. As interações demonstrativas não executam operações de inventário ou economia. Não há migração de banco de dados neste diretório.

## Contrato observado no jogo

Fonte consultada: `Eximaq/mare-partida`, commit `cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec`, especialmente [conchas-marine-map-data.js](../../../conchas-marine-map-data.js), [conchas-marine-world.js](../../../conchas-marine-world.js), [world-map-exports.js](../../../world-map-exports.js), [archipelago.js](../../../archipelago.js) e [hunt-system.js](../../../hunt-system.js).

| Campo | Valor do mapa ativo no código consultado |
|---|---|
| Área persistida | `swamp` |
| ID do mundo e destino do arquipélago | `conchas` |
| Nome | Cidade das Conchas |
| Dimensões | 3072 × 2304 unidades |
| Origem | (0, 0) |
| Célula de navegação | 16 unidades |
| Chegada | (1536, 1968) |
| Retorno | ID `return`, posição (1536, 2112), raio 48 |
| Zona segura de chegada | Centro (1536, 1968), raio 140 |
| Faixa recomendada | Níveis 5–10 |
| Encontros | Oito Helmeppo de nível 8, sem chefe regional |
| Fundo atual | `assets/conchas-marine/shells-town/scene-hd.png` |

As coordenadas abaixo pertencem ao mapa atual. São referência para uma futura migração e não uma declaração de que a nova composição já foi implantada.

### Setores persistentes

| ID | Nome atual | X | Y |
|---|---|---:|---:|
| `areia-sul` | Entrada da Marinha | 1536 | 1820.29 |
| `caminho-central` | Pátio Sul | 1536 | 1332.33 |
| `ruas-do-porto` | Pátio Oeste | 842.25 | 1003.49 |
| `praca-das-conchas` | Praça de Zoro | 2221.26 | 984.40 |

### Oito posições de encontro

| ID | X | Y |
|---|---:|---:|
| `swamp-areia-sul-0` | 1398.10 | 1835.14 |
| `swamp-areia-sul-1` | 1684.51 | 1839.38 |
| `swamp-caminho-central-0` | 1232.62 | 1292.02 |
| `swamp-caminho-central-1` | 1854.23 | 1294.14 |
| `swamp-ruas-do-porto-0` | 685.26 | 912.27 |
| `swamp-ruas-do-porto-1` | 984.40 | 1088.35 |
| `swamp-praca-das-conchas-0` | 2070.63 | 891.05 |
| `swamp-praca-das-conchas-1` | 2416.44 | 1098.96 |

Essas posições vêm de `source.slots` do mapa ativo. As coordenadas históricas inscritas em outros catálogos não substituem esse remapeamento.

## Geometria, câmera e profundidade

O piso atual conecta pátio da Marinha, portão aberto, passeio da orla e píer. Mar, faces do cais, bases sólidas das construções e terreno exterior às muralhas ficam fora da navegação. A cruz de Zoro tem uma base física pequena, distinta de sua altura visual.

A prévia deve conservar a escala 3072 × 2304 e tratar chegada, retorno, setores e marcos como dados explícitos. A disposição artística pode mudar; por isso, a compatibilidade com posições antigas precisa ser validada antes de qualquer promoção. Toda rota deve ter limites visuais e físicos coerentes, inclusive nas extremidades norte e oeste, com espaço para a altura do personagem.

O jogo usa `MareWorld.Camera`, em `world-system.js`, com enquadramento limitado à cobertura visual, acompanhamento e suavização. O perfil demonstrativo deriva da Vila Dawn: zoom manual de 90% a 110% e visão geral separada. Ele não comprova equivalência com o deslocamento adicional do HUD mobile real.

Na produção atual, `drawBackground()` encaminha Conchas a `MareMapExports.ground()`, que chama `MareConchasMarine.ground()`. A rota retorna antes do renderer legado `conchas-renderer.js`. A cena completa é hoje uma pintura; `world-depth.js` redesenha suas silhuetas somente para ocluir atores.

Uma versão modular integrada deve desenhar terreno e água separados, e todos os objetos visíveis na fila de profundidade ordenada pelos pés. Não deve depender da condição antiga de oclusão para mostrar objetos nem manter cópias estáticas das árvores sob suas versões animadas. A carga também precisa respeitar `prepare()`, `state()` e o contrato `complete`/`naturalWidth` usado pelo indicador de cena do jogo.

## Animação no loop existente

O jogo já possui `requestAnimationFrame`; a integração deve reutilizá-lo. `world.time` está em segundos; os efeitos derivados da prévia da Dawn recebem milissegundos. A conversão deve ser explícita.

Água, espuma e reflexos devem respeitar a máscara que exclui terra e píer. Árvores, plantas, bandeiras e barcos devem manter seus pivôs durante a animação. Os efeitos devem limitar o desenho à área visível, reutilizar superfícies e máscaras, restaurar o estado do Canvas e respeitar `ambientReduced()` do jogo. Movimento ambiental não deve alterar colisões ou IA de combate.

## Promoção futura ao runtime

Antes de substituir o mapa ativo:

1. Converter a composição aprovada para a geometria compartilhada cliente/servidor, preservando `swamp`, `conchas`, os quatro setores e os oito IDs de encontro.
2. Conferir chegada, retorno, setores, marcos, bases sólidas e caminhos conectados; preservar níveis, drops, recompensas e progresso.
3. Adaptar renderer, profundidade, relógio, movimento reduzido, carga e publicação dos assets; manter os arquivos de arte anteriores.
4. Criar migração aditiva e idempotente para a geometria anterior, sem editar migrações aplicadas nem apagar saves. Reposicionar apenas personagens cuja posição anterior deixe de ser válida.
5. Verificar navegação, entrada/saída, recarga, câmera, oclusão e controles em desktop e viewport estreito no jogo real.

`world-catalog.cjs` e `world-battle.cjs` incluem `conchas-marine-map-data.js` em suas assinaturas de fontes. Mesmo uma alteração textual apenas visual nesse arquivo muda os hashes. A compatibilidade deve ser tratada junto da promoção; este pacote isolado não modifica essas fontes.

Resultados de testes e inspeções da prévia devem constar em `VERIFICACAO.md`. Eles não equivalem a teste do jogo online, migração aplicada, merge ou publicação em produção.
