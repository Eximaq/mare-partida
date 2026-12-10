# Movimento em tempo real no Duelo e em God Valley

## Problema observado

O combate já era simulado por tempo, mas algumas ações davam a sensação de turnos. No Duelo, o ataque apagava o destino manual e o motor suspendia a caminhada enquanto havia preparação ou recuperação de uma ação. As posições públicas também chegavam sem um intervalo válido de movimento, deixando o desenho dependente da próxima atualização de rede.

God Valley tinha três causas adicionais: `world.move` chamava o cancelamento completo do combate, descartando golpes e projéteis aceitos; a seleção de alvo apagava o caminho; e qualquer comando atualizava o agendamento do worker sem necessariamente avançar o relógio da sala. Uma sequência de entradas podia adiar a próxima simulação. Golpes aceitos entre dois ticks também podiam receber tempo de simulação anterior à aceitação.

## Contratos de movimento

- Cada personagem mantém seu próprio caminho. Os participantes não precisam esperar a ação de outro jogador para caminhar, redirecionar ou parar.
- Preparação e recuperação de ataques não bloqueiam a caminhada manual nesses dois contextos de PvP. Dano, alcance, colisões, gasto de energia, cooldowns e projéteis continuam calculados no servidor.
- Mudar o destino não cancela uma ação aceita. Parar remove apenas o movimento manual e, em God Valley, desliga a perseguição automática como já fazia antes.
- Stun, root, freeze, arrastamento e morte continuam restringindo o controle. Um caminho retido pode voltar a andar depois do fim de um controle temporário; não atravessa o período de bloqueio.
- Dash, salto, teleporte e invocação controlam seu próprio deslocamento. O último frame de um dash não recebe um segundo passo da caminhada. Uma mudança instantânea de posição não é desenhada como uma corrida até o destino anterior.
- No Duelo, escolher um alvo continua sem iniciar ataque automático. Em God Valley, escolher um alvo conserva sua opção automática; um caminho manual existente tem prioridade sobre perseguição e recuo durante todo o tick, inclusive o tick de chegada.

A opção `manualMovementDuringActions` é fornecida pelos adaptadores de PvP ao motor compartilhado. A navegação comum de PvE conserva seu comportamento. God Valley continua com 20 participantes, quatro facções e cinco personagens por facção; seleção de inimigos, dano aliado, pontuação, respawn e distribuição de recompensas seguem as regras existentes.

## Relógio e projeção

O servidor divide o avanço em passos de no máximo 50 ms e também consome o último passo parcial antes de aceitar uma nova entrada. A sala compartilhada é a autoridade para o tempo, a posição, os recursos e os efeitos de todos os participantes.

God Valley avança a sala sob seu lock antes de aplicar o comando e revalida fase, retirada, conexão, vida e respawn depois do avanço. O agendamento persistido acompanha o relógio simulado; uma entrada não empurra um tick pendente para o futuro sem simular esse intervalo.

Os snapshots de movimento publicam uma cópia do caminho aprovado, a velocidade efetiva e uma validade curta, de no máximo 500 ms a partir do tick da sala. A leitura de uma sala antiga não renova esse prazo. Impactos de fruta que podem mudar a posição e prazos conhecidos de alterações de velocidade encurtam a projeção. O fim da partida também limita sua validade.

A posição publicada é amostrada uma vez até o horário da leitura. Sua âncora e o caminho restante são persistidos juntos, inclusive `motion_until` no lote de God Valley. Leituras posteriores avançam somente o intervalo restante. A projeção não avança o combate, inventa destinos ou calcula dano. Na chegada normal, uma velocidade de apresentação com caminho vazio permite terminar o trecho até a coordenada já observada, sem continuar além dela; uma parada explícita remove essa possibilidade.

## Concorrência e persistência

Os comandos de movimento, alvo, combate, fruta e Haki de uma sala ativa de God Valley usam um limite próprio de 360 comandos por minuto, equivalente ao limite já existente do Duelo. O limite anterior de 60 podia rejeitar uma sequência normal de mudanças de direção e paradas. O recibo identifica a sala autorizada; esses comandos não esgotam o orçamento de exploração após a saída. Ações sociais, preferências, registro, loja e demais operações mantêm seus limites anteriores. A identificação da sala vem da consulta autenticada do servidor, sem parâmetros de modo enviados pelo cliente.

Se uma atualização concorrente mudar a versão do personagem antes de aceitar um movimento, o cliente pode repetir essa intenção uma única vez após reler o estado. A repetição exige a mesma sala ativa e controle válido, usa nova versão e novo identificador e cede lugar a um destino ou parada mais recente. Um segundo conflito encerra a tentativa. Ataques e outras ações não são repetidos por esse mecanismo.

O catch-up iniciado por comando já está dentro da autorização do solicitante e do lock da sala. Nesse caminho, consumir uma poção de outro participante não aguarda os locks de sessão ou conta desse participante em ordem inversa. A validade do roster, os locks de personagem, a condição de estoque, o recibo de consumo e a transação continuam obrigatórios. O worker mantém seu caminho de autorização e seus limites de espera.

Uma falha no comando deve reverter o catch-up e suas projeções junto com a transação. A idempotência dos comandos e os recibos de poção impedem cobranças repetidas. O teste de PostgreSQL com dois comandos concorrentes deve validar o ciclo real de locks, além dos testes isolados dos handlers.

A integração de Crônicas com Duelo também considera reservas de preparação, antes de existir uma projeção de batalha. Um convite é revalidado ao ser aceito, e um líder de party não pode levar para Crônicas um parceiro reservado em Duelo.

## Ativação e validação

O comportamento é selecionado pelo contexto autorizado da sala. Requer publicar em conjunto o cliente, os adaptadores de combate, os endpoints e a projeção de mundo correspondentes. As migrações históricas de Duelo mantêm nome e SQL; o planejador aceita apenas os dois arquivos `0120` conhecidos com seus checksums originais.

Testes focados:

```sh
node --import tsx --test tests/foundation/god-valley-movement.test.mts
node --import tsx --test tests/foundation/pvp-command-budget.test.mts
node --test tests/duel-combat.test.cjs tests/duel-motion.test.cjs
node --import tsx --test tests/foundation/duel-migrations.test.mts tests/foundation/duel-chronicles-exclusion.test.mts
```

O conjunto de God Valley exercita 20 atores reais simultaneamente, movimento durante ataques básicos, classes e frutas, troca de destino, prioridade manual sobre perseguição, controles, velocidade com debuffs, dash, teleporte, chegada, parada, morte durante catch-up e consumo de poção de um parceiro. Os testes de movimento usam navegação e combate reais; o teste do handler fornece leituras de banco controladas e não substitui uma execução em PostgreSQL.

A suíte de integração de God Valley inclui o caso de comandos concorrentes com consumo de poção e replay de recibo. Sua execução requer um PostgreSQL isolado configurado por `TEST_DATABASE_URL`. Estes testes e os testes de navegador precisam ter seus resultados registrados pela execução de CI; a presença do código de teste não comprova que foram executados. A validação de carga e latência com 20 clientes conectados também continua distinta da simulação determinística de 20 atores.
