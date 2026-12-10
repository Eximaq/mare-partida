# Movimento em tempo real no Duelo e em God Valley

## Problema observado

O combate já era simulado por tempo, mas algumas ações davam a sensação de turnos. No Duelo, o ataque apagava o destino manual e o motor suspendia a caminhada enquanto havia preparação ou recuperação de uma ação. As posições públicas também chegavam sem um intervalo válido de movimento, deixando o desenho dependente da próxima atualização de rede.

God Valley também descartava golpes e projéteis aceitos ao receber `world.move`, e uma entrada podia adiar a próxima simulação sem avançar o relógio da sala. Além disso, o PvP dividia a fila do worker com atividades de PvE, e a confirmação de cada comando aguardava uma leitura completa adicional. Essas esperas foram separadas do caminho de entrada; alcance, recargas e tempo de preparação dos golpes continuam obrigatórios.

## Contratos de movimento

- Cada personagem mantém seu próprio caminho. Os participantes não precisam esperar a ação de outro jogador para caminhar, redirecionar ou parar.
- Preparação e recuperação de ataques não bloqueiam a caminhada manual nesses dois contextos de PvP. Dano, alcance, colisões, gasto de energia, cooldowns e projéteis continuam calculados no servidor.
- Mudar o destino preserva golpes já iniciados e projéteis aceitos. Uma aproximação para atacar ainda pendente no Duelo é cancelada por um novo destino, parada ou seleção de alvo. Em God Valley, mover ou parar também desliga a perseguição automática.
- Stun, root, freeze, arrastamento e morte continuam restringindo o controle. Um caminho retido pode voltar a andar depois do fim de um controle temporário; não atravessa o período de bloqueio.
- Dash, salto, teleporte e invocação controlam seu próprio deslocamento. O último frame de um dash não recebe um segundo passo da caminhada. Uma mudança instantânea de posição não é desenhada como uma corrida até o destino anterior.
- No Duelo, clicar no adversário ou usar Espaço envia uma ordem manual de ataque, sem abrir o menu de atacar/desistir. Fora do alcance, o personagem se aproxima e tenta um único golpe ao chegar; respeita controles, alvo vivo, linha de visão e recarga. A seleção isolada por `battle.target` não inicia ataque, e `auto`/`autoSkills` permanecem desligados.
- Em God Valley, clicar num inimigo envia `battle.target`, cancela o destino anterior e ativa a aproximação e o combate automático contra esse alvo. Não exige um segundo comando `battle.auto`. Um movimento manual posterior substitui essa perseguição.
- A seleção permanece ao caminhar ou parar nos dois modos. Clicar novamente no mesmo jogador retoma a aproximação/ataque existente; clicar em outro inimigo troca a seleção. Uma mira vermelha estática aparece acima do nome e do título, sem asset novo, animação ou requisição de rede.
- Depois de selecionar manualmente em God Valley, perder o alvo por morte, desconexão, saída ou proteção encerra a perseguição sem escolher outro jogador. Um alvo apenas sem caminho continua selecionado; a navegação limita novas tentativas e um novo clique permite tentar novamente. Habilidades de controle, como provocação, conservam suas regras de combate.

A opção `manualMovementDuringActions` é fornecida pelos adaptadores de PvP ao motor compartilhado. A navegação comum de PvE conserva seu comportamento. God Valley continua com 20 participantes, quatro facções e cinco personagens por facção; seleção de inimigos, dano aliado, pontuação, respawn e distribuição de recompensas seguem as regras existentes.

## Entrada e apresentação do cliente

Enquanto um comando está em andamento, o cliente guarda somente a última intenção ainda não enviada de movimento, parada, alvo ou ataque manual do Duelo. Um clique no chão substitui uma aproximação pendente e um clique no adversário substitui o destino pendente. A seleção é independente: se o clique no inimigo ainda não chegou ao servidor, `world.move` ou `world.stop` transporta seu `targetId` opcional no mesmo comando, sem adicionar espera por outra resposta. Os handlers PvP aceitam apenas inimigos válidos da sala e não iniciam ataque por esse campo. Se o alvo deixou de ser válido durante a viagem, o movimento de fuga continua válido. As rotas de PvE não usam esse campo.

