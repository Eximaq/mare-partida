# Sensibilidade PvP a equipamento e distribuição de atributos

**A qualidade do equipamento e a distribuição de pontos alteram a vantagem relativa entre classes.** O Ciborgue atingiu **70,83% de score** tanto com potencial 80 +0 quanto com potencial 50 +3, em condições separadas. Essa vantagem fica registrada como limite conhecido; a decisão é manter os coeficientes atuais e as especialidades desejadas pelo usuário, sem afirmar igualdade universal.

## Desenho e resultado

Foram medidos **1.008 duelos**, 252 em cada condição, no nível 40 com equipamento de nível 40: três conjuntos sorteados, duas repetições por par e por lado inicial, sem espelhos. Cada classe participou de **72 lutas por condição**, sendo **12 contra cada adversário**. As sementes de equipamento foram `sensitivity-final-a`, `sensitivity-final-b` e `sensitivity-final-c`; a base das sementes de combate foi `744700`, repetida entre condições para permitir comparação pareada.

Os 11 slots usaram dez itens raros e o Colar das Marés incomum, hierarquia inicial 1 e 195 pontos. O perfil oficial distribui os pontos conforme a classe; o uniforme coloca 39 em cada atributo. Sem frutas, Haki, talentos, pérolas, tripulação, coleção, território ou VIP; PvP automático sem poções e com durabilidade cheia. O +3 foi obtido pelo `Forge.execute`, com sucesso condicionado e custos reais pagos na fixture, preservando as rolagens dos itens. Isso valida o equipamento, sem estimar o custo esperado de obtê-lo.

Score = `100 × (vitórias + 0,5 × empates) / lutas`. Dados completos por classe: [pvp-sensitivity-classes.csv](pvp-sensitivity-classes.csv).

| Classe | P50 +0 / perfil | P80 +0 / perfil | P50 +3 / perfil | P50 +0 / uniforme |
| --- | ---: | ---: | ---: | ---: |
| Espadachim | 63,89% | 48,61% | 37,50% | 40,28% |
| Lutador | 45,83% | 55,56% | 50,00% | 22,22% |
| Atirador | 65,28% | 37,50% | 52,08% | 65,97% |
| Assassino | 50,00% | 47,22% | 38,89% | 61,81% |
| Ciborgue | 47,92% | **70,83%** | **70,83%** | 33,33% |
| Mago | 43,75% | 40,28% | 35,42% | 55,56% |
| Curandeiro | 33,33% | 50,00% | 65,28% | 70,83% |

Houve **três empates por morte simultânea e nenhum timeout** nos 1.008 duelos. A duração média foi 28,79 s, 34,82 s, 20,53 s e 29,26 s, respectivamente. O uniforme é outra build deliberada: seus resultados mostram o efeito da distribuição de pontos, sem obrigação de reproduzir o perfil oficial.

## Ciborgue: vantagem e respostas observadas

Vitórias–derrotas do Ciborgue, com 12 lutas por célula e nenhum empate nestas duas condições:

| Adversário | P80 +0 | P50 +3 |
| --- | ---: | ---: |
| Espadachim | **11–1** | 8–4 |
| Lutador | 7–5 | 9–3 |
| Atirador | **6–6** | 7–5 |
| Assassino | 9–3 | **11–1** |
| Mago | 8–4 | 10–2 |
| Curandeiro | 10–2 | **6–6** |

Atirador respondeu em P80 e Curandeiro em +3; Lutador em P80 e Atirador em +3 ganharam cinco de 12. Isso não elimina a vantagem alta, especialmente os pares 11–1. Os [84 resultados por par](pvp-sensitivity-pairs.csv) incluem os quatro cenários; `scoreA` é sempre o score de `classA`, e as marcações de inversão são diagnósticas.

## Diagnóstico da forja

