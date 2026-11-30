# Combate, Impel Down e atualização da aparência

Base medida `459c294a`. O motor autoritativo em `world-battle.cjs` e o cálculo de atributos da HUD usam os módulos compartilhados de atributos, caçada e prisão. O teto é aplicado depois de talentos, Haki e efeitos de frutas. O motor também registra a hora de início do básico e exige 500 ms desde o último início. O relógio visual online recebe a duração do servidor. Impactos de habilidades, projéteis e efeitos periódicos continuam pertencendo à ação que os originou.

## Atributos

Se `B` é a base de classe e facção e `T` a fórmula anterior antes do limite, defesa e velocidade permanentes agora usam `B + 0,5 × (T − B)`. O cálculo inclui a contribuição do nível, atributos e equipamento, incluindo os termos cruzados, uma vez. Talentos e efeitos temporários continuam em suas etapas existentes. O teto de velocidade passa de 3 para 2 ataques básicos/s. A chance crítica mantém a base e reduz o incremento combinado de nível, atributos e equipamento. Seu multiplicador de dano continua `1,65 + bônus de dano crítico`. Esquiva faz o mesmo, conservando os 12 pontos percentuais de base do Gatuno. Precisão mantém os 90% de base e muda de `0,0015 × DES` para `0,00075 × DES` antes do limite existente. A chance de acertar é a precisão do atacante menos a esquiva do alvo, limitada a 5–100%. Regra de esquiva aplicada aos ataques normais de caçada e prisão. Áreas telegrafadas continuam usando a verificação de posição.

A contribuição da Destreza à velocidade partia de `m × D/(D+500)`. A escala nova usa metade do crescimento. Atirador e Gatuno reduzem o denominador para `D+325` e `D+350`. O multiplicador `m` continua 1,5 para Gatuno, 1,1 para Espadachim e 1 para as demais classes. Isolando essa contribuição, com 250 DES e sem os demais bônus, o incremento sobre a velocidade de base é de 31,25% no Gatuno, 21,74% no Atirador, 18,33% no Espadachim e 16,67% nas outras quatro classes.

| Perfil eficiente na Vila Syrup, nível 21 | Defesa antes → depois | Velocidade depois | Vida preservada |
| --- | ---: | ---: | ---: |
| Ciborgue | 308,10 → 160,05 | 1,05/s | 4.748 |
| Espadachim | 260,03 → 134,01 | 1,48/s | 3.746 |

## Encontro de referência

Causa reproduzida: o ataque anterior de Sham era 150. A defesa de aproximadamente 308 introduzia um divisor de cerca de 10,24. A mitigação de 12% do Ciborgue e o limite inferior da variação de 0,85 traziam o acerto a cerca de 10. A simulação registrou ataques e perdas reais de HP. O motor mantém a redução por defesa, guarda e demais efeitos. A progressão do ataque é um orçamento por nível da criatura interpolado entre pontos, com cadência mais espaçada perto da transição da Vila Syrup. A curva só entra nos encontros normais da caçada.

Não há monstro normal de nível 21 no catálogo atual de Vila Syrup. A vila libera no 21 e seus dois residentes, Sham e Buchi, são 23. A referência equivalente a 21 abaixo mantém o ataque base de Sham e aplica a curva no nível 21. A coluna Sham usa o perfil original de nível 23 que ocorre no jogo. A variação foi fixada em 0,85, sem guarda, frutos temporários ou Haki ativo.

| Ciborgue de nível 21 | HP | Defesa ajustada | Dano calculado, nível 21 equivalente | Dano calculado, Sham nível 23 |
| --- | ---: | ---: | ---: | ---: |
| Equipamento inferior | 2.187 | 89 | 500 | 545 |
| Equipamento adequado | 4.113 | 149 | 334 | 365 |
| Equipamento superior | 4.748 | 160 | 315 | 344 |

Os conjuntos usam os IDs 14, 6, 21, 8, 25, 18 e 27 no inferior. O adequado e o superior usam 14, 7, 21, 8, 26, 18 e 27, com potencial e aprimoramento crescentes. No superior as peças são nível 21, arma +3, demais +1 e potencial 45. A distribuição de 100 pontos é 30 FOR, 15 DES, 40 VIT, 0 INT e 15 ESP. Depois do equipamento os totais são 91, 71, 121, 101 e 73.

### Simulação de 60 segundos por amostra

Motor real, navegação, habilidades, abates, dano efetivo, regeneração, reserva de até seis poções e perfil eficiente do simulador de progressão. O tempo é do primeiro acerto à eliminação, para os inimigos que morreram na janela.

| Nível e classe | Abates antes → depois | Tempo médio depois | Dano recebido antes → depois | Poções depois | Mortes depois |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5 Espadachim | 3 → 3 | 16,6 s | 1.543 → 1.264 | 5 | 0 |
| 16 Espadachim | 6 → 6 | 6,3 s | 818 → 2.372 | 2 | 0 |
| 21 Espadachim | 6 → 6 | 6,1 s | 613 → 6.765 | 5 | 0 |
| 21 Ciborgue | 3 → 3 | 17,3 s | 611 → 4.624 | 0 | 0 |
| 21 Atirador | 6 → 5 | 8,8 s | 806 → 7.487 | 6 | 0 |
| 21 Gatuno | 8 → 7 | 6,5 s | 800 → 7.504 | 6 | 0 |
| 21 Estrategista | 8 → 6 | 6,2 s | 694 → 5.364 | 4 | 0 |
| 21 Curandeiro | 5 → 3 | 11,7 s | 619 → 4.454 | 2 | 0 |
| 184 Espadachim | 13 → 9 | 2,5 s | 138 → 1.767 | 0 | 0 |
| 184 Estrategista | 14 → 15 | 0,7 s | 0 → 0 | 0 | 0 |

