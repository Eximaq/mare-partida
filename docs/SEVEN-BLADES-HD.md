# Desafio das Sete Lâminas — cenário modular HD

## Escopo e estado

A apresentação modular do Desafio das Sete Lâminas está integrada ao mapa real `arena-espadachins` na branch do **PR #422, sem merge**. O cenário segue a direção visual ilustrada de Dawn e dos mapas vivos do mesmo PR: terreno composto por materiais, objetos independentes com transparência e movimento ambiental discreto.

A atualização é de apresentação. A fonte física continua sendo `daily-sword-arena-data.js`, instalada por `world-map-exports.js` e consumida pelo navegador e pelo catálogo autoritativo. O mapa de masmorras `quest-dungeons` permanece separado. A entrada no evento continua pelo fluxo de eventos existente; o novo cenário não cria viagem regional, instância ou comando de servidor.

## Fontes e responsabilidades

| Arquivo | Responsabilidade |
|---|---|
| `daily-sword-arena-data.js` | Dimensões, máscara de terreno, objetos físicos, pés, pontos de entrada, retorno e área de combate. Fonte preservada. |
| `seven-blades-data.js` | `MareSevenBladesData`: associação entre os objetos físicos e os novos sprites; dimensões visuais e jardim periférico sem colisão. |
| `seven-blades-terrain.js` | `MareSevenBladesTerrain`: extrai contornos da máscara original e compõe o terreno, caminhos, piso de duelo, costa e zonas de areia. |
| `seven-blades-world.js` | `MareSevenBlades`: carrega os atlas, prepara terreno e sombras, desenha objetos, trata visibilidade e coordena o relógio ambiental. |
| `world-ambient-motion.js` | Movimento compartilhado de folhagem, tecido, fogo, fumaça, areia e ondas; relógio que conserva a pose ao pausar e retomar. |
| `game.js` | Seleção do renderer, estado de carregamento, profundidade com atores, silhueta e foreground. |
| `index.html`, `ui-preview.html` | Carregamento ordenado dos módulos antes de `game.js`. |
| `tools/build_pages.py` | Inclusão dos três novos módulos na publicação; os recursos entram pela cópia recursiva de `assets/`. |

A sequência nova de scripts é `world-ambient-motion.js` → `seven-blades-data.js` → `seven-blades-terrain.js` → `seven-blades-world.js`. A fonte `daily-sword-arena-data.js` já é carregada anteriormente. Não há cópia física do módulo de ambiente nas prévias.

## Contrato físico preservado

| Propriedade | Valor |
|---|---|
| ID ativo | `arena-espadachins` |
| Dimensões | **2048 × 1792** unidades de mundo |
| Grade de navegação | 16 unidades; 128 × 112 células |
| Objetos físicos de origem | **29** |
| Colisores efetivos | **38**, obtidos dos pés dos objetos pela instalação do mapa |
| Entradas de jogadores | **12**, na chegada sul |
| Spawn e retorno | `(1024, 1570)` |
| Spawn do chefe | `(1024, 930)` |
| NPCs e novas interações | Nenhum acrescentado |

O octógono de combate conserva os vértices `(610,540)`, `(1440,540)`, `(1630,750)`, `(1630,1100)`, `(1440,1310)`, `(610,1310)`, `(420,1100)` e `(420,750)`. O jardim acrescentado fica fora dessa área, das entradas, dos objetivos de navegação e da passagem do portão. O centro permanece livre de novos objetos para leitura dos personagens e dos avisos de ataque.

Cada substituição visual mantém `sourceId`, `base`, `ground` e `feet` do objeto correspondente. A elegibilidade física para silhueta conserva o critério anterior de altura da fonte (`source.h > 56`), incluindo braseiros e rochas. O renderer ajusta o recorte ao pivô medido no atlas, sem escrever na fonte física. As plantas decorativas têm `ground: null`, `feet: []` e `tall: false`; não entram no catálogo do servidor. O terreno visual preenche a máscara original, incluindo suas bordas e aberturas, e não cria novas células transitáveis.

O portão norte é um objeto de cenário e uma referência de navegação. A saída funcional permanece no retorno sul, usando o comando existente de saída do evento.

### Objetos da composição

| Família | Instâncias físicas |
|---|---:|
| Portão do santuário | 1 |
| Monumentos de lâminas | 2 |
| Pinheiros costeiros, em duas variantes | 4 |
| Colunas em ruínas | 4 |
| Bandeiras | 4 |
| Braseiros de pedra | 6 |
| Suportes de espadas | 2 |
| Grupos de rochas com musgo | 6 |
| **Total** | **29** |

A composição inicial acrescenta 58 plantas baixas sem colisão: 31 tufos de vegetação costeira, 14 grupos de bambu e 13 arbustos floridos. Isso resulta em 87 objetos desenhados separadamente. A distribuição é determinística e rejeita posições incompatíveis com a máscara original ou com as áreas de aproximação.

## Arte original e materiais