A sessão atribui `requestId` e versão apenas no envio; não acumula uma lista de cliques. A apresentação conserva a seleção mais recente durante respostas pendentes e retorna à projeção autoritativa depois da confirmação ou rejeição. Troca de personagem/sala, fase inativa, morte, perda de controle ou aba oculta descartam a intenção.

A locomoção local começa visualmente na entrada, usando a navegação e a velocidade conhecidas, com predição limitada a 300 ms. O próximo estado autoritativo confirma ou corrige a apresentação. Rejeição, controles e mudança de contexto interrompem a predição. Essa antecipação não aplica dano, gasta recursos nem confirma um acerto.

Na arena ativa e com a aba visível, o cliente solicita frames em cadência nominal de 100 ms, sem sobrepor leituras. O recibo seguro libera o próximo comando e dispara a atualização de combate sem aguardar uma leitura completa de perfil e inventário. Mudanças de versão/contexto, expirações e respostas sem o marcador seguro continuam exigindo a reconciliação completa.

Os frames de Duelo e God Valley carregam os atributos derivados do próprio participante em `self.stats`. Transformação, Haki e buffs são refletidos pelo cálculo autoritativo da sala sem depender de um `combatPreview` anterior. A leitura usa a sala já carregada e não avança o combate.

O resultado opcional `realtime: {mode: 'duel' | 'god-valley', roomId}` só é emitido quando a projeção final ainda pertence à sala autorizada e ativa, o personagem está vivo e fora de respawn e a versão avançou exatamente uma unidade. Término durante catch-up e alterações adicionais de versão, como débito de autopoção, não recebem o marcador. O cliente confere personagem, comando, sala, modo e versão antes de aceitá-lo. Recibos antigos continuam válidos e seguem pela leitura completa; replay conserva o recibo original.

## Relógio e projeção

O servidor divide o avanço em passos de no máximo 50 ms e também consome o último passo parcial antes de aceitar uma nova entrada. A sala compartilhada é a autoridade para o tempo, a posição, os recursos e os efeitos de todos os participantes.

Duelo e God Valley executam em um worker PvP dedicado, com timer nominal de 50 ms, separado dos workers de PvE de 250 ms. Cada tipo de sala tem orçamento de 35 ms para iniciar novos trabalhos na rodada. Uma rodada aguarda ambos os jobs terminarem, inclusive se um falhar; ticks recebidos enquanto ela está ocupada são descartados, sem fila de catch-up. A disputa pelos locks de sessão/conta de uma sala ativa cede imediatamente para uma rodada posterior.

God Valley avança a sala sob seu lock antes de aplicar o comando e revalida fase, retirada, conexão, vida e respawn depois do avanço. O agendamento persistido acompanha o relógio simulado; uma entrada não empurra um tick pendente para o futuro sem simular esse intervalo.

Os snapshots de movimento publicam uma cópia do caminho aprovado, a velocidade efetiva e uma validade curta, de no máximo 500 ms a partir do tick da sala. A leitura de uma sala antiga não renova esse prazo. Impactos de fruta que podem mudar a posição e prazos conhecidos de alterações de velocidade encurtam a projeção. O fim da partida também limita sua validade.

A posição publicada é amostrada uma vez até o horário da leitura. Sua âncora e o caminho restante são persistidos juntos, inclusive `motion_until` no lote de God Valley. Leituras posteriores avançam somente o intervalo restante. A projeção não avança o combate, inventa destinos ou calcula dano. Na chegada normal, uma velocidade de apresentação com caminho vazio permite terminar o trecho até a coordenada já observada, sem continuar além dela; uma parada explícita remove essa possibilidade.

## Concorrência e persistência

Os comandos de movimento, alvo, combate, fruta e Haki de uma sala ativa de God Valley usam um limite próprio de 360 comandos por minuto, equivalente ao limite já existente do Duelo. O limite anterior de 60 podia rejeitar uma sequência normal de mudanças de direção e paradas. O recibo identifica a sala autorizada; esses comandos não esgotam o orçamento de exploração após a saída. Ações sociais, preferências, registro, loja e demais operações mantêm seus limites anteriores. A identificação da sala vem da consulta autenticada do servidor, sem parâmetros de modo enviados pelo cliente.

Se uma atualização concorrente mudar a versão do personagem antes de aceitar um movimento, o cliente pode repetir essa intenção uma única vez após reler o estado. A repetição exige a mesma sala ativa e controle válido, usa nova versão e novo identificador e cede lugar a um destino ou parada mais recente. Um segundo conflito encerra a tentativa. Ataques e outras ações não são repetidos por esse mecanismo.

