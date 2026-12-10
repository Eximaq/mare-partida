# Duelos manuais entre jogadores

O duelo é uma atividade privada e consensual para dois personagens online. O menu de contexto dos retratos reais oferece **Convidar para duelo**; o desafiante escolhe o uso de poções e de Akuma no Mi, e o convidado recebe os mesmos termos antes de aceitar. O modo usa o mapa existente `dressrosa-colosseum` e a escala de dano PvP compartilhada com a Liga do Coliseu.

## Regras e ciclo da sala

- Cada convite dura 60 segundos. Um personagem pode enviar seis convites por minuto; a caixa de entrada aceita oito convites pendentes.
- Aceitar reserva os dois personagens na mesma transação. A chave primária de `duel_members.character_id` impede duas salas simultâneas.
- O worker verifica novamente disponibilidade, sessão e atividades incompatíveis antes de transferir os dois. Preparações que não conseguem começar em 15 segundos são canceladas.
- Há uma contagem de três segundos e uma duração máxima de cinco minutos. O tempo limite gera empate.
- Ataque básico, habilidades de classe, Akuma, Haki e movimento dependem de comandos explícitos. Clicar no adversário ou usar Espaço envia um ataque manual sem abrir o menu de atacar/desistir. Fora do alcance, a ordem aproxima o personagem e tenta um único golpe ao chegar; uma nova ordem de movimento, parada ou seleção de alvo cancela essa aproximação pendente. O servidor força `auto=false` e `autoSkills=false` em cada atualização.
- `allowAkuma=false` bloqueia comandos de fruta e deriva os atributos da sala sem o item equipado no slot `akuma_no_mi`. O item real, seu registro e os demais equipamentos não são alterados. As habilidades de classe e o Haki permanecem disponíveis.
- `allowPotions=false` bloqueia uso manual e automático. Quando permitido, a preferência existente de poções automáticas é respeitada; isso não liga ataques ou habilidades automáticas. Vida e energia usam a mesma recarga normal de poções.
- Poções usadas são debitadas do estoque real, com recibo imutável e atualização atômica. A entrada preserva uma recarga de poção já vigente. Inventário, armazém e equipamentos são preservados.
- Morte, desistência, desconexão ou término devolvem os dois à posição salva, com o estado de exploração salvo e combate automático desligado. Poções consumidas não reaparecem; a recarga da última poção acompanha o retorno.
- O duelo não concede XP, ouro, itens, elo, desafios da liga ou progresso de combate regional. O adversário pode pertencer à mesma facção.
- É necessário manter uma sessão válida e presença recente. Ausência de presença por 15 segundos termina a luta; revogação de sessão é respeitada. Atraso de simulação superior a cinco segundos cancela a sala, sem reproduzir minutos de combate acumulado.

Viagem, equipamentos, armazém, compras, entrada em outras atividades e minigames de profissão ficam bloqueados durante a reserva e o duelo. Uma ordem coletiva da party também verifica a reserva de cada integrante.

## API e snapshots

`GET /v1/characters/:id/duel` exige a sessão de jogo do proprietário e não aceita corpo nem parâmetros de consulta. A mesma projeção aparece em `online-state.duel` e `frame.duel`.

Os comandos usam o envelope existente de `POST /v1/characters/:id/commands`, com `action: "duel.execute"` e um destes payloads:

```json
{"op":"invite","targetId":"UUID","rules":{"allowPotions":true,"allowAkuma":false}}
{"op":"respond","inviteId":"UUID","accept":true}
{"op":"cancel","inviteId":"UUID"}
{"op":"leave"}
{"op":"attack","targetId":"UUID"}
```

Não há campos de dano, recompensa, tempo do cliente ou alteração de termos na aceitação. O recibo pode conter `duel.inviteId` e `duel.matchId`. Pedidos repetidos continuam sujeitos à autoridade da sessão e ao recibo idempotente existente.

Uma entrada ativa pode receber também `realtime: {mode: 'duel', roomId}`. O servidor só emite esse marcador se a projeção final confirmar o personagem vivo na mesma sala ativa, sem respawn, com versão exatamente `expectedVersion + 1`. O cliente confere o contexto e libera a próxima entrada usando essa versão; a atualização de combate vem por frame. Recibos antigos, término durante catch-up, autopoção com alteração adicional de versão ou qualquer divergência exigem leitura completa. `duel.matchId` isolado não autoriza a confirmação rápida, pois pode identificar uma sala que acabou de terminar.

