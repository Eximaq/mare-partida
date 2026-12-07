# God Valley — guerra de facções

God Valley é um modo online com inscrição, combate entre jogadores, recompensa e loja controlados pelo servidor. Cada sala recebe **20 jogadores, cinco por facção**, e pode coexistir com outras salas da mesma edição diária. O nome exibido é **God Valley**; o identificador interno do mapa continua `good-valley`, preservando o mapa integrado no PR #438.

## Apresentação do resultado

Ao encerrar uma sala em que o personagem acompanhou o combate, a interface
apresenta o resultado da sua facção com o efeito compartilhado de PvP.
O placar final do servidor define o resultado: facções empatadas no maior
placar positivo vencem, conforme a regra de recompensas; uma sala sem pontos
tem resultado neutro. Mortes com renascimento, saída voluntária e cancelamento
não disparam derrota. Consultar uma edição já encerrada não repete a animação.

## Funcionamento diário

Todos os horários usam `America/Sao_Paulo` e o relógio do servidor.

| Etapa | Regra implementada |
| --- | --- |
| Inscrições | Das 17h30 até antes das 18h; primeiras cinco contas por facção em cada sala |
| Formação de salas | Ao completar 20 inscrições, abre a sala seguinte; a alocação é feita pelo servidor |
| Início | Todas as salas começam às 18h, cada uma com exatamente 20 participantes: cinco Piratas, cinco da Marinha, cinco Revolucionários e cinco do Governo Mundial |
| Presença | Personagem vivo, online e no Porto das Correntes para se inscrever e estar disponível no início |
| Falta de participantes | A sala é cancelada se seu grupo completo não estiver disponível; as outras salas não são canceladas por isso |
| Duração | Até 18h20, sem prorrogação por início atrasado |
| Bases | Chegada e renascimento no ponto da própria facção, com posições distribuídas dentro da base |
| Renascimento | 15 segundos após morrer; proteção de 5 segundos, encerrada ao iniciar uma ação ofensiva |
| Encerramento | Apuração no servidor, crédito das moedas e retorno ao Porto das Correntes |

Uma conta participa de **uma única sala por edição diária**. Antes das 18h, cancelar a inscrição libera a vaga. Após o início, sair voluntariamente encerra a participação, elimina a recompensa daquela edição e não permite entrar em outra sala no mesmo dia. Troca de classe ou facção fica bloqueada durante a inscrição; durante a guerra, o conjunto de ações permitido impede alterações incompatíveis com a instância.

Se a facção já tiver cinco inscritos e não houver vaga dela nas salas abertas, novos jogadores daquela facção aguardam as outras equipes completarem as 20 vagas para a próxima sala abrir. A HUD apresenta **Sala N**, o total de salas quando informado pelo servidor e as vagas da sala exibida. Quem está inscrito consulta sua própria sala; quem ainda não está inscrito recebe do servidor a sala disponível para sua facção. Vagas reabertas por cancelamentos em salas existentes são consideradas antes de criar outra sala.

As salas usam a mesma geometria de `good-valley`, mas têm identificadores, participantes, alvos, placares, métricas e resultados independentes. Um jogador vê no máximo os outros 19 participantes de sua sala e pode atacar os 15 adversários. Abertura de novas salas não muda o horário de início.

O combate reutiliza atributos, classes, habilidades, frutas, Haki e poções do jogo. A seleção de alvos inclui somente facções adversárias; as curas de aliados consideram a própria facção. Abates PvP não concedem XP, Berry ou drops de monstros. O estoque de poções consumido é descontado do inventário real. Reconectar recupera o ator da edição; sair ou terminar a guerra não repõe itens consumidos.

## Moedas e critérios

A **Moeda da Facção** é um saldo persistente por personagem, separado dos itens da mochila. O crédito acontece no encerramento da sala, com teto absoluto de **10 moedas por edição diária**, incluindo o bônus de nível. A restrição de uma participação por conta impede multiplicar a recompensa entrando em outras salas.

Para receber moedas, o participante precisa continuar inscrito e registrar ao menos um abate válido ou alcançar 50% em uma das métricas normalizadas de dano causado, dano recebido ou cura efetiva. Permanecer conectado, por si só, não torna o jogador elegível.

As métricas normalizadas somam a fração da vida máxima de cada alvo correspondente: causar 200 de dano efetivo a um alvo com 1.000 de HP soma 0,20. Excesso de dano e cura acima da vida perdida não aumentam a pontuação. Cura própria e de aliados, inclusive por poção, considera ferimentos PvP reais; regeneração passiva não concede o feito de cura.

| Feito de participante elegível | Moedas |
| --- | ---: |
| Derrotar cinco inimigos diferentes | 1 |
| Estar vivo e conectado ao final | 3 |
| Pertencer à facção vencedora | 2 |
| Somar 100% de vida máxima em cura efetiva | 1 |
| Atingir 300% de vida máxima em cura efetiva | +1 |
| Somar 300% de vida máxima em dano efetivo | 1 |
| Receber o maior dano efetivo entre os elegíveis que terminam vivos e conectados | 1 |

