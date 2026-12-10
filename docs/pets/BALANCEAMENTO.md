# Mascotes — balanceamento dos objetivos gratuitos

## Parâmetros preservados

**Todos os parâmetros de desbloqueio informados pelo proprietário foram mantidos exatamente.** O nível é um mínimo de elegibilidade; não significa que toda build desse nível já deve cumprir o poder e os objetivos complementares. O personagem pode completar os objetivos posteriormente, sem perder o acesso ao resgate.

| Mascote | Nível mínimo | Poder permanente | Atributo principal | Cartaz | Nível da tripulação |
|---|---:|---:|---:|---:|---:|
| Den Den Mushi | **35** | **10.000** | **150** | **900.000** | **2** |
| Hattori | **70** | **30.000** | **275** | **1.750.000** | **4** |
| Suu | **100** | **15.000** | **400** | **3.500.000** | **6** |

Nível e poder são obrigatórios. Entre atributo principal, cartaz e tripulação, bastam **dois de três**. O relatório mede builds intermediárias e os componentes desses objetivos; não altera parâmetros, não recomenda reduzi-los, não concede mascotes e não modifica saves.

Fonte de configuração: [pet-rules.js](../../pet-rules.js). O teste de regressão [pets-rules.test.cjs](../../tests/pets-rules.test.cjs) verifica os quinze valores exatos acima. Os campos `originalRequirements` e `configuredRequirements` dos resultados coincidem e permitem auditar que nenhum requisito foi substituído pelo simulador.

## Método e limites

Foram calculadas **168 builds**: sete classes × quatro facções × três níveis × dois perfis de equipamento. Classes: Espadachim, Lutador, Atirador, Assassino, Ciborgue, Mago e Curandeiro. Facções: Piratas, Marinha, Revolucionários e Governo Mundial.

O simulador reaproveita [tools/class-balance/fixtures.cjs](../../tools/class-balance/fixtures.cjs), o gerador e o fortalecimento reais. Cada build usa 11 equipamentos, dez raros e um incomum, todos no nível do personagem, potencial 50, durabilidade cheia e fortalecimento uniforme +0 ou +3. O colar permanece incomum, conforme a fixture existente. As armas básicas são promovidas pelas famílias reais de fusão. As peças isoladas não ativam bônus de conjunto. Os níveis de equipamento 35, 70 e 100 estão cobertos pelo catálogo atual de caçada.

Não foram usados fruta, pérolas, mascote, VIP, território, tripulação, Haki, pontos de talentos legados, bônus temporários ou equipamento acima do nível. A distribuição de atributos é o perfil intermediário existente de cada classe. Os talentos seguem as escolhas de ramos já usadas pela fixture de Crônicas, porém recebem somente PT de conquistas que o histórico explícito satisfaz. Não existe concessão de um PT por nível nesta simulação.

O poder segue o pipeline usado por [permanentCharacterPower](../../apps/game-server/src/characters/power.ts): derivação permanente, sem estado de combate nem mascote, seguida de piso e limite numérico. O teste [pets-balance.test.mts](../../tests/foundation/pets-balance.test.mts) confronta **todas as 168 builds** com `deriveOriginalFighter`, valida os inventários pelo schema real e exige poder inteiro exatamente igual. Nos demais campos numéricos, admite apenas diferença de 1e-9: a ordem dos slots após o parse do schema muda a ordem de soma de ponto flutuante, sem alterar nenhum resultado de poder ou objetivo.

O atributo principal vem de `MarePetRules.primaryAttribute`, que consulta os papéis em [character-system.js](../../character-system.js). Isso inclui a melhor alternativa de Força/Destreza quando permitida e a soma Inteligência + Espírito para Curandeiro. Não foi criada uma associação paralela de classes.

Esta é uma **simulação de builds obtidas e histórico declarado**. Não é telemetria de contas, previsão de horas de farm, simulação de probabilidade de drops nem medição de tempo para obter materiais. O +3 condiciona cada tentativa ao sucesso, pagando os custos do fortalecimento real; falhas de aquisição e custos das fusões anteriores não foram estimados.

## Hipóteses de progressão

As promoções de hierarquia foram assumidas como já confirmadas: nível 35 → tier 2, nível 70 → tier 3 e nível 100 → tier 5. Esses tiers exigem o nível correspondente no sistema atual; não pressupõem moedas coletivas das promoções 6/7. Os quatro grupos usam suas próprias facções e seus modificadores reais.

| Nível | Abates históricos | Berry acumulados declarados | Saldo atual | Ilhas visitadas | Impel já concluído | Hierarquia |
|---:|---:|---:|---:|---:|---:|---:|
| 35 | 2.000 | Pelo menos 100.000 | 25.000 | 5 | 5 | 2 |
| 70 | 10.000 | Pelo menos 1.000.000 | 100.000 | 5 | 10 | 3 |
| 100 | 10.000 | Pelo menos 1.000.000 | 100.000 | 5 | 15 | 5 |