O catch-up iniciado por comando já está dentro da autorização do solicitante e do lock da sala. Nesse caminho, consumir uma poção de outro participante não aguarda os locks de sessão ou conta desse participante em ordem inversa. A validade do roster, os locks de personagem, a condição de estoque, o recibo de consumo e a transação continuam obrigatórios. O worker mantém seu caminho de autorização e seus limites de espera.

Comandos ativos publicam a projeção final uma vez, depois do catch-up e da ação. O Duelo atualiza os dois participantes em lote; God Valley publica todos os participantes afetados pelo avanço. Preparação, morte, saída e término continuam persistidos na mesma transação, sem depender de um comando futuro.

Uma falha no comando deve reverter o catch-up e suas projeções junto com a transação. A idempotência dos comandos e os recibos de poção impedem cobranças repetidas. O teste de PostgreSQL com dois comandos concorrentes deve validar o ciclo real de locks, além dos testes isolados dos handlers.

A integração de Crônicas com Duelo também considera reservas de preparação, antes de existir uma projeção de batalha. Um convite é revalidado ao ser aceito, e um líder de party não pode levar para Crônicas um parceiro reservado em Duelo.

## Ativação e validação

O comportamento é selecionado pelo contexto autorizado da sala. Para ativar o conjunto, publicar o cliente correspondente, executar `npm run build` para recompilar `@mare/shared` e o backend, incluir os runtimes `.cjs` do pacote e reiniciar o processo do servidor e seus workers. Atualizar apenas o cliente estático não substitui o backend nem os workers já carregados. Esta otimização não acrescenta migração; as migrações históricas de Duelo mantêm nome, SQL e checksums.

`SIMULATION_PVP_WORKERS` aceita `1` ou `2`, com padrão `1`. Cada worker PvP usa um pool de até duas conexões PostgreSQL: o padrão acrescenta até duas conexões, e a configuração `2` usa até quatro, além dos pools HTTP e de PvE. Com os padrões de todos os tipos, são quatro workers: dois solo, um party e um PvP. Dimensionar as conexões do banco antes de aumentar esse valor.

As cadências de 50 ms e 100 ms são intervalos de agendamento, não uma garantia de RTT ou de atualização a cada intervalo sob carga. A Liga do Coliseu mantém o circuito próprio de simulação automática e reprodução; não usa esse controle manual de arena. Nenhuma atualização de produção é comprovada pela presença destes arquivos.

Testes focados:

```sh
node --import tsx --test tests/foundation/god-valley-movement.test.mts
node --import tsx --test tests/foundation/pvp-command-budget.test.mts
node --test tests/duel-combat.test.cjs tests/duel-motion.test.cjs
node --import tsx --test tests/foundation/duel-migrations.test.mts tests/foundation/duel-chronicles-exclusion.test.mts
node --import tsx --test tests/foundation/duel-protocol.test.mts tests/foundation/pvp-worker-latency.test.mts
node --test tests/duel-movement-client.test.cjs
node --test tests/pvp-session-latency.test.cjs tests/pvp-movement-prediction.test.cjs
node --test tests/pvp-target-hud.test.cjs
CHROME_PATH=/caminho/do/chromium node tests/pvp-target-browser.cjs
```

O conjunto de God Valley exercita 20 atores reais simultaneamente, movimento durante ataques básicos, classes e frutas, troca de destino, prioridade manual sobre perseguição, controles, velocidade com debuffs, dash, teleporte, chegada, parada, morte durante catch-up e consumo de poção de um parceiro. Os testes de movimento usam navegação e combate reais; o teste do handler fornece leituras de banco controladas e não substitui uma execução em PostgreSQL.

As suítes `server-duel`, `server-god-valley` e `server-pvp-worker-latency` cobrem recibos seguros e antigos, término durante catch-up, autopoção, concorrência e avanço das duas arenas enquanto um job PvE está bloqueado. Sua execução requer um PostgreSQL isolado configurado por `TEST_DATABASE_URL`. O ensaio do worker usa 20 participantes de God Valley e dois do Duelo; suas medidas locais não representam RTT de produção. Testes de navegador e medições com clientes conectados devem registrar seus próprios resultados.
