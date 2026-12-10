# Medições da implementação de equilíbrio

Esta pasta registra medições do motor real e os limites da amostra. Os fatores finais foram congelados antes das confirmações de PvP; nenhum resultado de confirmação foi usado para reajustá-los. O aproveitamento é `(vitórias + 0,5 × empates) / partidas`. Espelhos ficam fora das médias entre classes.

Conforme a orientação final do proprietário, diferenças de especialidade são intencionais. As faixas da proposta são referências para detectar excessos, não uma obrigação de igualar dano, resistência, consumo de recursos ou todos os confrontos.

## Versão e controle

- Base: `0e9b392248d12b307ca9c8a11aca6a4d70f45638`.
- Motor final: `778bb6aea40d37b9cd3740786fa3f64701ee1a757f676adbb04683486c1362eb`.
- SHA-256 de `combat-balance.js`: `dafca5302caf4bfde525ed89dd385bbff0217b6b4c398b4c4bde0b7e740507a8`.
- Nível do equipamento igual ao personagem, 11 slots legais, dez raros e colar incomum, potencial 50, +0, durabilidade cheia, distribuição oficial de atributos, facção Pirata e hierarquia inicial.
- Sem fruta, Haki, talentos, pérolas, conjuntos, bônus de tripulação ou coleção. Controles de potencial, forja e atributos são identificados separadamente.
- As sementes de combate e equipamento da confirmação não participaram da calibração, salvo o equipamento canônico mantido para comparar com o diagnóstico original. Nenhum ajuste depende da classe adversária.

O cenário de referência significa personagem nível 40 com todos os equipamentos nível 40; são 11 posições equipáveis, não 40 posições. O harness usa os geradores reais de itens, as regras da forja e a derivação oficial de atributos. Ele congela nível e durabilidade para não misturar a comparação de classes com evolução ou desgaste durante a coleta.

## Up no nível 40

Esta coleta foi feita antes da correção da saída de células de navegação. A reprodução do caso que motivou essa correção e a prova de compatibilidade estão na seção seguinte.

Foram 140 caçadas: sete classes × dois mapas × dez sementes, com 600 segundos virtuais cada. As sementes são `324700 + i × 7919`, para `i = 0..9`; o equipamento é `kaizoku-lv40-v1`. As médias incluem deslocamento e respawn. Poções de vida restauram 25% do HP, são usadas no limiar de 40% e respeitam nove segundos entre usos; há estoque abundante. Nenhuma caçada terminou com morte ou consumo de poção de energia.

| Classe | Alabasta, XP/min | Loguetown, XP/min | Vida/10 min em Alabasta | Vida/10 min em Loguetown |
|---|---:|---:|---:|---:|
| Espadachim | 300,3 | 152,7 | 30,6 | 23,7 |
| Lutador | 280,0 | 143,1 | 0 | 0 |
| Atirador | 300,3 | 159,9 | 21,3 | 18,6 |
| Assassino | 303,1 | 153,6 | 29,5 | 22,6 |
| Ciborgue | 281,4 | 137,4 | 0 | 0 |
| Mago | 296,8 | 162,0 | 25,2 | 20,5 |
| Curandeiro | 280,0 | 148,5 | 0 | 0 |

A razão entre a maior e a menor média caiu de 2,58 para **1,083 em Alabasta** e de 2,43 para **1,179 em Loguetown**, comparando com o diagnóstico original. Todas as médias desta confirmação ficaram a até 10% da média das sete classes em seu mapa. Isso não torna iguais os custos: Lutador, Ciborgue e Curandeiro mantêm vantagem no consumo de poções.

Os [140 registros](pve-level40-runs.csv) e os [14 agregados com IC95%](pve-level40-summary.csv) estão preservados. O intervalo usa Student t sobre as dez sementes de combate de cada classe/mapa e não representa todas as builds possíveis.

### Equivalência após a correção de cadência PvP

Os 140 registros foram coletados no motor `02d2af22…`, antes da correção do relógio de básicos PvP e da borda de reserva de desgaste da cura ofensiva. Uma comparação pareada repetiu 28 caçadas de cada lado (sete classes × dois mapas × duas sementes), com **todos os 37 campos de cada registro exatamente iguais**. O lado anterior também coincide com o subconjunto correspondente da confirmação original. A [prova de equivalência](pve-scheduler-equivalence.json) conserva os hashes completos.

