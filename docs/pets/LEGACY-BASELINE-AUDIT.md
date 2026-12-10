# Auditoria das falhas legadas

## Método

Foram executados novamente os 15 arquivos com falha no log legado, excluindo
`chronicles-catalog.test.cjs`, cujo contrato de append do catálogo foi corrigido
separadamente. Cada arquivo rodou com Node 24.22.3 no checkout atual e em uma
worktree isolada do baseline sintético `820881e`.

O baseline contém o código original do PR #518, referência remota
`0f0ba434c19891fdcff174c31e3eb7fbbe608437`. Todos os arquivos rastreados
comparáveis tiveram o SHA de blob conferido contra `pr518-source-entries.json`:
zero divergências. Foram copiados 2.486 arquivos originais ausentes somente
quando seus bytes coincidiam com o SHA registrado. As dependências Node foram
compartilhadas; o código da implementação não foi compartilhado com o baseline.

Na primeira comparação, **14 dos 15 arquivos produziram saídas idênticas** após
normalizar apenas o diretório e as durações. Alubarna apresentou uma dependência
nova ausente em sua fixture de VM, corrigida abaixo. Essa execução não equivale
a uma suíte inteira aprovada: o log amplo anterior registrou **80/96 arquivos
legados aprovados** e não foi substituído por uma contagem inferida.

## Resultado por arquivo

| Arquivo em `tests/` | Baseline e atual: evidência |
| --- | --- |
| `captain-hd.test.cjs` | Mesma falha em `html.includes('98.189')`; antecede mascotes. |
| `point-reset-ui.test.cjs` | Mesmo `MareItemArt is not defined` na VM de ofertas; antecede mascotes. |
| `potions-monster-dismantle.test.cjs` | Mesma inclusão de `too-low` na lista de desmontagem; antecede mascotes. |
| `world-environment.test.cjs` | Mesmo perfil `unknown` para `santuario-poneglyphs`; antecede mascotes. |
| `player-hub.test.cjs` | Mesmo ícone local ausente: `icones_menu_pirata/png/48/configuracoes.png`. |
| `talent-canvas.test.cjs` | Mesma assertion de ícone ausente; primeiro caso identificado: `talent-lifesteal.png`. |
| `talent-hd.test.cjs` | Mesmo bloqueio de ícones de talentos ausentes. |
| `inventory-rarity-slots.test.cjs` | Mesmo `assets/ui/inventory-slots/manifest.json` ausente. |
| `item-art.test.cjs` | Mesmo `assets/ui/items-approved/item-2.png` ausente e a assertion correspondente do alias. |
| `online-animation-routes.test.cjs` | Mesmo helper `tools/audit-online-animation-routes.cjs` ausente. |
| `regional-boss-walk-dachshund.test.cjs` | Mesmo `assets/sprites-combat-v2/inu/idle-south.png` ausente. |
| `sea-king-draft.test.cjs` | Mesmo `assets/monsters/sea-king/atlas.json` ausente. |
| `weekly-boss-admirals.test.cjs` | Mesmo `assets/weekly-boss/admirals/aokiji/north-idle.webp` ausente. |
| `ui-mobile-preview.test.cjs` | Inicialmente bloqueado pelo mesmo `ui-preview.html` ausente. Após hidratação, confirmou divergência de scripts que já existe no original; detalhes abaixo. |
| `alubarna-living-integration.test.cjs` | Inicialmente bloqueado pelo preview ausente nos dois lados; o atual também precisava dos limites novos da fixture de mascotes. Após os ajustes descritos abaixo: **7/7 nos dois lados**. |

Arquivos ausentes interrompem a execução antes de assertions posteriores.
Essa classificação confirma o bloqueio reproduzido, sem afirmar que toda a
parte ainda não executada passaria em um checkout completo.

## Correção da fixture de Alubarna

A integração introduziu `petScene` em `drawEntityLayer`. A fixture antiga
extraía essa função para uma VM isolada e não fornecia essa dependência. Foram
adicionados `petScene.actors → []`, `worldPetOwners → []` e `document.hidden`:
o cenário original continua sem mascotes, com suas assertions de profundidade
e silhueta intactas. Os testes específicos de mascotes exercitam a projeção real.

O leitor de listas literais do build também passou a filtrar `ast.List`, para
ignorar a expressão dinâmica que inclui os atlases. Nenhuma regra de runtime
foi alterada para acomodar essa fixture.

`ui-preview.html` original foi recuperado e conferido pelo blob
`9142fc448bb47819e09169585655ab6098e42c5b` nos dois checkouts. A execução
subsequente de Alubarna passou **7/7 no baseline e 7/7 no atual**.

## Entry point de preview

Após restaurar o arquivo original, `ui-mobile-preview.test.cjs` mostrou que o
preview original já omitia cinco scripts presentes em `index.html`:
`chronicles-rules.js`, `chronicles-world.js`, `combat-balance.js`,
`chronicles-art.js` e `chronicles-ui.js`.

A integração de mascotes acrescenta três dependências a ambos os entry points:
`pet-rules.js`, `pet-renderer.js` e `pet-ui.js`, além de `pet-hd.css`. A omissão
dessas dependências no preview foi identificada nesta auditoria e corrigida na
integração. A inspeção final dos dois entrypoints confirmou os quatro arquivos
de mascotes e somente as cinco divergências de scripts já presentes no baseline.
Essa inspeção de código não é uma nova execução da suíte. A falha anterior de
paridade não deve ser apresentada como regressão de mascotes, nem ocultada por
remover a assertion.

## Evidência preservada

O arquivo versionado
[legacy-baseline-normalized.json](evidence/legacy-baseline-normalized.json)
registra os 30 processos executados, códigos de saída, casos que falharam,
resumos de erro com caminhos relativos e SHA-256 dos testes. Também inclui a
comparação das saídas normalizadas, o total de arquivos originais verificados
e os resultados subsequentes de Alubarna.

A seção de preview desse JSON é uma observação histórica anterior à correção
do entrypoint; não representa uma execução posterior dessa correção. Os logs
brutos, caminhos locais absolutos, saves e dados de sessões não foram incluídos
no PR. O [índice de evidências](evidence/README.md) identifica o escopo de cada
artefato e o manifest de integridade correspondente.