Morrer durante a partida não impede o bônus de sobrevivência se o jogador renascer e terminar vivo. Desconexão não reinicia os feitos, mas impede os bônus que exigem presença viva no encerramento.

O placar da facção soma abates válidos. Repetir o abate da mesma vítima dentro de 120 segundos não adiciona outro ponto ou abate válido. No encerramento, vence a maior pontuação; empates com pontuação positiva concedem a vitória às facções empatadas. Placar inteiramente zerado não declara vencedora. Empate no maior dano recebido concede o feito aos elegíveis empatados.

### Bônus por diferença de níveis

As médias das quatro facções e a média geral dos **20 participantes da própria sala** são congeladas no início. Jogadores de outras salas não entram nesse cálculo:

- Média da facção abaixo da média geral: **+1 moeda** para seus participantes elegíveis.
- Média da facção abaixo de 80% da média geral: **+2 moedas**, substituindo o bônus de +1.
- O resultado final continua limitado a 10 moedas. O bônus não altera os atributos de combate.

### Loja da facção

| Produto | Preço | Entrega |
| --- | ---: | --- |
| Fragmento de Haki da Observação | 30 moedas | Um fragmento por compra, pelo Correio |
| Fragmento de Haki do Armamento | 30 moedas | Um fragmento por compra, pelo Correio |

A loja utiliza os itens existentes, sem adicionar vínculo de inegociabilidade. O saldo é debitado e a entrega é registrada na mesma transação; repetir o mesmo pedido não cobra nem entrega novamente. O Correio evita perder a compra quando a mochila está cheia. O saldo permanece disponível entre edições e a loja não depende do horário da batalha.

## Decisões adotadas para completar as regras

O pedido atualizado estabeleceu 18h, **20 jogadores por sala e cinco por facção**, salas sucessivas e simultâneas, teto de 10 moedas e preço de 30 por fragmento. Foram definidos na implementação: abertura 30 minutos antes; duração de 20 minutos; exigência dos 20 presentes no lobby por sala; renascimento em 15 segundos com proteção de 5; pontuação por abates; tratamento de empates; limiares de cura/dano e elegibilidade; intervalo contra abates repetidos; bônus de diferença de nível de +1/+2; saída voluntária sem recompensa; saldo por personagem e entrega da loja pelo Correio. A restrição de uma sala por conta na edição diária preserva o teto da recompensa. Esses parâmetros estão centralizados, quando aplicável, em `god-valley-war-rules.cjs`.

## Contratos e arquivos principais

O comando autenticado `godValley.execute` aceita exclusivamente os seguintes payloads, além do envelope comum de versão, controle e identificador de pedido:

```json
{"op":"register"}
{"op":"unregister"}
{"op":"leave"}
{"op":"buy","branch":"observation"}
{"op":"buy","branch":"armament"}
```

O cliente não informa sala de destino, facção de destino, preço, horário, dano ou recompensa. Os comandos de movimento, alvo, ataque, habilidade, fruta e Haki existentes são encaminhados para o ator da guerra. `online.godValley` informa vagas, médias, bônus, placar, inscrição, saldo, recompensa, loja e pares visuais da instância.

- `event.id` e `arena.id`: identificador único da sala.
- `event.editionId` e `arena.editionId`: identificador da edição diária compartilhada pelas salas.
- `event.roomIndex` e `event.roomCount`: número da sala exibida e quantidade de salas informada pelo servidor.
- `policy.maxPerFaction = 5` e `policy.maxParticipants = 20`: limites da sala.
- `event.counts`, `averages`, `globalAverage`, `bonus` e `scores`: dados exclusivamente da sala retornada, sem somar outras salas.
- `canRegister` e `dailyParticipationLocked`: autorização canônica e bloqueio da participação diária. A HUD exige `canRegister === true` e respeita o bloqueio mesmo quando outro personagem da mesma conta ocupa ou já ocupou uma sala. Uma reserva existente continua disponível para consulta e cancelamento antes do início.

| Arquivo | Responsabilidade |
| --- | --- |
| `god-valley-war-rules.cjs` | Calendário, limites, elegibilidade, pontuação e apuração |
| `god-valley-war-combat.cjs` | Atores, bases, alvos adversários, combate, métricas e renascimento |
| `apps/game-server/src/characters/god-valley.ts` | Inscrição, transações, projeção, compras, consumo, encerramento e leituras |
| `packages/shared/src/schemas/god-valley.ts` | Validação dos comandos e recibos |
| `apps/game-server/src/simulation-worker.ts` | Agendamento na fila coletiva, com salas distribuídas entre as partições configuradas |
| `apps/game-server/src/characters/peer-appearance.ts` | Publicação das poses de ataque e fruta para os demais jogadores |
| `apps/account-client/game-ui.js`, `game.js` | Projeção dos participantes, seleção de alvos e integração ao mapa |
| `god-valley-war-ui.js`, `god-valley-war-ui.css` | Painel, inscrição, loja, saldo e placar na HUD |
| `index.html`, `ui-preview.html`, `tools/build_pages.py` | Entrada no menu e inclusão dos recursos no pacote web |