## Impel Down

A curva anterior de 1,075 por andar fornecia cerca de 1.286× antes dos outros multiplicadores no andar 100. A nova usa 1,026 até o 50, 1,016 do 51 ao 75 e 1,075 do 76 ao 100, chegando a cerca de 32×. Do 76 ao 100, o ataque recebe ainda 1,06× por andar. No nível 199, vencer o andar 99 salva o progresso e devolve o jogador ao Lobby. A entrada no andar 100 exige nível 200. A seleção de novos encontros comuns usa as criaturas mais próximas do andar. Encontros salvos mantêm a identidade. Chefes conservam sua identidade e usam 1,65× HP, 1,35× ataque e 1,18× defesa no lugar de 2,5× geral. A cadência tem intervalo mínimo de 1,4 s. Recompensas e progresso ficam preservados.

| Andar | Espadachim normal antes → depois | Ciborgue normal antes → depois |
| --- | --- | --- |
| 1 | derrota em 19,1 s → vitória em 27,3 s | vitória em 63,5 s → 44,3 s |
| 5 | derrota em 43,4 s → vitória em 30,3 s | >120 s → vitória em 59,1 s |
| 15 | derrota em 12,9 s → vitória em 25,9 s | derrota em 99,9 s → vitória em 62,4 s |
| 30 | derrota em 16,9 s → vitória em 19,8 s | >120 s → vitória em 52,4 s |
| 50 | derrota em 31,4 s → vitória em 34,3 s | >120 s → vitória em 52,9 s |
| 75 | derrota em 7,6 s → vitória em 63,6 s | derrota em 38,4 s → vivo aos 120 s |
Nas amostras acima, o nível do personagem corresponde ao andar. Para a reta final, os perfis usaram equipamento normal da faixa testada e até nove poções. Nenhum dos dois perfis consumiu poções nas amostras abaixo.

| Andar | Nível do personagem | Vida do inimigo | Espadachim · tempo e dano recebido | Ciborgue · tempo e dano recebido |
| --- | ---: | ---: | --- | --- |
| 75 | 125 | 294.545 | 17,1 s · 376 | 29,1 s · 489 |
| 90 | 170 | 980.237 | 37,0 s · 4.709 | 71,6 s · 5.451 |
| 99 | 199 | 1.002.557 | 36,8 s · 7.322 | 68,3 s · 11.051 |
| 100 | 200 | 2.015.907 | 68,0 s · 33.989 | 145,5 s · 44.496 |

O nível de entrada é uma regra do servidor. O tempo e o dano são resultados simulados dos encontros acima.

## Projeção de progressão

Reponderação por faixas da rota eficiente de 650 h do [estudo de progressão](PROGRESSAO-ATE-185.md), usando razões de XP/h de caçadas curtas antes e depois. A projeção por faixas indica cerca de 687 h, ou 49 dias a 14 h/dia. Um cenário otimista que preserva as taxas anteriores até o 175 e usa o ganho observado no Estrategista do 184 na última faixa dá aproximadamente 642 h. São estimativas de sensibilidade, pois as amostras não recalculam cada nível, carregamentos contínuos de boost ou hipóteses de grupo e mercado. A XP necessária permaneceu igual.

## Aparência

O servidor confere a carteira VIP e a localização no momento de confirmar. A edição de identidade só exige VIP quando também altera a aparência. A criação, inclusive feminina, está disponível sem VIP. A edição posterior da aparência exige VIP ativo no Lobby. O preparo começa em seguida no compositor existente. Uma barra verde junto às habilidades preenche conforme as poses terminam. O indicador informa a conclusão e oferece nova tentativa se uma fonte falhar. A troca conserva as poses HD compatíveis da aparência anterior enquanto a nova fica pronta e descarta trabalhos obsoletos.

## Verificações

- Compilação do servidor e de tipos com `npm run build` e `npm run typecheck`.
- 37 verificações Node de atributos, Impel Down, continuidade HD e Visual Completo. Use `node --test tests/attribute-rules.test.cjs tests/impel-down-live.test.cjs tests/player-world-recovery.test.cjs tests/visual-completo-luffy-game.test.cjs`.
- Integração com PostgreSQL local confirmou que o nível 199 salva o andar 99 e volta ao Lobby. O nível 200 libera o chefe e a caixa correspondente. A suíte de perfil verificou o VIP e o mapa na confirmação.
- Em Chromium, o Espadachim com cabelo azul concluiu 12 de 12 poses. Em 443 chamadas de desenho monitoradas durante a troca, houve zero quadros vazios. O personagem percorreu cerca de 87 unidades do mapa enquanto o preparo estava ativo.
- Em Chromium, uma rota do Ciborgue com arma 14 recusou a composição de caminhada e repouso Sul por divergência na validação da máscara. As demais 10 poses foram preparadas. A aparência HD anterior continuou desenhando, com zero quadros vazios nas 364 chamadas monitoradas. O indicador ofereceu nova tentativa.
- O teste histórico aplica a migração 0024 sobre o esquema 0023. Verifica que apenas o hash reconhecido muda, a reaplicação é idempotente e não são criados progresso nem recompensas.
