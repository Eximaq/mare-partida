# Crônicas do Século Perdido — medições de combate

> **Histórico da calibração anterior.** Os atributos, tetos e resultados abaixo foram substituídos pelo [rebalanceamento de dano e sustentação de 11/12/2026](CHRONICLES-SUSTAIN-BALANCE.md), validado com personagens comuns próximos à captura fornecida. Este documento mantém os resultados antigos como evidência e não descreve o dano atual dos guardiões.

**Resultados medidos; este relatório não declara o balanceamento aprovado.** A calibração está explícita nas regras versionadas. O executor lê essas regras e nunca as modifica durante uma simulação.

Execução: 2334 tentativas, 778 configurações, 3 sementes por configuração, limite 600s, passo externo 0.1s e subpassos reais de 0,05s.
Motor: `1ffe74326a9d920d00f85252ceceabe959b6b405d4815b1c5cc6fb5c8e48d088`.
Crônicas: `c742bcae27444915b250835fbd776c30baea141fe81a17744e4740b3afe47e9a` (regras), `e20c97ddd85f3362d025a7102f76ea37681e2ff574174975ac15ac1c85dcf027` (simulador).

## Critérios e achados

- Solo forte no mesmo nível/+10, modo automático nativo: **nenhuma vitória observada**; 0 configurações com ao menos uma vitória.
- Solo forte no mesmo nível/+10, piloto de desvio: **nenhuma vitória observada**; 0 configurações com ao menos uma vitória. O desvio é movimento legal, não alteração de atributos.
- Benn Nv.40 contra personagens Nv.80 fortes: sword/auto: 2/3, 31,1s nas vitórias; brawler/auto: 0/3, —s nas vitórias; gunner/auto: 3/3, 15,4s nas vitórias; rogue/auto: 3/3, 30,03s nas vitórias; cyborg/auto: 3/3, 24,37s nas vitórias; strategist/auto: 3/3, 26s nas vitórias; healer/auto: 2/3, 37s nas vitórias; brawler (Gura)/auto: 3/3, 25,77s nas vitórias; sword/dodge: 3/3, 36,17s nas vitórias; brawler/dodge: 3/3, 48,53s nas vitórias; gunner/dodge: 3/3, 16,3s nas vitórias; rogue/dodge: 3/3, 30,23s nas vitórias; cyborg/dodge: 3/3, 32,1s nas vitórias; strategist/dodge: 3/3, 31,97s nas vitórias; healer/dodge: 2/3, 41,9s nas vitórias; brawler (Gura)/dodge: 3/3, 36,47s nas vitórias.
- Restrições de acesso não participam desta simulação; cada solo foi realmente resolvido pelo combate.
- Falta de Poneglyph, atomicidade, inventário cheio, desconexão/reconexão e duplicação de recompensas pertencem aos testes de integração do servidor; não são resultados deste benchmark.

## Alcance da viabilidade demonstrada

| Perfil | Piloto | Vitórias/tentativas | Duplas | Trios | Quartetos |
|---|---|---:|---:|---:|---:|
| equipped | auto | 0/1113 | 0/168 | 0/168 | 0/189 |
| strong | auto | 531/1125 | 93/168 | 151/168 | 185/189 |
| strong | dodge | 35/96 | — | — | — |

**O perfil equipped não venceu nenhuma das 1113 tentativas, inclusive em Party.** A viabilidade cooperativa observada nesta calibração pertence às builds strong, com refino +20, pérolas Nv.5 e progressão veterana descrita abaixo. Os dados não demonstram uma experiência viável para o investimento intermediário +10/pérolas Nv.3; essa limitação permanece visível, em vez de ser omitida ou substituída por uma build diferente.

**Marco permanece um encontro cooperativo nas builds medidas:** não houve vitória solo Nv.220 em 21 tentativas. O teto de equipamento Nv.180 reduz a diferença real de atributos; a seção de progressão abaixo apresenta os números. Não se afirma que +40 níveis garantem vitória nesse guardião.

## Fixtures e limites

- `equipped`: arma lendária nativa, conjuntos épicos nativos, demais acessórios disponíveis; refino +10, potencial 90, pérolas Nv. 3.
- `strong`: +20, potencial 100 e pérolas Nv. 5; arma lendária nativa; abaixo de 100, peças de armadura lendárias obtidas pela fusão básica habilitada; a partir de 100, conjunto lendário nativo. Supremo foi excluído porque sua receita de fusão está desabilitada.
- Equipamentos limitados ao nível do personagem e ao maior nível de drop disponível (180). Armas abaixo de 100 usam o contrato de síntese existente. Custos de refino são pagos pela função real, condicionando o sorteio ao sucesso; tempo/custo de aquisição de toda a build não é modelado.
- Perfis de atributos reais da classe. Veterano com saldo de PT legado congelado em min(nível,100), mais conquistas realmente validadas para o histórico controlado de riqueza/poder/nível/Haki. Esse saldo não é concedido a personagens novos. Sem bônus de tripulação, território, coleção de espadas ou cosméticos; hierarquia inicial 1.
- Paridade verificada pelo teste `tests/foundation/chronicles-benchmark-fixtures.test.mts`: as instâncias passam no schema compartilhado e os atributos coincidem com `deriveOriginalFighter` do servidor para todas as classes nos níveis 40, 80 e 180.
- Haki completo aprendido pelas transições reais de investimento somente a partir do nível 50; uso de Vontade, recargas e esgotamento reais. Frutas por classe e talentos constam integralmente no JSON de fixtures; não é busca exaustiva de todas as builds possíveis. O suporte usa Phoenix sem forçar transformação, preservando as curas de classe.
- Estoque de poções suficiente para a tentativa, recuperação e recarga compartilhada reais de 15 s. A ferramenta desconta cada uso. Sem respawn; uma derrota encerra o solo ou remove o integrante do combate.
- Navegação e spawns reais do santuário. `auto` usa ataques, skills, frutas, kiting e comportamento nativo do jogo. `dodge`, quando incluído, é um piloto separado que reage 250 ms após a sinalização e percorre uma rota legal, interrompendo ataques; nunca é agregado ao piloto `auto`.
- Desgaste real a cada ação confirmada. A ferramenta rejeita uma simulação que cruze 80% de durabilidade sem recalcular atributos; todos os resultados emitidos permaneceram acima desse patamar.
- DPS = dano efetivamente registrado / duração total, incluindo aproximação e movimento. Tempo de vitória exclui derrotas/timeouts. Dano por habilidade do guardião = perda efetiva de HP medida pelo motor, após mitigação; escudos e curas reativas podem produzir diferenças em relação aos eventos de dano recebido.
- Recuperação de HP é observada em cada aumento real de HP escrito pelo motor, sem trocar fórmulas ou inserir contexto PvP. Inclui regeneração, poções, curas e talentos reativos; os registros por intervalo de 10 s permitem inspecionar a sustentação antes/depois da pressão. Cura aliada elegível para recompensa continua sendo o campo separado `healing` do simulador.
- Sementes independentes medem variação do combate sobre um sorteio fixo e reproduzível de equipamento. Taxas observadas em poucas tentativas não provam impossibilidade universal nem estimam com precisão a população de jogadores.

## Atributos reais dos guardiões

| Guardião | Nível | HP1 | HP2 | HP3 | HP4 | Atq físico/mágico | Def física/mágica | Precisão | Movimento | Básico(s) | Alcance | Teto por impacto |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Benn Beckman | 40 | 602.620 | 602.620 | 602.620 | 602.620 | 1.200.604/1.200.604 | 817/309 | 1 | 100 | 0,85 | 500 | 16.000 |
| Bon Clay | 80 | 2.000.221 | 2.000.221 | 2.000.221 | 2.000.221 | 14.000.088/14.000.088 | 2.495/931 | 1 | 125 | 1 | 70 | 36.000 |
| Enel | 95 | 3.000.122 | 3.000.122 | 3.000.122 | 3.000.122 | 24.000.002/24.000.002 | 2.960/1.099 | 1 | 100 | 1,1 | 300 | 25.300 |
| Franky | 114 | 4.500.633 | 4.500.633 | 4.500.633 | 4.500.633 | 76.000.233/76.000.233 | 4.032/1.501 | 1 | 90 | 1,15 | 90 | 53.300 |
| Brook | 130 | 5.999.039 | 5.999.039 | 5.999.039 | 5.999.039 | 59.500.146/59.500.146 | 4.049/1.505 | 1 | 130 | 0,85 | 75 | 51.000 |
| Eustass Kid | 150 | 7.500.426 | 7.500.426 | 7.500.426 | 7.500.426 | 87.749.858/87.749.858 | 5.098/1.890 | 1 | 95 | 1,2 | 100 | 57.600 |
| Marco | 180 | 8.998.310 | 8.998.310 | 8.998.310 | 8.998.310 | 146.399.689/146.399.689 | 5.594/2.069 | 1 | 115 | 1 | 95 | 69.600 |

Os perfis partem das masmorras finais de nível equivalente, com interpolação quando necessário. O multiplicador de ataque da masmorra é calculado uma vez; o motor de Crônicas recebe esse ataque efetivo. Os orçamentos calibrados, HP e tetos são fixos por guardião e iguais nas Parties de 1–4 participantes. Nenhum ataque consulta nível, HP ou tamanho da Party. A referência completa está no JSON.

### Pressão por tempo de combate

| Guardião | Pressão ativa a partir(s) | Aviso antecipado(s) | Multiplicador após aviso |
|---|---:|---:|---:|
| Benn Beckman | 38 | 5 | 12 |
| Bon Clay | 45 | 5 | 6 |
| Enel | 50 | 5 | 6 |
| Franky | 60 | 5 | 6 |
| Brook | 55 | 5 | 12 |
| Eustass Kid | 50 | 5 | 13,33 |
| Marco | 70 | 5 | 15 |

Quando habilitada, a pressão usa somente o cronômetro do combate ativo e é sinalizada antes de intensificar impactos. Desconexões com a sala pausada não avançam esse relógio. A fase não depende dos atributos ou do nível do jogador.

## Habilidades e dano efetivo