As alterações posteriores na política modificaram somente a tabela PvP. A opção omitida de aprimoramento e `--plus 0` também conservaram exatamente as sete fixtures e seus 77 itens. Assim, os resultados PvE são mantidos com sua proveniência original e essa verificação, sem apresentá-los como uma nova execução de 140 caçadas no hash final.

### Correção da parada na caçada

No controle de sensibilidade, o Curandeiro em Alabasta, semente `752619`, parou de encontrar rotas aos 120,5 s, embora continuasse vivo, com caçada ligada e dez monstros vivos. A posição exata era livre; o centro de sua célula e os quatro vizinhos cardinais estavam bloqueados. Uma saída diagonal livre era rejeitada antes da checagem geométrica exata.

A [reprodução pareada](healer-outlier-navigation-comparison.json) passou de sete para 18 abates em 300 s: **98 para 252 XP/min**, sem mortes ou poções de vida nos dois casos. Os ataques básicos passaram de 121 para 308. O resultado anterior permanece preservado; ele não foi descartado como uma amostra inconveniente.

A [prova de rotas](saved-routes-navigation-proof.json) verificou 45 mapas, sem mudança de grids, colisores, footprints ou funções de movimento. Noventa e três rotas salvas válidas produziram os mesmos estados finais e número de frames; as 93 rotas recalculadas também foram idênticas.

A assinatura do mundo mudou de `6101ad3f…` para `297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a`; a assinatura do motor de combate permaneceu a mesma. Foram repetidos **328 duelos** da confirmação, incluindo níveis 20/40/80/120, espelhos, potencial 80 e forja +3: [todos os registros ficaram exatamente iguais](navigation-pvp-equivalence.json). Essa verificação permite conservar os resultados PvP com sua proveniência original, sem alegar uma nova execução de todos os duelos após a mudança geométrica.

## PvP no nível 40

Foram 1.120 duelos com o equipamento canônico (1.050 entre classes e 70 espelhos), mais 1.512 com 12 sementes inéditas de equipamento. Cada par foi executado dos dois lados. Os resultados abaixo excluem espelhos: 300 partidas por classe no canônico e 432 nas 12 variações.

| Classe | Diagnóstico original | Implementação, canônico | Implementação, 12 equipamentos |
|---|---:|---:|---:|
| Espadachim | 0,58% | 53,50% | 51,74% |
| Lutador | 72,81% | 51,83% | 52,08% |
| Atirador | 29,67% | 52,83% | 50,46% |
| Assassino | 19,75% | 49,67% | 43,98% |
| Ciborgue | 83,33% | 51,00% | 53,82% |
| Mago | 65,48% | 48,17% | 53,01% |
| Curandeiro | 78,38% | 43,00% | 44,91% |

O diagnóstico original teve 8.400 duelos entre classes com o mesmo equipamento canônico. As colunas da implementação usam sementes de combate independentes. A última coluna amplia os equipamentos; não é a mesma amostra do diagnóstico original.

Não houve timeout. As lutas entre classes duraram em média 28,08 s no canônico e 28,75 s nas variações. Houve 13 mortes simultâneas em 1.050 lutas canônicas (1,24%) e quatro em 1.512 lutas com novos equipamentos (0,26%).

A média geral não apaga os confrontos desfavoráveis. No canônico, cinco pares ficaram fora da referência de 35–65%, incluindo Espadachim contra Lutador (23%) e Atirador contra Mago (78%). Nas 12 variações, seis pares ficaram fora: Lutador × Ciborgue (34,03%), Lutador × Curandeiro (65,97%), Atirador × Mago (66,67%), Atirador × Curandeiro (30,56%), Assassino × Ciborgue (29,17%) e Ciborgue × Mago (31,94%), sempre expressos como aproveitamento da primeira classe.

Não houve par agregado 0/100. Dentro de uma única combinação de equipamento, 19 das 252 células apresentaram 0/6 ou 6/6: seis partidas não demonstram que um confronto seja impossível nem permitem descartá-lo. As matrizes preservam os resultados completos.

### Espelhos e duração

Os 70 espelhos no nível 40 não atingiram o limite de tempo. Houve quatro mortes simultâneas, duas de Espadachim e duas de Atirador, em dez lutas de cada classe. Os lados reais registraram 25 vitórias do desafiante, 41 do defensor e quatro empates; a amostra não certifica ausência de vantagem de lado.