As fórmulas de [forja](../../forge-system.js), [atributos derivados](../../character-system.js) e [balanceamento contextual](../../combat-balance.js) explicam uma diferença de crescimento: no nível 40, o ataque próprio antes do equipamento é 68,5 no Ciborgue e 139,8 no Atirador. O +3 acrescenta **158,2 ao ataque agregado dos 11 itens** de cada uma dessas classes. Essa parcela também recebe o fator PvP — 1,522 no Ciborgue e 1,08 no Atirador — e pesa mais proporcionalmente no ataque inicial do Ciborgue.

Em `sensitivity-final-a`, +3 aumenta o ataque contextual em **70,00% no Ciborgue e 54,17% no Atirador**, mantendo atributos, crítico, velocidade e recargas exatamente iguais. P50→P80 aumenta o ataque em 22,10% e 17,27%. O HP percentual cresce **menos** no Ciborgue: 43,61%, contra 46,34% no Atirador. A vantagem vem também de aproveitar o HP na regeneração e na Blindagem: a recuperação nominal do Ciborgue passa de 15,92 para 22,86 HP/s, e a Blindagem de 163,25 para 233 HP por uso, mantendo recarga de 13 s.

O diagnóstico estático calculou 448 fixtures e reproduziu exatamente os 63 loadouts dos três cenários com perfil, sem novas lutas. Não identificou novo salto artificial de cadência nem dupla aplicação do fator de classe. O teto de regeneração do Ciborgue já estava ativo; Ciborgue e Atirador não cruzaram o teto de 2 ataques/s na grade examinada. Nos duelos existentes, P80 aumentou a frequência efetiva de básicos em apenas 2,84% e 2,11%, respectivamente. O Atirador manteve maior DPS efetivo em P80: **251,99 contra 175,05**, enquanto o Ciborgue aproveitou resistência e recuperação. As [métricas efetivas de combate](pvp-sensitivity-combat.csv) preservam esse diagnóstico de P50 versus P80.

## Limites e decisão

São somente **três sorteios de equipamento**, com repetições de combate: 72 lutas não representam 72 builds independentes. Um resultado por confronto muda o score em 8,33 pontos percentuais. O score do Ciborgue variou entre 66,67% e 79,17% entre os três conjuntos em P80, e entre 54,17% e 83,33% em +3. Essa amostra identifica sensibilidade forte, sem estimar com precisão toda a população de jogadores.

P80 +3 combinado foi examinado apenas nos atributos, sem duelos. Estes 1.008 duelos não validam outras qualidades, níveis, talentos, frutas, facções diferentes, grupos ou controle manual. As confirmações de progressão estão nos demais arquivos desta pasta e não substituem esses controles de build.

Conforme a orientação do usuário, as faixas de score e de confrontos servem como referências diagnósticas, sem exigir 45–55% ou 35–65% universalmente. **Mantêm-se os coeficientes e a identidade de tanque**, registrando a vantagem do Ciborgue com equipamento melhor. Uma compensação aditiva exclusiva da classe foi examinada por álgebra e descartada nesta entrega: alteraria muito personagens sem equipamento e exigiria outro desenho para atributos, buffs e canais de dano. Nenhuma recalibração foi feita sobre estes resultados.

## Identificação da medição

Os quatro cenários usaram a mesma fonte, conferida antes e depois da coleta:

- Motor: `778bb6aea40d37b9cd3740786fa3f64701ee1a757f676adbb04683486c1362eb`.
- SHA-256 de `combat-balance.js`: `dafca5302caf4bfde525ed89dd385bbff0217b6b4c398b4c4bde0b7e740507a8`.
- Geração e refinamento reproduzíveis: [fixtures do benchmark](../../tools/class-balance/fixtures.cjs) e [instruções do benchmark](../../tools/class-balance/README.md).

Os CSVs compactos contêm 28 linhas de classes, 84 de pares e 14 de métricas de combate; os JSONs extensos de cada duelo não são duplicados nesta pasta.