| Guardião | Habilidade | Mira | Recarga(s) | Preparação(s) | Conjurações | Perda HP total | Perda HP/conjuração |
|---|---|---|---:|---:|---:|---:|---:|
| Benn Beckman | Disparo de rifle | acompanhada | 0,85 | 0,26 | 5407 | 31.523.213,89 | 5.830,08 |
| Benn Beckman | Disparo de Haki | fixa ao anunciar | 6 | 0,7 | 1366 | 16.318.981,18 | 11.946,55 |
| Benn Beckman | Rajada de Precisão | fixa ao anunciar | 10 | 0,85 | 807 | 7.030.969,04 | 8.712,48 |
| Benn Beckman | Mira do Vice-Capitão | fixa ao anunciar | 21 | 1,55 | 415 | 4.925.174,47 | 11.867,89 |
| Bon Clay | Sequência de chutes | fixa ao anunciar | 1 | 0,22 | 3903 | 35.997.145,15 | 9.222,94 |
| Bon Clay | Bombardier Arabesque | fixa ao anunciar | 9,5 | 0,85 | 808 | 29.191.921,14 | 36.128,62 |
| Bon Clay | Dança do Okama Kenpo | fixa ao anunciar | 14,5 | 0,65 | 554 | 21.065.147,52 | 38.023,73 |
| Bon Clay | Contra-Ataque Acrobático | fixa ao anunciar | 19 | 0,8 | 365 | 16.426.577,97 | 45.004,32 |
| Enel | Descarga elétrica | fixa ao anunciar | 1,1 | 0,3 | 4902 | 70.820.824,23 | 14.447,33 |
| Enel | El Thor | fixa ao anunciar | 9,5 | 1,2 | 1039 | 43.833.854,99 | 42.188,5 |
| Enel | Descarga Divina | fixa ao anunciar | 16 | 1,3 | 649 | 32.996.213,06 | 50.841,62 |
| Enel | 200 Milhões de Volts — Amaru | fixa ao anunciar | 32 | 1,4 | 382 | 4.292.109,89 | 11.235,89 |
| Franky | Soco mecânico | fixa ao anunciar | 1,15 | 0,33 | 3856 | 87.244.797,32 | 22.625,73 |
| Franky | Strong Right | fixa ao anunciar | 8,5 | 0,8 | 1001 | 60.931.947,18 | 60.871,08 |
| Franky | Weapons Left | fixa ao anunciar | 15 | 1 | 576 | 33.416.100,38 | 58.014,06 |
| Franky | Coup de Vent | fixa ao anunciar | 22 | 1,5 | 377 | 17.616.808,61 | 46.728,94 |
| Brook | Golpe de espada | fixa ao anunciar | 0,85 | 0,18 | 5883 | 111.567.690,64 | 18.964,42 |
| Brook | Hanauta Sancho — Yahazu Giri | fixa ao anunciar | 10 | 0,9 | 999 | 48.578.479,87 | 48.627,11 |
| Brook | Dança da Lâmina | fixa ao anunciar | 14,5 | 0,8 | 691 | 49.185.689,1 | 71.180,45 |
| Brook | Passo Espectral | fixa ao anunciar | 18,5 | 0,75 | 503 | 29.758.746,35 | 59.162,52 |
| Eustass Kid | Golpe do braço metálico | fixa ao anunciar | 1,2 | 0,35 | 4931 | 146.806.653,77 | 29.772,19 |
| Eustass Kid | Atração Magnética | fixa ao anunciar | 12 | 1,1 | 896 | 27.040.058,98 | 30.178,64 |
| Eustass Kid | Punho Magnético | fixa ao anunciar | 16 | 1,25 | 692 | 75.336.257,28 | 108.867,42 |
| Eustass Kid | Repel | fixa ao anunciar | 21 | 1,2 | 488 | 55.346.908,82 | 113.415,8 |
| Marco | Golpe de chamas azuis | fixa ao anunciar | 1 | 0,25 | 5451 | 162.713.389,23 | 29.850,19 |
| Marco | Investida da Fênix | fixa ao anunciar | 10,5 | 1 | 1016 | 85.599.766,88 | 84.251,74 |
| Marco | Chamas Azuis | fixa ao anunciar | 15,5 | 1,15 | 716 | 148.936.354,25 | 208.011,67 |
| Marco | Chamas da Ressurreição | fixa ao anunciar | 28 | 1,4 | 179 | 10.760.627,98 | 60.115,24 |

A mira acompanhada, quando habilitada no rifle básico de Benn, atualiza a linha visível durante a preparação e exige alvo travado, alcance e linha de visão no impacto. Os especiais conservam as áreas anunciadas. Essa pressão pode ser interrompida por distância/cobertura; não é dano sem sinalização.

## Solos — equipped

Cada célula informa vitórias/tentativas. O tempo de vitória +40 usa somente vitórias; DPS e consumo de poções são médias de todas as tentativas +40, incluindo derrotas.

| Guardião | Classe | Piloto | Mesmo nível | +10 | +20 | +40 | Tempo vitória+40(s) | DPS+40 | Poções HP/MP+40 |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Benn Beckman | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 12.428,76 | 1/0 |
| Benn Beckman | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 5.885,85 | 2,33/0 |
| Benn Beckman | gunner | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 27.811,53 | 1/0 |
| Benn Beckman | rogue | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 15.881,95 | 1/0 |
| Benn Beckman | cyborg | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 14.569,62 | 1,33/0 |
| Benn Beckman | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 19.922,91 | 0/1 |
| Benn Beckman | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 9.227,11 | 1,33/0 |
| Bon Clay | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 42.457,3 | 1/0 |
| Bon Clay | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 16.614,51 | 3/0 |
| Bon Clay | gunner | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 51.084 | 1/0 |
| Bon Clay | rogue | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 43.138,53 | 1/0 |
| Bon Clay | cyborg | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 24.496,08 | 2/0 |
| Bon Clay | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 56.162,01 | 0/1 |
| Bon Clay | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 18.962,92 | 1/0 |
| Enel | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 36.545,04 | 1/0 |
| Enel | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 14.253,36 | 2,67/0 |
| Enel | gunner | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 57.080,59 | 1/0 |
| Enel | rogue | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 30.695,28 | 1,67/0 |
| Enel | cyborg | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 26.030,47 | 1/0 |
| Enel | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 36.391 | 0/1 |
| Enel | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 19.963,01 | 1,33/0 |
| Franky | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 66.571,12 | 1/0 |
| Franky | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 20.225,99 | 1,67/0 |
| Franky | gunner | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 62.610,24 | 1/0 |
| Franky | rogue | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 86.723,8 | 1/0 |
| Franky | cyborg | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 35.387,59 | 1,33/0 |
| Franky | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 69.269,38 | 0/1 |
| Franky | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 29.692,16 | 1/0 |
| Brook | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 59.488,36 | 1/0 |
| Brook | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 28.550,51 | 2,33/0 |
| Brook | gunner | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 71.681,08 | 1/0 |
| Brook | rogue | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 118.359,57 | 1/0 |
| Brook | cyborg | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 40.455,72 | 2,67/0 |
| Brook | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 68.843,36 | 0/1 |
| Brook | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 29.980,59 | 1/0 |
| Eustass Kid | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 76.570,04 | 0,67/0 |
| Eustass Kid | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 26.191,95 | 2,67/0 |
| Eustass Kid | gunner | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 82.934,28 | 1/0 |
| Eustass Kid | rogue | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 144.238,33 | 1/0 |
| Eustass Kid | cyborg | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 41.204,93 | 2,33/0 |
| Eustass Kid | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 62.803,34 | 0/1 |
| Eustass Kid | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 32.564,25 | 1,33/0 |
| Marco | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 75.965,82 | 1/0 |
| Marco | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 28.670,3 | 2/0 |
| Marco | gunner | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 94.757,37 | 1/0 |
| Marco | rogue | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 138.511,9 | 1/0 |
| Marco | cyborg | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 37.939,75 | 1/0 |
| Marco | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 97.636,93 | 0/1 |
| Marco | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 40.782,99 | 1/0 |

## Solos — strong

Cada célula informa vitórias/tentativas. O tempo de vitória +40 usa somente vitórias; DPS e consumo de poções são médias de todas as tentativas +40, incluindo derrotas.

| Guardião | Classe | Piloto | Mesmo nível | +10 | +20 | +40 | Tempo vitória+40(s) | DPS+40 | Poções HP/MP+40 |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Benn Beckman | sword | auto | 0/3 | 0/3 | 0/3 | 2/3 | 31,1 | 18.459,32 | 1/0 |
| Benn Beckman | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 9.722,82 | 1/0 |
| Benn Beckman | gunner | auto | 0/3 | 0/3 | 0/3 | 3/3 | 15,4 | 39.232,62 | 0/0 |
| Benn Beckman | rogue | auto | 0/3 | 0/3 | 0/3 | 3/3 | 30,03 | 20.073,28 | 0,67/0 |
| Benn Beckman | cyborg | auto | 0/3 | 0/3 | 3/3 | 3/3 | 24,37 | 24.776,68 | 0/0 |
| Benn Beckman | strategist | auto | 0/3 | 0/3 | 0/3 | 3/3 | 26 | 23.288,53 | 0/2 |
| Benn Beckman | healer | auto | 0/3 | 0/3 | 0/3 | 2/3 | 37 | 16.096,08 | 0,33/0 |
| Bon Clay | sword | auto | 0/3 | 0/3 | 0/3 | 3/3 | 42,17 | 47.570,72 | 0,67/0 |
| Bon Clay | brawler | auto | 0/3 | 0/3 | 0/3 | 3/3 | 50,43 | 39.669,33 | 0,33/0 |
| Bon Clay | gunner | auto | 0/3 | 0/3 | 3/3 | 3/3 | 22,37 | 89.569,27 | 0/0 |
| Bon Clay | rogue | auto | 0/3 | 0/3 | 0/3 | 3/3 | 41,03 | 48.846,15 | 1/0 |
| Bon Clay | cyborg | auto | 0/3 | 0/3 | 3/3 | 3/3 | 37,93 | 52.815,84 | 0/0 |
| Bon Clay | strategist | auto | 0/3 | 0/3 | 0/3 | 3/3 | 36,3 | 55.329,6 | 0,67/2 |
| Bon Clay | healer | auto | 0/3 | 0/3 | 0/3 | 3/3 | 46 | 43.517,05 | 0/0 |
| Enel | sword | auto | 0/3 | 0/3 | 0/3 | 2/3 | 55,15 | 52.067,15 | 1/0 |
| Enel | brawler | auto | 0/3 | 0/3 | 0/3 | 2/3 | 76,1 | 39.923,07 | 1,67/0 |
| Enel | gunner | auto | 0/3 | 0/3 | 2/3 | 3/3 | 29,53 | 101.596,85 | 1/0 |
| Enel | rogue | auto | 0/3 | 0/3 | 2/3 | 3/3 | 49,47 | 60.680,64 | 0/0 |
| Enel | cyborg | auto | 0/3 | 0/3 | 3/3 | 3/3 | 49,9 | 60.171,61 | 0/0 |
| Enel | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 54.021,86 | 1/2 |
| Enel | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 50.600,15 | 0,33/0 |
| Franky | sword | auto | 0/3 | 0/3 | 0/3 | 1/3 | 49 | 85.183,72 | 1,67/0 |
| Franky | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 52.729,12 | 1/0 |
| Franky | gunner | auto | 0/3 | 0/3 | 0/3 | 2/3 | 37,25 | 122.790,47 | 1,33/0 |
| Franky | rogue | auto | 0/3 | 0/3 | 0/3 | 1/3 | 43,5 | 98.953,33 | 1,67/0 |
| Franky | cyborg | auto | 0/3 | 0/3 | 1/3 | 3/3 | 62,9 | 71.583,3 | 0/0 |
| Franky | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 75.169,19 | 0,67/1,33 |
| Franky | healer | auto | 0/3 | 0/3 | 0/3 | 3/3 | 56,6 | 79.544,81 | 0,33/0 |
| Brook | sword | auto | 0/3 | 0/3 | 0/3 | 1/3 | 49,2 | 91.155,91 | 2/0 |
| Brook | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 58.738,39 | 1/0 |
| Brook | gunner | auto | 0/3 | 0/3 | 0/3 | 3/3 | 42,8 | 140.164,46 | 1,67/0 |
| Brook | rogue | auto | 0/3 | 0/3 | 0/3 | 3/3 | 41,9 | 143.240,99 | 1,67/0 |
| Brook | cyborg | auto | 0/3 | 0/3 | 0/3 | 3/3 | 65,37 | 91.780,95 | 0,33/0 |
| Brook | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 81.263,8 | 0,33/2,33 |
| Brook | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 84.273,12 | 1/0 |
| Eustass Kid | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 99.309,83 | 1,67/0 |
| Eustass Kid | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 67.091,51 | 1/0 |
| Eustass Kid | gunner | auto | 0/3 | 0/3 | 0/3 | 3/3 | 48,97 | 153.295,36 | 1,67/0 |
| Eustass Kid | rogue | auto | 0/3 | 0/3 | 2/3 | 2/3 | 47,25 | 153.468,44 | 1,67/0 |
| Eustass Kid | cyborg | auto | 0/3 | 0/3 | 0/3 | 2/3 | 92,4 | 81.172,18 | 1,33/0 |
| Eustass Kid | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 80.987,32 | 1,33/2 |
| Eustass Kid | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 85.955,57 | 0/0 |
| Marco | sword | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 104.675,47 | 1/0 |
| Marco | brawler | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 65.466,03 | 1,33/0 |
| Marco | gunner | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 153.568,04 | 1/0 |
| Marco | rogue | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 174.456,56 | 1,67/0 |
| Marco | cyborg | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 90.616,85 | 1/0 |
| Marco | strategist | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 105.120,53 | 1/1 |
| Marco | healer | auto | 0/3 | 0/3 | 0/3 | 0/3 | — | 95.833,82 | 1,33/0 |