| Campo | Conteúdo |
|---|---|
| `available`, `serverNow` | Disponibilidade da migração e relógio do servidor |
| `incoming`, `outgoing` | Convites pendentes com `id`, `rules`, `expiresAt`, `challenger` e `target` |
| `arena` | `null` ou `id`, `mapId`, `phase`, `startsAt`, `endsAt`, `rules`, `selfId`, `opponentId` |
| `arena.phase` | `preparing`, `countdown` ou `active` |
| `self` | Somente os atributos efetivos autoritativos do próprio personagem |
| `peers` | Aparências, posições, barras, poses e efeitos públicos dos dois participantes |
| `result` | Último resultado do próprio personagem: `win`, `loss`, `draw` ou `cancelled`, razão e horário |

Os eventos públicos `projectile`, `damage`, `miss` e `skillEffect` são limitados aos últimos dois segundos. `attackSeq` relaciona pose, lançamento e impacto, inclusive projéteis secundários de talentos. A projeção de projéteis em voo contém somente seus campos visuais. Jobs, dano futuro, atributos completos do adversário e saves de retorno não são publicados.

Erros relevantes: `duel_unavailable`, `duel_player_unavailable`, `duel_player_busy`, `duel_already_joined`, `duel_self_invite`, `duel_invite_pending`, `duel_invite_missing`, `duel_invite_expired`, `duel_invite_rate_limited`, `duel_inbox_full`, `duel_not_active`, `duel_leave_required`, `duel_auto_forbidden`, `duel_potions_forbidden`, `duel_akuma_forbidden`. Bloqueios sociais e erros normais de alcance/recarga mantêm seus códigos existentes.

## Autoridade, relógio e concorrência

`characters/duel.ts` mantém o ciclo e a persistência; `duel-combat.cjs` adapta o motor compartilhado para combate manual. A sessão é autenticada antes do lock da sala, e a sala é bloqueada antes dos locks dos personagens. Na sala ativa, o worker cede imediatamente se os locks de sessão/conta estiverem ocupados; a atualização provocada por um comando usa os locks dos dois personagens sem esperar a autorização do adversário em ordem inversa.

Antes de aplicar um comando, a sala inteira avança até o horário autoritativo do comando. O runtime consome também a última fração de tick. Assim, o atraso anterior não reduz o tempo de preparação de um novo ataque. Se um impacto anterior encerrou a luta, a transação confirma o resultado e os dois retornos sem executar o comando no mapa de exploração.

`duel_matches.tick_at` reflete `room.tick`, e não o horário de gravação de uma ação sem avanço. Movimento frequente não adia a seleção do worker. Débito de poções, projeções dos dois jogadores e resultado pertencem à mesma transação. Comandos ativos publicam a projeção final dos dois participantes em lote, sem duplicar a gravação anterior à ação.

O worker PvP dedicado agenda Duelo e God Valley a cada 50 ms, independentemente da fila de PvE. Os jobs têm orçamento limitado e a rodada aguarda ambos terminarem antes de admitir outra. `SIMULATION_PVP_WORKERS` tem padrão `1`, máximo `2` e usa até duas conexões PostgreSQL por worker. O cliente da arena ativa consulta frames em cadência nominal de 100 ms. Esses intervalos não equivalem a uma garantia de RTT; configuração, protocolo e validação estão em [PVP-REALTIME.md](PVP-REALTIME.md).

O worker comum e a retomada de caçada autônoma excluem `duelInstanceId`. Dressrosa continua fora dos destinos de exploração: a leitura da posição usa a navegação existente do Coliseu somente para esse mapa privado.

## Arquivos e verificação

- Persistência: `apps/game-server/migrations/0120_manual_duels.sql`; permissões correspondentes em `infra/postgres/grant-auth.sql`.
- Servidor: `apps/game-server/src/characters/duel.ts`, comandos, serviço/rotas de autenticação, worker, world, battle e party.
- Contratos: `packages/shared/src/schemas/duel.ts` e `character-command.ts`.
- Runtime e apresentação: `duel-combat.cjs`, `duel-peer-combat.js`, `duel-arena.js`, `duel-ui.js`, `duel.css` e hooks do cliente existente.
- Testes: `tests/foundation/duel-protocol.test.mts`, `tests/integration/server-duel.test.mts`, `tests/duel-combat.test.cjs` e consumidores de combate, comandos, Coliseu, God Valley e party.

Comandos locais, usando PostgreSQL descartável de loopback configurado em `TEST_DATABASE_URL`:

```sh
npm run build
npm run typecheck
node --import tsx --test tests/foundation/duel-protocol.test.mts
node --import tsx --test --test-concurrency=1 tests/integration/server-duel.test.mts tests/integration/server-commands.test.mts
python tools/build_pages.py
```

## Rollout

