# Alubarna — apresentação modular e mundo vivo

Atualização visual para os cinco destinos de Alubarna no [PR #422](https://github.com/Eximaq/mare-partida/pull/422), com arte própria, terreno por materiais e objetos independentes. O palácio, o portão, a torre do relógio, o mercado e a vegetação seguem a identidade de Alubarna e o padrão HD dos mapas modulares do projeto. A composição adapta esses marcos ao piso já navegável do jogo.

O renderer `MareAlubarnaLiving` destina-se aos mapas `alubarna-01` a `alubarna-05`. Esta integração visual na branch não significa merge ou publicação no jogo online. O PR permanece aberto enquanto as atualizações de mapas são reunidas.

## Contratos preservados

| Contrato | Valor |
|---|---|
| Mapas / áreas persistidas | `alubarna-01` a `alubarna-05` |
| Fonte geométrica | `MareMapExportData.alubarna`, em `alubarna-city-map-data.js` |
| Mundo / navegação | 3072 × 2304 unidades, origem (0, 0), célula de 16 unidades |
| Chegada | (1536, 1536) |
| Retorno | ID `return`, posição (1536, 2112), raio 48 |
| Setores | `entrada`, `mercado`, `praca`, `bairro`, `palacio` |
| Encontros | Dez por destino, cinquenta ao todo |

| Destino | Acesso / recomendação | Monstro | Nível |
|---|---|---|---:|
| `alubarna-01` | 50 / 50–55 | Puppu | 53 |
| `alubarna-02` | 55 / 55–60 | Miss Valentine | 58 |
| `alubarna-03` | 60 / 60–65 | Miss Merry Christmas | 63 |
| `alubarna-04` | 65 / 65–70 | Miss Double Finger | 68 |
| `alubarna-05` | 70 / 70–75 | Mr.1 | 75 |

Os IDs, posições, atributos, loot, respawns, saves e progresso de caçada permanecem no contrato existente. Não há nova migração, concessão de itens ou alteração de economia. Os seis polígonos de piso e as 25 bases físicas continuam definidos pelo módulo autoritativo. O corredor do portão sul, as escadas do palácio e a escadaria nordeste precisam permanecer visíveis e transitáveis; a abertura do arco conserva transparência para a oclusão do personagem.

## Renderer e assets

| Arquivo | Responsabilidade |
|---|---|
| `alubarna-living-data.js` | Composição visual e referências dos objetos |
| `alubarna-living-terrain.js` | Materiais e camadas estáticas do terreno |
| `alubarna-living-world.js` | Carga, estado, desenho, profundidade e ambiente |
| `assets/alubarna-city/modular-hd/atlas.json` | Metadados e recortes dos PNGs |

O pacote visual contém `alubarna-palace.png`, `alubarna-architecture.png`, `alubarna-materials.png`, `alubarna-flora.png` e `alubarna-props.png`. A pintura histórica em `royal-capital/scene-hd.png`, as fontes anteriores, as capas e os sprites dos monstros são preservados. O código compartilhado de câmera, navegação e movimento ambiental é infraestrutura necessária; a nova arte do cenário não depende de reaproveitar objetos de outro mapa.

Os hooks de `game.js` cobrem preparação da região, fundo, fila de profundidade, silhueta do personagem, estado de carga e efeitos de primeiro plano. Os três módulos novos também entram em `index.html`, `ui-preview.html` e na lista de publicação de `tools/build_pages.py`.

O tempo do renderer é expresso em **segundos**. O movimento ambiental usa o loop do jogo e respeita a preferência de movimento reduzido. As bases físicas ficam fixas: tecido, folhas e efeitos locais podem se mover sem deslocar obstáculos ou encontros. O [padrão de ambiente vivo](MAPAS-AMBIENTE-VIVO.md) define os cuidados de pausa, ancoragem e desenho restrito ao viewport.

As referências temáticas consultadas incluem a [apresentação oficial de Alabasta em ONE PIECE ODYSSEY](https://en.bandainamcoent.eu/one-piece/news/one-piece-odyssey-the-full-story-of-alabasta), o [episódio 112 em ONE PIECE.com](https://one-piece.com/anime/112/index.html), consultado por indexação, e uma vista aérea de Alubarna encontrada na busca de imagens. A planta é adaptada para este projeto, sem incorporar pixels das referências. Prompts exatos, hashes e procedência estão em `assets/alubarna-city/modular-hd/provenance.json`.

## Verificação do contrato

```bash
node --test tests/alubarna-living-integration.test.cjs
```

O teste verifica os cinco destinos e seus cinquenta encontros, conectividade, assinaturas autoritativas, ordem de carregamento/publicação e execução dos hooks reais de `game.js` com a fronteira do renderer isolada. A revisão Canvas e o playtest no navegador são verificações separadas; os resultados efetivamente observados devem acompanhar a entrega.

Baseline medida no commit `0e01dc2`:

```text
Mundo:   3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f
Batalha: 32369c4e9fa8c20614816be05d8f9f95a7f17d896b565691a82699389b85b318
```

`alubarna-city-map-data.js`, `world-map-exports.js` e as demais fontes incluídas nessas assinaturas devem permanecer inalterados nesta atualização visual. Os hashes históricos em [ALUBARNA-HD.md](ALUBARNA-HD.md) pertencem a uma entrega anterior.

## Composição entregue

São **100 objetos independentes**, com **19 tipos de sprites e seis materiais inéditos em cinco PNGs**. Doze árvores e 48 plantas conectam jardins, mercado e muralhas. Oito peças de tecido, quatro braseiros, duas cisternas e rajadas discretas compartilham o relógio ambiental. Troncos, mastros, cerâmica e pavimento permanecem estáveis. Terreno, recortes e a máscara do arco são preparados uma vez e convertidos em imagens imutáveis.

A prévia em `prototypes/maps/alubarna/index.html` utiliza o renderer integrado, navegação real, câmera em 100% com zoom de 90–110%, visão geral, teclado, clique/toque e controle direcional. O seletor permite revisar os cinco destinos sem alterar contas ou progresso. Os exports entregues separadamente são HTML autossuficiente, imagem 3072×2304 e vídeo H.264 de 12 segundos, 24 fps, 1280×960.

## Verificação desta entrega

Após conciliar as atualizações de Alabasta (`75db4ff`) e Enies Lobby (`036d75d`), **76/76 testes passaram**, zero falhas e zero ignorados: sete do renderer, sete da integração de Alubarna, oito do ambiente compartilhado e regressões do lobby, Baratie, Syrup, Loguetown, Alabasta e Enies Lobby. Os onze arquivos de teste foram conferidos como presentes antes da execução no checkout seletivo.

```bash
node --test tests/alubarna-living.test.cjs tests/alubarna-living-integration.test.cjs tests/world-ambient-motion.test.cjs tests/lobby-harbor-integration.test.cjs tests/baratie-living-integration.test.cjs tests/syrup-modular-integration.test.cjs tests/loguetown-living-integration.test.cjs tests/alabasta-living-integration.test.cjs tests/alabasta-living-adapter.test.cjs tests/alabasta-living-package.test.cjs tests/enies-living-integration.test.cjs
node tools/review-alubarna/verify.cjs
node tools/review-alubarna/render.cjs /caminho/saida --video
node tools/review-alubarna/package.cjs /caminho/saida
node tools/review-alubarna/verify-package.cjs /caminho/saida/Alubarna.html
```

As **12 verificações com PNGs reais** passaram: animação de folhagem/tecido/fogo/água; partes rígidas imóveis; abertura do arco com alfa zero; pilares opacos; pausa/retomada sem salto; recortes da praça e do portão mobile com diferença exata zero contra a visão integral. A máscara do arco passou a ser preparada uma vez após a comparação detectar antialias variável por câmera.

Renderizações Canvas foram inspecionadas em 3072×2304, 1536×1152, 1366×768 e 393×852. O vídeo tem 288 quadros. O HTML incorpora onze imagens e onze módulos, inicializou o renderer a partir de diretório vazio e não fez requisições externas. Os resultados estão em `docs/review/alubarna/`.

**Limites observados:** o playtest real de navegador permanece pendente; `agent-browser` não está instalado e o launcher Chromium não possui o executável `/usr/lib/chromium/chromium`. O smoke com DOM simulado e Canvas real valida controladores, mas não confirma layout CSS ou gestos em um navegador. O build global `python tools/build_pages.py` interrompe antes da montagem por `build_portal` ausente neste checkout seletivo; a inclusão dos módulos nas listas reais do builder e os caminhos dos assets foram verificados separadamente. Não houve sessão multiplayer, merge ou deploy nesta entrega.