## Variante ofensiva — Lutador/Gura

Comparação com os mesmos níveis, atributos distribuídos, arma, refino, pérolas e política de talentos. A troca legal da fruta de Bari para Gura continua sujeita às fórmulas reais de atributos. Os resultados da build defensiva Bari permanecem na tabela principal. Todos os quatro níveis são testados para impedir que a conclusão dependa apenas do caso favorável +40.

| Guardião | Classe/nível | Piloto | Vitórias | Tempo vitória(s) | DPS | Dano recebido | HP recuperado | Poções HP/MP |
|---|---|---|---:|---:|---:|---:|---:|---:|
| Benn Beckman | brawler Nv.40 | auto | 0/3 | — | 7.573,77 | 158.365,85 | 94.677,57 | 1,33/0 |
| Benn Beckman | brawler Nv.50 | auto | 0/3 | — | 10.178,1 | 276.357,09 | 194.432,88 | 2,33/0 |
| Benn Beckman | brawler Nv.60 | auto | 3/3 | 39,23 | 15.387,47 | 250.536,11 | 184.112,38 | 2/0 |
| Benn Beckman | brawler Nv.80 | auto | 3/3 | 25,77 | 23.403,65 | 98.031,67 | 81.597,82 | 0/0 |
| Benn Beckman | brawler Nv.40 | dodge | 0/3 | — | 5.729,13 | 143.616,3 | 79.928,02 | 1,33/0 |
| Benn Beckman | brawler Nv.50 | dodge | 0/3 | — | 9.480,57 | 266.606,79 | 184.682,58 | 1,67/0 |
| Benn Beckman | brawler Nv.60 | dodge | 3/3 | 53,83 | 11.194,34 | 229.113,13 | 176.599,39 | 1/0 |
| Benn Beckman | brawler Nv.80 | dodge | 3/3 | 36,47 | 16.530,67 | 83.863,67 | 73.113,12 | 0/0 |

## Sensibilidade separada — desvio ativo

O piloto se move após 250 ms de uma sinalização visível, paga o tempo de deslocamento e só percorre caminhos válidos. Resultados desta seção não são somados ao modo automático. Vitórias próximas do nível do guardião são contraexemplos reais à hipótese de impossibilidade universal, embora a regra de entrada do produto limite o acesso solo.

| Guardião | Classe | Mesmo nível | +10 | +20 | +40 | Tempo vitória+40(s) |
|---|---|---:|---:|---:|---:|---:|
| Benn Beckman | sword | 0/3 | 0/3 | 0/3 | 3/3 | 36,17 |
| Benn Beckman | brawler | 0/3 | 0/3 | 1/3 | 3/3 | 48,53 |
| Benn Beckman | gunner | 0/3 | 0/3 | 3/3 | 3/3 | 16,3 |
| Benn Beckman | rogue | 0/3 | 0/3 | 2/3 | 3/3 | 30,23 |
| Benn Beckman | cyborg | 0/3 | 0/3 | 3/3 | 3/3 | 32,1 |
| Benn Beckman | strategist | 0/3 | 0/3 | 0/3 | 3/3 | 31,97 |
| Benn Beckman | healer | 0/3 | 0/3 | 0/3 | 2/3 | 41,9 |

## Limite de progressão em Marineford

O nível de equipamento obtível para estas fixtures para em 180. Contra Marco180, +40 níveis não fornecem quarenta níveis adicionais de equipamento. A tabela usa atributos derivados antes dos gatilhos temporários de combate; o ganho vem da progressão de atributos e demais regras realmente disponíveis. Por isso uma separação grande e universal entre solo180/190 e solo220 não pode ser presumida.

| Classe | HP180 | HP220 | Variação HP | Ataque180 | Ataque220 | Variação ataque |
|---|---:|---:|---:|---:|---:|---:|
| sword | 583.485,28 | 606.544,89 | 3,95% | 40.328,54 | 41.669,35 | 3,33% |
| brawler | 732.991,04 | 771.695,72 | 5,28% | 41.692,56 | 42.855,74 | 2,79% |
| gunner | 605.757,08 | 627.852,15 | 3,65% | 35.221,6 | 36.385 | 3,3% |
| rogue | 585.581,47 | 608.117,41 | 3,85% | 34.348,45 | 35.387,68 | 3,03% |
| cyborg | 1.193.183,33 | 1.264.582,66 | 5,98% | 34.434,13 | 35.104,79 | 1,95% |
| strategist | 590.056,56 | 612.471,43 | 3,8% | 42.558,39 | 43.879,92 | 3,11% |
| healer | 609.179,84 | 636.478,94 | 4,48% | 38.526,17 | 39.328,78 | 2,08% |

## Parties — todas as configurações medidas

