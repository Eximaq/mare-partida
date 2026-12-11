# Continuação do remake: integração do complemento #531 e talentos públicos

O checkpoint `c23bebffb077c5f7bfd49a7a9a57dbcdace13c11` combinou o head `d47e88b87a2e00836f58baa3904063149cb007cb` do #528 com o commit `15eb6bf6b8f7cb5ec34e060f9044cce2136023ef` do [PR #531](https://github.com/Eximaq/mare-partida/pull/531). Esta continuação acrescenta a transmissão pública dos talentos e sua apresentação em outros jogadores e no Coliseu. O PR separado preserva a revisão do complemento sobre a main; a branch do remake mantém ambos os históricos e as resoluções de compatibilidade. Isso não representa merge na main ou implantação.

## União entregue

| Conjunto | Atlas WebP | Vínculos | Quadros animados |
| --- | ---: | ---: | ---: |
| Remake original | 171 | 190 | 6.072 |
| Acréscimo exclusivo do complemento | 18 | 28 | 576 |
| Total sem duplicar os nove atlas reutilizados | **189** | **218** | **6.648** |

Os três ícones estáticos originais continuam preservados. Portanto, os 189 clips compreendem 186 animações e três ícones; contando os ícones como quadros estáticos, são 6.651 quadros totais de runtime.

O complemento entrega 16 projéteis de armas e efeitos de Cataclismo, EMP, Anjo Guardião, Imortal, Escudo de Energia, Singularidade, fogo residual do Canhão Orbital, Kizaru e Aokiji. A implementação, fontes e evidências específicas estão em [../weapon-projectiles-v1/IMPLEMENTATION.md](../weapon-projectiles-v1/IMPLEMENTATION.md).

## Resoluções conferidas

- `index.html` carrega o manifesto principal, o runtime uma única vez, a cena e os adaptadores na ordem correta. A segunda execução do runtime, que o merge textual introduziria, foi removida antes da validação.
- `game.js` preserva o relógio protegido de `d47e88b`, iluminação, preloads orientados pela direção e descarte do PNG de Supa. Incorpora os projéteis, gatilhos, campos em God Valley/Duelo e uso da posição anterior de um alvo que saiu do snapshot.
- `class-weapon-vfx.js` mantém o canvas de tingimento dos quadros contínuos do remake e acrescenta os projéteis com contingência de carregamento tardio.
- `weekly-admiral-art.js` preserva fases, relógio de viagem do meteoro de Akainu e coletor de luzes, acrescentando os dois consumidores de Kizaru e o gelo de Aokiji.
- A lista do build contém os módulos dos dois conjuntos, sem duplicar o runtime. Os nove clips reutilizados preservam integralmente geometria, âncoras, fases e metadados de iluminação, compartilhando a imagem por caminho.

Nenhum arquivo do remake original foi removido por esta integração. Dano, cooldown, alcance, colisões e autoridade do combate permanecem nos controladores existentes. As seis auras ao equipar frutas (Yami, Mera, Hie, Beta, Gura e Phoenix) permanecem no módulo original, sem reativar Cucu/Beryl.

## Talentos públicos e continuidade

O servidor publica sete gatilhos (`meteor`, `lightning`, `ice`, `emp`, `guardianAngel`, `immortal`, `energyShield`) e dois campos (`gravity`, `burnLine`) em `talentVisual`. Party, chefes semanais, Crônicas, God Valley, duelo e Guerra dos Reinos encaminham essa projeção; o Coliseu converte seus tempos para o relógio relativo do replay. O contrato contém apenas dados de apresentação, com até 16 gatilhos e 16 campos e histórico limitado a 8 KiB.

O cliente respeita a posição, identidade e prazo confirmados. Snapshots repetidos não reiniciam animações, e campos são desenhados atrás dos corpos. O jogador local também usa a posição do contato mesmo quando o alvo já saiu do snapshot; uma entrega atrasada reproduz somente a duração restante.

Cancelar o ataque conserva a imagem de campos que ainda causam seus efeitos mecânicos. O reset efetivo na pausa/reconexão limpa o histórico visual e mantém a memória de primeiro acerto. Morte e mudança de área/instância invalidam a apresentação anterior. O helper está incluído nas listas explícitas de empacotamento do Docker.

A atualização reconhece os hashes de regras dos predecessores verificados. No caminho main → complemento independente → remake combinado, os testes confirmam conservação do estado vivo, alteração exclusiva da assinatura, idempotência e retomada do combate. Não há alteração no algoritmo de hash nem migração genérica de saves.

## Verificação atual

As suítes `tests/skill-remake-*.test.cjs`, `tests/weapon-projectile*.test.cjs`, `tests/extra-*.test.cjs`, `tests/duel-peer-combat.test.cjs` e `tests/coliseu-arena.test.cjs` foram executadas no conjunto final: **215 testes aprovados, zero falhas**. A variante independente do complemento passou nos seus **92 testes** de cliente. Esses totais se sobrepõem e não devem ser somados como testes distintos.

O Chromium **158.0.8127.0** foi recuperado e executado com Playwright. O problema anterior de ausência de navegador deixou de bloquear a tarefa.

| Fixture | 1280×900 | 390×844 |
| --- | --- | --- |
| Remake original | 171 atlas, 85 consumidores, oito ancoragens; zero falhas | Mesma cobertura; zero falhas |
| Armas, extras e projeção pública | 16 armas, 12 extras e nove talentos públicos; zero falhas | Mesma cobertura; zero falhas |

O relatório original é [checkpoint-11-browser-remake.json](checkpoint-11-browser-remake.json); a evidência final do complemento é [../weapon-projectiles-v1/public-talents-browser-validation.json](../weapon-projectiles-v1/public-talents-browser-validation.json). Hoya/Kobu permanecem ancorados no chão nas escalas 1× e 2×; Hibashira mantém o furacão de fogo. O complemento verifica animação, quatro direções, origem/destino dos raios, expiração, falhas de rede controladas e orçamento do cache.

Além dos fixtures por conjunto, a ordem real dos módulos compartilhados foi avaliada conjuntamente: **189 clips, 218 vínculos, zero clips inválidos e uma única instância de renderer**.

## Build e gates restantes

`npm run build:client`, `npm run build` e `npm run typecheck` terminaram com sucesso. Foram recuperados 485 arquivos autênticos da main, conferidos por SHA Git, sem substituir as artes por placeholders. A auditoria de `dist/` confirma os **189 atlas desta entrega presentes e idênticos aos fontes**.

O checkout ainda é parcial: referências estáticas apontam para fontes gerais da main ausentes, incluindo caminhos legados e fallbacks. O sucesso do comando não transforma esse `dist/` numa versão completa publicável. A contagem e os limites da auditoria estão em [BUILD_VALIDATION.md](BUILD_VALIDATION.md) e [checkpoint-12-validation.json](checkpoint-12-validation.json).

Seis arquivos de testes legados continuam com falhas também reproduzidas na main equivalente: `approved-item-art`, `icon-identity`, `rank-c-art`, `talent-canvas`, `talent-hd` e `talent-system`. Não foram afrouxadas as asserções. A validação autenticada entre duas contas e a medição de FPS em aparelhos reais continuam pendentes. Os fixtures executam o renderer e os consumidores reais com estados controlados; não representam uma sessão de produção. Os checks remotos do checkpoint anterior falharam; os jobs inspecionados não executaram etapas, sem causa específica confirmada. O PR permanece rascunho até os gates descritos no relatório atual.
