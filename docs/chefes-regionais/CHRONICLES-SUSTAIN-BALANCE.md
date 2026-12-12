# Poneglyphs — dano e sustentação em duplas e trios

Data: 11/12/2026. Base: `ada5b32b5190017be9e6cdc4fd8285aef6dfd710`.

## Critério solicitado

Um personagem comum nível 70, equipado e com fruta, talentos e Haki disponíveis, deve perder sozinho para Benn mesmo usando poções, mas ter tempo para lutar. Uma dupla bem composta deve poder vencer. Um trio com DPS, tanque e curandeiro deve ter mais consistência. A revisão também cobre a escala dos outros seis guardiões.

Os atributos dos guardiões continuam fixos por encontro. Não dependem do HP, poder, nível ou quantidade dos participantes. Entrada solo continua disponível. Vida, nível, defesas, movimentos, habilidades, identidades, itens e recompensas dos chefes foram preservados.

## Referência do jogador

A captura fornecida mostra um Lutador Revolucionário nível 66 com 24.774 de poder, 12.169 HP, 891 defesa e 1.931 ataque físico. A referência legal usada nas lutas foi construída pelos mesmos módulos de itens, atributos, talentos, frutas e Haki do jogo, sem sobrescrever seus atributos derivados.

| Medida Nv.66 | Captura | Personagem de referência |
|---|---:|---:|
| Vida máxima | 12.169 | 12.102 |
| Defesa | 891 | 867,51 |
| Ataque físico | 1.931 | 1.926,04 |
| Poder | 24.774 | 24.190 |
| Regeneração de HP/s | 115,91 | 72,42 |
| Ataques/s | 1,95 | 1,678 |
| Proteção | 71,3% | 80% |

É uma aproximação do investimento mostrado, não uma reprodução da conta. Distribuição de atributos, regeneração, velocidade, energia e proteção diferem. Por isso existe também um teste separado que usa literalmente os 12.169 HP e 891 de defesa da captura e recebe cada ataque completo de Benn, sem regeneração, esquiva, poções, Haki ou defesa reativa mascarando o resultado.

Configuração das lutas completas: equipamentos raros +7, potencial 50, sem pérolas, mantendo o colar incomum do catálogo; nível do item limitado ao do personagem e ao máximo 180. Os talentos usam pontos conquistados por progressão declarada, sem concessão legada. O Haki é desbloqueado por livro e treinado por transições reais: um ramo completo de Armamento no DPS/tanque ou Observação no suporte, sem Conquistador. As ativações e o consumo de Vontade são medidos durante a luta.

Lutador usa Gura, Ciborgue usa Bari, Curandeiro usa Phoenix. São condições explícitas de aquisição, não uma afirmação de que todas as contas desses níveis já têm essas frutas. O trio Nv.70 tem, respectivamente, cerca de 12.860, 17.717 e 11.570 HP. A escolha de +7 foi feita pela proximidade com a captura antes da seleção dos resultados de combate.

## Causa e correção

O limite anterior era multiplicado pelo multiplicador do golpe e pela pressão, e concedido novamente para cada pulso. Para Benn, o teto nominal 16.000 virava 25.600 num rifle comum, 26.400 no Haki, 38.400 na Mira e até 81.600 na rajada de seis impactos, ainda antes da pressão 12×. Esses limites já excediam os 12.169 HP informados.

O limite agora vale por destinatário e pela conjuração inteira. Uma rajada divide esse orçamento entre os pulsos. Pressão e Amaru aumentam o ataque bruto, mas não multiplicam o teto. O orçamento básico é metade do especial. Armadura, mitigação e proteção são calculadas antes do limite; frutas e talentos reativos continuam sendo aplicados depois dele. Personagens feridos ainda podem morrer: não há uma regra nova que obrigue o ataque a deixar 1 HP.

O ataque bruto também foi reduzido porque a fórmula herdada das masmorras crescia mais rápido que as defesas comuns. Reduzir apenas os picos ainda deixava os outros guardiões causando desgaste excessivo durante toda a luta.

