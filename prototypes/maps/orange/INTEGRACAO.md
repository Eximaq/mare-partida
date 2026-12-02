# Orange Town — contrato de integração

## Escopo deste pacote

Este diretório contém uma prévia modular e animada de Orange Town para avaliação no PR #422. A câmera, o terreno por materiais e a separação de objetos seguem a estrutura das prévias de Vila Dawn e Cidade das Conchas; a composição e os elementos de identidade devem corresponder a Orange Town. Reutilizar o renderer não transforma quartel da Marinha, Zoro ou outras construções específicas de Conchas em referências adequadas para esta cidade.

A prévia executa suas próprias colisões, animações, exploração e interações locais. A inclusão deste pacote no PR não substitui a geometria do jogo online, aplica migrações ou altera contas, saves, encontros, recompensas ou inventário. A aprovação visual e a promoção ao runtime são etapas distintas. Não há merge ou publicação em produção por meio deste diretório.

## Fonte e identificadores do jogo atual

Contrato conferido no código de `Eximaq/mare-partida`, commit `5c23bee34b9904bc9df084d5fc3df86b334e9f0c`: [orange-town-map-data.js](../../../orange-town-map-data.js), [orange-town-world.js](../../../orange-town-world.js), [archipelago.js](../../../archipelago.js), [hunt-system.js](../../../hunt-system.js) e [monster-behavior.js](../../../monster-behavior.js).

| Campo | Valor no código consultado |
|---|---|
| Área persistida | `orange` |
| ID do mundo | `orange` |
| Destino do arquipélago | `orange-town` |
| Nome | Orange Town |
| Dimensões | 3072 × 2304 unidades |
| Origem / célula de navegação | (0, 0) / 16 unidades |
| Chegada | (1536, 1712) |
| Retorno | ID `return`, (1536, 1984), raio 48 |
| Zona segura | Centro (1536, 1712), raio 140 |
| Acesso / faixa recomendada | Nível mínimo 11 / níveis 11–15 |
| Encontros | Dez posições: cinco Mr. 3 e cinco Cabaji, nível 13 |
| Chefe regional | Nenhum |
| Fundo ativo | `assets/orange-town/port-town/scene-hd.png` |

`orange-town` é o ID da viagem; não deve substituir `orange` nos saves ou no mapa. Os inimigos atuais fazem parte do contrato do jogo, mesmo quando uma referência artística à cidade destaca outros personagens.

### Cinco setores persistentes

| ID | Nome atual | X | Y |
|---|---|---:|---:|
| `cais` | Cais de Orange Town | 2070.63 | 1559.34 |
| `rua` | Rua de Chouchou | 676.77 | 1217.77 |
| `praca` | Praça da Fonte | 1376.88 | 918.63 |
| `armazens` | Armazéns do Porto | 2393.10 | 1376.88 |
| `jardins` | Jardim do Bairro Alto | 1669.66 | 303.38 |

### Dez posições de encontro

| ID | Tipo | X | Y |
|---|---|---:|---:|
| `orange-cais-0` | Mr. 3 | 1062.90 | 1572.07 |
| `orange-cais-1` | Cabaji | 2344.31 | 1595.40 |
| `orange-rua-0` | Mr. 3 | 600.40 | 1124.42 |
| `orange-rua-1` | Cabaji | 651.31 | 1429.92 |
| `orange-praca-0` | Mr. 3 | 1353.55 | 712.84 |
| `orange-praca-1` | Cabaji | 2106.70 | 829.52 |
| `orange-armazens-0` | Mr. 3 | 2348.55 | 1071.38 |
| `orange-armazens-1` | Cabaji | 2526.76 | 1410.83 |
| `orange-jardins-0` | Mr. 3 | 1468.11 | 227.01 |
| `orange-jardins-1` | Cabaji | 1771.49 | 311.87 |

As posições são as de `source.slots` do mapa ativo; os tipos vêm dos IDs correspondentes em `monster-behavior.js`. Coordenadas antigas desse catálogo são remapeadas pelo layout e não devem substituir esta referência. As tabelas documentam o mapa atual, não a implantação da nova composição.

