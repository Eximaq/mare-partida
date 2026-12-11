# Personagem V6 — evidências da integração

## Escopo e referência

A integração usa como base `0603c31254dbf5bace9635706a8b0269584abe3a`, após o merge do #526. A revisão do conjunto visual é `player-v6-f127ad1a096bdd979c1d`. As verificações de código, imagens e consumidores usam os arquivos reais do V6. Os testes de navegador usam estado de personagens isolados; não representam uma sessão de conta de produção.

## Verificações concluídas

| Verificação | Resultado |
|---|---|
| `npm run test:player-v6` | 114 testes passaram |
| Fundação do servidor na rodada `npm test` | 584 testes passaram |
| `npm run build` e `npm run typecheck` | Concluídos |
| `tests/player_v6_pages_test.py` | 4 testes passaram |
| `tests/loading_catalog_test.py` | 14 testes passaram |
| `tests/lossless_image_delivery_test.py` | 2 testes passaram |
| `tests/lossless-image-browser.cjs` | WebP, cache, fallback PNG, integridade e ranges passaram |
| `tests/player-v6-browser.cjs` | Desktop e celular: 12 aparências de criação e 32 poses por viewport; HUD, atributos, inventário e retrato social passaram |
| `tests/coliseu-arena-browser.cjs`, V6 + Coby | Replay produzido pelo motor de combate, cliente otimizado, dois viewports, pausa/velocidade/rewind/fim; sem falhas de recursos ou JavaScript |
| `tests/kingdom-war-native-peers-browser.cjs` | Dois atiradores V6 ao norte, Phoenix, Doru, Beri e Hoya; sem falhas de recursos ou JavaScript |
| `tests/combat-targeted-browser.cjs` | Cast sem arma, restauração da arma 5, movimento e contagem de habilidade passaram |
| `tests/pages-local-browser.cjs` | Catálogo, hashes, três perfis WebP, criação, retratos e reload passaram em cópia isolada do build |
| Coliseu, ícones e auditores online alterados | 61 testes passaram |
| Consumidores de Duelo e Coliseu | 62 testes passaram |
| Personagem e observador em Chromium | 6 quadros de mosquete masculino e 6 feminino coincidiram entre dois contextos; identidade, SHA do manifesto e âncora dos pés conferidos |
| Ataque sem arma em Chromium | 24 combinações e 144 quadros comparados: dois corpos, três botas, quatro direções; sem erros ou recursos ausentes |
| Bloco de retratos do HUD em Chromium | 4 variantes de corpo/capacete; pixels canônicos, limites do canvas, equipamentos e atributos preservados |

A verificação visual de Pages foi feita antes de incorporar o worker do #526. Depois da integração do #526, seus testes de worker/cache e os testes Python de catálogo/publicação foram executados novamente e passaram. O build otimizado local usa `--renderer-fixture`; recursos gerais ausentes da materialização são reportados pelo teste de criação. Não houve recurso V6 ausente. O gate do Coliseu e o da Guerra terminaram sem 404.

## Limite da suíte global

`npm test` terminou com exit 1: 584/584 testes da fundação passaram; 307/421 arquivos legacy passaram. Das 114 falhas legacy, 72 exigem arquivos que existem no upstream, não foram programados para exclusão e faltam no checkout parcial. As outras 42 reproduzem a mesma falha também sobre a materialização parcial da base `b219c561`. Essa segunda categoria inclui limitações de fixture/ambiente e asserções antigas; não prova automaticamente defeito no produto.

A rodada global começou sobre V6 + `b219c561`; a integração do tooling do #526 ocorreu enquanto o runner avançava pelos testes. Portanto, ela não é apresentada como um gate de um commit imutável. Os testes específicos dos arquivos de build/cache/worker foram repetidos após a integração. Nenhuma falha observada ficou sem atribuição.

### Arquivos upstream ausentes no checkout parcial — 72 testes

