# Equilíbrio de classes — PvE e PvP

Esta atualização integra a proposta de equilíbrio ao combate autoritativo e à demonstração local. A política compartilhada está em `combat-balance.js`; os atributos e equipamentos persistidos continuam canônicos. Os coeficientes são regras do modo, não dependem da classe adversária e não são ajustados durante a partida.

O critério confirmado pelo proprietário é preservar especialidades: uma classe pode ser melhor em resistência, outra em dano, controle ou suporte. A avaliação procura excessos e vantagens sem resposta; não exige desempenho idêntico nem 50% em cada confronto. As faixas numéricas da proposta servem como referências de diagnóstico.

## Regras de combate

| Regra | PvE | PvP |
|---|---|---|
| Dano de básicos e habilidades de classe | Fator próprio após a defesa | Fator contextual de ataque antes da defesa |
| Dano de frutas, reflexos e efeitos independentes de talentos | Fórmula própria | Fórmula própria, com a fronteira PvP existente de 25% |
| Básicos de Zoan transformada | Sem fator global da classe | Sem fator global da classe |
| Acerto elemental | Mantém a regra PvE | Respeita precisão e esquiva |
| Área automática | Mantém a decisão contra grupos | Disponível contra um adversário |
| Impacto de ataque corpo a corpo já iniciado | Alcance original | Tolerância de 32 px ao recuo; início e paredes continuam validados |
| Recuo de classes à distância | Regra original | Distância limitada pelo alcance do adversário + 12 px |
| Lentidão de impacto | Duração original | Até 1,5 s |
| Cura e regeneração | Fórmulas PvE | Recuperação ×0,25, salvo cura direta de classe do Curandeiro, poções e roubo de vida |
| Regeneração contínua | Conforme os atributos | Até 0,3% do HP contextual por segundo, após bônus de cura recebida |
| Proteção durante guarda | Conforme os atributos | Até 35%; Ciborgue até 20% |

A cura de aliados usa o máximo de HP e a eficiência do destinatário. O crédito de cura é limitado ao HP realmente restaurado, após resolver curas simultâneas. O pulso de Fênix recebe a escala PvP uma vez; ele não é uma taxa contínua. Roubo de vida usa dano já reduzido, sem outra divisão por quatro. Bônus de cura recebida melhora a recuperação de HP, sem aumentar o orçamento nominal de cura excedente de Benção Eterna.

O teto de regeneração é aplicado depois dos bônus de cura recebida para limitar a recuperação efetiva a 0,3% do HP/s. Esse é um refinamento da proposta, que descrevia o teto antes desses bônus. A aplicação posterior impede que o próprio bônus exceda o limite pretendido.

## Ajustes de PvE

| Classe | Fator de dano básico/classe | Alteração de funcionamento |
|---|---:|---|
| Espadachim | 1,00 | Mantém a referência |
| Lutador | 1,34 | Aumenta o dano de sua rotação |
| Atirador | 1,27 | Aumenta o dano de sua rotação |
| Assassino | 0,93 | Reduz a vantagem de cadência inicial |
| Ciborgue | 1,80 | Cadência ×1,18, ainda limitada a 2 ataques/s; Provocação 2,2×; regeneração de VIT até 1% HP/s |
| Mago | 0,86 | Aproxima o rendimento das caçadas |
| Curandeiro | 1,38 | Cura híbrida, impacto ofensivo durante a cura e Bênção ofensiva |

Maré Restauradora cura `1,5% do HP máximo do próprio Curandeiro + 200% da potência de cura` no PvE. Havendo inimigo válido, libera também um ataque elemental de multiplicador 1,3. Não depende de haver inimigo para curar e não aceita uma cura desnecessária com HP cheio, salvo a interação existente com Benção Eterna. Bênção do Farol acrescenta 12% ao ataque de básicos e habilidades de classe enquanto ativa; não multiplica globalmente os efeitos de frutas ou talentos.

O ataque da Maré reserva os equipamentos quando há alvo comprometido no início da cura, mesmo que ele só entre em alcance durante a animação. O desgaste é confirmado uma única vez quando ocorre dano, seguindo a mesma regra dos demais ataques.

## Progressão do PvP

O Assassino já alcança cedo o teto de cadência, enquanto outras classes continuam ganhando velocidade. HP, defesa e cura também crescem em proporções diferentes. Por isso, o fator de ataque é interpolado continuamente entre quatro níveis, usando os extremos fora da faixa medida. O nível não substitui os atributos da build: equipamentos e investimentos melhores continuam aumentando o ataque.

| Classe | Nv. 20 | Nv. 40 | Nv. 80 | Nv. 120 |
|---|---:|---:|---:|---:|
| Espadachim | 1,0000 | 1,0000 | 1,0000 | 1,0000 |
| Lutador | 0,9415 | 0,9390 | 0,8697 | 0,8194 |
| Atirador | 1,0912 | 1,0800 | 1,0362 | 1,0124 |
| Assassino | 0,7593 | 0,8280 | 0,8909 | 0,9226 |
| Ciborgue | 1,5495 | 1,5220 | 1,3819 | 1,2821 |
| Mago | 0,9025 | 0,8260 | 0,7553 | 0,7347 |
| Curandeiro | 1,3144 | 1,2150 | 1,0669 | 1,0416 |

