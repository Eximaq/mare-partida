# Duelos manuais entre jogadores

O duelo é uma atividade privada e consensual para dois personagens online. O menu de contexto dos retratos reais oferece **Convidar para duelo**; o desafiante escolhe o uso de poções e de Akuma no Mi, e o convidado recebe os mesmos termos antes de aceitar. O modo usa o mapa existente `dressrosa-colosseum` e a escala de dano PvP compartilhada com a Liga do Coliseu.

## Regras e ciclo da sala

- Cada convite dura 60 segundos. Um personagem pode enviar seis convites por minuto; a caixa de entrada aceita oito convites pendentes.
- Aceitar reserva os dois personagens na mesma transação. A chave primária de `duel_members.character_id` impede duas salas simultâneas.
- O worker verifica novamente disponibilidade, sessão e atividades incompatíveis antes de transferir os dois. Preparações que não conseguem começar em 15 segundos são canceladas.
- Há uma contagem de três segundos e uma duração máxima de cinco minutos. O tempo limite gera empate.
- Ataque básico, habilidades de classe, Akuma, Haki e movimento dependem de comandos explícitos. Selecionar um adversário não habilita ataque automático. O servidor força `auto=false` e `autoSkills=false` em cada atualização.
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

`characters/duel.ts` mantém o ciclo e a persistência; `duel-combat.cjs` adapta o motor compartilhado para combate manual. A sessão é autenticada antes do lock da sala, e a sala é bloqueada antes dos locks dos personagens. O worker limita esperas por sessão/conta; a atualização provocada por um comando usa os locks dos dois personagens sem esperar a autorização do adversário em ordem inversa.

Antes de aplicar um comando, a sala inteira avança até o horário autoritativo do comando. O runtime consome também a última fração de tick. Assim, o atraso anterior não reduz o tempo de preparação de um novo ataque. Se um impacto anterior encerrou a luta, a transação confirma o resultado e os dois retornos sem executar o comando no mapa de exploração.

`duel_matches.tick_at` reflete `room.tick`, e não o horário de gravação de uma ação sem avanço. Movimento frequente não adia a seleção do worker. Débito de poções, projeções dos dois jogadores e resultado pertencem à mesma transação.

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

A numeração 0120 sucede as migrações publicadas 0117 (janelas extras), 0118 (armazém) e 0119 (minigames de profissão). Não renumerar nem reescrever essas migrações existentes.

O pacote do servidor precisa incluir `duel-combat.cjs` e seus consumidores já existentes. Em uma atualização autorizada do servidor, aplicar as migrações pelo fluxo normal, conferir as permissões do usuário de runtime e iniciar a versão que executa `tickDuels`. A migração não reescreve saves nem concede saldo; o histórico aplicado torna a reaplicação do conjunto de migrações idempotente.

GitHub Pages publica apenas o cliente estático. Merge ou deploy de Pages não comprovam atualização do servidor remoto ou aplicação da migração. O cliente pode ser publicado antes do backend: com a API antiga, o convite permanece indisponível e o modal explica que o servidor ainda não disponibiliza duelos. Nesta tarefa, o backend e a migração são entregues no repositório e aguardam o pull e o rollout operacional do usuário. A publicação de Pages autorizada não exige acesso à VPS nem altera seu banco de produção.

Para um rollback de runtime, encerrar ou drenar salas ativas com a versão que conhece duelo antes de retirar seu worker. Não remover as tabelas ou os recibos de consumo, nem restaurar estoques a partir dos snapshots privados.