- `tests/alubarna-living.test.cjs`
- `tests/arlong-park-layout.test.cjs`
- `tests/arlong-park-living.test.cjs`
- `tests/baratie-layout.test.cjs`
- `tests/baratie-living.test.cjs`
- `tests/boss-arena-living-preview.test.cjs`
- `tests/boss-dungeon-combat.test.cjs`
- `tests/boss-dungeons.test.cjs`
- `tests/class-balance-benchmark.test.cjs`
- `tests/class-skill-vfx.test.cjs`
- `tests/coby-assets.test.cjs`
- `tests/conchas-fort-collision.test.cjs`
- `tests/conchas-marine-layout.test.cjs`
- `tests/conchas-pixellab.test.cjs`
- `tests/conchas-world.test.cjs`
- `tests/contracts-art.test.cjs`
- `tests/cp9-unassigned.test.cjs`
- `tests/dawn-village-layout.test.cjs`
- `tests/dawn-world.test.cjs`
- `tests/doru-system.test.cjs`
- `tests/ember-world.test.cjs`
- `tests/enies-living.test.cjs`
- `tests/gatuno-weapons.test.cjs`
- `tests/good-valley-render.test.cjs`
- `tests/impel-down-map.test.cjs`
- `tests/impel-down-renderer.test.cjs`
- `tests/impel-living.test.cjs`
- `tests/inventory-components.test.cjs`
- `tests/inventory-rarity-slots.test.cjs`
- `tests/item-art.test.cjs`
- `tests/jiki-system.test.cjs`
- `tests/lobby-map.test.cjs`
- `tests/loguetown-layout.test.cjs`
- `tests/marineford-living.test.cjs`
- `tests/marineford-prepared.test.cjs`
- `tests/marineford-preview.test.cjs`
- `tests/movement-samples.test.cjs`
- `tests/neko-system.test.cjs`
- `tests/new-islands.test.cjs`
- `tests/orange-art.test.cjs`
- `tests/orange-terrain.test.cjs`
- `tests/orange-town-layout.test.cjs`
- `tests/performance-map-loading.test.cjs`
- `tests/pixellab-world-maps.test.cjs`
- `tests/prepared-dungeon-bosses.test.cjs`
- `tests/pvp-result-assets.test.cjs`
- `tests/rank-b-system.test.cjs`
- `tests/rank-c-art.test.cjs`
- `tests/rank-c-expansion.test.cjs`
- `tests/rank-d-passives.test.cjs`
- `tests/rare-island-layout.test.cjs`
- `tests/rare-world.test.cjs`
- `tests/sabaody-living.test.cjs`
- `tests/sabaody-unassigned.test.cjs`
- `tests/seven-blades-world.test.cjs`
- `tests/skypiea-expansion.test.cjs`
- `tests/skypiea-living.test.cjs`
- `tests/skypiea-priests-sprite.test.cjs`
- `tests/skypiea.test.cjs`
- `tests/supa-art.test.cjs`
- `tests/syrup-modular.test.cjs`
- `tests/syrup-village-layout.test.cjs`
- `tests/thriller-living-objects.test.cjs`
- `tests/thriller-unassigned.test.cjs`
- `tests/ushi-system.test.cjs`
- `tests/visual-completo-luffy-assets.test.cjs`
- `tests/visual-completo.test.cjs`
- `tests/voyage-ui.test.cjs`
- `tests/weekly-boss-admirals.test.cjs`
- `tests/weekly-journal-close-harness.test.cjs`
- `tests/world-depth.test.cjs`
- `tests/zoan-transition.test.cjs`

### Mesma falha reproduzida na base parcial — 42 testes

- `tests/akainu-assets.test.cjs`
- `tests/ame-no-habakiri-slot-animation.test.cjs`
- `tests/approved-item-art.test.cjs`
- `tests/archipelago.test.cjs`
- `tests/bento_directions.test.cjs`
- `tests/captain-hd.test.cjs`
- `tests/character-quick-menu.test.cjs`
- `tests/coby-visual-completo.test.cjs`
- `tests/compendium-hd.test.cjs`
- `tests/creation-selection.test.cjs`
- `tests/crew-vessel.test.cjs`
- `tests/dachshund-proportions.test.cjs`
- `tests/east-blue-modular-render.test.cjs`
- `tests/epic-weapon-fragments.test.cjs`
- `tests/four-sword-weapons.test.cjs`
- `tests/haki-system.test.cjs`
- `tests/hoya-system.test.cjs`
- `tests/icon-identity.test.cjs`
- `tests/katana-maelstrom-slot-animation.test.cjs`
- `tests/late-archipelago.test.cjs`
- `tests/late-dungeon-bosses.test.cjs`
- `tests/loguetown-living-objects.test.cjs`
- `tests/luffy-visual-completo.test.cjs`
- `tests/map-physics-audit.test.cjs`
- `tests/nodachi-de-fogo-slot-animation.test.cjs`
- `tests/notification-system.test.cjs`
- `tests/paramecia-rework.test.cjs`
- `tests/phoenix-hurt.test.cjs`
- `tests/potions-monster-dismantle.test.cjs`
- `tests/regional-boss-walk-dachshund.test.cjs`
- `tests/sprite-south-hurt.test.cjs`
- `tests/supa-system.test.cjs`
- `tests/talent-canvas.test.cjs`
- `tests/talent-hd.test.cjs`
- `tests/talent-system.test.cjs`
- `tests/ui-mobile-preview.test.cjs`
- `tests/ui-system.test.cjs`
- `tests/visual-completo-luffy-game.test.cjs`
- `tests/wolf-system.test.cjs`
- `tests/world-environment.test.cjs`
- `tests/world-polish-integration.test.cjs`
- `tests/world-surface-detail.test.cjs`

## Publicação e ambiente online

O conjunto V6 foi validado por hash e dimensões em todos os 204 WebP. A auditoria das 4.324 exclusões não encontrou recursos de skins completas, Akuma, sprites de Zoan ou mascotes. A análise dos comandos de workflows e seus imports não deixou chamadas a arquivos removidos.

Os cenários autenticados que exigem PostgreSQL precisam de `TEST_DATABASE_URL` apontando para banco isolado de loopback. Essa configuração não estava disponível nesta execução; esses cenários permanecem nos workflows. Nenhuma conta ou banco de produção foi acessado. O estado do PR, dos checks e da implantação deve ser consultado no GitHub; esta evidência local não afirma merge ou deploy.

O teste completo `character_hud_browser.cjs` parou na verificação de `hudRankArt`, pois as placas de hierarquia não estão materializadas. O mesmo bloco de retratos V6 passou com `MARE_QA_PORTRAIT_ONLY=1`; o gate padrão continua completo. O benchmark de populações não foi executado nesta rodada. Nenhum desses resultados é uma medição de FPS ou latência em produção.