O Ciborgue usa 75% de seu HP canônico no PvP. Sua proteção recorrente fica limitada a 20%, com mais pressão ofensiva para reduzir duelos prolongados. As duas regras são contextuais; entrada, representação do alvo, replay, respawn e HUD usam o mesmo máximo. A migração de atores existentes conserva a fração de HP e de feridas atuais uma única vez, sem reescrever estatísticas históricas. Uma alteração futura desse perfil que mude o máximo de HP deve atualizar o marcador de versão.

Nas respostas de God Valley, a batalha pessoal usa os recursos do próprio participante na mesma arena autenticada. Isso mantém HP e energia coerentes enquanto uma sala legada ainda aguarda a primeira gravação da migração. A projeção é pura, valida identidade/instância e não acrescenta consultas, locks ou escrita em leitura.

A contribuição ofensiva conjunta de INT e ESP usa retornos decrescentes com escala H250 e constante global 1,5176954912734524, preservando o Mago de referência no nível 40. Mana, cura e regeneração mantêm suas próprias curvas. A constante é comum a todos os personagens; não é recalculada por jogador.

### Continuidade da velocidade de ataque

O agendamento anterior perdia a fração de um passo de 50 ms a cada básico. No controle de 60 segundos, velocidades próximas de 1,66541 e 1,679 resultavam em 93 e 100 inícios de ataque. O próximo básico PvP agora conserva apenas essa fração, limitada a um subpasso. O controle passou a permitir no máximo um ataque de diferença entre essas duas velocidades.

O limite de dois básicos por segundo continua baseado no horário real de início. Habilidades, frutas, cancelamento, morte, controle, movimento manual, troca de alvo, perda de alcance/visibilidade e mudança de forma encerram a compensação. Não há estoque de ataques para recuperar depois de uma interrupção. A fase é serializável e encontros legados começam sem crédito temporal. O agendamento PvE permanece igual.

## Recuperação de rota na caçada

A medição encontrou uma posição livre junto à borda de um obstáculo cujo centro da célula e quatro vizinhos cardinais estavam bloqueados. Havia uma saída diagonal realmente livre, mas o precheck do servidor e a primeira aresta do A* a descartavam. O personagem continuava vivo e com a caçada ligada, sem encontrar rota para nenhum monstro.

O cliente e o servidor agora aceitam essa primeira saída quando o ponto exato do personagem está livre, o centro de sua célula está bloqueado e o segmento passa pela checagem de colisão. As demais arestas mantêm a restrição de quinas. Não há teleporte nem mudança de velocidade, colisores ou autorização de destinos. A migração `0125_navigation_origin_escape.sql` promove apenas a assinatura anterior conhecida para a nova, incluindo o retorno salvo do boss semanal.

## Medição e reprodução

`tools/class-balance-benchmark.cjs` usa `world-battle.cjs` nas caçadas e o simulador real de Coliseu no PvP. Não mantém uma segunda fórmula de combate. As fixtures passam pelo gerador de itens, pela forja e pela derivação oficial de atributos.

O controle equipa 11 slots, todos do nível do personagem, potencial 50, +0 e durabilidade cheia: dez itens raros e o colar incomum disponível no catálogo. Usa a distribuição oficial de atributos, facção Pirata e hierarquia inicial iguais, sem talentos, fruta, Haki, pérolas, conjuntos, tripulação ou bônus de coleção. O nível e a durabilidade são congelados para medir a classe; o benchmark não simula toda a economia de progressão.

```sh
node tools/class-balance-benchmark.cjs --mode pve --levels 40 --areas alabasta,loguetown --seeds 10 --seed-base 324700 --seconds 600 --output /tmp/balance-pve.json
node tools/class-balance-benchmark.cjs --mode pvp --levels 40 --repetitions 25 --mirrors 5 --pvp-seed-base 742700 --output /tmp/balance-pvp.json
```

Cada repetição PvP é executada dos dois lados. Vitórias, derrotas, mortes duplas e empates por tempo são separados; score vale uma vitória mais metade dos empates, dividido pelo número de partidas. Os relatórios incluem equipamentos, sementes e hashes da fonte. As médias de caçada incluem deslocamento e respawn; o Coliseu não usa poções. Caçada mantém 9 segundos e Masmorra de Chefes mantém 15 segundos entre poções.

Os testes de comportamento cobrem também cura de aliados, Fênix, Mera, efeitos independentes de talentos, Zoan, sobrecura, God Valley, Guerra dos Reinos, replay e paridade do cliente. Isso verifica os caminhos da regra; não afirma que todas as combinações de frutas e talentos tenham a mesma taxa de vitória.

## Entrega e ativação

A política é incluída no pacote estático e na imagem do servidor. Não exige reset de atributos/equipamentos. A correção de navegação inclui uma migração restrita da assinatura de mundo, preservando posições, rotas, tempos, controles e retornos salvos do boss semanal. A publicação do Pages atualiza a demonstração estática; o jogo online só usa as novas regras após o servidor executar esta versão com as migrações aplicadas. O benchmark é uma ferramenta de desenvolvimento, sem rotas de administração ou acesso a contas reais.

As medições e seus limites estão em [class-balance-evidence](class-balance-evidence/README.md), com agregados em CSV. As verificações da versão final também acompanham a descrição do PR.

A atualização futura do servidor está detalhada em [PR-503-ATUALIZACAO-SERVIDOR.md](PR-503-ATUALIZACAO-SERVIDOR.md), conforme a instrução de manter este PR aberto e pendente.