As imagens finais são `assets/good-valley/faction-coin.png` (96 × 96) e `assets/good-valley/faction-war-banner.png` (1536 × 512). O painel reutiliza os emblemas das facções e as imagens dos dois fragmentos de Haki.

## Banco e operação

A migração **`apps/game-server/migrations/0102_god_valley_war.sql`** cria as tabelas de salas/edições, inscrições, saldos, recompensas, compras e consumo de poções. Os pares `(edition_id, account_id)` são únicos nas inscrições e recompensas, impedindo duas vagas ou dois créditos diários da mesma conta em salas diferentes. Também há restrições de saldo não negativo, recompensa até dez e recibo único por pedido. Aplique a migração pelo fluxo existente antes de disponibilizar a funcionalidade no servidor.

A simulação persiste o estado de cada sala e usa os locks de alocação e combate antes das alterações dos participantes. O worker individual exclui as batalhas de God Valley. Créditos, débitos, consumo e recibos são transacionais. Após uma pausa prolongada do worker, o sistema evita simular minutos de combate acumulado; o horário final da edição continua sendo o do calendário.

O orçamento do worker é verificado entre salas antes de abrir a próxima transação. A sequência acrescenta `0101_good_valley_map.sql` e `0102_god_valley_war.sql` depois da Moeda do Comandante (`0100`).

## Verificação e limites atuais

- **HUD e recursos:** onze testes focados de HUD/eventos passaram após a mudança para salas de 20 e a integração das permissões canônicas. Cobrem limite de cinco por facção, vagas locais, identificação da sala e bloqueio de participação diária, inclusive entre personagens da mesma conta. Sintaxe do módulo e `git diff --check` passaram; as oito imagens referenciadas foram abertas e decodificadas com sucesso.
- **PostgreSQL:** seis cenários de integração aprovados na execução final. Incluem compra com repetição, rejeição de dados autoritativos enviados pelo cliente, disputa pela quinta vaga, cancelamentos cruzados com preenchimento da vaga na facção correta, 40 contas em duas salas isoladas de 20 e início/encerramento com consultas contínuas. Conferem consumo único de poções, rejeição de alvos de outra sala, retorno ao lobby e restrição de participação/recompensa por edição. O relógio de inscrição é controlado somente pela fixture; tabelas, locks e transações são reais.
- **Compilação e tipos:** `npm run build` e a verificação de tipos passaram.
- **Regressões existentes de combate/cliente/party/chefe semanal:** 42 de 44 testes aprovados. As duas falhas foram reproduzidas com `world-battle.cjs` e `fruit-runtime.cjs` originais do HEAD `fdc3f460`, com os mesmos valores e linhas: `tests/foundation/world-talents.test.mts`, cenário “ultimate defensive hooks”, vigor 114 versus 165; e `tests/weekly-boss-battle.test.cjs`, cenário “new weekly boss damage”, dano 156 versus 195. Elas permanecem registradas; a suíte não é declarada integralmente aprovada.
- **Regras e integração do cliente:** 31 de 31 testes focados aprovados, abrangendo regras, combate, protocolos, poses, seleção de pares e hooks PvP, além dos onze testes de HUD/eventos descritos acima. O erro de seleção de vagas após cancelamentos cruzados foi reproduzido, corrigido e incluído na execução final de PostgreSQL.
- **Revisão do PR #438:** 46 verificações de regras, combate, cliente e mapa, 16 de fundação e 7 de integração em PostgreSQL passaram. As sete integrações incluem a migração do mapa e a abertura de duas salas com 40 contas. A HUD, a loja e o mapa carregaram no Chromium em desktop e celular com respostas locais de teste.
- **Pendente:** testar partidas paralelas com 20 navegadores conectados por sala e verificar a latência e a memória de cada cliente. A CI completa e a distribuição Pages devem ser conferidas no commit publicado.

Comandos direcionados para repetir as verificações, após preparar as dependências e o PostgreSQL de testes pelo fluxo existente:

```sh
node --test god-valley-war-rules.test.cjs god-valley-war-combat.test.cjs tests/god-valley-war-ui.test.cjs tests/god-valley-client-peers.test.cjs tests/god-valley-client-combat.test.cjs tests/god-valley-pvp-hooks.test.cjs tests/event-hud.test.cjs
node --import tsx --test tests/foundation/god-valley-command.test.mts tests/foundation/god-valley-peer-poses.test.mts
node --env-file-if-exists=.env.test.local --import tsx --test --test-concurrency=1 tests/integration/server-god-valley.test.mts
```