O histórico de Berry é elevado, quando necessário, para cobrir o custo real do +3 mais o saldo preservado. No nível 35, isso corresponde a **207.050 Berry** acumulados para a variante +3. O histórico é atribuído à progressão gratuita, sem compra; a taxa de obtenção não foi simulada. Cada conquista, seu orçamento de PT e os valores exatos estão registrados por build no JSON.

| Nível | Custo do +3 nos 11 itens | Materiais do +3 | PT resgatados no perfil +3 |
|---:|---:|---:|---:|
| 35 | 182.050 Berry | 638 | 13 |
| 70 | 289.520 Berry | 847 | 22–24 |
| 100 | 381.920 Berry | 1.023 | 29 |

Haki aprendido é zero em todos os casos. A progressão atual exige fragmentos cujas fontes ainda estão pendentes; presumir três ramos aprendidos criaria uma vantagem sem fonte demonstrada. Frutas registradas e bônus de coleção também são zero.

### Cartaz e saldo são grandezas diferentes

O valor de cartaz é calculado por [bounty-system.js](../../bounty-system.js), com os mesmos componentes usados por [readBounty](../../apps/game-server/src/characters/bounty.ts): poder permanente, nível, hierarquia, Impel, Haki, fração de conquistas, saldo e poder da tripulação. Os componentes competitivos atualmente desativados continuam desativados. A tripulação contribui zero nesta avaliação solo.

O saldo de Berry participa somente com o peso já existente na fórmula do cartaz. Ele **não é comparado ao requisito de desbloqueio**, não é consumido e não representa o cartaz. Por exemplo, as builds de Den Den Mushi têm saldo de 25.000 e cartazes entre 649.771 e 696.428 no perfil +3. O Berry acumulado serve às conquistas existentes, sem virar uma nova condição para o mascote.

## Resultados nos níveis mínimos

Cada linha abaixo contém as 28 combinações de classe e facção. “Aptas solo” exige nível, poder, atributo principal e cartaz, sem usar a alternativa de tripulação. O histórico de Impel é o da tabela anterior.

| Mascote / nível | Fortalecimento | Poder permanente | Atributo principal | Cartaz | Aptas solo nesse cenário |
|---|---:|---:|---:|---:|---:|
| Den Den Mushi / 35 | +0 | 5.853–7.355 | 184,926–329,664 | 587.123–633.566 | 0/28 |
| Den Den Mushi / 35 | +3 | 7.934–9.769 | 184,926–329,664 | 649.771–696.428 | 0/28 |
| Hattori / 70 | +0 | 11.568–15.165 | 345,436–608,296 | 1.432.880–1.568.200 | 0/28 |
| Hattori / 70 | +3 | 15.966–21.113 | 345,436–608,296 | 1.595.336–1.798.024 | 0/28 |
| Suu / 100 | +0 | 18.342–24.621 | 513,370–885,995 | 3.423.172–3.877.400 | 21/28 |
| Suu / 100 | +3 | 25.513–34.442 | 513,370–885,995 | 3.923.669–4.336.438 | 28/28 |

Todas as 168 builds atingem o atributo principal correspondente. As builds de Den Den Mushi e Hattori ainda não atingem o poder exigido nessas fotografias de nível 35/70; isso não demonstra impossibilidade de obtê-los posteriormente. O nível posterior de conclusão de cada build não foi estimado.

Em Hattori, duas das 28 builds +3 já cumprem o cartaz. As outras 26 podem cumprir esse componente avançando de 10 até **11–17 andares totais** de Impel, mantendo o poder medido. São até sete andares adicionais ao histórico inicial. Esse avanço não substitui os 30.000 de poder permanente: as duas condições continuam independentes.

### Menor poder por classe entre as quatro facções (+3)

| Classe | Nível 35 | Nível 70 | Nível 100 |
|---|---:|---:|---:|
| Espadachim | 8.314 | 17.232 | 27.879 |
| Lutador | 8.487 | 17.649 | 28.833 |
| Atirador | 7.934 | 16.190 | 26.039 |
| Assassino | 8.001 | 15.966 | 25.513 |
| Ciborgue | 9.302 | 19.063 | 31.136 |
| Mago | 9.208 | 19.811 | 32.280 |
| Curandeiro | 8.344 | 17.741 | 28.975 |

O JSON/CSV permite conferir os valores individuais, as duas alternativas físicas quando cabíveis, a soma do Curandeiro, custos, facção, talentos e cada componente do cartaz. Os mínimos da tabela são observações da fixture, não novos requisitos de desbloqueio.

## Verificação de Impel no motor real

Foram executados **252 percursos sequenciais**, cada um começando no andar 1: 28 builds +3 × três mascotes × três sementes. Isso produziu **4.224 combates de andar**. O alvo de cada percurso é o número de andares que satisfaria o cartaz informado no poder medido, ou o histórico inicial declarado, prevalecendo o maior.

