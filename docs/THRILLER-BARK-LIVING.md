# Thriller Bark — ilha modular e ambiente vivo

Esta atualização visual do PR #422 atende aos quatro destinos existentes de Thriller Bark. Terreno, arquitetura, vegetação e objetos decorativos recebem uma composição própria, desenhada em camadas independentes; as regras de viagem, combate, colisão e persistência continuam usando o catálogo autoritativo existente.

## Direção de arte e referências

A direção de arte usa a [página oficial do arco Thriller Bark](https://one-piece.com/story/thriller_bark/index.html) e as páginas oficiais dos [episódios 339](https://one-piece.com/anime/339/index.html) e [340](https://one-piece.com/anime/340/index.html) como referências temáticas. A ambientação combina a entrada em forma de boca, o fosso e sua ponte estreita, mansões góticas, igreja, cemitério, bosque retorcido e o jardim de Perona. A composição atende à geografia jogável do projeto; não se apresenta como reprodução exata da planta do anime.

Os pixels de cenário são novos. As referências orientam linguagem arquitetônica e atmosfera; não são usadas como texturas ou recortes. Os sprites de combate aprovados continuam sendo os mesmos personagens do jogo, sem duplicação de suas folhas no pacote de cenário.

O pacote em `assets/thriller-bark/living-island/` contém **sete PNGs**: cinco folhas e dois sprites HD individuais para as grandes mansões, com **36 tipos de sprite** e **nove materiais**. `atlas.json` registra dimensões e recortes individuais.

A composição contém **238 objetos independentes**, incluindo **84 plantas adicionais**. **188 objetos têm animação ou emissão ambiental**: 187 possuem movimento ou efeito definido e uma mansão adicional emite fumaça. Os sete arquivos, seus tamanhos, dimensões e SHA-256 estão registrados em `assets.manifest.json` e `asset-register.csv`; os cinco prompts iniciais e dois refinamentos HD estão em `generation-prompts.json`.

| Folha | Resolução | Conteúdo |
| --- | --- | --- |
| `thriller-architecture.png` | 1536 × 1024 | Capela, portão, mausoléu e casa assombrada; primeiras versões das mansões preservadas na folha |
| `thriller-nature.png` | 1254 × 1254 | 9 tipos: árvores, raízes, vegetação, rocha e cogumelos |
| `thriller-props.png` | 1536 × 1024 | 12 tipos: sepulturas, cercas, lanternas, âncora, mobiliário e objetos de pátio |
| `thriller-details.png` | 1536 × 1024 | 9 tipos: tecidos, barco, aparições, morcego, hera, velas e placa |
| `thriller-materials.png` | 1254 × 1254 | 9 superfícies originais |
| `thriller-mast.png` | 1024 × 1536 | Mansão do mastro em resolução própria |
| `thriller-hogback.png` | 1536 × 1024 | Mansão de Hogback em resolução própria |

Os dois sprites individuais mantêm o desenho criado para esta entrega e substituem os recortes menores no renderer. A revisão visual identificou suavidade excessiva nas mansões ampliadas; os refinamentos HD conservam IDs, posições dos pés e colisões, com mais detalhe na escala normal de jogo.

O terreno tem nove materiais próprios: mar, solo, musgo, caminho de pedra, pátio, madeira, terra de cemitério, ruínas e fosso. Nove vias desenhadas conectam os marcos; seis áreas de material distinguem jardim, bosque, cemitério, igreja, fundação da mansão e pátio central. A ponte permanece estreita e rodeada de água; o espaço livre da boca continua alinhado com a rota original.

## Movimento e leitura do cenário

- Reflexos e ondulações permanecem no mar e no fosso; a máscara de água exclui terra, entrada e ponte.
- Vegetação recebe movimento suave acima das bases; fachadas e fundações permanecem estáveis.
- Vela, estandartes e hera se movimentam junto aos pontos de fixação.
- Lanternas, braseiros e velas têm luz ou chama; braseiros emitem fumaça localizada.
- A fonte tem jatos, gotas e ondulações próprias.
- Barcos oscilam no fosso; aparições flutuam e morcegos batem as asas em regiões locais.
- Faixas de névoa baixa e folhas esparsas completam o primeiro plano com baixa opacidade.

Esses movimentos usam o relógio ambiental compartilhado do jogo, em segundos. Pausa, página oculta e preferência por movimento reduzido congelam a pose vigente; retomar a animação não acumula o tempo parado. As aparições e os morcegos decorativos não entram no catálogo de inimigos nem concedem recompensas.

## Integração visual

| Responsabilidade | Arquivo |
| --- | --- |
| Costa, superfícies, vias e áreas especiais | `thriller-living-data.js` |
| Materiais e cache do terreno | `thriller-living-terrain.js` |
| Atlas, objetos e posições | `thriller-living-objects.js` |
| Carregamento, animações e desenho | `thriller-living-world.js` |
| Fila de profundidade e silhuetas | `world-depth.js` |
| Pré-carregamento, estado visual e camadas do mundo | `game.js` |
| Dependências e empacotamento | `index.html`, `ui-preview.html`, `tools/build_pages.py` |

O runtime `MareThrillerLiving` atende `thriller-bark` e os quatro IDs de destino. O tipo de objeto `thriller-living` entra na fila real de profundidade: os elementos são desenhados mesmo sem um personagem próximo, e a máscara da silhueta só considera objetos que estejam à frente do personagem. Os estados `loading`, `failed` e `ready` representam o conjunto novo de recursos.

O cache do terreno usa chunks nativos de 512 pixels e mantém no máximo 24. O desenho recorta os chunks pela câmera, preserva o padrão dos materiais em coordenadas do mundo e não depende da ordem de visita às regiões. O terreno é estático; a animação ambiental é aplicada em camadas próprias.

## Contrato preservado

| Destino persistido | Faixa recomendada | Encontro | Nível do monstro | Slots |
| --- | --- | --- | --- | --- |
| `thriller-bark-01` | 114–117 | Absalom | 114 | 6 |
| `thriller-bark-02` | 118–121 | Perona | 118 | 6 |
| `thriller-bark-03` | 122–126 | Ryuma | 122 | 6 |
| `thriller-bark-04` | 127–130 | Oars | 127 | 6 |

O nível mínimo de cada faixa continua sendo a condição de acesso; o limite superior é uma recomendação e não impede viajar. Gecko Moria permanece na masmorra já existente e não é acrescentado aos encontros deste mapa.

Todos os destinos compartilham o mundo de **3840 × 4992** unidades, com células de navegação de **16** unidades e grade de **240 × 312**. Chegada e retorno permanecem em **(1896, 4822)**; o retorno tem raio 40 e a zona segura tem raio 48. Os **123 objetos autoritativos**, **124 colisores** e **24 IDs de slot** permanecem no contrato original. Os objetos visuais novos não são inseridos nas listas físicas ou nos spawns.

| Marco de navegação | Coordenadas |
| --- | --- |
| Entrada da boca | (1896, 4718) |
| Ponte | (1883, 4196) |
| Pátio | (1889, 3198) |
| Hogback | (1889, 2852) |
| Mansão do mastro | (1896, 1798) |
| Jardim | (2951, 2281) |
| Igreja | (2895, 3305) |
| Cemitério | (932, 3279) |
| Cripta | (1264, 3439) |
| Casa assombrada | (664, 2488) |
| Bosque morto | (1163, 2085) |

As seis posições de encontro, em ordem, continuam em (1889, 3198), (1889, 2852), (1896, 1798), (2951, 2281), (932, 3279) e (1163, 2085). Cada destino mantém seus IDs de slot terminados em `-0` a `-5`.

`late-archipelago-map-data.js`, `late-archipelago-world.js`, `world-map-exports.js`, `world-system.js` e `archipelago.js` preservam o conteúdo da base. Esses arquivos participam do hash do catálogo usado no servidor; por isso a seleção do renderer novo ocorre nas camadas visuais. O hash continua:

`3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f`

Nenhuma migração de save é necessária. As capas de viagem, o mapa pintado histórico e sua procedência permanecem no repositório. O fluxo visual novo carrega seus próprios atlas e não usa a pintura histórica como fundo.

## Prévia navegável

Sirva a raiz com `python3 -m http.server 8080` e abra `/prototypes/maps/thriller/`. A prévia usa os mesmos módulos de cenário ligados ao jogo e a navegação real de 16 unidades. O seletor de caçada mantém a posição de Luffy e troca os seis marcadores entre Absalom, Perona, Ryuma e Oars.

WASD/setas e o direcional de toque controlam a caminhada. Clique ou toque no chão ou minimapa solicita uma rota válida. O zoom começa em 100%, limitado a 90–110%; visão geral, minimapa e ambiente têm controles próprios. As visitas rápidas à entrada, ao cemitério, à mansão de Hogback e ao jardim de Perona são identificadas como recursos da prévia, com posições validadas pela navegação.

Luffy usa as folhas e os pivôs aprovados em `prototypes/maps/dawn/assets/luffy/`, sem duplicação de arquivos. Os marcadores de caçada representam os slots reais; a prévia não executa combate, economia, saves ou sessão multiplayer. O guia de controles e arquitetura está em [prototypes/maps/thriller/README.md](../prototypes/maps/thriller/README.md).

## Verificação de integração

Os comandos de Canvas exigem `@napi-rs/canvas` disponível no Node. A exportação de vídeo também usa `ffmpeg` e `ffprobe`.

```bash
node --test tests/thriller-living-*.test.cjs tests/world-ambient-motion.test.cjs prototypes/maps/thriller/tests/controls.test.cjs
node tools/thriller-living/verify-preview.cjs
node tools/render-thriller-living.cjs --stills-only
node tools/render-thriller-living.cjs
```

Os 12 testes de integração exercitam as funções reais de catálogo, navegação, profundidade e seleção visual do jogo. A cobertura inclui os quatro destinos, os 24 encontros, os 11 marcos acessíveis, chegada, retorno, níveis, colisores, hash de persistência, imutabilidade da origem, estados de carregamento, desenho dos objetos, silhueta, ordem das camadas, pré-carregamento de monstros, execução da cadeia de scripts das duas entradas HTML e exportação dos módulos pelo builder de Pages.

Os testes das funções de desenho usam Canvas real com dependências controladas nos limites de carregamento. A verificação das entradas HTML executa seus scripts em um contexto JavaScript, sem simular um navegador completo. Nenhuma dessas verificações deve ser descrita como playtest de CSS, gestos ou multiplayer em navegador.

Antes do rebase, passaram **47 testes focais**, sem falhas ou ignorados: integração (12), objetos (3), terreno (8), runtime (8), controles da prévia (8) e movimento compartilhado (8). Também passaram os **37 testes existentes de integração** de Arlong (5), Baratie (8), lobby (7), Loguetown (10) e Syrup (7), totalizando 84 testes naquela etapa.

Depois do rebase que incorporou Alabasta, Enies Lobby, Alubarna, Impel Down e Sete Lâminas, a revisão `655dfa90c539589903712022c572ebaeef9deb80`, sobre `d622812aa53176b5b572390786649a77a5d6b3a6`, passou **83/83 testes de integração**: Thriller Bark (12), Alabasta (6), Arlong (5), Baratie (8), lobby (7), Loguetown (10), Syrup (7), Enies Lobby (9), Alubarna (7), Impel Down (6) e Sete Lâminas (6). Nenhum cenário falhou e nenhum teste foi ignorado. Thriller Bark foi executado com `node --test`; os outros testes foram lidos de `HEAD` e compilados intactos em memória, cada arquivo em processo Node isolado e com seu caminho original, usando os hooks reais após a resolução dos conflitos.

A cobertura acumulada corresponde a **118 testes únicos**: 47 focais pré-rebase mais 83 integrações pós-rebase, descontando os 12 testes de Thriller Bark repetidos. As rodadas anteriores de integração são subconjuntos dessa rodada final e não entram novamente na contagem. Os testes focais e os quatro módulos de Thriller Bark conservaram seus hashes durante os rebases. [tests-verification.json](review/thriller-living/tests-verification.json) distingue as etapas, registra a revisão testada e os hashes do runtime, e preserva os limites da verificação.

### Prévia e evidências visuais

A prévia passou com **Node, adaptador DOM e Canvas real** em **1366 × 900** e **390 × 844**. O ensaio carregou os sete PNGs do cenário e seis folhas existentes de Luffy, verificou os 238 objetos, as quatro caçadas, teclado, rotas por ponteiro e minimapa, handlers direcionais de toque, liberação de entrada, zoom, visão geral, pausa e retomada, página oculta e movimento reduzido. A origem permaneceu intacta e não houve acesso ao armazenamento de saves. O resultado está em [preview-verification.json](review/thriller-living/preview-verification.json).

As exportações em `docs/review/thriller-living/` usam o renderer real, sem uma interface desenhada para a apresentação:

| Evidência | Resolução e escala |
| --- | --- |
| [Visão geral](review/thriller-living/Thriller_Visao_Geral.jpg) | 1920 × 2496, mundo inteiro a 50% |
| [Entrada](review/thriller-living/Thriller_Entrada.png) | 1366 × 900, escala 100% |
| [Cemitério](review/thriller-living/Thriller_Cemiterio.png) | 1366 × 900, escala 100% |
| [Mansão de Hogback](review/thriller-living/Thriller_Mansao.png) | 1366 × 1200, escala 100%, fachada completa |
| [Recorte móvel](review/thriller-living/Thriller_Mobile.png) | 390 × 844, escala 100% |
| [Vídeo](review/thriller-living/Thriller_Movimento.mp4) | 1366 × 900, 9 segundos, 24 fps e 216 frames |

O vídeo percorre três câmeras fixas, com entrada e cemitério a 100% e mansão a 90%. `ffprobe` confirmou duração e frames. A comparação de pixels detectou movimento em 9.509 pixels de água, nenhuma alteração nos 417.741 pixels de piso interior examinados e nenhuma alteração do ambiente durante a pausa. O tempo de desenho Canvas no exportador teve mediana de 3,51 ms e percentil 95 de 5,19 ms; essa medição não representa desempenho de um navegador ou dispositivo móvel. [render-verification.json](review/thriller-living/render-verification.json) registra câmeras, hashes, escalas e medições.

### Limites observados

O launcher de Chromium presente no ambiente apontava para um binário ausente. As imagens e o vídeo são exportações Canvas; o ensaio da prévia usa um adaptador explícito. CSS, gestos reais, rede, multiplayer e publicação não foram validados em navegador nesta rodada.

O `npm test` global encontrou zero testes foundation neste checkout seletivo e parou porque `tools/run_node_tests.cjs` estava ausente. O build completo de Pages parou com `ModuleNotFoundError: No module named 'build_portal'`. Nenhum dos dois foi declarado aprovado. A execução das declarações reais `web_files` e a inclusão dos módulos nos dois HTMLs passaram nos testes focais; isso não equivale a um build completo.

## Reversão

Reverter o commit desta atualização remove os módulos e hooks visuais de Thriller Bark sem alterar saves, destinos ou progressão. Os recursos históricos continuam disponíveis. Os outros mapas do PR #422 não fazem parte dessa reversão.