Os recursos ficam em `assets/seven-blades-hd/`. Os três PNGs foram gerados para este projeto; os manifestos registram ferramenta, prompts, dimensões, procedência e hashes. A direção combina pedra clara com tons de jade, madeira escura, tecido vinho e creme, vegetação costeira e luz superior esquerda. Os atlas de objetos usam recortes com alpha real.

| Recurso | Conteúdo |
|---|---|
| `seven-blades-structures-v1.png` | Atlas original de 1536 × 1024: portão, monumento, coluna, bandeira, braseiro e suporte de espadas. |
| `seven-blades-nature-v1.png` | Atlas original de 1536 × 1024: dois pinheiros, rochas, vegetação costeira, bambu e arbusto florido. |
| `seven-materials-v1.png` | Atlas opaco original de 1536 × 1024, com seis materiais de 512 × 512: pedra da arena, gramado, areia, água verde-azulada, rocha com musgo e terra. |
| `atlas.json` | Recortes medidos, pivôs e posições locais de efeitos, abertura do portão e bases de contato. |
| `assets.manifest.json`, `materials.manifest.json` | Procedência, especificação e inventário dos recursos. |
| `prompts.json`, `asset-register.csv`, `asset-verification.json` | Prompts, registro e verificação das imagens de origem. |

O terreno aplica os materiais em um canvas preparado uma vez, com juntas largas e discretas no piso central. O desenho gasto de sete lâminas no chão é decoração estática; não representa uma área de dano ou indicador de habilidade. Objetos e plantas permanecem fora desse canvas para participar da profundidade com os atores.

### Referências oficiais de inspiração

Estas referências orientam a temática de espadachins e treinamento. O santuário do evento é uma composição autoral do jogo; não identifica nem reproduz um local canônico específico. As páginas não fornecem sprites, texturas ou imagens incorporadas aos atlas.

