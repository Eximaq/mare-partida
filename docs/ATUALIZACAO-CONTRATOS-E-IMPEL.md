# Contratos, convites e Impel Down

## Combate

O César comum de Dawn passa de 222 HP e 23 de ataque para 100 HP e 11,5 de ataque. O chefe regional homônimo passa de 1.865 HP e 49 de ataque para 100 HP e 24,5 de ataque. Defesa, esquiva e os demais modificadores do alvo continuam determinando o dano recebido.

Os ataques básicos dos monstros têm intervalo configurado de 2/3 s. As habilidades especiais e os efeitos de controle mantêm seus próprios tempos. Impel Down recebe um reforço sobre a curva existente, aplicado antes do arredondamento final.

| Andar | Vida | Ataque | Defesa física e mágica |
|---:|---:|---:|---:|
| 1 | +5% | +4% | +3% |
| 25 | +11,1% | +7,9% | +5,9% |
| 50 | +17,4% | +11,9% | +8,9% |
| 75 | +23,7% | +16,0% | +12,0% |
| 100 | +30% | +20% | +15% |

O andar 100 mantém a exigência de nível 200. Caixas e marcos conquistados são preservados. A fusão de equipamentos custa três vezes o valor anterior em Fragmentos de Item.

## Convites e mochila

Caixas de Pérolas do mesmo nível e com as mesmas regras de vínculo e bloqueio compartilham um slot. A migração 0091 consolida o estoque existente e preserva os IDs das reservas de troca. O jogador escolhe quantas caixas abrir, e o servidor verifica o espaço para todas as pérolas antes do consumo. A migração 0092 aplica a mesma regra aos boosts de XP e Drop, aos consumíveis de classe e facção e ao Livro da Vontade. A pilha exige a mesma definição, nível, bloqueio, vínculo e demais propriedades funcionais. O jogador pode usar várias unidades de um boost em uma ação. O Livro da Vontade e os consumíveis de identidade gastam uma unidade por uso. Equipamentos personalizados permanecem como instâncias individuais.

Convites de Troca, Party e Tripulação reutilizam os ícones do jogo, com um botão principal para aceitar e uma ação secundária para recusar.

Mudar de Classe custa 8 Kairoseki. Mudar de Facção custa 5. Ambos exigem o Lobby e um estado sem combate. A troca mantém a aparência e os dados salvos, guarda os talentos por classe e recolhe equipamentos incompatíveis. A edição estética mantém os requisitos de VIP e Lobby. Os dois ícones transparentes de 128 px foram produzidos para o jogo.

Boosts do mesmo tipo somam uma hora ao término para cada uso válido. Boosts de XP de +50% e +100% só acumulam com a mesma intensidade. Os vencimentos usam o relógio do servidor.

## Missões

As metas usam os ciclos UTC existentes. Cada resgate credita XP de personagem, com valor fixado no período. Os contratos profissionais conservam seu próprio XP. As missões históricas de caça conservam o resgate separado de boosts.

| Missão | Meta diária | XP diária | Meta semanal | XP semanal |
|---|---:|---:|---:|---:|
| Impel Down | 1 | 70 | 7 | 170 |
| Masmorra do Chefe | 1 | 85 | 7 | 185 |
| Aprimorar equipamento | 5 | 75 | 35 | 175 |
| Desmontar equipamentos | 25 | 125 | 175 | 225 |
| Fundir Pérolas | 1 | 100 | 7 | 200 |
| Reparar equipamentos | 5 | 50 | 35 | 150 |
| Caçar em Grupo | 50 | 150 | 350 | 250 |
| Boss Semanal | — | — | 3 | 250 |
| Desafio das Sete Lâminas | — | — | 1 | 200 |

`655 XP` é o máximo diário e `1.805 XP` é o máximo semanal das missões novas. Com sete diárias completas, o total é de `6.390 XP` por semana.

Participações contam após ação de combate, uma vez por execução para aquele jogador. Aprimoramentos válidos contam mesmo se falharem. A Forja usa a quantidade efetiva de itens desmontados ou reparados. Fusão de Pérolas exige sucesso. Abates da Party usam a elegibilidade do compartilhamento de XP. A mesma atividade avança ambas as metas quando aplicável. Os avisos de conclusão são deduplicados por personagem e período no navegador.

O Desafio das Sete Lâminas conserva a agenda diária das 20h às 21h, no horário de Brasília. O Boss Semanal permite ocorrências distintas no mesmo ciclo com Akainu, Aokiji e Kizaru. A abertura oficial continua sob controle do operador. Para completar a missão a operação precisa abrir três encontros durante a semana. A lotação e as regras de saque e encerramento são as existentes.

## Verificação local

- `npm run build` e `npm run typecheck`
- `python tools/build_pages.py --renderer-fixture`
- `node --test tests/prison-system.test.cjs tests/contracts-board.test.cjs tests/forge-system.test.cjs tests/boss-dungeon-combat.test.cjs tests/weekly-boss-battle.test.cjs tests/weekly-boss-admirals.test.cjs`
- Com PostgreSQL de teste, `node --import tsx --test tests/integration/server-activity-update.test.mts tests/integration/server-profile.test.mts tests/integration/server-weekly-boss.test.mts`