## Geometria e identidade de Orange Town

No mapa atual, o porto e o píer se conectam às ruas, à praça da fonte, à loja Pet Food da Rua de Chouchou e aos armazéns. Uma escadaria central liga a cidade ao bairro elevado; muros de contenção não são atalhos caminháveis entre alturas. A cena também contém a área de Buggy. Mar, barcos, faces do cais, bases de edifícios e muros permanecem fora do piso navegável.

A nova composição deve oferecer aproximações livres aos seus marcos e conectar chegada, retorno e setores. Preservar as dimensões do mundo não prova compatibilidade com posições anteriores: mudanças nas bases físicas ou no contorno de terra exigem conferência de navegação antes de qualquer promoção.

O layout atual também define `materialAreas` e `surfaceAt()`: o píer é `madeira`, o restante do piso é `cimento`, e posições sem piso retornam `null`. Uma futura substituição precisa considerar esse contrato e preservar os consumidores de áudio existentes. Este pacote de revisão não altera áudio ou ações de combate do jogo.

## Renderização e animação

A rota ativa é `game.js:drawBackground()` → `MareMapExports.ground()` → `MareOrangeTown.ground()`. Ela retorna antes do renderer legado de Orange Town. A implementação atual desenha uma pintura completa, e `world-depth.js` redesenha silhuetas somente quando é necessário ocluir atores.

Para promover um mapa modular, terreno e água devem ficar separados dos objetos. Todos os objetos visíveis precisam entrar na fila de profundidade pelos pés, sem depender da condição antiga de oclusão e sem duplicar sprites já pintados no chão. O carregamento deve respeitar `prepare()`, `state()` e os campos `complete`/`naturalWidth` consultados pelo jogo.

O jogo já usa `requestAnimationFrame`; não deve receber um segundo loop independente. `world.time` usa segundos e os módulos da prévia recebem milissegundos. Converter explicitamente, preservar os pivôs e restaurar o estado do Canvas. Ondas e reflexos precisam excluir terra e píer; vento e efeitos ambientais devem limitar o desenho ao trecho visível e respeitar `ambientReduced()` quando integrados. O movimento visual não altera colisões, spawns ou IA.

A câmera demonstrativa segue o perfil retangular de Dawn/Conchas, com limites finitos e visão geral separada. A apresentação do HUD e o deslocamento adicional do mobile no jogo real precisam de verificação própria; uma imagem do Canvas não confirma esse comportamento.

## Promoção futura

1. Converter a composição aprovada para os dados compartilhados cliente/servidor, mantendo `orange`, `orange-town`, os cinco setores e os dez IDs de encontro.
2. Conferir chegada, retorno, caminhos, escadas, muros e bases; preservar níveis, drops, áudio, recompensas e progresso.
3. Adaptar renderer, profundidade, carga, relógio, movimento reduzido e build de assets, mantendo as imagens anteriores.
4. Criar compatibilidade aditiva e idempotente com a geometria anterior, sem editar migrações aplicadas ou apagar saves. Reposicionar somente personagens cuja posição deixe de ser válida.
5. Verificar entrada, exploração, combate, retorno, recarga, oclusão, câmera e controles em desktop e viewport estreito no jogo real.

`orange-town-map-data.js` participa das assinaturas de fontes de `world-catalog.cjs` e `world-battle.cjs`; até alterações apenas textuais nesse arquivo mudam os hashes. O código de batalha já possui `reanchorOrangeMobs()` e `upgradeOrangeGeometry()`, que também devem ser considerados na promoção. O pacote isolado não modifica essas fontes.

## Limite das evidências

Resultados desta prévia devem ser registrados a partir das execuções atuais em `verification/` e resumidos no `README.md`. Não copiar contagens de testes, coordenadas, nomes de arquivos ou afirmações de validação de Dawn/Conchas. Renderizações com Canvas comprovam as imagens exportadas; não equivalem a playtest de navegador, HUD DOM validado, migração aplicada, merge ou publicação online.
