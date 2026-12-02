# Passagem de detalhes e vida ambiente — PR #422

## Escopo

Melhoria incremental sobre os renderers existentes: **42 cenas atuais em 19 famílias**. O piso recebe detalhes em resolução do mundo, as áreas externas recebem clima e aves conforme o lugar, e a Ilha dos Animais Raros recebe fauna decorativa se alimentando. Nenhum mapa, imagem de fundo, contrato físico, encontro ou save foi substituído.

As apresentações modulares de Dawn, Conchas, Orange e Animais Raros continuam nos protótipos já existentes do PR. Esta passagem alcança seus mapas atualmente ativos através das camadas comuns; não promove geometrias pendentes nem cria outra integração. Skypiea mantém sua apresentação HD atual. O lobby, as arenas e Marineford semanal também são cobertos.

## Cobertura

| Família | Cenas | Detalhe de piso | Atmosfera e fauna adicionais |
| --- | ---: | --- | --- |
| Lobby | 1 | Folhas baixas, seixos, veios no cais | Gaivotas; fogo compartilhado com luz mais ampla |
| Vila Dawn | 1 | Terra, seixos e folhas; madeira no píer | Folhas ao vento e gaivotas |
| Cidade das Conchas | 1 | Pequenos ressaltos/lascas de pedra | Brisa salina e gaivotas |
| Orange Town | 1 | Acabamento selecionado pelo material existente | Brisa salina e gaivotas |
| Ilha dos Animais Raros | 1 | Folhas, seixos e matéria vegetal baixa | Pássaros e cinco espécies de cenário se alimentando |
| Vila Syrup | 1 | Terra, areia da rampa e madeira no cais | Folhas ao vento e pássaros |
| Baratie | 1 | Veios/pinos na madeira, pedra na cozinha | Brisa salina e gaivotas |
| Arlong Park | 1 | Lascas claras de pedra e madeira no píer | Brisa salina, gaivotas e luz local dos braseiros |
| Loguetown | 1 | Pedra e madeira segundo os polígonos existentes | Chuva leve, gaivotas e luz local |
| Deserto de Alabasta | 1 | Pequenas ondulações fixas e grãos de areia | Poeira mais fina, rapinas e areia local preservada |
| Alubarna | 5 | Pedra clara e pequenos ressaltos | Poeira discreta e rapinas |
| Skypiea | 4 | Filetes claros próprios das nuvens/pedra celeste | Partículas celestes preservadas e aves |
| Enies Lobby | 5 | Pequenos ressaltos de pedra | Brisa salina, gaivotas e fogo local |
| Thriller Bark | 4 | Musgo rasteiro e lascas escuras | Chuva discreta, corvos e fogo local |
| Sabaody | 4 | Folhas/terra; madeira nas pontes | Pequenos reflexos de resina e pássaros; bolhas locais preservadas |
| Marineford, incluindo semanal | 7 | Pedra clara com pequenos desgastes | Brisa salina, gaivotas e fogo local |
| Masmorra dos Chefes | 1 | Pequenos ressaltos da pedra | Luz dos braseiros; sem clima externo |
| Impel Down | 1 | Pequenos detalhes de pedra escura | Mantida a iluminação local própria; sem aves ou clima externo |
| Desafio das Sete Lâminas | 1 | Lascas pequenas sem impor outra grade ao piso | Gaivotas, brisa salina e fogo local |

## Implementação e limites de custo

- `world-surface-detail.js`: detalhes determinísticos, cacheados por mapa, desenhados antes dos personagens. Até 420 pequenos grupos no mundo, com descarte fora da câmera. Somente piso caminhável, afastado dos colisores, chegada, retorno e interações. Não cria Canvas do tamanho do mapa nem usa filtros sobre a arte.
- `ambient-weather.js`: pool existente de 64 partículas, com perfis por região e redução automática de densidade em frames lentos. Trocar de mapa reinicializa a composição; chuva nunca segue para as arenas ou prisão. A areia aérea ficou mais fina para conviver com as rajadas já existentes nos mapas.
- `world-ambient-motion.js`: fogo mantém o recorte da chama; luz quente tem queda suave, raio máximo de 144 unidades e variação pequena. Até três brasas por emissor. `glow:false` permanece sem halo/brasas para os mapas com iluminação própria.
- `world-wildlife.js`: até nove aves por mapa externo, com descarte fora da câmera. Fauna terrestre somente em Rare, em clareiras afastadas das zonas de encontro. Cabeças/garra/cauda são recortes independentes do atlas existente; alimentação não move os pés. Não integra monstros, alvos, HP, dano, loot, navegação ou persistência.
- O atlas da fauna só é carregado ao visitar Rare. Falhas de carregamento não impedem a entrada no mapa. O arquivo original é incluído pelo builder sem duplicação ou modificação dos pixels.
- Pausa, documento oculto e preferência de movimento reduzido são respeitados. Os efeitos não possuem timers privados. O detalhe do chão é estático e não acompanha o deslocamento da câmera.
- `game.js` insere os animais na fila existente de profundidade e os pássaros no passe ambiental; os dois HTMLs existentes recebem apenas os carregadores dos módulos. Não foram criados HTMLs, vídeos ou previews para entrega.

