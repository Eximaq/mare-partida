# Masmorra dos Chefes — contrato da integração

O pacote de revisão usa a mesma apresentação modular ligada ao cliente do PR #422. A seleção ocorre pelo mapa `quest-dungeons`; a entrada, o combate, as recompensas e a navegação continuam nos sistemas existentes. Esta alteração não faz merge nem publica o jogo de produção.

## Fonte de geometria preservada

`boss-arena-map-data.js` é a fonte ativa. `quest-dungeons-data.js` contém uma exportação antiga com outras dimensões e não deve orientar o novo cenário.

| Contrato ativo | Valor |
| --- | --- |
| ID de mapa e arena | `quest-dungeons` |
| Dimensões do mundo | 3072 × 2304 |
| Célula de navegação | 16 |
| Entrada do herói | `(1536, 1824)` |
| Nascimento do chefe | `(1536, 1152)` |
| Aproximação do baú | `(1536, 640)`, raio 90 |
| ID da interação do baú | `40420c70-1e86-493e-a829-79b42d260c18` |
| ID do objeto visual do baú | `1cb97a09-0a88-4167-9627-1fd4b1e6ca0b` |
| Retângulo do baú | `x:1463, y:484, w:160, h:128` |
| Distritos / zonas seguras | Nenhum |
| Saída | Comando de retorno já existente; sem novo portal |

A fonte conserva os dois polígonos transitáveis e as 11 bases físicas: seis braseiros, dois pilares do portão sul, duas paredes ao sul e o baú. Os objetos modulares pertencem à apresentação; não substituem o mapa físico nem acrescentam colisores. Decoração alta adicional deve ficar fora do piso navegável ou coincidir com uma base já bloqueada.

O arquivo `boss-arena-map-data.js` permanece byte a byte igual à base. SHA-256 do arquivo: `c68ad578b4649c00b6b75b87f80fa87b9ef5ecd4187ce1da9df7719cb6fecc14`. Os arquivos do catálogo/motor que calculam hashes autoritativos, o sistema de saves e as tabelas de recompensas não fazem parte da mudança visual.

## Ponte no cliente

`index.html` e `ui-preview.html` carregam os três scripts depois da geometria original e de `world-ambient-motion.js`, nesta ordem:

1. `boss-arena-living-data.js` → `MareBossArenaLivingData`.
2. `boss-arena-living-terrain.js` → `MareBossArenaLivingTerrain`.
3. `boss-arena-living.js` → `MareBossArenaLiving`.

Os três arquivos também entram na lista explícita de publicação de `tools/build_pages.py`. Os demais mapas mantêm seus scripts e seletores.

| Entrada do renderer | Uso no cliente |
| --- | --- |
| `prepare()` | Promise idempotente de carregamento; usada na entrada offline e em `mapImageState()` |
| `state()` | `loading`, `ready` ou `failed`; controla o estado de carregamento do mapa |
| `props()` | Objetos independentes na mesma fila de profundidade de jogadores e inimigos |
| `ground(ctx, camera, w, h, seconds, paused)` | Piso/cache estático e camadas de fundo |
| `prop(ctx, object, seconds, paused)` | Objeto por profundidade e desenho da máscara de silhueta |
| `foreground(ctx, camera, w, h, seconds, paused)` | Ambiente em coordenadas do mundo, antes de restaurar a câmera |

O cliente fornece `world.time` em segundos e `ambientReduced()` para pausa. O renderer combina esse sinal com `document.hidden` e usa seu próprio relógio de ambiente. Não deve reconstruir a geometria, usar relógios de combate nem acumular timers por objeto. A câmera já aplica sua transformação antes dos hooks; o renderer não deve repetir o deslocamento.

As peças são desenhadas também quando a arena está vazia após uma vitória. A máscara de silhueta usa as peças modulares reais. Isso evita depender dos recortes da antiga pintura para ocultar personagens ou revelar sua posição.

Se `MareBossArenaLiving` não estiver disponível, as páginas conservam o renderer anterior. Se estiver presente e uma imagem falhar, `mapImageState()` expõe `failed`; não apresenta carregamento parcial como sucesso.

## Combate e persistência

`enterBossDungeon()` continua usando o catálogo e o registro da tentativa existente. Na entrada offline, somente o preload da apresentação muda; uma vitória pendente mantém sua tentativa, deixa a arena sem chefe e conserva o baú para o resgate normal. A entrada online continua enviando `dungeon.enter`; o servidor segue responsável pelo combate e pelas recompensas.

O evento semanal normal em Marineford permanece fora do seletor. O ensaio privado de Akainu usa `quest-dungeons` e recebe a nova apresentação, preservando seu ponto de combate `(1536, 1644)`, os ataques e as marcações de perigo existentes. Nenhuma nova lógica de chefe, NPC, loot ou save é criada por este pacote.

## Verificação da ponte

`node --test tests/boss-arena-living-integration.test.cjs` passou com **9 testes**, sem falha ou skip, após observar os casos novos falharem antes da implementação. Os testes executam as funções reais de entrada/render de `game.js`, a ordenação/oclusão de `world-system.js` e pixels de Canvas. Cobrem carregamento e erro, tempo/pausa, profundidade, sala vazia, silhueta, escopo do ensaio privado, isolamento de Marineford, fallback e reentrada de vitória pendente.

Os **15 testes existentes de integração de Baratie e Syrup** também passaram contra o `game.js` modificado. A sintaxe de JavaScript/Python e `git diff --check` passaram. Isso verifica a ponte visual; não equivale a uma sessão completa de combate online ou a testes de navegador.

No snapshot parcial usado para este trabalho, `npm test` não inicia porque `package.json` está ausente e `python tools/build_pages.py` para no import de `build_portal`, também ausente. A verificação do pacote, dos assets e das animações deve ser consultada nos relatórios próprios da revisão. Não foi executada sessão de navegador neste ambiente; a evidência visual disponível é produzida por Canvas.
