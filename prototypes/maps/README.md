# Atualizações modulares dos mapas — Kaizoku Idle

O [PR #422](https://github.com/Eximaq/mare-partida/pull/422), na branch `feature/atualizacao-mapas-modulares`, reúne as atualizações visuais dos mapas. **Não fazer merge enquanto o proprietário reúne os demais mapas.**

## Lobby

A pasta `lobby/` contém a prévia navegável do novo porto, com 158 objetos independentes, 18 novos tipos de arte e 67 plantas adicionais. O cenário usa os mesmos módulos ligados ao lobby em `index.html`, `ui-preview.html` e `game.js` nesta branch. Os dados de navegação, NPCs, colisões, chegada e portal permanecem preservados; a mudança é visual.

Sirva a raiz do repositório com `python -m http.server 8000` e abra `http://localhost:8000/prototypes/maps/lobby/index.html`. Os [controles da prévia](lobby/README.md), a [documentação da integração](../../docs/LOBBY-HARBOR-HD.md) e as imagens de revisão acompanham o código. A prévia não executa serviços multiplayer ou economia.

## Vila Dawn

A pasta `dawn/` contém a V4 solicitada: terreno por materiais, 124 objetos independentes, 53 plantas novas, vento suave e ondas na costa. A base V3 foi aprovada pelo proprietário; o envio da V4 neste PR foi autorizado. A atualização conjunta também acrescenta relógio de pausa, balanço dos navios e rajadas discretas de areia.

Para abrir a prévia, sirva a raiz do repositório com `python -m http.server 8000` e acesse `http://localhost:8000/prototypes/maps/dawn/index.html`.

Os fontes, sprites, manifesto de procedência, testes e registros estão em `dawn/`. A prévia usa interações locais e não modifica saves, recompensas, servidor ou o mapa ativo do jogo. O contrato para futura integração está em `dawn/INTEGRACAO.md`.

## Ilha dos Animais Raros

A pasta [`rare/`](rare/README.md) contém a prévia autoral da Ilha dos Animais Raros: terreno modular, flora, marcos e fauna em quatro atlas novos, com costa e objetos animados. A infraestrutura de câmera, navegação e ambiente vivo é compartilhada; as folhas demonstrativas de Luffy são referenciadas da Dawn sem duplicação. A composição permanece em revisão, sem ativação da geometria no jogo online e sem merge. O [contrato de integração](rare/INTEGRACAO.md) preserva os IDs, a chegada, o retorno e os encontros autoritativos de `rare`.

Para abrir, sirva a raiz do repositório e acesse `http://localhost:8000/prototypes/maps/rare/index.html`.

## Arlong Park

A pasta [`arlong/`](arlong/README.md) contém a prévia do parque com 120 objetos, 15 tipos de sprites e seis materiais em cinco PNGs novos. A apresentação está integrada ao jogo nesta branch; a geometria original, as colisões, os IDs e os encontros permanecem preservados. Água, palmeiras, vegetação, bandeiras, redes e braseiros têm animação. A [documentação da integração](../../docs/ARLONG-PARK-LIVING.md) distingue a renderização Canvas verificada dos testes de navegador ainda não executados localmente.

Para abrir, sirva a raiz do repositório e acesse `http://localhost:8000/prototypes/maps/arlong/index.html`.

## Padrão para os próximos mapas

A mesma branch também contém a [prévia da Cidade das Conchas](conchas/README.md), acrescentada em um lote separado e preservada por esta atualização do lobby.

Os próximos mapas podem seguir a estrutura `prototypes/maps/<id>/` e o [padrão de ambiente vivo](../../docs/MAPAS-AMBIENTE-VIVO.md): água, folhagem, tecido, navios, fogo, fumaça e areia usam movimentos suaves adequados a cada cenário. As prévias não são workspaces do projeto. O lobby já tem ligação com o renderer do jogo nesta branch; a Dawn continua separada do mapa ativo.

Validação da Dawn: `npm --prefix prototypes/maps/dawn install` e `npm --prefix prototypes/maps/dawn test`.

Validação focada do lobby: `node --test tests/world-ambient-motion.test.cjs tests/lobby-harbor.test.cjs tests/lobby-harbor-integration.test.cjs tests/lobby-map.test.cjs`.

## Loguetown

A [prévia de Loguetown](loguetown/README.md) usa os mesmos módulos ligados ao jogo nesta branch. São 177 objetos independentes, 36 sprites e nove materiais gerados exclusivamente para a cidade, com praça de execução, comércio, jardins e porto animados. As rotas e encontros existentes são preservados. Abra `/prototypes/maps/loguetown/` a partir da raiz servida. Consulte [integração e verificação](../../docs/LOGUETOWN-LIVING.md). Sem merge ou publicação.

## Desafio das Sete Lâminas

A [prévia da arena](seven-blades/README.md) usa a apresentação integrada a `arena-espadachins`: 87 objetos independentes, 12 tipos de sprites originais e seis materiais. Pinheiros, plantas, estandartes, braseiros, mar e areia usam o padrão de ambiente vivo. As 12 entradas, os 38 colisores e o centro de duelo permanecem preservados. Mihawk aparece na prévia somente como referência de escala; o jogo mantém o chefe diário definido pelo evento. Abra `/prototypes/maps/seven-blades/` a partir da raiz servida e consulte a [integração e verificação](../../docs/SEVEN-BLADES-HD.md). Sem merge ou publicação.

## Thriller Bark

A [prévia de Thriller Bark](thriller/README.md) usa os mesmos módulos visuais ligados aos quatro destinos no jogo: 238 objetos, 36 tipos de sprite e nove materiais em cinco folhas exclusivas e dois sprites HD das mansões. Água, vegetação, tecidos, luzes, aparições e névoa compartilham o relógio ambiental; 188 objetos recebem animação ou emissão. O seletor de caçada apresenta os seis slots de cada destino sem alterar os 24 encontros, níveis, colisões ou saves. Abra `/prototypes/maps/thriller/` a partir da raiz servida. Consulte [integração, contratos e verificação](../../docs/THRILLER-BARK-LIVING.md). Sem merge ou publicação.