| Guardião | Perfil/piloto | Tipo | Classes e níveis | Vitórias | Tempo vitória(s) | DPS | Poções HP/MP | Cura aliada |
|---|---|---|---|---:|---:|---:|---:|---:|
| Benn Beckman | equipped/auto | party | sword Nv.40, brawler Nv.40 | 0/3 | — | 6.810,49 | 1/0 | 0 |
| Benn Beckman | equipped/auto | party | brawler Nv.40, gunner Nv.40 | 0/3 | — | 11.371,71 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | gunner Nv.40, rogue Nv.40 | 0/3 | — | 16.112,28 | 1/0 | 0 |
| Benn Beckman | equipped/auto | party | rogue Nv.40, cyborg Nv.40 | 0/3 | — | 11.763,23 | 1/0 | 0 |
| Benn Beckman | equipped/auto | party | cyborg Nv.40, strategist Nv.40 | 0/3 | — | 5.442,37 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | strategist Nv.40, healer Nv.40 | 0/3 | — | 10.198,53 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | healer Nv.40, sword Nv.40 | 0/3 | — | 2.664,96 | 0,67/0 | 0 |
| Benn Beckman | equipped/auto | party | sword Nv.40, brawler Nv.40, gunner Nv.40 | 0/3 | — | 14.494,4 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | brawler Nv.40, gunner Nv.40, rogue Nv.40 | 0/3 | — | 18.342,53 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | gunner Nv.40, rogue Nv.40, cyborg Nv.40 | 0/3 | — | 15.697,74 | 1,67/0 | 0 |
| Benn Beckman | equipped/auto | party | rogue Nv.40, cyborg Nv.40, strategist Nv.40 | 0/3 | — | 8.793,33 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | cyborg Nv.40, strategist Nv.40, healer Nv.40 | 0/3 | — | 7.816,47 | 2,33/0 | 41.996,14 |
| Benn Beckman | equipped/auto | party | strategist Nv.40, healer Nv.40, sword Nv.40 | 0/3 | — | 12.695,04 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | healer Nv.40, sword Nv.40, brawler Nv.40 | 0/3 | — | 9.385,82 | 2/0 | 9.102,8 |
| Benn Beckman | equipped/auto | party | sword Nv.40, brawler Nv.40, gunner Nv.40, rogue Nv.40 | 0/3 | — | 15.407,23 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | brawler Nv.40, gunner Nv.40, rogue Nv.40, cyborg Nv.40 | 0/3 | — | 13.097,28 | 3/0 | 0 |
| Benn Beckman | equipped/auto | party | gunner Nv.40, rogue Nv.40, cyborg Nv.40, strategist Nv.40 | 0/3 | — | 10.558,61 | 3/0 | 0 |
| Benn Beckman | equipped/auto | party | rogue Nv.40, cyborg Nv.40, strategist Nv.40, healer Nv.40 | 0/3 | — | 11.424,18 | 3/0 | 44.545,67 |
| Benn Beckman | equipped/auto | party | cyborg Nv.40, strategist Nv.40, healer Nv.40, sword Nv.40 | 0/3 | — | 7.600,88 | 2,33/0 | 4.518,04 |
| Benn Beckman | equipped/auto | party | strategist Nv.40, healer Nv.40, sword Nv.40, brawler Nv.40 | 0/3 | — | 11.360,38 | 2/0 | 0 |
| Benn Beckman | equipped/auto | party | healer Nv.40, sword Nv.40, brawler Nv.40, gunner Nv.40 | 0/3 | — | 16.240,84 | 2,67/0 | 12.638,47 |
| Benn Beckman | equipped/auto | support | cyborg Nv.40, healer Nv.40 | 0/3 | — | 8.467,38 | 2/0 | 25.706,84 |
| Benn Beckman | equipped/auto | support | sword Nv.40, strategist Nv.40, healer Nv.40 | 0/3 | — | 7.186,67 | 1,33/0 | 706,68 |
| Benn Beckman | equipped/auto | support | brawler Nv.40, gunner Nv.40, rogue Nv.40, healer Nv.40 | 0/3 | — | 15.278,5 | 3/0 | 0 |
| Benn Beckman | equipped/auto | mixed | cyborg Nv.30, sword Nv.40, strategist Nv.50, healer Nv.60 | 0/3 | — | 13.118,97 | 1,67/1 | 27.660,4 |
| Benn Beckman | strong/auto | party | sword Nv.40, brawler Nv.40 | 0/3 | — | 8.352,91 | 2/0 | 0 |
| Benn Beckman | strong/auto | party | brawler Nv.40, gunner Nv.40 | 0/3 | — | 6.648,14 | 3/0 | 0 |
| Benn Beckman | strong/auto | party | gunner Nv.40, rogue Nv.40 | 0/3 | — | 25.535,73 | 2/0 | 0 |
| Benn Beckman | strong/auto | party | rogue Nv.40, cyborg Nv.40 | 0/3 | — | 12.959,45 | 1/0 | 0 |
| Benn Beckman | strong/auto | party | cyborg Nv.40, strategist Nv.40 | 2/3 | 36,6 | 17.088,45 | 1,33/2 | 0 |
| Benn Beckman | strong/auto | party | strategist Nv.40, healer Nv.40 | 0/3 | — | 12.986,74 | 1/1 | 0 |
| Benn Beckman | strong/auto | party | healer Nv.40, sword Nv.40 | 0/3 | — | 13.000,32 | 2/0 | 44.713,91 |
| Benn Beckman | strong/auto | party | sword Nv.40, brawler Nv.40, gunner Nv.40 | 0/3 | — | 20.271,66 | 2/0 | 0 |
| Benn Beckman | strong/auto | party | brawler Nv.40, gunner Nv.40, rogue Nv.40 | 0/3 | — | 10.183,72 | 4/0 | 0 |
| Benn Beckman | strong/auto | party | gunner Nv.40, rogue Nv.40, cyborg Nv.40 | 3/3 | 17,13 | 35.176,6 | 1/0 | 0 |
| Benn Beckman | strong/auto | party | rogue Nv.40, cyborg Nv.40, strategist Nv.40 | 3/3 | 20,77 | 29.036,41 | 1/1 | 0 |
| Benn Beckman | strong/auto | party | cyborg Nv.40, strategist Nv.40, healer Nv.40 | 3/3 | 24,97 | 24.143,34 | 2/2 | 12.961,54 |
| Benn Beckman | strong/auto | party | strategist Nv.40, healer Nv.40, sword Nv.40 | 0/3 | — | 16.503,43 | 1/1 | 21.595,08 |
| Benn Beckman | strong/auto | party | healer Nv.40, sword Nv.40, brawler Nv.40 | 2/3 | 32,2 | 17.992,41 | 2,67/0 | 70.923,47 |
| Benn Beckman | strong/auto | party | sword Nv.40, brawler Nv.40, gunner Nv.40, rogue Nv.40 | 2/3 | 26,3 | 22.463,29 | 4/0 | 0 |
| Benn Beckman | strong/auto | party | brawler Nv.40, gunner Nv.40, rogue Nv.40, cyborg Nv.40 | 3/3 | 15,83 | 38.226,25 | 1/0 | 0 |
| Benn Beckman | strong/auto | party | gunner Nv.40, rogue Nv.40, cyborg Nv.40, strategist Nv.40 | 3/3 | 20,83 | 28.931,23 | 1,33/1 | 0 |
| Benn Beckman | strong/auto | party | rogue Nv.40, cyborg Nv.40, strategist Nv.40, healer Nv.40 | 3/3 | 17,37 | 34.749,51 | 2/1 | 13.907,3 |
| Benn Beckman | strong/auto | party | cyborg Nv.40, strategist Nv.40, healer Nv.40, sword Nv.40 | 3/3 | 22,23 | 27.130,32 | 1,67/2 | 12.961,54 |
| Benn Beckman | strong/auto | party | strategist Nv.40, healer Nv.40, sword Nv.40, brawler Nv.40 | 0/3 | — | 17.017,02 | 3,67/1 | 26.646,59 |
| Benn Beckman | strong/auto | party | healer Nv.40, sword Nv.40, brawler Nv.40, gunner Nv.40 | 3/3 | 17,1 | 35.278,66 | 2/0 | 70.663,52 |
| Benn Beckman | strong/auto | support | cyborg Nv.40, healer Nv.40 | 3/3 | 37,3 | 16.159,79 | 0/0 | 89.224,84 |
| Benn Beckman | strong/auto | support | sword Nv.40, strategist Nv.40, healer Nv.40 | 0/3 | — | 19.046,38 | 1,33/1 | 17.717,52 |
| Benn Beckman | strong/auto | support | brawler Nv.40, gunner Nv.40, rogue Nv.40, healer Nv.40 | 3/3 | 31,27 | 19.423,25 | 4/0 | 92.504,45 |
| Benn Beckman | strong/auto | mixed | cyborg Nv.30, sword Nv.40, strategist Nv.50, healer Nv.60 | 3/3 | 18,3 | 32.960,88 | 1/2 | 39.904,89 |
| Bon Clay | equipped/auto | party | sword Nv.80, brawler Nv.80 | 0/3 | — | 15.659,51 | 1/0 | 0 |
| Bon Clay | equipped/auto | party | brawler Nv.80, gunner Nv.80 | 0/3 | — | 23.730,54 | 2/0 | 0 |
| Bon Clay | equipped/auto | party | gunner Nv.80, rogue Nv.80 | 0/3 | — | 41.752,28 | 1/0 | 0 |
| Bon Clay | equipped/auto | party | rogue Nv.80, cyborg Nv.80 | 0/3 | — | 31.091,94 | 1/0 | 0 |
| Bon Clay | equipped/auto | party | cyborg Nv.80, strategist Nv.80 | 0/3 | — | 24.685,75 | 2/0 | 0 |
| Bon Clay | equipped/auto | party | strategist Nv.80, healer Nv.80 | 0/3 | — | 47.687,9 | 2/0 | 15.544,83 |
| Bon Clay | equipped/auto | party | healer Nv.80, sword Nv.80 | 0/3 | — | 34.010,55 | 1/0 | 0 |
| Bon Clay | equipped/auto | party | sword Nv.80, brawler Nv.80, gunner Nv.80 | 0/3 | — | 36.198,9 | 2/0 | 0 |
| Bon Clay | equipped/auto | party | brawler Nv.80, gunner Nv.80, rogue Nv.80 | 0/3 | — | 35.112,66 | 2,67/0 | 0 |
| Bon Clay | equipped/auto | party | gunner Nv.80, rogue Nv.80, cyborg Nv.80 | 0/3 | — | 48.087,76 | 2/0 | 0 |
| Bon Clay | equipped/auto | party | rogue Nv.80, cyborg Nv.80, strategist Nv.80 | 0/3 | — | 26.136,94 | 2/0 | 0 |
| Bon Clay | equipped/auto | party | cyborg Nv.80, strategist Nv.80, healer Nv.80 | 0/3 | — | 28.446,81 | 3/0 | 35.894,75 |
| Bon Clay | equipped/auto | party | strategist Nv.80, healer Nv.80, sword Nv.80 | 0/3 | — | 39.140,66 | 2/0 | 7.546,8 |
| Bon Clay | equipped/auto | party | healer Nv.80, sword Nv.80, brawler Nv.80 | 0/3 | — | 21.273,85 | 2,67/0 | 58.928,45 |
| Bon Clay | equipped/auto | party | sword Nv.80, brawler Nv.80, gunner Nv.80, rogue Nv.80 | 0/3 | — | 44.315,45 | 2/0 | 0 |
| Bon Clay | equipped/auto | party | brawler Nv.80, gunner Nv.80, rogue Nv.80, cyborg Nv.80 | 0/3 | — | 51.918,74 | 3,67/0 | 0 |
| Bon Clay | equipped/auto | party | gunner Nv.80, rogue Nv.80, cyborg Nv.80, strategist Nv.80 | 0/3 | — | 42.039,48 | 2/1 | 0 |
| Bon Clay | equipped/auto | party | rogue Nv.80, cyborg Nv.80, strategist Nv.80, healer Nv.80 | 0/3 | — | 35.626,09 | 4/0 | 60.034,85 |
| Bon Clay | equipped/auto | party | cyborg Nv.80, strategist Nv.80, healer Nv.80, sword Nv.80 | 0/3 | — | 39.106,06 | 3,67/0 | 44.314,07 |
| Bon Clay | equipped/auto | party | strategist Nv.80, healer Nv.80, sword Nv.80, brawler Nv.80 | 0/3 | — | 35.816,22 | 2/1 | 20.914,37 |
| Bon Clay | equipped/auto | party | healer Nv.80, sword Nv.80, brawler Nv.80, gunner Nv.80 | 0/3 | — | 43.797,23 | 3,33/0 | 61.078,62 |
| Bon Clay | equipped/auto | support | cyborg Nv.80, healer Nv.80 | 0/3 | — | 25.480,2 | 2,33/0 | 105.678,5 |
| Bon Clay | equipped/auto | support | sword Nv.80, strategist Nv.80, healer Nv.80 | 0/3 | — | 49.775,53 | 2/0 | 8.127,42 |
| Bon Clay | equipped/auto | support | brawler Nv.80, gunner Nv.80, rogue Nv.80, healer Nv.80 | 0/3 | — | 37.846,71 | 3/0 | 50.846,39 |
| Bon Clay | equipped/auto | mixed | cyborg Nv.70, sword Nv.80, strategist Nv.90, healer Nv.100 | 0/3 | — | 36.341,57 | 2/1 | 50.288,72 |
| Bon Clay | strong/auto | party | sword Nv.80, brawler Nv.80 | 0/3 | — | 25.504,78 | 2,67/0 | 0 |
| Bon Clay | strong/auto | party | brawler Nv.80, gunner Nv.80 | 0/3 | — | 26.368,09 | 3/0 | 0 |
| Bon Clay | strong/auto | party | gunner Nv.80, rogue Nv.80 | 0/3 | — | 61.564,01 | 2/0 | 0 |
| Bon Clay | strong/auto | party | rogue Nv.80, cyborg Nv.80 | 0/3 | — | 31.907,21 | 2,33/0 | 0 |
| Bon Clay | strong/auto | party | cyborg Nv.80, strategist Nv.80 | 3/3 | 36,43 | 54.909,21 | 0/2 | 0 |
| Bon Clay | strong/auto | party | strategist Nv.80, healer Nv.80 | 0/3 | — | 44.786,41 | 1/2 | 23.206,86 |
| Bon Clay | strong/auto | party | healer Nv.80, sword Nv.80 | 0/3 | — | 37.571,39 | 2/0 | 113.718,36 |
| Bon Clay | strong/auto | party | sword Nv.80, brawler Nv.80, gunner Nv.80 | 3/3 | 28,97 | 69.582,53 | 2/0 | 0 |
| Bon Clay | strong/auto | party | brawler Nv.80, gunner Nv.80, rogue Nv.80 | 3/3 | 21,77 | 91.920,13 | 1/0 | 0 |
| Bon Clay | strong/auto | party | gunner Nv.80, rogue Nv.80, cyborg Nv.80 | 3/3 | 24,53 | 81.554,36 | 1/0 | 0 |
| Bon Clay | strong/auto | party | rogue Nv.80, cyborg Nv.80, strategist Nv.80 | 3/3 | 27,93 | 72.792,58 | 1,67/2 | 0 |
| Bon Clay | strong/auto | party | cyborg Nv.80, strategist Nv.80, healer Nv.80 | 3/3 | 29,8 | 67.141,35 | 0/2 | 72.450,78 |
| Bon Clay | strong/auto | party | strategist Nv.80, healer Nv.80, sword Nv.80 | 2/3 | 28,85 | 65.814,29 | 2/2 | 160.948,06 |
| Bon Clay | strong/auto | party | healer Nv.80, sword Nv.80, brawler Nv.80 | 3/3 | 40,7 | 49.332,32 | 2/0 | 294.953,65 |
| Bon Clay | strong/auto | party | sword Nv.80, brawler Nv.80, gunner Nv.80, rogue Nv.80 | 3/3 | 22,67 | 88.526,26 | 2,67/0 | 0 |
| Bon Clay | strong/auto | party | brawler Nv.80, gunner Nv.80, rogue Nv.80, cyborg Nv.80 | 3/3 | 21,57 | 92.867,55 | 1/0 | 0 |
| Bon Clay | strong/auto | party | gunner Nv.80, rogue Nv.80, cyborg Nv.80, strategist Nv.80 | 3/3 | 19,5 | 102.959,21 | 1/1 | 0 |
| Bon Clay | strong/auto | party | rogue Nv.80, cyborg Nv.80, strategist Nv.80, healer Nv.80 | 3/3 | 19,43 | 102.956,66 | 1/1,33 | 118.297,76 |
| Bon Clay | strong/auto | party | cyborg Nv.80, strategist Nv.80, healer Nv.80, sword Nv.80 | 3/3 | 21,23 | 94.495,59 | 1/1,67 | 271.946,97 |
| Bon Clay | strong/auto | party | strategist Nv.80, healer Nv.80, sword Nv.80, brawler Nv.80 | 3/3 | 22,07 | 90.781,94 | 1/2 | 247.614,95 |
| Bon Clay | strong/auto | party | healer Nv.80, sword Nv.80, brawler Nv.80, gunner Nv.80 | 3/3 | 21,07 | 96.513,37 | 1,33/0 | 197.987,06 |
| Bon Clay | strong/auto | support | cyborg Nv.80, healer Nv.80 | 3/3 | 39,6 | 50.510,63 | 0/0 | 175.289,12 |
| Bon Clay | strong/auto | support | sword Nv.80, strategist Nv.80, healer Nv.80 | 2/3 | 34 | 57.180,86 | 2/1,33 | 163.041,89 |
| Bon Clay | strong/auto | support | brawler Nv.80, gunner Nv.80, rogue Nv.80, healer Nv.80 | 3/3 | 18,43 | 108.661,88 | 0/0 | 142.765,16 |
| Bon Clay | strong/auto | mixed | cyborg Nv.70, sword Nv.80, strategist Nv.90, healer Nv.100 | 3/3 | 21,1 | 95.084,92 | 0,67/1,67 | 162.919,89 |
| Enel | equipped/auto | party | sword Nv.95, brawler Nv.95 | 0/3 | — | 25.648,24 | 2/0 | 0 |
| Enel | equipped/auto | party | brawler Nv.95, gunner Nv.95 | 0/3 | — | 19.705,7 | 1,33/0 | 0 |
| Enel | equipped/auto | party | gunner Nv.95, rogue Nv.95 | 0/3 | — | 81.340,44 | 2/0 | 0 |
| Enel | equipped/auto | party | rogue Nv.95, cyborg Nv.95 | 0/3 | — | 33.950,46 | 2/0 | 0 |
| Enel | equipped/auto | party | cyborg Nv.95, strategist Nv.95 | 0/3 | — | 38.462,52 | 1/1 | 0 |
| Enel | equipped/auto | party | strategist Nv.95, healer Nv.95 | 0/3 | — | 27.356,67 | 2/0 | 22.212,06 |
| Enel | equipped/auto | party | healer Nv.95, sword Nv.95 | 0/3 | — | 32.897,65 | 2/0 | 33.977,06 |
| Enel | equipped/auto | party | sword Nv.95, brawler Nv.95, gunner Nv.95 | 0/3 | — | 40.972,28 | 3,67/0 | 0 |
| Enel | equipped/auto | party | brawler Nv.95, gunner Nv.95, rogue Nv.95 | 0/3 | — | 53.884,12 | 2,67/0 | 0 |
| Enel | equipped/auto | party | gunner Nv.95, rogue Nv.95, cyborg Nv.95 | 0/3 | — | 62.347,45 | 3/0 | 0 |
| Enel | equipped/auto | party | rogue Nv.95, cyborg Nv.95, strategist Nv.95 | 0/3 | — | 50.138,97 | 2,33/0,67 | 0 |
| Enel | equipped/auto | party | cyborg Nv.95, strategist Nv.95, healer Nv.95 | 0/3 | — | 48.433,44 | 2,67/1 | 11.695,59 |
| Enel | equipped/auto | party | strategist Nv.95, healer Nv.95, sword Nv.95 | 0/3 | — | 38.940,82 | 3/0 | 49.073,42 |
| Enel | equipped/auto | party | healer Nv.95, sword Nv.95, brawler Nv.95 | 0/3 | — | 23.020,73 | 4,33/0 | 88.830,52 |
| Enel | equipped/auto | party | sword Nv.95, brawler Nv.95, gunner Nv.95, rogue Nv.95 | 0/3 | — | 65.362,03 | 4/0 | 0 |
| Enel | equipped/auto | party | brawler Nv.95, gunner Nv.95, rogue Nv.95, cyborg Nv.95 | 0/3 | — | 49.480,15 | 4,67/0 | 0 |
| Enel | equipped/auto | party | gunner Nv.95, rogue Nv.95, cyborg Nv.95, strategist Nv.95 | 0/3 | — | 66.835,54 | 3/1 | 0 |
| Enel | equipped/auto | party | rogue Nv.95, cyborg Nv.95, strategist Nv.95, healer Nv.95 | 0/3 | — | 57.497,67 | 3,67/0,67 | 37.195,57 |
| Enel | equipped/auto | party | cyborg Nv.95, strategist Nv.95, healer Nv.95, sword Nv.95 | 0/3 | — | 58.732,26 | 4/0,67 | 61.981,8 |
| Enel | equipped/auto | party | strategist Nv.95, healer Nv.95, sword Nv.95, brawler Nv.95 | 0/3 | — | 43.842,13 | 4,33/0,67 | 82.077,47 |
| Enel | equipped/auto | party | healer Nv.95, sword Nv.95, brawler Nv.95, gunner Nv.95 | 0/3 | — | 57.898,84 | 6,67/0 | 158.658,99 |
| Enel | equipped/auto | support | cyborg Nv.95, healer Nv.95 | 0/3 | — | 27.702,25 | 3/0 | 65.733,82 |
| Enel | equipped/auto | support | sword Nv.95, strategist Nv.95, healer Nv.95 | 0/3 | — | 43.639,07 | 2/1 | 64.541,43 |
| Enel | equipped/auto | support | brawler Nv.95, gunner Nv.95, rogue Nv.95, healer Nv.95 | 0/3 | — | 58.726,11 | 3,67/0 | 2.210,08 |
| Enel | equipped/auto | mixed | cyborg Nv.85, sword Nv.95, strategist Nv.105, healer Nv.115 | 0/3 | — | 59.029,65 | 2,33/1,33 | 56.299,15 |
| Enel | strong/auto | party | sword Nv.95, brawler Nv.95 | 0/3 | — | 32.333,13 | 4,33/0 | 0 |
| Enel | strong/auto | party | brawler Nv.95, gunner Nv.95 | 0/3 | — | 32.962,75 | 3,33/0 | 0 |
| Enel | strong/auto | party | gunner Nv.95, rogue Nv.95 | 2/3 | 30,05 | 98.555,72 | 2,33/0 | 0 |
| Enel | strong/auto | party | rogue Nv.95, cyborg Nv.95 | 3/3 | 36 | 83.901,63 | 2/0 | 0 |
| Enel | strong/auto | party | cyborg Nv.95, strategist Nv.95 | 3/3 | 46,13 | 65.100,89 | 0,67/3 | 0 |
| Enel | strong/auto | party | strategist Nv.95, healer Nv.95 | 0/3 | — | 46.422,22 | 1,67/1,33 | 103.744,98 |
| Enel | strong/auto | party | healer Nv.95, sword Nv.95 | 1/3 | 47 | 50.753,63 | 1/0 | 164.084,07 |
| Enel | strong/auto | party | sword Nv.95, brawler Nv.95, gunner Nv.95 | 3/3 | 35,53 | 84.549,23 | 2,33/0 | 0 |
| Enel | strong/auto | party | brawler Nv.95, gunner Nv.95, rogue Nv.95 | 3/3 | 30,33 | 99.447,16 | 2/0 | 0 |
| Enel | strong/auto | party | gunner Nv.95, rogue Nv.95, cyborg Nv.95 | 3/3 | 22,3 | 135.331,32 | 1,33/0 | 0 |
| Enel | strong/auto | party | rogue Nv.95, cyborg Nv.95, strategist Nv.95 | 3/3 | 32,67 | 92.960,18 | 1/2,33 | 0 |
| Enel | strong/auto | party | cyborg Nv.95, strategist Nv.95, healer Nv.95 | 3/3 | 34,63 | 86.652,07 | 0/2,33 | 64.802,92 |
| Enel | strong/auto | party | strategist Nv.95, healer Nv.95, sword Nv.95 | 3/3 | 40,23 | 75.495,85 | 2,67/1,33 | 171.202,23 |
| Enel | strong/auto | party | healer Nv.95, sword Nv.95, brawler Nv.95 | 3/3 | 54,33 | 55.595,89 | 3,33/0 | 249.774,94 |
| Enel | strong/auto | party | sword Nv.95, brawler Nv.95, gunner Nv.95, rogue Nv.95 | 3/3 | 21,23 | 141.531,02 | 3/0 | 0 |
| Enel | strong/auto | party | brawler Nv.95, gunner Nv.95, rogue Nv.95, cyborg Nv.95 | 3/3 | 22,1 | 135.776,07 | 2/0 | 0 |
| Enel | strong/auto | party | gunner Nv.95, rogue Nv.95, cyborg Nv.95, strategist Nv.95 | 3/3 | 18,83 | 159.780,22 | 2/1 | 0 |
| Enel | strong/auto | party | rogue Nv.95, cyborg Nv.95, strategist Nv.95, healer Nv.95 | 3/3 | 24,9 | 120.631,58 | 1/2 | 54.540,62 |
| Enel | strong/auto | party | cyborg Nv.95, strategist Nv.95, healer Nv.95, sword Nv.95 | 3/3 | 25,1 | 120.762,57 | 0,33/1,67 | 96.628,38 |
| Enel | strong/auto | party | strategist Nv.95, healer Nv.95, sword Nv.95, brawler Nv.95 | 3/3 | 35,73 | 84.074,68 | 2/2 | 154.143,23 |
| Enel | strong/auto | party | healer Nv.95, sword Nv.95, brawler Nv.95, gunner Nv.95 | 3/3 | 29,6 | 101.374,76 | 1/0 | 129.111,68 |
| Enel | strong/auto | support | cyborg Nv.95, healer Nv.95 | 3/3 | 51,6 | 58.142,34 | 0/0 | 148.748,36 |
| Enel | strong/auto | support | sword Nv.95, strategist Nv.95, healer Nv.95 | 1/3 | 45,9 | 59.341,59 | 3/1,33 | 111.161,08 |
| Enel | strong/auto | support | brawler Nv.95, gunner Nv.95, rogue Nv.95, healer Nv.95 | 3/3 | 22,8 | 131.871,76 | 1/0 | 254.079,77 |
| Enel | strong/auto | mixed | cyborg Nv.85, sword Nv.95, strategist Nv.105, healer Nv.115 | 3/3 | 20,93 | 143.765,97 | 1/1,67 | 55.062,36 |
| Franky | equipped/auto | party | sword Nv.114, brawler Nv.114 | 0/3 | — | 21.242,65 | 1/0 | 0 |
| Franky | equipped/auto | party | brawler Nv.114, gunner Nv.114 | 0/3 | — | 35.823,05 | 2/0 | 0 |
| Franky | equipped/auto | party | gunner Nv.114, rogue Nv.114 | 0/3 | — | 78.872,73 | 0,33/0 | 0 |
| Franky | equipped/auto | party | rogue Nv.114, cyborg Nv.114 | 0/3 | — | 51.101,6 | 1/0 | 0 |
| Franky | equipped/auto | party | cyborg Nv.114, strategist Nv.114 | 0/3 | — | 44.282,15 | 2/0 | 0 |
| Franky | equipped/auto | party | strategist Nv.114, healer Nv.114 | 0/3 | — | 51.839,91 | 0,67/1 | 0 |
| Franky | equipped/auto | party | healer Nv.114, sword Nv.114 | 0/3 | — | 52.620,59 | 1/0 | 0 |
| Franky | equipped/auto | party | sword Nv.114, brawler Nv.114, gunner Nv.114 | 0/3 | — | 53.732,56 | 2/0 | 0 |
| Franky | equipped/auto | party | brawler Nv.114, gunner Nv.114, rogue Nv.114 | 0/3 | — | 49.532,94 | 2,67/0 | 0 |
| Franky | equipped/auto | party | gunner Nv.114, rogue Nv.114, cyborg Nv.114 | 0/3 | — | 82.277,15 | 2/0 | 0 |
| Franky | equipped/auto | party | rogue Nv.114, cyborg Nv.114, strategist Nv.114 | 0/3 | — | 50.161,79 | 2/0 | 0 |
| Franky | equipped/auto | party | cyborg Nv.114, strategist Nv.114, healer Nv.114 | 0/3 | — | 50.159 | 2,33/0,33 | 28.492,3 |
| Franky | equipped/auto | party | strategist Nv.114, healer Nv.114, sword Nv.114 | 0/3 | — | 68.460,99 | 1/1 | 4.087,74 |
| Franky | equipped/auto | party | healer Nv.114, sword Nv.114, brawler Nv.114 | 0/3 | — | 33.945,94 | 1/0 | 94.458,79 |
| Franky | equipped/auto | party | sword Nv.114, brawler Nv.114, gunner Nv.114, rogue Nv.114 | 0/3 | — | 73.804,32 | 2/0 | 0 |
| Franky | equipped/auto | party | brawler Nv.114, gunner Nv.114, rogue Nv.114, cyborg Nv.114 | 0/3 | — | 85.568,97 | 5,33/0 | 0 |
| Franky | equipped/auto | party | gunner Nv.114, rogue Nv.114, cyborg Nv.114, strategist Nv.114 | 0/3 | — | 85.797,58 | 2/1 | 0 |
| Franky | equipped/auto | party | rogue Nv.114, cyborg Nv.114, strategist Nv.114, healer Nv.114 | 0/3 | — | 55.058,35 | 2,33/0 | 43.350,83 |
| Franky | equipped/auto | party | cyborg Nv.114, strategist Nv.114, healer Nv.114, sword Nv.114 | 0/3 | — | 48.611,85 | 2/1 | 28.492,84 |
| Franky | equipped/auto | party | strategist Nv.114, healer Nv.114, sword Nv.114, brawler Nv.114 | 0/3 | — | 39.942,28 | 2,33/1 | 9.381,73 |
| Franky | equipped/auto | party | healer Nv.114, sword Nv.114, brawler Nv.114, gunner Nv.114 | 0/3 | — | 68.957,72 | 2,33/0 | 123.885,55 |
| Franky | equipped/auto | support | cyborg Nv.114, healer Nv.114 | 0/3 | — | 38.146,31 | 2/0 | 137.232,65 |
| Franky | equipped/auto | support | sword Nv.114, strategist Nv.114, healer Nv.114 | 0/3 | — | 65.827,96 | 1/1 | 8.175,48 |
| Franky | equipped/auto | support | brawler Nv.114, gunner Nv.114, rogue Nv.114, healer Nv.114 | 0/3 | — | 61.255,44 | 3,67/0 | 117.163,82 |
| Franky | equipped/auto | mixed | cyborg Nv.104, sword Nv.114, strategist Nv.124, healer Nv.134 | 0/3 | — | 65.538,47 | 3/0 | 41.511,51 |
| Franky | strong/auto | party | sword Nv.114, brawler Nv.114 | 0/3 | — | 60.112,16 | 3,67/0 | 0 |
| Franky | strong/auto | party | brawler Nv.114, gunner Nv.114 | 0/3 | — | 59.326,86 | 2,67/0 | 0 |
| Franky | strong/auto | party | gunner Nv.114, rogue Nv.114 | 3/3 | 27,67 | 162.831,47 | 1,33/0 | 0 |
| Franky | strong/auto | party | rogue Nv.114, cyborg Nv.114 | 3/3 | 54,1 | 93.274,51 | 2/0 | 0 |
| Franky | strong/auto | party | cyborg Nv.114, strategist Nv.114 | 3/3 | 41,73 | 107.895,49 | 0,33/2 | 0 |
| Franky | strong/auto | party | strategist Nv.114, healer Nv.114 | 0/3 | — | 84.467,43 | 1,67/2 | 246.247,99 |
| Franky | strong/auto | party | healer Nv.114, sword Nv.114 | 1/3 | 58,9 | 73.214,72 | 2,67/0 | 254.569,87 |
| Franky | strong/auto | party | sword Nv.114, brawler Nv.114, gunner Nv.114 | 3/3 | 26,23 | 172.383,21 | 0,67/0 | 0 |
| Franky | strong/auto | party | brawler Nv.114, gunner Nv.114, rogue Nv.114 | 3/3 | 21,43 | 210.075,16 | 1/0 | 0 |
| Franky | strong/auto | party | gunner Nv.114, rogue Nv.114, cyborg Nv.114 | 3/3 | 22,17 | 203.311,79 | 1/0 | 0 |
| Franky | strong/auto | party | rogue Nv.114, cyborg Nv.114, strategist Nv.114 | 3/3 | 29,9 | 151.201,45 | 1,33/2 | 0 |
| Franky | strong/auto | party | cyborg Nv.114, strategist Nv.114, healer Nv.114 | 3/3 | 32,23 | 139.637,7 | 0/2 | 86.263,24 |
| Franky | strong/auto | party | strategist Nv.114, healer Nv.114, sword Nv.114 | 3/3 | 32,1 | 140.273,21 | 1,33/2 | 278.469,49 |
| Franky | strong/auto | party | healer Nv.114, sword Nv.114, brawler Nv.114 | 3/3 | 44,53 | 101.366,84 | 1/0 | 471.909,88 |
| Franky | strong/auto | party | sword Nv.114, brawler Nv.114, gunner Nv.114, rogue Nv.114 | 3/3 | 19,3 | 233.672,71 | 1,33/0 | 0 |
| Franky | strong/auto | party | brawler Nv.114, gunner Nv.114, rogue Nv.114, cyborg Nv.114 | 3/3 | 17,93 | 251.622,96 | 0,33/0 | 0 |
| Franky | strong/auto | party | gunner Nv.114, rogue Nv.114, cyborg Nv.114, strategist Nv.114 | 3/3 | 17 | 265.318,5 | 1/1 | 0 |
| Franky | strong/auto | party | rogue Nv.114, cyborg Nv.114, strategist Nv.114, healer Nv.114 | 3/3 | 22,7 | 198.561,06 | 1/1 | 105.572,87 |
| Franky | strong/auto | party | cyborg Nv.114, strategist Nv.114, healer Nv.114, sword Nv.114 | 3/3 | 26,73 | 168.738,26 | 1/2 | 191.663,99 |
| Franky | strong/auto | party | strategist Nv.114, healer Nv.114, sword Nv.114, brawler Nv.114 | 3/3 | 26,4 | 171.235,57 | 1/2 | 281.898,46 |
| Franky | strong/auto | party | healer Nv.114, sword Nv.114, brawler Nv.114, gunner Nv.114 | 3/3 | 22,47 | 201.070,02 | 0,33/0 | 417.023,91 |
| Franky | strong/auto | support | cyborg Nv.114, healer Nv.114 | 3/3 | 44,43 | 101.318,77 | 0/0 | 328.289,72 |
| Franky | strong/auto | support | sword Nv.114, strategist Nv.114, healer Nv.114 | 3/3 | 31,37 | 144.418,19 | 0,67/1,33 | 200.828,08 |
| Franky | strong/auto | support | brawler Nv.114, gunner Nv.114, rogue Nv.114, healer Nv.114 | 3/3 | 17,97 | 250.915,13 | 0/0 | 323.282,89 |
| Franky | strong/auto | mixed | cyborg Nv.104, sword Nv.114, strategist Nv.124, healer Nv.134 | 3/3 | 22,83 | 198.403 | 1/1 | 145.063,08 |
| Brook | equipped/auto | party | sword Nv.130, brawler Nv.130 | 0/3 | — | 33.423,13 | 2,33/0 | 0 |
| Brook | equipped/auto | party | brawler Nv.130, gunner Nv.130 | 0/3 | — | 39.462,13 | 2,67/0 | 0 |
| Brook | equipped/auto | party | gunner Nv.130, rogue Nv.130 | 0/3 | — | 107.406,06 | 1/0 | 0 |
| Brook | equipped/auto | party | rogue Nv.130, cyborg Nv.130 | 0/3 | — | 65.619,68 | 2/0 | 0 |
| Brook | equipped/auto | party | cyborg Nv.130, strategist Nv.130 | 0/3 | — | 56.254,92 | 1/1 | 0 |
| Brook | equipped/auto | party | strategist Nv.130, healer Nv.130 | 0/3 | — | 72.158,99 | 0,67/1 | 24.617,44 |
| Brook | equipped/auto | party | healer Nv.130, sword Nv.130 | 0/3 | — | 56.197,8 | 2/0 | 8.370,41 |
| Brook | equipped/auto | party | sword Nv.130, brawler Nv.130, gunner Nv.130 | 0/3 | — | 68.623,11 | 3,33/0 | 0 |
| Brook | equipped/auto | party | brawler Nv.130, gunner Nv.130, rogue Nv.130 | 0/3 | — | 80.926,94 | 3/0 | 0 |
| Brook | equipped/auto | party | gunner Nv.130, rogue Nv.130, cyborg Nv.130 | 0/3 | — | 103.375,03 | 3/0 | 0 |
| Brook | equipped/auto | party | rogue Nv.130, cyborg Nv.130, strategist Nv.130 | 0/3 | — | 65.696,43 | 2,33/1 | 0 |
| Brook | equipped/auto | party | cyborg Nv.130, strategist Nv.130, healer Nv.130 | 0/3 | — | 82.497,11 | 1,33/1 | 171.173,4 |
| Brook | equipped/auto | party | strategist Nv.130, healer Nv.130, sword Nv.130 | 0/3 | — | 83.370,75 | 2/1 | 102.082,85 |
| Brook | equipped/auto | party | healer Nv.130, sword Nv.130, brawler Nv.130 | 0/3 | — | 48.912,2 | 3,67/0 | 200.034,24 |
| Brook | equipped/auto | party | sword Nv.130, brawler Nv.130, gunner Nv.130, rogue Nv.130 | 0/3 | — | 127.899,03 | 4,33/0 | 0 |
| Brook | equipped/auto | party | brawler Nv.130, gunner Nv.130, rogue Nv.130, cyborg Nv.130 | 0/3 | — | 114.771,65 | 4,33/0 | 0 |
| Brook | equipped/auto | party | gunner Nv.130, rogue Nv.130, cyborg Nv.130, strategist Nv.130 | 0/3 | — | 134.034,08 | 3/1 | 0 |
| Brook | equipped/auto | party | rogue Nv.130, cyborg Nv.130, strategist Nv.130, healer Nv.130 | 0/3 | — | 82.511,92 | 3/1,67 | 340.597,52 |
| Brook | equipped/auto | party | cyborg Nv.130, strategist Nv.130, healer Nv.130, sword Nv.130 | 0/3 | — | 88.844,67 | 2,33/1 | 145.266,77 |
| Brook | equipped/auto | party | strategist Nv.130, healer Nv.130, sword Nv.130, brawler Nv.130 | 0/3 | — | 73.884,66 | 3,33/1 | 54.821,56 |
| Brook | equipped/auto | party | healer Nv.130, sword Nv.130, brawler Nv.130, gunner Nv.130 | 0/3 | — | 94.993,33 | 5/0 | 199.047,81 |
| Brook | equipped/auto | support | cyborg Nv.130, healer Nv.130 | 0/3 | — | 48.260,77 | 1,67/0 | 166.117,5 |
| Brook | equipped/auto | support | sword Nv.130, strategist Nv.130, healer Nv.130 | 0/3 | — | 94.795,69 | 2/1 | 86.753,28 |
| Brook | equipped/auto | support | brawler Nv.130, gunner Nv.130, rogue Nv.130, healer Nv.130 | 0/3 | — | 97.077,15 | 5,67/0 | 171.525,8 |
| Brook | equipped/auto | mixed | cyborg Nv.120, sword Nv.130, strategist Nv.140, healer Nv.150 | 0/3 | — | 88.717,18 | 3/1 | 173.723,47 |
| Brook | strong/auto | party | sword Nv.130, brawler Nv.130 | 0/3 | — | 64.763,56 | 3,67/0 | 0 |
| Brook | strong/auto | party | brawler Nv.130, gunner Nv.130 | 1/3 | 59,1 | 83.741,72 | 2,33/0 | 0 |
| Brook | strong/auto | party | gunner Nv.130, rogue Nv.130 | 3/3 | 29 | 206.863,41 | 1/0 | 0 |
| Brook | strong/auto | party | rogue Nv.130, cyborg Nv.130 | 3/3 | 32,43 | 185.063,7 | 1/0 | 0 |
| Brook | strong/auto | party | cyborg Nv.130, strategist Nv.130 | 3/3 | 48,33 | 124.138,19 | 0/1 | 0 |
| Brook | strong/auto | party | strategist Nv.130, healer Nv.130 | 2/3 | 47,55 | 117.342,93 | 1,67/2 | 291.026,74 |
| Brook | strong/auto | party | healer Nv.130, sword Nv.130 | 3/3 | 49,63 | 122.511,05 | 1/0 | 334.123,59 |
| Brook | strong/auto | party | sword Nv.130, brawler Nv.130, gunner Nv.130 | 3/3 | 36,53 | 164.300,1 | 1/0 | 0 |
| Brook | strong/auto | party | brawler Nv.130, gunner Nv.130, rogue Nv.130 | 3/3 | 25,9 | 232.184,23 | 1/0 | 0 |
| Brook | strong/auto | party | gunner Nv.130, rogue Nv.130, cyborg Nv.130 | 3/3 | 21,33 | 281.340,21 | 1/0 | 0 |
| Brook | strong/auto | party | rogue Nv.130, cyborg Nv.130, strategist Nv.130 | 3/3 | 29,63 | 203.259,39 | 1,33/0 | 0 |
| Brook | strong/auto | party | cyborg Nv.130, strategist Nv.130, healer Nv.130 | 3/3 | 33,07 | 181.431,72 | 0/0 | 159.743,44 |
| Brook | strong/auto | party | strategist Nv.130, healer Nv.130, sword Nv.130 | 3/3 | 31,47 | 190.922,52 | 1/2 | 284.957,53 |
| Brook | strong/auto | party | healer Nv.130, sword Nv.130, brawler Nv.130 | 3/3 | 38,87 | 155.023,03 | 1/0 | 550.727,87 |
| Brook | strong/auto | party | sword Nv.130, brawler Nv.130, gunner Nv.130, rogue Nv.130 | 3/3 | 19,77 | 303.499,58 | 1/0 | 0 |
| Brook | strong/auto | party | brawler Nv.130, gunner Nv.130, rogue Nv.130, cyborg Nv.130 | 3/3 | 18,4 | 326.805,53 | 0,67/0 | 0 |
| Brook | strong/auto | party | gunner Nv.130, rogue Nv.130, cyborg Nv.130, strategist Nv.130 | 3/3 | 17,73 | 339.360,69 | 0,33/0 | 0 |
| Brook | strong/auto | party | rogue Nv.130, cyborg Nv.130, strategist Nv.130, healer Nv.130 | 3/3 | 22,23 | 270.427,61 | 0/0 | 383.881,7 |
| Brook | strong/auto | party | cyborg Nv.130, strategist Nv.130, healer Nv.130, sword Nv.130 | 3/3 | 23,43 | 256.735,34 | 0/0 | 388.882,74 |
| Brook | strong/auto | party | strategist Nv.130, healer Nv.130, sword Nv.130, brawler Nv.130 | 3/3 | 27,93 | 216.047,27 | 0,33/2 | 161.291,92 |
| Brook | strong/auto | party | healer Nv.130, sword Nv.130, brawler Nv.130, gunner Nv.130 | 3/3 | 23,6 | 254.403,11 | 0/0 | 496.624,46 |
| Brook | strong/auto | support | cyborg Nv.130, healer Nv.130 | 3/3 | 46 | 130.453,41 | 0/0 | 280.820,02 |
| Brook | strong/auto | support | sword Nv.130, strategist Nv.130, healer Nv.130 | 3/3 | 30,6 | 196.965,25 | 0,67/2 | 301.236,23 |
| Brook | strong/auto | support | brawler Nv.130, gunner Nv.130, rogue Nv.130, healer Nv.130 | 3/3 | 19,97 | 300.484,61 | 0/0 | 363.440,59 |
| Brook | strong/auto | mixed | cyborg Nv.120, sword Nv.130, strategist Nv.140, healer Nv.150 | 3/3 | 22,77 | 264.241,37 | 0,67/0 | 408.886,75 |
| Eustass Kid | equipped/auto | party | sword Nv.150, brawler Nv.150 | 0/3 | — | 29.253,18 | 2,67/0 | 0 |
| Eustass Kid | equipped/auto | party | brawler Nv.150, gunner Nv.150 | 0/3 | — | 40.265,01 | 2,67/0 | 0 |
| Eustass Kid | equipped/auto | party | gunner Nv.150, rogue Nv.150 | 0/3 | — | 123.188,95 | 2/0 | 0 |
| Eustass Kid | equipped/auto | party | rogue Nv.150, cyborg Nv.150 | 0/3 | — | 64.545,55 | 3/0 | 0 |
| Eustass Kid | equipped/auto | party | cyborg Nv.150, strategist Nv.150 | 0/3 | — | 48.939,08 | 1/1 | 0 |
| Eustass Kid | equipped/auto | party | strategist Nv.150, healer Nv.150 | 0/3 | — | 79.280,52 | 0,67/1 | 0 |
| Eustass Kid | equipped/auto | party | healer Nv.150, sword Nv.150 | 0/3 | — | 61.054,77 | 2/0 | 28.666,67 |
| Eustass Kid | equipped/auto | party | sword Nv.150, brawler Nv.150, gunner Nv.150 | 0/3 | — | 70.252,35 | 3/0 | 0 |
| Eustass Kid | equipped/auto | party | brawler Nv.150, gunner Nv.150, rogue Nv.150 | 0/3 | — | 117.188,84 | 3,33/0 | 0 |
| Eustass Kid | equipped/auto | party | gunner Nv.150, rogue Nv.150, cyborg Nv.150 | 0/3 | — | 115.151,29 | 3,33/0 | 0 |
| Eustass Kid | equipped/auto | party | rogue Nv.150, cyborg Nv.150, strategist Nv.150 | 0/3 | — | 48.111,07 | 2/1 | 0 |
| Eustass Kid | equipped/auto | party | cyborg Nv.150, strategist Nv.150, healer Nv.150 | 0/3 | — | 58.957,83 | 3/1 | 2.914,05 |
| Eustass Kid | equipped/auto | party | strategist Nv.150, healer Nv.150, sword Nv.150 | 0/3 | — | 88.061,23 | 2,33/1 | 93.570,15 |
| Eustass Kid | equipped/auto | party | healer Nv.150, sword Nv.150, brawler Nv.150 | 0/3 | — | 50.807,59 | 3,33/0 | 201.279,02 |
| Eustass Kid | equipped/auto | party | sword Nv.150, brawler Nv.150, gunner Nv.150, rogue Nv.150 | 0/3 | — | 132.761,71 | 3,67/0 | 0 |
| Eustass Kid | equipped/auto | party | brawler Nv.150, gunner Nv.150, rogue Nv.150, cyborg Nv.150 | 0/3 | — | 125.351,31 | 4/0 | 0 |
| Eustass Kid | equipped/auto | party | gunner Nv.150, rogue Nv.150, cyborg Nv.150, strategist Nv.150 | 0/3 | — | 113.897,15 | 4,33/1 | 0 |
| Eustass Kid | equipped/auto | party | rogue Nv.150, cyborg Nv.150, strategist Nv.150, healer Nv.150 | 0/3 | — | 79.304,16 | 4,33/2 | 254.599,07 |
| Eustass Kid | equipped/auto | party | cyborg Nv.150, strategist Nv.150, healer Nv.150, sword Nv.150 | 0/3 | — | 89.856,57 | 6/2,33 | 330.631,58 |
| Eustass Kid | equipped/auto | party | strategist Nv.150, healer Nv.150, sword Nv.150, brawler Nv.150 | 0/3 | — | 61.881,06 | 3/1,33 | 128.026,81 |
| Eustass Kid | equipped/auto | party | healer Nv.150, sword Nv.150, brawler Nv.150, gunner Nv.150 | 0/3 | — | 106.680,3 | 5/0 | 241.847,29 |
| Eustass Kid | equipped/auto | support | cyborg Nv.150, healer Nv.150 | 0/3 | — | 45.667,62 | 1,33/0 | 79.192,16 |
| Eustass Kid | equipped/auto | support | sword Nv.150, strategist Nv.150, healer Nv.150 | 0/3 | — | 87.713,64 | 2,67/1,33 | 157.540,31 |
| Eustass Kid | equipped/auto | support | brawler Nv.150, gunner Nv.150, rogue Nv.150, healer Nv.150 | 0/3 | — | 115.089,06 | 7/0 | 332.196,71 |
| Eustass Kid | equipped/auto | mixed | cyborg Nv.140, sword Nv.150, strategist Nv.160, healer Nv.170 | 0/3 | — | 91.942,65 | 6/2,67 | 661.722,11 |
| Eustass Kid | strong/auto | party | sword Nv.150, brawler Nv.150 | 0/3 | — | 94.278,93 | 2/0 | 0 |
| Eustass Kid | strong/auto | party | brawler Nv.150, gunner Nv.150 | 3/3 | 48,07 | 156.051,32 | 1,67/0 | 0 |
| Eustass Kid | strong/auto | party | gunner Nv.150, rogue Nv.150 | 3/3 | 32,03 | 236.304,74 | 1,33/0 | 0 |
| Eustass Kid | strong/auto | party | rogue Nv.150, cyborg Nv.150 | 3/3 | 34,73 | 215.982,57 | 1/0 | 0 |
| Eustass Kid | strong/auto | party | cyborg Nv.150, strategist Nv.150 | 3/3 | 61,6 | 121.892,65 | 1/3,67 | 0 |
| Eustass Kid | strong/auto | party | strategist Nv.150, healer Nv.150 | 1/3 | 50,8 | 141.807,91 | 1,67/2,33 | 539.961,88 |
| Eustass Kid | strong/auto | party | healer Nv.150, sword Nv.150 | 3/3 | 47,03 | 159.924,36 | 1/0 | 781.086,22 |
| Eustass Kid | strong/auto | party | sword Nv.150, brawler Nv.150, gunner Nv.150 | 3/3 | 38,43 | 195.494,33 | 1/0 | 0 |
| Eustass Kid | strong/auto | party | brawler Nv.150, gunner Nv.150, rogue Nv.150 | 3/3 | 27,47 | 273.103,58 | 0,33/0 | 0 |
| Eustass Kid | strong/auto | party | gunner Nv.150, rogue Nv.150, cyborg Nv.150 | 3/3 | 23,53 | 318.855,06 | 0,33/0 | 0 |
| Eustass Kid | strong/auto | party | rogue Nv.150, cyborg Nv.150, strategist Nv.150 | 3/3 | 29,63 | 253.312,94 | 1/2 | 0 |
| Eustass Kid | strong/auto | party | cyborg Nv.150, strategist Nv.150, healer Nv.150 | 3/3 | 37,8 | 198.426,75 | 0/2,67 | 217.076,95 |
| Eustass Kid | strong/auto | party | strategist Nv.150, healer Nv.150, sword Nv.150 | 3/3 | 35,2 | 213.284,87 | 0/2 | 306.113,89 |
| Eustass Kid | strong/auto | party | healer Nv.150, sword Nv.150, brawler Nv.150 | 3/3 | 42,23 | 179.248,54 | 1,33/0 | 682.252,82 |
| Eustass Kid | strong/auto | party | sword Nv.150, brawler Nv.150, gunner Nv.150, rogue Nv.150 | 3/3 | 22,73 | 330.278,98 | 1/0 | 0 |
| Eustass Kid | strong/auto | party | brawler Nv.150, gunner Nv.150, rogue Nv.150, cyborg Nv.150 | 3/3 | 22,07 | 340.324,22 | 0,33/0 | 0 |
| Eustass Kid | strong/auto | party | gunner Nv.150, rogue Nv.150, cyborg Nv.150, strategist Nv.150 | 3/3 | 21,4 | 350.547,87 | 0,67/1 | 0 |
| Eustass Kid | strong/auto | party | rogue Nv.150, cyborg Nv.150, strategist Nv.150, healer Nv.150 | 3/3 | 24,3 | 309.670,85 | 0,67/2 | 338.406,12 |
| Eustass Kid | strong/auto | party | cyborg Nv.150, strategist Nv.150, healer Nv.150, sword Nv.150 | 3/3 | 29,97 | 251.416,08 | 1,33/2 | 219.179,57 |
| Eustass Kid | strong/auto | party | strategist Nv.150, healer Nv.150, sword Nv.150, brawler Nv.150 | 3/3 | 29,53 | 255.892,19 | 0/2 | 422.049,47 |
| Eustass Kid | strong/auto | party | healer Nv.150, sword Nv.150, brawler Nv.150, gunner Nv.150 | 3/3 | 28,17 | 266.416,83 | 1/0 | 338.239,61 |
| Eustass Kid | strong/auto | support | cyborg Nv.150, healer Nv.150 | 3/3 | 48,17 | 155.728,14 | 0/0 | 329.245,12 |
| Eustass Kid | strong/auto | support | sword Nv.150, strategist Nv.150, healer Nv.150 | 3/3 | 35,6 | 211.231,95 | 0,33/2 | 384.481,65 |
| Eustass Kid | strong/auto | support | brawler Nv.150, gunner Nv.150, rogue Nv.150, healer Nv.150 | 3/3 | 22,53 | 332.860,6 | 0/0 | 363.436,82 |
| Eustass Kid | strong/auto | mixed | cyborg Nv.140, sword Nv.150, strategist Nv.160, healer Nv.170 | 3/3 | 26,8 | 282.013,29 | 0,67/2 | 383.250,39 |
| Marco | equipped/auto | party | sword Nv.180, brawler Nv.180 | 0/3 | — | 45.030,77 | 2,33/0 | 0 |
| Marco | equipped/auto | party | brawler Nv.180, gunner Nv.180 | 0/3 | — | 68.070,91 | 2/0 | 0 |
| Marco | equipped/auto | party | gunner Nv.180, rogue Nv.180 | 0/3 | — | 198.078,72 | 2/0 | 0 |
| Marco | equipped/auto | party | rogue Nv.180, cyborg Nv.180 | 0/3 | — | 96.221,05 | 2/0 | 0 |
| Marco | equipped/auto | party | cyborg Nv.180, strategist Nv.180 | 0/3 | — | 90.962,33 | 1,33/2,33 | 0 |
| Marco | equipped/auto | party | strategist Nv.180, healer Nv.180 | 0/3 | — | 93.186,76 | 1/1 | 5.733,67 |
| Marco | equipped/auto | party | healer Nv.180, sword Nv.180 | 0/3 | — | 85.628,13 | 2/0 | 74.468,82 |
| Marco | equipped/auto | party | sword Nv.180, brawler Nv.180, gunner Nv.180 | 0/3 | — | 78.700,36 | 3,67/0 | 0 |
| Marco | equipped/auto | party | brawler Nv.180, gunner Nv.180, rogue Nv.180 | 0/3 | — | 103.441,32 | 3,67/0 | 0 |
| Marco | equipped/auto | party | gunner Nv.180, rogue Nv.180, cyborg Nv.180 | 0/3 | — | 142.316,41 | 5/0 | 0 |
| Marco | equipped/auto | party | rogue Nv.180, cyborg Nv.180, strategist Nv.180 | 0/3 | — | 147.247,58 | 2/1,67 | 0 |
| Marco | equipped/auto | party | cyborg Nv.180, strategist Nv.180, healer Nv.180 | 0/3 | — | 125.030,58 | 3,33/3 | 607.558,28 |
| Marco | equipped/auto | party | strategist Nv.180, healer Nv.180, sword Nv.180 | 0/3 | — | 101.744,24 | 2/1 | 167.472,29 |
| Marco | equipped/auto | party | healer Nv.180, sword Nv.180, brawler Nv.180 | 0/3 | — | 71.559,53 | 4,33/0 | 243.191,6 |
| Marco | equipped/auto | party | sword Nv.180, brawler Nv.180, gunner Nv.180, rogue Nv.180 | 0/3 | — | 183.580,74 | 6/0 | 0 |
| Marco | equipped/auto | party | brawler Nv.180, gunner Nv.180, rogue Nv.180, cyborg Nv.180 | 0/3 | — | 171.696,05 | 5/0 | 0 |
| Marco | equipped/auto | party | gunner Nv.180, rogue Nv.180, cyborg Nv.180, strategist Nv.180 | 0/3 | — | 170.912,07 | 5/1 | 0 |
| Marco | equipped/auto | party | rogue Nv.180, cyborg Nv.180, strategist Nv.180, healer Nv.180 | 0/3 | — | 130.471,71 | 5/3 | 586.762,08 |
| Marco | equipped/auto | party | cyborg Nv.180, strategist Nv.180, healer Nv.180, sword Nv.180 | 0/3 | — | 125.056,91 | 5,67/2,33 | 668.396,12 |
| Marco | equipped/auto | party | strategist Nv.180, healer Nv.180, sword Nv.180, brawler Nv.180 | 0/3 | — | 80.111,19 | 5/1 | 284.061,29 |
| Marco | equipped/auto | party | healer Nv.180, sword Nv.180, brawler Nv.180, gunner Nv.180 | 0/3 | — | 153.590,94 | 6/0 | 443.637,56 |
| Marco | equipped/auto | support | cyborg Nv.180, healer Nv.180 | 0/3 | — | 71.119,17 | 3,67/0 | 315.324,72 |
| Marco | equipped/auto | support | sword Nv.180, strategist Nv.180, healer Nv.180 | 0/3 | — | 110.610,97 | 3/1 | 167.950,79 |
| Marco | equipped/auto | support | brawler Nv.180, gunner Nv.180, rogue Nv.180, healer Nv.180 | 0/3 | — | 164.936,6 | 7,33/0 | 396.997,99 |
| Marco | equipped/auto | mixed | cyborg Nv.170, sword Nv.180, strategist Nv.190, healer Nv.200 | 0/3 | — | 128.359,67 | 3,67/2,67 | 587.336,2 |
| Marco | strong/auto | party | sword Nv.180, brawler Nv.180 | 2/3 | 59,2 | 154.898,18 | 2,67/0 | 0 |
| Marco | strong/auto | party | brawler Nv.180, gunner Nv.180 | 0/3 | — | 108.111,06 | 3/0 | 0 |
| Marco | strong/auto | party | gunner Nv.180, rogue Nv.180 | 3/3 | 29,13 | 325.333,99 | 1/0 | 0 |
| Marco | strong/auto | party | rogue Nv.180, cyborg Nv.180 | 3/3 | 41,43 | 235.065,03 | 1/0 | 0 |
| Marco | strong/auto | party | cyborg Nv.180, strategist Nv.180 | 3/3 | 56,4 | 173.402,14 | 0,33/3,33 | 0 |
| Marco | strong/auto | party | strategist Nv.180, healer Nv.180 | 3/3 | 51,2 | 194.575,11 | 0/3,33 | 294.631,81 |
| Marco | strong/auto | party | healer Nv.180, sword Nv.180 | 3/3 | 56,9 | 182.387,33 | 1,33/0 | 439.027,44 |
| Marco | strong/auto | party | sword Nv.180, brawler Nv.180, gunner Nv.180 | 3/3 | 32,67 | 292.337,37 | 1/0 | 0 |
| Marco | strong/auto | party | brawler Nv.180, gunner Nv.180, rogue Nv.180 | 3/3 | 27,57 | 326.533,98 | 1,67/0 | 0 |
| Marco | strong/auto | party | gunner Nv.180, rogue Nv.180, cyborg Nv.180 | 3/3 | 22,4 | 434.063,74 | 0/0 | 0 |
| Marco | strong/auto | party | rogue Nv.180, cyborg Nv.180, strategist Nv.180 | 3/3 | 30,2 | 297.983,25 | 1/2 | 0 |
| Marco | strong/auto | party | cyborg Nv.180, strategist Nv.180, healer Nv.180 | 3/3 | 35,23 | 275.826,74 | 0/2 | 314.820,69 |
| Marco | strong/auto | party | strategist Nv.180, healer Nv.180, sword Nv.180 | 3/3 | 35 | 273.487,58 | 0,33/2 | 744.231,58 |
| Marco | strong/auto | party | healer Nv.180, sword Nv.180, brawler Nv.180 | 3/3 | 35,5 | 261.528,14 | 0,33/0 | 949.131,5 |
| Marco | strong/auto | party | sword Nv.180, brawler Nv.180, gunner Nv.180, rogue Nv.180 | 3/3 | 25,13 | 386.682,5 | 1/0 | 0 |
| Marco | strong/auto | party | brawler Nv.180, gunner Nv.180, rogue Nv.180, cyborg Nv.180 | 3/3 | 20,83 | 466.595,53 | 0/0 | 0 |
| Marco | strong/auto | party | gunner Nv.180, rogue Nv.180, cyborg Nv.180, strategist Nv.180 | 3/3 | 19,73 | 493.497,21 | 1/1 | 0 |
| Marco | strong/auto | party | rogue Nv.180, cyborg Nv.180, strategist Nv.180, healer Nv.180 | 3/3 | 26,2 | 371.022,59 | 0/2 | 509.505,62 |
| Marco | strong/auto | party | cyborg Nv.180, strategist Nv.180, healer Nv.180, sword Nv.180 | 3/3 | 26,03 | 373.457,89 | 0,33/2 | 441.103,38 |
| Marco | strong/auto | party | strategist Nv.180, healer Nv.180, sword Nv.180, brawler Nv.180 | 3/3 | 29,93 | 300.850,51 | 0/2 | 663.541,89 |
| Marco | strong/auto | party | healer Nv.180, sword Nv.180, brawler Nv.180, gunner Nv.180 | 3/3 | 26,67 | 364.614,88 | 0,33/0 | 692.018,93 |
| Marco | strong/auto | support | cyborg Nv.180, healer Nv.180 | 3/3 | 53,9 | 184.892,53 | 0/0 | 298.478,72 |
| Marco | strong/auto | support | sword Nv.180, strategist Nv.180, healer Nv.180 | 3/3 | 32,13 | 296.068,98 | 0/2 | 384.231,64 |
| Marco | strong/auto | support | brawler Nv.180, gunner Nv.180, rogue Nv.180, healer Nv.180 | 3/3 | 22 | 442.700,07 | 0/0 | 947.708,28 |
| Marco | strong/auto | mixed | cyborg Nv.170, sword Nv.180, strategist Nv.190, healer Nv.200 | 3/3 | 27,8 | 349.906,57 | 0,67/2 | 490.543,4 |