| Guardião | Nível | HP preservado | Ataque bruto atual | Teto do básico completo | Teto do especial completo |
|---|---:|---:|---:|---:|---:|
| Benn Beckman | 40 | 602.620 | 90.045 | 1.800 | 3.600 |
| Bon Clay | 80 | 2.000.221 | 141.297 | 3.000 | 6.000 |
| Enel | 95 | 3.000.122 | 221.888 | 3.700 | 7.400 |
| Franky | 114 | 4.500.633 | 181.190 | 4.700 | 9.400 |
| Brook | 130 | 5.999.039 | 388.742 | 5.650 | 11.300 |
| Eustass Kid | 150 | 7.500.426 | 582.286 | 6.850 | 13.700 |
| Marco | 180 | 8.998.310 | 653.605 | 8.900 | 17.800 |

A pressão passa a 1,5× em todos, conservando seus relógios e avisos existentes. Os valores da tabela são tetos, não dano garantido. Se a defesa ainda deixar o cálculo acima do teto, existe um platô: aumentar um pouco a armadura pode não reduzir aquele golpe. Proteção ativa e defesas suficientes voltam a reduzir o dano abaixo do teto. A revisão verificou isso pela pipeline real do Ciborgue, incluindo o talento adaptativo.

## Benn: dez sementes por composição, jogadores Nv.70

As lutas usam `chronicles-battle.cjs::step`, navegação e colisão reais, papéis de party, alvos compartilhados, habilidades e frutas automáticas. Não há vitória forçada, teleporte para evitar dano ou respawn. Poções de 40% de HP e 30% de energia têm estoque suficiente; o consumo e o cooldown real de 15 segundos continuam aplicados.

| Composição | Vitórias / tentativas | Resultado observado |
|---|---:|---|
| Lutador sozinho | 0/10 | Derrota em 16,65–18,15 s, usando poção |
| Tanque sozinho | 0/10 | Derrota em 26,95–48,75 s, usando poções |
| Curandeiro sozinho | 0/10 | Derrota em 25,95–34,80 s, usando poções |
| DPS + curandeiro | 0/10 | A referência não sustentou a luta |
| Tanque + curandeiro | **4/10** | Vitórias em **109,40–112,25 s**, ambos vivos |
| DPS + tanque | 0/10 | A referência não sustentou a luta |
| DPS + tanque + curandeiro | **10/10** | Vitórias em **71,65–81,20 s**, sempre os três vivos |
| Mesmo trio, apenas cura aliada suprimida | 5/10 | Todas as vitórias tiveram baixas; 6–9 poções por tentativa |
| Dois DPS + curandeiro | 0/10 | A referência sem tanque não sustentou a luta |

Esses resultados demonstram uma dupla possível e um trio mais consistente nas configurações medidas. São dez sementes de uma família de builds, não probabilidades universais para todas as classes, equipamentos ou decisões manuais. Não existe bloqueio de composição em produção.

Na semente 1, o trio completo vence em 74,75 s, recebe 55.121,58 de cura aliada e usa três poções. O tanque recebe 64.656 de dano, o DPS 43.803 e o curandeiro 10.800. Com os mesmos atributos, retirar apenas a cura aliada resulta em derrota aos 77,45 s, apesar de seis poções usadas. Em outras cinco sementes essa composição ainda termina com um ou dois sobreviventes; portanto a evidência sustenta que a cura melhora fortemente a consistência, não que toda vitória sem cura aliada seja matematicamente impossível.

A supressão de cura existe somente na ferramenta de auditoria. Mantém cura própria, custos, tempos, dano e demais ações do Curandeiro. Os papéis de party usados pela ferramenta são os mesmos preenchidos pelo worker do servidor; não foi criado um comportamento especial para ganhar o teste.

## Escala dos outros guardiões

Para manter a mesma distância da referência Benn 40 / jogador 70, a comparação usa personagens 30 níveis acima do guardião. Isso é um ponto de medição, não um requisito de entrada ou uma garantia sobre builds no nível exato do chefe. Marco 210 é permitido pelo catálogo e usa equipamentos no teto 180.

| Guardião | Nível do grupo | Trio: vitórias em 3 sementes | Vitórias com três vivos | Duração do trio | Dupla tanque + cura, semente 1 |
|---|---:|---:|---:|---:|---:|
| Bon Clay | 110 | 3/3 | 3/3 | 119,30–120,95 s | Vitória, 198,30 s |
| Enel | 125 | 3/3 | 3/3 | 155,90–162,00 s | Vitória, 253,90 s |
| Franky | 144 | 3/3 | 3/3 | 197,15–199,65 s | Vitória, 335,85 s |
| Brook | 160 | 3/3 | 1/3 | 220,25–274,20 s | Vitória, 360,00 s |
| Eustass Kid | 180 | 3/3 | 2/3 | 234,45–332,70 s | Vitória, 384,45 s |
| Marco | 210 | 3/3 | 2/3 | 316,95–373,80 s | Vitória, 488,45 s |

