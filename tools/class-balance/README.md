# Medição reproduzível das classes

O comando envolve os motores reais `world-battle.cjs` e `coliseu-combat.cjs`.
Ele não implementa fórmulas de combate, não carrega saves e exige um caminho de
saída explícito. Todos os imports vêm deste checkout. É possível executar o
arquivo a partir de outro diretório.

## Comandos

Smoke pequeno, sete classes, nível/equipamento 40, uma caçada de 30 segundos:

```sh
node tools/class-balance-benchmark.cjs --output /tmp/class-balance-smoke.json
```

Calibração PvE: cinco sementes por classe e mapa, nível 40 congelado, cinco
minutos por caçada. São 70 corridas; o tempo é virtual.

```sh
node tools/class-balance-benchmark.cjs --mode pve --levels 40 --gear-levels match --areas alabasta,loguetown --seeds 5 --seed-base 14700 --seconds 300 --output /tmp/class-balance-calibration.json
```

Verificação em sementes novas após congelar os parâmetros: dez sementes e dez
minutos, 140 corridas. Essa amostra precisa ficar fora da calibração.

```sh
node tools/class-balance-benchmark.cjs --mode pve --levels 40 --areas alabasta,loguetown --seeds 10 --seed-base 914700 --seconds 600 --output /tmp/class-balance-holdout.json
```

PvP: três repetições por par **e por lado inicial**, mais um espelho por classe
e lado, em quatro níveis. Sete classes produzem 140 lutas por nível e 560 no total.

```sh
node tools/class-balance-benchmark.cjs --mode pvp --levels 20,40,80,120 --gear-levels match --repetitions 3 --mirrors 1 --pvp-seed-base 914700 --output /tmp/class-balance-pvp.json
```

Use `--help` para todas as opções. `--gear-levels` aceita `match`, um nível fixo
ou uma lista na mesma ordem de `--levels`; equipamento acima do personagem é
recusado. `--gear-seeds control,second` gera cenários separados, com as mesmas
proteções entre classes em cada cenário. `--pvp-gear-seeds` permite uma seleção
própria para os duelos. `--seeds` afeta somente o PvE; `--repetitions` e `--mirrors`
afetam somente o PvP. O domínio de sementes do PvP é independente do PvE.

`--areas latest` consulta o mapa mais recente oficialmente desbloqueado para
cada nível. Na configuração inicial, 20/40/80/120 correspondem a `rare`,
`alabasta`, `skypiea-02` e `thriller-bark-02`. Uma área explícita precisa estar
desbloqueada em todos os níveis solicitados.

## Entradas controladas e resultados

As fixtures usam a distribuição oficial de atributos e o orçamento real do
nível, os geradores de itens e uma fusão legal para as armas básicas raras.
São 11 slots: dez raros e o colar incomum disponível no catálogo, potencial 50
por padrão, +0 e durabilidade cheia. `--plus` aceita inteiros de 0 até o limite
real da forja (atualmente 20) e aprimora todos os 11 itens. Cada passo chama
`Forge.execute`, paga o custo real e condiciona o sorteio ao sucesso (RNG zero).
Os extras, potencial, raridade e demais dados do item original são preservados.
Isso compara o equipamento obtido: não estima tentativas ou custo médio de
aquisição. Apenas +1 é garantido; chegar a +2 e +3 sem impulsionadores usa,
respectivamente, as chances reais de 70% e 68%. A metodologia e o aprimoramento
de cada item ficam registrados no JSON. Não há pérolas, fruta, Haki, talentos,
tripulação, compêndio, coleção, território ou VIP. A hierarquia inicial é 1.
O JSON contém cada equipamento, alocação e stat usado, além dos hashes de
combate, mapas, adaptador de duelo e ferramenta.

No PvE, XP vem das recompensas efetivas do motor, incluindo a penalidade de
mapas antigos. O nível e a durabilidade permanecem congelados. Abates/min,
XP/min e DPS dividem pelo tempo completo, incluindo deslocamento, espera,
respawn e morte. TTK mede apenas a partir da primeira ação ofensiva e pode
se sobrepor quando há ataques em área. Poções seguem as regras do motor;
o estoque é abundante para comparar consumo, sem simular compra/reposição.
O relatório separa vida, mana, mortes, tempo morto e poções por 10 minutos e
por 1.000 XP. IC95% usa Student t por cenário; uma observação não tem intervalo.
Acima de 200 observações, usa 199 graus de liberdade de forma conservadora.

No PvP, o Coliseu escolhe ações, movimento, dano, cura, duração e desfecho.
Não há consumíveis. A ferramenta conta vitórias, derrotas, empates, timeout,
dupla morte, dano efetivo e cura por conservação de HP. Empate vale meio ponto
somente no campo `scorePct`; as taxas de vitória e empate são publicadas
separadamente, com Wilson para as vitórias. Espelhos ficam fora das médias
contra outras classes. O relatório não grava os frames dos replays.

Os agrupamentos preservam nível, nível do equipamento e semente do equipamento;
o PvE também preserva mapa. Intervalos medem a variação das sementes de combate
naquele cenário, não a população de todas as builds. Estes resultados não
cobrem grupos, chefes, frutas, outros perfis de atributos ou desgaste econômico
de longo prazo. `--attributes-mode` e sementes extras ampliam os controles,
mas não substituem testes desses sistemas.

## Controle de sensibilidade no nível 40

Depois de congelar os coeficientes, mantenha sementes de equipamento e combate,
classes, mapas e duração idênticos entre quatro execuções. Altere apenas as
opções desta tabela; os resultados constituem controles de sensibilidade,
não novas amostras independentes para recalibrar os coeficientes.

| Cenário | Opções adicionais |
| --- | --- |
| Referência | `--potential 50 --plus 0 --attributes-mode profile` |
| Potencial maior | `--potential 80 --plus 0 --attributes-mode profile` |
| Forja +3 | `--potential 50 --plus 3 --attributes-mode profile` |
| Pontos uniformes | `--potential 50 --plus 0 --attributes-mode uniform` |

No nível 40, a distribuição uniforme aplica 39 pontos em cada um dos cinco
atributos, preservando o orçamento total de 195. Ela testa uma escolha de build
diferente; não se espera igualdade de desempenho com o perfil oficial.
Compare score e pares do PvP, duração e empates, junto de XP, consumo de poções
e mortes no PvE. Inversões extremas exigem investigação; diferenças moderadas
podem ser consequência legítima do equipamento e da alocação escolhidos.
Use caminhos de saída distintos para preservar os quatro conjuntos de dados.

## Testes

```sh
node --test tests/class-balance-benchmark.test.cjs
```

Os testes verificam entradas inválidas, orçamento/equipamento por nível,
aprimoramento real e preservação dos extras, isolamento dos objetos, repetição
determinística, restauração de `Math.random`,
paridade com um replay real do Coliseu, ordem dos pares, intervalos pequenos e
execução da CLI fora do checkout. O teste também é descoberto por `npm test`.
Para medir vários processos em paralelo, use saídas distintas; não execute
duas caçadas simultâneas dentro do mesmo processo, pois o motor usa o gerador
global durante a patrulha e o harness o restaura ao terminar cada caçada.
