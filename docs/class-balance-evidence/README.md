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

Esta confirmação foi executada novamente **após a correção de navegação**, no motor final `778bb6ae…` e no mundo `297a22af…`. São 140 caçadas: sete classes × dois mapas × dez sementes, com 600 segundos virtuais cada, totalizando 23 h 20 min de tempo simulado. As sementes são `324700 + i × 7919`, para `i = 0..9`; o equipamento é `kaizoku-lv40-v1`. As sete fixtures, incluindo atributos e itens, são exatamente iguais às da coleta anterior.

As médias incluem deslocamento, espera e respawn. Poções de vida restauram 25% do HP, são usadas no limiar de 40% e respeitam nove segundos entre usos; há estoque abundante. Nenhuma caçada terminou com morte ou consumo de poção de energia. O tempo de abate nos CSVs mede somente o período engajado em combate.

| Classe | Alabasta, XP/min | Loguetown, XP/min | Vida/10 min em Alabasta | Vida/10 min em Loguetown |
|---|---|---|---|---|
| Espadachim | 300,3 | 152,7 | 30,6 | 23,8 |
| Lutador | 279,3 | 143,1 | 0,0 | 0,0 |
| Atirador | 304,5 | 162,0 | 21,8 | 19,5 |
| Assassino | 303,1 | 153,6 | 29,5 | 22,6 |
| Ciborgue | 281,4 | 137,1 | 0,0 | 0,0 |
| Mago | 298,2 | 165,0 | 25,8 | 22,2 |
| Curandeiro | 279,3 | 150,0 | 0,0 | 0,0 |

A razão entre a maior e a menor média desta execução foi **1,090 em Alabasta** e **1,204 em Loguetown**. Lutador, Ciborgue e Curandeiro mantêm vantagem no consumo de poções. Essas diferenças descrevem especialidades; não se exige que toda classe tenha o mesmo ritmo e custo.

Os [140 registros finais](pve-level40-runs.csv) e os [14 agregados com IC95%](pve-level40-summary.csv) usam a execução nova. O intervalo usa Student t com nove graus de liberdade sobre as dez sementes de cada classe/mapa e não representa todas as builds possíveis. Foram preservados, sem alteração dos arquivos originais, os [140 registros anteriores à navegação](pve-level40-runs-before-navigation.csv) e seus [14 agregados](pve-level40-summary-before-navigation.csv).

### Diferenças antes e depois da navegação

A comparação pareada usa as mesmas classes, itens, mapas e sementes. Dos 140 registros, **62 mudaram em algum dos 37 campos**, dos quais **38 tiveram mudança no XP**. Mudanças apenas de distância percorrida ou posição final também contam na primeira quantidade. O XP total passou de 309.910 para 310.960; o consumo total de vida passou de 1920 para 1958 poções. Quedas de rendimento também foram mantidas.

| Classe | Δ XP/min em Alabasta | Δ XP/min em Loguetown |
|---|---|---|
| Espadachim | 0,0 | 0,0 |
| Lutador | -0,7 | 0,0 |
| Atirador | 4,2 | 2,1 |
| Assassino | 0,0 | 0,0 |
| Ciborgue | 0,0 | -0,3 |
| Mago | 1,4 | 3,0 |
| Curandeiro | -0,7 | 1,5 |

Os [deltas por semente](pve-navigation-deltas.csv) e a [comparação com hashes e proveniência](pve-navigation-comparison.json) preservam os resultados completos. A execução final de 140 foi uma chamada direta do harness: seu JSON registra as assinaturas de motor, mundo, adaptador e ferramenta, mas **não possui um manifesto independente de arquivos no início e no fim**. A auditoria de 158 arquivos descrita no controle seguinte pertence somente às 168 caçadas de sensibilidade.

### Equivalência histórica após a correção de cadência PvP

A coleta anterior foi feita no motor `02d2af22…`, antes da correção do relógio de básicos PvP e da borda de reserva de desgaste da cura ofensiva. Uma comparação pareada repetiu 28 caçadas de cada lado, com **todos os 37 campos de cada registro exatamente iguais**. O lado anterior também coincide com o subconjunto da confirmação original. A [prova histórica de equivalência](pve-scheduler-equivalence.json) conserva os hashes completos.

As alterações posteriores da tabela de fatores atingiram somente o PvP. A opção omitida de aprimoramento e `--plus 0` também conservaram exatamente as sete fixtures e seus 77 itens. Essa verificação explica a continuidade entre versões; os CSVs principais agora contêm a execução real de 140 caçadas após a navegação, sem depender da equivalência histórica para substituir uma coleta.

### Correção da parada na caçada

No controle de sensibilidade, o Curandeiro em Alabasta, semente `752619`, deixou de encontrar rotas após seu último abate aos 120,5 s, embora continuasse vivo, com caçada ligada e dez monstros vivos. A posição exata era livre; o centro de sua célula e os quatro vizinhos cardinais estavam bloqueados. Uma saída diagonal livre era rejeitada antes da checagem geométrica exata.

A correção permite essa saída somente na primeira aresta, a partir da posição real, exigindo o teste original completo de colisão. As demais arestas preservam a restrição contra cortar quinas. Não há teleporte ou liberação de destinos bloqueados. Três regressões reproduziram o problema antes da mudança e passaram depois; os 19 testes consumidores de navegação também passaram.

