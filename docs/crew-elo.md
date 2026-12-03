# Elos de tripulação

O prestígio é a progressão coletiva da tripulação. A HUD, a listagem de recrutamento e o ranking de tripulações já existente em **Hierarquia dos Mares** mostram bandeira, nome, emblema, elo e pontos. Na HUD, **Progresso do elo** abre a distância até a próxima faixa. O ranking existente passa a ordenar por prestígio; empates usam a criação da tripulação e seu ID. Os rankings individuais mantêm suas regras.

## Faixas

| Elo | Pontos mínimos |
|---|---:|
| Bronze | 0 |
| Prata | 1.000 |
| Ouro | 3.000 |
| Platina | 6.000 |
| Diamante | 10.000 |
| Mestre dos Mares | 15.000 |
| Lenda dos Mares | 22.000 |

Os pontos pertencem ao ID da tripulação. Entradas e saídas de membros não transferem prestígio. Derrotas não descontam pontos; o total não reinicia por semana. Lenda dos Mares continua acumulando pontos para a classificação. Elo não concede atributos de combate e não substitui o XP, o nível ou as instalações do navio.

## Pontuação

| Ação reconhecida pelo servidor | Pontos | Limite |
|---|---:|---|
| Participação efetiva na Guerra dos Reinos | 100 | Uma vez por tripulação e edição |
| Vitória em PvP válido | 50 | Dez por edição; até duas contra a mesma tripulação |
| Conquista com guarnição confirmada | 75 | Uma vez por ilha e edição, por tripulação |
| Controle confirmado ao encerrar a edição | 25 por ilha | Uma vez por ilha e edição, por tripulação |
| Conclusão de missão coletiva da tripulação | 150 | Até 500 pontos de missões por semana de prestígio |

Participação exige concluir um PvP real ou acumular 180 segundos observados de guarnição efetiva, incluindo apoio aliado instalado. Vários membros ou ilhas não multiplicam o tempo. Inscrição, fila, retorno, desconexão e intervalos longos sem observação do servidor não contam. Aliados recebem sua própria participação; vitória, conquista e controle final pertencem à tripulação principal ou à proprietária defensora.

Ocupar uma ilha vazia não concede vitória em PvP. Cancelamento técnico e eliminação simultânea de todos os combatentes também não concedem vitória. Uma defesa por tempo, com sobreviventes, vale. A conquista só pontua quando a guarnição confirma a posse; perder e reconquistar a mesma ilha não renova o crédito daquela edição. A regra territorial existente de **até três ilhas simultâneas por tripulação** continua em vigor.

As missões só pontuam quando a meta coletiva é concluída. Doações, contribuições individuais e resgates repetidos não criam créditos adicionais. Caso sobrem apenas 50 pontos da cota semanal, a próxima conclusão concede esses 50; o restante não fica pendente. Uma fonte limitada, inclusive a zero pontos, permanece registrada e não pode ser reapresentada na semana seguinte.

A semana de prestígio começa no **sábado às 14h, em `America/Sao_Paulo`**. Ela renova somente a cota de missões. A geração das missões mantém seu calendário existente. O evento Guerra dos Reinos mantém seu calendário e sua arena de Impel Down, descritos em [Guerra dos Reinos](kingdom-war-east-blue.md).

## Persistência e atualização

Esta extensão depende da implementação da Guerra dos Reinos, incluindo a migração `0096_kingdom_war.sql`. Aplicar `0097_crew_elo.sql` pelo fluxo normal de migrações antes de iniciar o servidor atualizado. `infra/postgres/grant-auth.sql` contempla também um runtime criado depois das migrações.

`crew_elo_totals` guarda o total e `crew_elo_ledger` guarda os recibos. A migração inicializa todas as tripulações existentes com zero; um trigger inicializa novas tripulações. Não converte XP/poder e não inventa créditos de atividades históricas. O runtime pode inserir recibos, mas não alterá-los ou apagá-los. Não existe comando público para conceder prestígio.

O servidor grava o crédito e a ação que o originou na mesma transação. A chave do recibo impede duplicação por repetição, reconexão ou execução concorrente. Lotes de várias tripulações adquirem totais na mesma ordem de ID, sem bloquear novamente a linha de `crews`. Recibos pendentes da guerra sobrevivem à indisponibilidade da migração, inclusive quando uma edição já terminou; são liquidados quando as tabelas estiverem disponíveis. Missões concluídas antes da migração não recebem créditos retroativos.

As faixas estão em `apps/game-server/src/characters/crew-elo-rules.ts`; os valores e limites, em `crew-elo.ts`. As imagens originais, transparentes e sem texto, estão em `assets/ui/crew/elos/`. O manifesto registra origem, dimensões e SHA-256 de cada PNG. A interface usa uma lista fechada de IDs para montar os caminhos dos emblemas.

## Verificação

```sh
npm run build
npm run typecheck
node --test kingdom-war.test.cjs kingdom-war-elo.test.cjs tests/crew-elo-ui.test.cjs tests/hierarchy.test.cjs
node --import tsx --test tests/foundation/crew-elo.test.mts tests/foundation/crew-professions.test.mts
node --import tsx --test --test-concurrency=1 tests/integration/server-crew-elo.test.mts tests/integration/server-kingdom-war-elo.test.mts tests/integration/server-crews.test.mts tests/integration/server-crew-professions.test.mts tests/integration/server-kingdom-war.test.mts
node tests/crew-elo-browser.cjs
```

As integrações exigem `TEST_DATABASE_URL` apontando para PostgreSQL de teste com permissão para criar bancos descartáveis. O teste de navegador exige Playwright/Chromium e usa os componentes reais com respostas de fixture, sem acessar produção. Exercita as três superfícies, sete emblemas, desktop, tela estreita, teclado, preservação de foco durante atualização e o elo máximo. As capturas vão para `MARE_QA_DIR`; o workflow `crew-elo.yml` retém evidências conforme a política de artefatos do projeto.

O build estático completo usa `python tools/build_pages.py` e requer os arquivos de arte originais do repositório. Um checkout esparso sem os arquivos de transporte dos índices nativos não é suficiente para esse gate.