## Arquivos e reprodução

- `balance-results/chronicles-summary.csv`: uma linha por configuração; inclui vitórias, derrotas, timeout, duração, DPS, poções e HP restante.
- `balance-results/chronicles-runs.json.gz`: todas as tentativas, atores, dano por origem e contagens de habilidades; JSON completo em gzip determinístico.
- `balance-results/chronicles-fixtures.json.gz`: uma fixture por combinação perfil/classe/nível, identificada pela chave `perfil:classe:nível` (com sufixo da fruta nas variantes); contém atributos derivados, talentos, equipamentos, custos e progressão. O mesmo registro é reutilizado por todos os cenários e sementes correspondentes.

```sh
node tools/chronicles-benchmark.cjs --runs 3 --seconds 600 --profiles equipped,strong --pilots auto --sensitivity benn
```

Para comparar o desvio explícito em toda a matriz, repita com `--pilots auto,dodge`; `--sensitivity benn` acrescenta somente o recorte solo forte do Benn com desvio, separado do modo automático. Para uma calibração rápida use `--runs 1 --profiles strong --guardians benn-beckman --kinds solo --seconds 180`. A ferramenta substitui somente seus relatórios, nunca módulos de combate. Os arquivos `.json.gz` abrem em qualquer descompactador gzip; a compressão preserva todos os valores medidos e não inclui tempo de máquina.