Os seis Lutadores solo de referência perderam usando poções. Franky é o caso mais longo: 264,30 s e 13 poções, terminando ainda com 2.126.599 HP do chefe. Os outros solos perderam entre 48,70 e 78,15 s. Brook, Kid e Marco ainda podem matar integrantes antes da vitória do trio, sem uma morte por conjuração iniciada com HP cheio.

As duplas de Kid/Marco e o trio Marco da semente 2 passaram de 360 segundos. Suas simulações foram estendidas até terminar; o corte inicial não foi contado como derrota. A menor durabilidade observada foi 99,208%, acima da faixa de recálculo de atributos.

## Persistência e compatibilidade

Perfis persistidos recebem `balanceVersion: 2` antes do próximo processamento, inclusive para conjurações já anunciadas. A atualização muda ataque e limites, preservando HP atual, identidade, posição, ações, relógios, contribuição e recibos. O hash anterior verificado, `65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca`, recebe migração sem reiniciar o combate.

Os novos limites são exclusivos de `source === 'chronicles'`. Não foi alterada a fórmula de dano dos outros modos ou o cooldown das poções. Recompensas, contribuições e deduplicação de impactos mantêm suas regras anteriores.

## Evidência e reprodução

[CSV com os 120 cenários finais e métricas dos participantes](balance-results/chronicles-sustain-summary.csv). São 90 cenários de Benn e 30 dos outros seis guardiões; três destes tiveram uma execução ampliada para observar a conclusão. A telemetria não registrou nenhuma morte em conjuração iniciada com pelo menos 95% do HP. Os testes de impacto separado complementam isso medindo cada conjuração completa, mesmo quando o primeiro impacto já mataria na implementação anterior.

Hash final do motor: `801f9f2d9d16d284e1197db87b01ed1b60699b5fd150b9c3203a559c1ed8c7b1`.

Benn e Franky foram medidos novamente com o hash final. As linhas de Bon Clay, Enel, Brook, Kid e Marco com hash `a0fd49dfa4968f6067a95128076c08e0c28fc3e454d026e066b0938f6a43c43e` antecedem apenas a última alteração do ataque de Franky. Seus perfis completos foram comparados com os perfis finais e são idênticos; a origem permanece indicada no CSV. As extensões usam o hash final.

```bash
node tools/chronicles/sustain-audit.cjs --guardian benn-beckman --level 70 --runs 10 --seconds 300 --out /tmp/benn-sustain.json
node tools/chronicles/sustain-audit.cjs --guardian marco --level 210 --runs 3 --seconds 600 --kinds solo-brawler,duo-tank-healer,trio --out /tmp/marco-sustain.json
```

Validação local final: **97 testes passaram** — 76 de Crônicas e 21 consumidores de combate, cura/PvP, mundo avançado e chefes semanais. `git diff --check` passou. Os testes novos de sobrevivência, migração, sustentação e escala foram observados falhando antes dos respectivos ajustes. As simulações completas são de lógica de combate, não testes de navegador ou de uma conta em produção.

```bash
node --test tests/chronicles-battle.test.cjs tests/chronicles-benchmark.test.cjs tests/chronicles-damage-budget.test.cjs tests/chronicles-engine.test.cjs tests/chronicles-profile-upgrade.test.cjs tests/chronicles-rules.test.cjs tests/chronicles-shared-effects.test.cjs tests/chronicles-stacks.test.cjs tests/chronicles-sustain.test.cjs tests/chronicles-sustain-scale.test.cjs tests/chronicles-talent-effects.test.cjs
node --test tests/late-world-combat.test.cjs tests/weekly-boss-battle.test.cjs tests/class-balance-runtime.test.cjs
```

`npm test` foi tentado no checkout parcial disponível: a suíte geral não pôde executar porque faltam os arquivos foundation e `tools/run_node_tests.cjs`. Isso não é uma aprovação da suíte completa. Na base remota observada, GitHub Actions já concluía jobs sem iniciar etapas (`runner_id: 0`, `steps: []`); o PR precisa registrar o estado dos checks do seu commit exato. Não houve validação nem implantação no servidor de produção nesta execução.