A [reprodução pareada](healer-outlier-navigation-comparison.json) passou de sete para 18 abates em 300 s: **98 para 252 XP/min**, sem mortes ou poções de vida nos dois casos. Os ataques básicos passaram de 121 para 308, com `auto=true` preservado. O resultado anterior permanece registrado; ele não foi descartado.

A [prova de rotas](saved-routes-navigation-proof.json) verificou 45 mapas, sem mudança de grids, colisores, footprints ou funções de movimento. Noventa e três rotas salvas válidas produziram os mesmos estados finais e número de frames; as 93 rotas recalculadas também foram idênticas.

A assinatura do mundo mudou de `6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958` para `297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a`; a assinatura do motor de combate permaneceu a mesma nessa correção. Foram repetidos **328 duelos** da confirmação, incluindo níveis 20/40/80/120, espelhos, potencial 80 e forja +3: [todos os registros ficaram exatamente iguais](navigation-pvp-equivalence.json). Essa verificação permite conservar os resultados PvP com sua proveniência original, sem alegar uma nova execução de todos os duelos após a mudança geométrica.

### Sensibilidade de equipamentos e atributos — PvE

Foram repetidas **168 caçadas adicionais**, com as mesmas sementes `744700`, `752619` e `760538`: quatro condições × sete classes × dois mapas × três sementes de 300 s, totalizando 14 horas virtuais. O nível do personagem e do equipamento permanece 40, com a semente de equipamento `kaizoku-lv40-v1`. A distribuição uniforme aplica 39 pontos a cada atributo e representa outra build. Esse controle de três sementes por combinação é separado da confirmação de dez sementes acima.

| Condição | Caçadas com XP alterado | XP total antes → depois | Poções de vida antes → depois |
|---|---|---|---|
| P50 +0, perfil oficial | 4/42 | 45200 → 46220 | 265 → 267 |
| P80 +0, perfil oficial | 6/42 | 53010 → 53210 | 60 → 61 |
| P50 +3, perfil oficial | 12/42 | 66430 → 66530 | 67 → 66 |
| P50 +0, uniforme | 8/42 | 43690 → 43560 | 287 → 285 |

Nenhum desses 168 casos teve morte ou consumo de poção de energia. Os 37 campos foram comparados por semente: 56 corridas mudaram em algum campo e 30 no XP. Os [168 casos compactos](pve-sensitivity-runs.csv) incluem XP e poções anteriores junto das medições novas; os [56 agregados](pve-sensitivity-summary.csv) incluem IC95% e diferenças pareadas, usando Student t com dois graus de liberdade.

O Curandeiro de referência em Alabasta passou de 214,67 para **266 XP/min** em média após corrigir o caso travado. O Lutador P80 em Loguetown permaneceu em **132 XP/min**, com sementes de 126, 114 e 156 XP/min e zero poções de vida: essa diferença não foi resolvida por esta correção específica. O Mago uniforme em Alabasta caiu de 280 para 261,33 XP/min; os deltas negativos também foram preservados. Não houve ajuste de coeficientes para absorver esses resultados.

Nesta sensibilidade, os atributos e itens são exatamente iguais antes/depois, e **158 arquivos permaneceram iguais no início e no fim de cada uma das quatro fases**, com o mesmo digest de fontes em todas. A [auditoria própria da sensibilidade](pve-sensitivity-navigation-comparison.json) registra os hashes, as configurações e os limites de interpretação. Nenhum dos 1.008 duelos originais da sensibilidade foi repetido nesta coleta de PvE.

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

## Sensibilidade no PvP

Os 1.008 duelos adicionais de [sensibilidade a equipamento e atributos](sensitivity.md) comparam potencial 50, potencial 80, forja +3 e distribuição uniforme. O relatório mantém os resultados por classe e por adversário, incluindo o Ciborgue com 70,83% em potencial 80 +0 e em potencial 50 +3, como condições separadas. São três sorteios de equipamento por condição; a vantagem alta, os pares 11–1 e as respostas observadas não ficam escondidos na média da confirmação principal.

Somando confirmação no nível 40, espelhos, progressão e sensibilidade, foram 7.188 duelos sem timeout, além das 328 repetições de equivalência após a navegação. Os testes de integração, o resultado da suíte completa e a comparação com a base estão em [validação](validation.md).

## Limites de interpretação

As faixas de 45–55% no PvP geral, 35–65% por adversário e ±10% de XP são referências da proposta. A implementação melhora o diagnóstico inicial, mas uma média agregada não certifica cada equipamento, par de classes ou nível. Os resultados de confirmação e de sensibilidade devem ser lidos separadamente do treinamento usado para escolher os fatores.

O teste de up de maior duração cobre nível 40 em dois mapas. A triagem curta dos níveis 20, 80 e 120, com apenas duas sementes de três minutos por classe no último mapa disponível, encontrou razões entre maior e menor XP de 1,36, 1,40 e 1,50, respectivamente. Não há evidência para afirmar a mesma faixa de ±10% em todos os níveis. Outras frutas, talentos, composições de grupo e economia de longo prazo também precisam de amostras próprias.

As regressões de comportamento verificam os caminhos de cura em aliados, Fênix, Mera, Zoan, talentos independentes, sobrecura, proteção, replay, migração e apresentação contextual. Elas verificam correção de integração; não atribuem uma taxa de vitória global a todas essas combinações.