Ciborgue × Ciborgue no nível 40 durou em média 52,39 s. Uma confirmação adicional de 20 espelhos no nível 20 também terminou sem timeout, com uma morte simultânea: média de 76,46 s e máximo de 84,9 s. A sustentação deixou de produzir o empate por tempo em todas as partidas observado na proposta, mas esse espelho continua mais longo que os demais.

### Arquivos e reprodução

- [Resultados por classe e intervalos](pvp-level40-classes.csv).
- [Matriz canônica](pvp-level40-canonical-matrix.csv) e [matriz dos 12 equipamentos](pvp-level40-new-gears-matrix.csv).
- [Contagens por confronto](pvp-level40-matchups.csv), [espelhos](pvp-mirrors.csv) e [dispersão por equipamento](pvp-level40-gear-scores.csv).
- [Configurações, hashes e resumo da confirmação](pvp-confirmation.json).

O IC95 do aproveitamento entre equipamentos usa Student t sobre 12 médias, com 11 graus de liberdade. O intervalo Wilson da taxa binária de vitórias está em colunas separadas; não representa o aproveitamento com meio ponto por empate.

Sementes de combate: canônico `742700`, novos equipamentos `742800` e espelhos Ciborgue N20 `742900`. Os novos equipamentos são `verify-balance-01` até `verify-balance-12`. Cada par tem 25 repetições por lado no canônico e três por lado nos novos equipamentos; os espelhos têm cinco por lado/classe no N40 e dez por lado no Ciborgue N20.

## Progressão e equipamentos

A confirmação de progressão teve 3.528 duelos adicionais. Nos níveis 20, 80 e 120 foram 1.008 por nível, com 12 equipamentos e 288 participações por classe. A triagem dos níveis 30, 60 e 100 teve 168 por nível, com quatro equipamentos e 48 participações por classe. Nenhum desses duelos atingiu o limite de tempo.

| Classe | N20 | N80 | N120 |
|---|---:|---:|---:|
| Espadachim | 46,88% | 46,01% | 51,74% |
| Lutador | 50,87% | 54,34% | 44,79% |
| Atirador | 45,49% | 47,92% | 44,62% |
| Assassino | 41,84% | 49,65% | 53,13% |
| Ciborgue | 57,29% | 52,08% | 49,48% |
| Mago | 53,13% | 45,49% | 51,04% |
| Curandeiro | 54,51% | 54,51% | 55,21% |

Os níveis intermediários usam uma amostra menor e outras sementes de equipamento. Apresentaram variação maior: por exemplo, Lutador teve 32,29% no N30 e 66,67% no N60; Assassino teve 36,46% no N60. Esses resultados não isolam o efeito causal do nível e não sustentam a afirmação de que toda a progressão esteja entre 45% e 55%.

Os [agregados por nível/classe](pvp-progression-classes.csv), [confrontos](pvp-progression-matchups.csv) e [equipamentos](pvp-progression-gear-scores.csv) permitem examinar os desvios sem escondê-los em uma média dos níveis. Os marcos usam sementes `verify-balance-01..12`, duas repetições por lado e semente-base `743700`; os intermediários usam `verify-mid-01..04`, uma repetição por lado e semente-base `743800`.

## Limites de interpretação

As faixas de 45–55% no PvP geral, 35–65% por adversário e ±10% de XP são referências da proposta. A implementação melhora o diagnóstico inicial, mas uma média agregada não certifica cada equipamento, par de classes ou nível. Os resultados de confirmação e de sensibilidade devem ser lidos separadamente do treinamento usado para escolher os fatores.

O teste de up de maior duração cobre nível 40 em dois mapas. A triagem curta dos níveis 20, 80 e 120, com apenas duas sementes de três minutos por classe no último mapa disponível, encontrou razões entre maior e menor XP de 1,36, 1,40 e 1,50, respectivamente. Não há evidência para afirmar a mesma faixa de ±10% em todos os níveis. Outras frutas, talentos, composições de grupo e economia de longo prazo também precisam de amostras próprias.

As regressões de comportamento verificam os caminhos de cura em aliados, Fênix, Mera, Zoan, talentos independentes, sobrecura, proteção, replay, migração e apresentação contextual. Elas verificam correção de integração; não atribuem uma taxa de vitória global a todas essas combinações.