O simulador usa `Prison.rollEncounter`, `world-battle.enterPrison` e `world-battle.step`, com passo de 0,25 s e limite de 300 s por andar. Mantém a energia, o estoque e o cooldown das poções entre andares, usa a transição normal de HP definida pelo próprio motor e respeita a espera de 850 ms. Começa com 20 poções de vida e dez de energia, sem reposição durante o percurso. Para na primeira derrota ou timeout; não conta vitórias após renascer.

| Cartaz informado | Andares totais necessários em +3 | Percursos concluídos | Histórico inicial alcançado |
|---|---:|---:|---:|
| Den Den Mushi — 900.000 | 20–25 | **37/84** | 84/84 chegaram ao andar 5 |
| Hattori — 1.750.000 | 10–17 | **84/84** | 84/84 chegaram ao andar 10 |
| Suu — 3.500.000 | 3–10; testados até 15 | **84/84** | 84/84 chegaram ao andar 15 |

No cenário de Den Den Mushi, houve derrotas em Espadachim (12/12), Atirador (12/12), Assassino (12/12) e Mago (11/12). Entre as 47 derrotas, **40 ocorreram com poções ainda disponíveis**. Doze das 28 combinações completaram o percurso de cartaz nas três sementes. Esses resultados descrevem as builds de nível 35 escolhidas; não foram extrapolados para personagens mais avançados, outros equipamentos ou outras distribuições.

No cenário de Hattori, todos os percursos de cartaz foram concluídos sem consumir poções; o requisito independente de 30.000 de poder continuou pendente. Suu também completou os 15 andares de verificação sem poções e suas 28 builds +3 já cumpriam os requisitos no histórico declarado. Cumprir o cartaz isoladamente não equivale a desbloquear um mascote, e a análise não afirma que 168/168 builds estavam aptas.

### Sensibilidade superior do cartaz

Como análise de sensibilidade da fórmula, também foi calculada a saturação dos componentes solo: 100 andares, 10.000 abates, cinco ilhas, 10 milhões de Berry de saldo/riqueza, sem fruta, Haki ou tripulação e mantendo o poder medido. Os cartazes resultantes em +3 são 3,60–3,86 milhões no nível 35, 7,40–8,34 milhões no nível 70 e 16,85–18,62 milhões no nível 100.

Esse é um teto condicional para a build e o histórico considerados, **não um progresso razoável ou demonstrado nesses níveis**. Vencer o andar 100 ou acumular 10 milhões não foi simulado. Essa sensibilidade não é uma recomendação de farm e não determina parâmetros de desbloqueio.

## Reprodução e artefatos

```sh
node tools/pets-balance.cjs
node tools/pets-balance.cjs --prison
node --import tsx --test tests/foundation/pets-balance.test.mts
node --test tests/pets-rules.test.cjs tests/pet-ui.test.cjs
```

`--out-dir CAMINHO` permite gravar outra execução sem sobrescrever os resultados de referência. A execução sem `--prison` recalcula apenas a matriz; a opção `--prison` executa novamente os 252 percursos. A matriz registra hashes dos arquivos de regras, hipóteses, componentes do cartaz e os requisitos informados/aplicados, que permanecem idênticos.

- [CSV das 168 builds](balance-results/pets-balance.csv).
- [JSON completo da matriz](balance-results/pets-balance.json).
- [JSON dos 252 percursos, incluindo cada andar](balance-results/pets-prison.json).
- [Simulador reproduzível](../../tools/pets-balance.cjs).
- [Teste de paridade autoritativa, invariantes e percurso](../../tests/foundation/pets-balance.test.mts).

## Validação executada

| Categoria | Execução | Resultado e alcance |
|---|---|---|
| Cálculo simulado | 168 builds | Todas confrontadas com o derivador real do servidor; poder idêntico. |
| Combate simulado | 252 percursos / 4.224 andares | Motor real, três sementes e estoque finito; resultados acima. |
| Testes automatizados | Quatro testes de balanceamento | Paridade, fontes explícitas, rejeição de equipamento proibido, determinismo e estoque do percurso. |
| Regras / HUD | 19 testes | Parâmetros originais exatos, dois de três, autoridade do snapshot, fragmentos, VIP, PvP e passivas. |
| Navegador | 1440×900, 390×844 e 320×700 | HUD real, arte real e renderer real; transporte autenticado substituído por fixture isolada. Capturas refeitas com os objetivos aplicados. |
| Observação de contas reais | Não usada neste relatório | Nenhum resultado simulado é apresentado como telemetria ou sessão de produção. |

As capturas da HUD cobrem Den Den Mushi com poder 10.000/cartaz 900.000, Hattori com poder 30.000, fragmentos bloqueados, VIP, a exceção de Onimaru no PvP e os dois tamanhos de celular. Os valores correntes dos personagens no harness visual são fixtures de interface, não builds medidas na matriz. A medição de desempenho e a demonstração multiplayer pertencem aos respectivos relatórios da integração; esta matriz não mede custo de renderização nem latência do servidor.