## Referências e procedência

Referências oficiais consultadas em 02/12/2026. Elas orientam identidade e contexto dos lugares; os comportamentos decorativos, tipos genéricos de aves e detalhes de materiais são decisões artísticas desta passagem, não uma alegação de representação canônica de cada espécie ou condição climática.

- [East Blue — ONE PIECE.com](https://one-piece.com/story/east_blue/index.html): vilas, cidades, porto, Baratie, Arlong Park e passagem por Loguetown.
- [Gaimon — ONE PIECE.com](https://one-piece.com/character/Gaimon/index.html) e [episódio 18](https://one-piece.com/anime/18/index.html): identidade da Ilha dos Animais Raros e seu guardião.
- [Alabasta — ONE PIECE.com](https://one-piece.com/story/alabasta/index.html): reino desértico e capital Alubarna.
- [Skypiea — ONE PIECE.com](https://one-piece.com/story/skypiea/index.html): identidade das ilhas do céu.
- [Enies Lobby — ONE PIECE.com](https://one-piece.com/story/enies_lobby/index.html): ambiente da ilha judicial e frente marítima.
- [Thriller Bark — ONE PIECE.com](https://one-piece.com/story/thriller_bark/index.html): ilha/navio fantasma e região de névoa.
- [Sabaody — ONE PIECE.com](https://one-piece.com/story/sabaody/index.html): contexto do arquipélago e revestimento de navios.
- [Marineford — ONE PIECE.com](https://one-piece.com/story/marineford/index.html): praça naval e frente marítima.
- [Impel Down — ONE PIECE.com](https://one-piece.com/story/impel_down/index.html): prisão e ambientes internos.

Nenhuma imagem externa foi importada. Aves, chão e efeitos são desenhos originais de Canvas no código. A fauna reaproveita `prototypes/maps/rare/assets/rare-fauna-v1.png`, já versionado no PR e acompanhado de `fauna-atlas.json` e `fauna-prompts.json`. Cocox/`foxRooster` foi excluído da fauna decorativa.

## Verificação

- 131 testes focados aprovados: integração dos renderers, camadas, fauna, piso, clima, fogo e movimento compartilhado. Os testes novos foram observados falhando antes da implementação.
- As 42 cenas ativas recebem detalhe de material com orçamento limitado e sem mutar o mapa; 44 chaves incluindo os dois fallbacks históricos foram percorridas para o pool climático.
- Canvas real verifica movimento, pausa/retomada, pixels dos pés estáveis, câmera, água/colisores sem detalhe sobreposto e ordenação dos animais com personagens.
- As 19 famílias foram renderizadas com seus recursos reais em visão geral e câmeras de 1366×768 e 393×852: 57 renderizações internas, sem falhas de preparação nem recursos ausentes. A inspeção visual incluiu todos os mapas na composição geral e recortes de Lobby, Rare, Alabasta e Impel Down; os cinco animais também foram conferidos após o ajuste dos pescoços.
- Sintaxe JavaScript, compilação Python do builder e `git diff --check` aprovados.
- Exportação focada: quatro módulos, cópia idêntica do atlas e versionamento real do builder conferidos. Build global de todo o jogo não foi executado neste checkout seletivo.
- Playtest de navegador não foi realizado: o launcher Chromium existe, mas o executável não está instalado. A validação Canvas não afirma cobrir HUD DOM, gestos ou sessão multiplayer.

Manter o PR #422 em rascunho e sem merge/publicação. A mudança é reversível pelo commit desta passagem; não exige migração de dados.
