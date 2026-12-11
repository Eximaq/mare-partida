# Continuação do remake: integração do complemento #531

Esta entrega combina o head `d47e88b87a2e00836f58baa3904063149cb007cb` do #528 com o commit `15eb6bf6b8f7cb5ec34e060f9044cce2136023ef` do novo [PR #531](https://github.com/Eximaq/mare-partida/pull/531). O PR separado preserva a revisão do complemento sobre a main; o merge na branch do remake preserva os dois históricos e as resoluções de compatibilidade. Isso não representa merge na main ou implantação.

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

Nenhum arquivo do remake original foi removido por esta integração. Dano, cooldown, alcance, colisões, saves e autoridade do combate permanecem nos controladores existentes.

## Verificação atual

As suítes `tests/skill-remake-*.test.cjs`, `tests/weapon-projectile*.test.cjs` e `tests/extra-*.test.cjs` foram executadas no conjunto resolvido: **164 testes aprovados, zero falhas**. A repetição independente sobre os arquivos finais confirmou o mesmo resultado. O novo fixture de aquecimento recebeu sessão, direção e as contingências consultadas pelo #528; nenhuma asserção foi afrouxada.

O Chromium **158.0.8127.0** foi recuperado e executado com Playwright. O problema anterior de ausência de navegador deixou de bloquear a tarefa.

| Fixture | 1280×900 | 390×844 |
| --- | --- | --- |
| Remake original | 171 atlas, 85 consumidores, oito ancoragens; zero falhas | Mesma cobertura; zero falhas |
| Armas e extras | 16 armas, 12 extras; zero falhas | Mesma cobertura; zero falhas |

Os relatórios são [checkpoint-11-browser-remake.json](checkpoint-11-browser-remake.json) e [checkpoint-11-browser-extras.json](checkpoint-11-browser-extras.json). Hoya/Kobu permanecem ancorados no chão nas escalas 1× e 2×; Hibashira mantém o furacão de fogo. O complemento verifica animação, quatro direções, origem/destino dos raios, expiração, falhas de rede controladas e orçamento do cache.

Além dos fixtures por conjunto, a ordem real dos módulos compartilhados foi avaliada conjuntamente: **189 clips, 218 vínculos, zero clips inválidos e uma única instância de renderer**.

## Gates que continuam pendentes

O build completo deve ser repetido em checkout integral. Foram recuperados os scripts de mapas que bloqueavam a tentativa anterior, mas o ambiente parcial continua sem a pasta `icones_menu_pirata` e cerca de 1,195 GB de fontes gerais de assets, além de outros inputs de arte. Não foram criados substitutos nem removidos gates para simular publicação; uma pasta `dist/` de tentativa interrompida não é publicável.

A validação autenticada entre duas contas e a medição de FPS em aparelhos reais continuam pendentes. Os fixtures executam o renderer e os consumidores reais com estados controlados; não representam uma sessão de produção. O contrato público de peers ainda não transmite todos os nove gatilhos/campos de talentos do complemento.

Na base independente do #531, build de shared/servidor e typecheck passaram. A execução ampla do checkout parcial teve 197/197 testes de foundation materializados e 61/75 arquivos legacy; as 14 falhas também foram reproduzidas na main equivalente e estão enumeradas na documentação do complemento. Esta integração não modifica aquelas asserções nem apresenta a suíte global como aprovada.