- [ONE PIECE.com — episódio 509](https://one-piece.com/anime/509/index.html).
- [ONE PIECE.com — perfil de Dracule Mihawk](https://one-piece.com/character/Dracule_Mihawk/index.html).
- [ONE PIECE.com — perfil de Koshiro](https://one-piece.com/character/Koshiro/index.html).
- [ONE PIECE.com — página de anime indicada como referência narrativa](https://one-piece.com/anime/61598/index.html).

## API e ordem de desenho

```js
MareSevenBlades.prepare(); // Promise; preparação idempotente
MareSevenBlades.state();   // 'loading' | 'ready' | 'failed'
MareSevenBlades.ground(ctx, camera, W, H, timeSec, reduced);
MareSevenBlades.props();   // [{ id, x, y, w, h, base, tall, ... }]
MareSevenBlades.prop(ctx, object, timeSec, reduced);
MareSevenBlades.foreground(ctx, camera, W, H, timeSec, reduced);
MareSevenBlades.snapshot(); // diagnóstico de estado, objetos e tempo ambiental
```

`timeSec` vem de `world.time`, em segundos. `reduced` recebe a preferência ambiental atual, incluindo redução de movimento. O contexto de desenho já está transformado para coordenadas de mundo; `camera.x/y` indicam a origem da região visível.

`mapImageState()` dá prioridade ao novo renderer quando ele está presente. A arena aguarda seus recursos, apresenta erro em caso de falha e não depende do export achatado nem das máscaras antigas nesse caminho. Uma página que não carregue o módulo continua com o fallback anterior.

`ground()` desenha o terreno antes dos atores e atualiza a região usada para culling. `props()` entra na mesma fila ordenada por pés do personagem, dos jogadores remotos e do chefe diário. `prop()` desenha o objeto mesmo sem ator sobreposto e também pode receber o canvas auxiliar da silhueta; a máscara usa o alpha real do sprite. `foreground()` desenha areia e fumaça depois dos efeitos de combate, antes dos marcadores de retorno e da restauração da câmera.

## Ambiente vivo

Os quatro pinheiros e a vegetação baixa recebem vento suave, mantendo a base fixa. As quatro bandeiras conservam o mastro e os 18 pixels superiores da bainha no sprite estático; somente o tecido pendurado abaixo responde ao vento. Fogo e fumaça ficam associados aos seis braseiros. O mar recebe brilho e três frentes de onda contínuas, suavizadas a partir da costa e recortadas na água, evitando a aparência de grade da máscara física. A areia soprada usa zonas delimitadas fora do centro de combate. Não há novos emissores de dano, colisores, barcos ou regras de jogo nesses efeitos.

Todos os efeitos usam um único `MareAmbientMotion.createClock()` do renderer. Ao pausar, o desenho conserva o último instante ambiental; ao retomar, não avança pelo tempo transcorrido durante a pausa. Os helpers continuam desenhando esse instante congelado, evitando que água, areia ou fumaça desapareçam. Animação de personagem, combate e tempo autoritativo continuam independentes.

## Evento e chefes preservados

O evento usa uma arena compartilhada e um chefe diário. A rotação continua em `sword-compendium.js`:

| Dia | Chefe |
|---|---|
| Segunda-feira | Mihawk |
| Terça-feira | Shanks |
| Quarta-feira | Ryuma em vida |
| Quinta-feira | Oden |
| Sexta-feira | Rayleigh |
| Sábado | Zoro |
| Domingo | Shiki |

Permanecem a janela das 20h às 21h em `America/Sao_Paulo`, os comandos `weeklyBoss.execute` com `join-swords` e `leave`, a autoridade do worker, a capacidade da sala, a progressão, as recompensas, os especiais e os sprites dos chefes. As fontes de regra `daily-sword-battle.cjs`, `daily-sword-boss-combat.js`, `weekly-boss-battle.cjs` e `sword-compendium.js` não são alteradas por esta integração visual.

## Prévia e validação

Superfícies de revisão desta entrega: `prototypes/maps/seven-blades/` e `tools/render-seven-blades.cjs`. A prévia consome os mesmos módulos, assets e navegação do runtime. Oferece WASD, setas, clique/toque, direcional móvel, visão geral, zoom, pausa ambiental e caminho até o centro. Mihawk em idle é uma referência de escala de 118 unidades; não identifica o chefe ativo do dia. O harness de exportação em Node/Canvas produz evidência de renderização; sua execução não equivale a um teste de navegador, sessão online ou fluxo real de entrada no evento.

### Verificações observadas

```sh
node --test tests/seven-blades-world.test.cjs tests/seven-blades-integration.test.cjs tests/world-ambient-motion.test.cjs tests/lobby-harbor-integration.test.cjs tests/daily-sword-boss-combat.test.cjs tests/weekly-boss-rules.test.cjs tests/enies-living-integration.test.cjs tests/alabasta-living-integration.test.cjs tests/alubarna-living-integration.test.cjs
node tools/render-seven-blades.cjs --out docs/review/seven-blades-hd
git diff --check
```

- **60 testes aprovados**: 14 novos de runtime/integração da arena, oito do ambiente compartilhado, sete da integração do lobby, nove de especiais dos espadachins/regras semanais e 22 de integração de Alabasta, Enies Lobby e Alubarna. As três atualizações paralelas foram preservadas no rebase antes do envio.
- Os testes novos cobrem objetos físicos e silhuetas, jardim, contornos, alpha/metadados, passagem do portal, bainha fixa, efeitos e pausa, falha de assets, loading, terreno, profundidade e foreground.
- Sintaxe dos três módulos novos, `game.js`, `demo.js` e harness: aprovada. Sintaxe Python por `ast.parse`, ordem dos scripts nos dois HTMLs e inclusão única dos módulos na lista de publicação: aprovadas.
- Navegação real: as 12 entradas e o retorno têm caminho de ida e volta ao chefe; os 20 objetivos existentes são alcançáveis. Todos os 14.336 centros da grade visual coincidem com a máscara física.
- Empacotamento focado: os três módulos constam uma vez na lista de publicação; cópias dos módulos e nove arquivos de assets foram conferidas byte a byte. Isso é validação parcial, não build completo de Pages.

A suíte `tests/weekly-boss-battle.test.cjs` tem cinco aprovações e uma falha **preexistente confirmada** no teste `new weekly boss damage uses each defender max HP, not current HP or the legacy attack`: linha 29, resultado `156` e esperado `195`. A mesma falha foi reproduzida em um snapshot isolado do commit `0e01dc2`, com teste e dependências idênticos aos da integração. Nenhuma regra ou asserção foi ajustada para ocultar a falha.

Hashes verificados e preservados:

```text
worldRulesHash
3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f

battleRulesHash
32369c4e9fa8c20614816be05d8f9f95a7f17d896b565691a82699389b85b318

SHA256 de daily-sword-arena-data.js
365b33801c5a94ced7169349f903d59563145242323f083a94e32cdd9d241606
```

### Evidências visuais e limites

Os renders do mesmo módulo estão em `docs/review/seven-blades-hd/`: visão geral 1536 × 1344, detalhe 1366 × 768 e recorte móvel 390 × 844. Foram inspecionados em Canvas real, com Luffy a 105 unidades e Mihawk a 118. O relatório `render-verification.json` mantém `browserPlaytest:false` e `previewPageLayoutTested:false`.

`Sete_Laminas_Ambiente.mp4` mostra 10 segundos do cenário em 1366 × 768, H.264, 24 fps e 240 quadros. A sequência usa a navegação real da entrada até a aproximação do duelo; todos os quadros mantiveram o personagem no piso transitável. Duração, dimensões, quantidade de quadros e decodificação integral foram verificadas com ffprobe/ffmpeg. O harness reutiliza um Canvas na exportação, evitando acumular buffers nativos por quadro.

O build completo foi tentado e está bloqueado neste checkout esparso por `ModuleNotFoundError: No module named 'build_portal'`. Chromium do sistema e o binário esperado pelo Playwright não estão disponíveis neste ambiente. Portanto, ainda não foram verificados o layout em navegador nem a sessão online de entrada/retorno. O empacotamento focado não substitui `python tools/build_pages.py` em checkout completo.

A entrega acompanha o PR #422, em revisão e sem merge ou deploy. As limitações e a falha semanal preexistente estão registradas para a validação final no ambiente completo.