A migração `0120_manual_duels.sql` foi publicada na branch de Duelo antes da integração com a main. A main também publicou `0120_xp_boost_nontrade.sql`. O planejador de migrações reconhece exclusivamente esses dois arquivos e seus checksums originais: cada banco aplica somente o que ainda falta. Não renumerar, editar SQL histórico nem apagar recibos para resolver a colisão numérica. Os testes cobrem atualização nos dois sentidos, idempotência e rejeição de históricos adulterados ou incompletos.

O pacote do servidor precisa incluir `duel-combat.cjs`, `coliseu-ai.cjs` e seus consumidores já existentes. Em uma atualização autorizada do servidor, aplicar as migrações pendentes pelo fluxo normal, conferir as permissões do usuário de runtime, executar `npm run build` para recompilar `@mare/shared` e o backend e reiniciar o processo do servidor com seus workers. O processo deve carregar o worker PvP dedicado que executa `tickDuels`; substituir apenas os arquivos não atualiza workers em execução. A otimização de latência não acrescenta migração. A migração original não reescreve saves nem concede saldo, e a integração preserva a exclusão mútua com Crônicas.

GitHub Pages publica apenas o cliente estático. Merge ou deploy de Pages não comprovam atualização do servidor remoto ou aplicação da migração. Com uma API sem Duelo, o convite permanece indisponível; com uma API de Duelo anterior ao marcador `realtime`, os comandos continuam pela reconciliação completa. Registrar separadamente a versão do cliente, o build do backend e o reinício dos workers antes de declarar a ativação operacional.

Para um rollback de runtime, encerrar ou drenar salas ativas com a versão que conhece duelo antes de retirar seu worker. Não remover as tabelas ou os recibos de consumo, nem restaurar estoques a partir dos snapshots privados.

## Movimento livre e projeção limitada

No Duelo manual, a locomoção aceita pelo servidor continua durante a preparação e a recuperação de ataques básicos, de classe e de fruta. Redirecionar preserva golpes já iniciados, projéteis e recargas, mas cancela uma aproximação cujo golpe ainda não começou. O clique no adversário autoriza somente um golpe; novos golpes precisam de nova entrada. Alcance, colisões, custos, controles e impactos continuam sendo resolvidos pelo motor. Selecionar via `battle.target`, usado também pelas habilidades, continua sem atacar por si só.

O cliente guarda uma única intenção ainda não enviada, compartilhada por `world.move`, `world.stop`, `battle.target` e `duel.execute` com `op: 'attack'`. A entrada mais recente substitui a anterior; ao liberá-la, a sessão cria um novo `requestId` com a versão confirmada. A fila é vinculada ao modo, ao personagem e à sala; troca de contexto, fase inativa, morte, perda de controle, indisponibilidade ou aba oculta descartam a intenção. Somente movimento/parada podem ser repetidos uma vez após conflito de versão; ataques não recebem essa repetição automática. O mesmo mecanismo atende God Valley, onde selecionar um inimigo cancela o destino anterior e inicia a perseguição. As setas, cliques e toque usam os controles existentes; WASD permanece desativado.

A predição visual local inicia o movimento ou a aproximação na entrada e dura no máximo 300 ms, usando navegação e velocidade conhecidas. A confirmação autoritativa corrige a apresentação; rejeição, controles e mudança de contexto cancelam a predição. Essa antecipação não altera vida, energia, inventário ou resultado do golpe. O prazo de 300 ms é distinto da validade de movimento publicado pelo servidor descrita abaixo.

`duel-combat.motion` publica somente a polilinha aceita pela navegação e a velocidade efetiva, incluindo lentidões e bônus de fruta. A autorização visual dura no máximo 500 ms a partir do último tick da sala, limitada também pelo fim do duelo e por mudanças conhecidas de movimento. Ler novamente um estado antigo não renova esse prazo. `worldFor` amostra uma cópia da rota até o horário da leitura e entrega o restante; a persistência e `readWorld` não deslocam novamente a mesma fração nem alteram o ator autoritativo.

A chegada normal permite ao renderizador caminhar até a última posição observada. Parada explícita, controle, morte e fase inativa não autorizam extrapolação. Dashes, empurrões aplicados e teletransportes recebem uma marca de descontinuidade visual que dura até o próximo avanço real da sala, inclusive quando a habilidade acaba dentro do mesmo lote de subpassos.

As regressões estão em `tests/duel-movement-client.test.cjs` e `tests/duel-motion.test.cjs`: executam a sessão real, a projeção TypeScript, a leitura de mundo e o renderizador de caminhada. `tests/duel-game-browser.cjs` também verifica entrada de movimento durante um ataque pendente, caminhada renderizada e parada ao soltar a seta; sua execução requer Chromium.
