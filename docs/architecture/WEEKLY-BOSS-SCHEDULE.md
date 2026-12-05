# Calendário automático dos bosses semanais

Os encontros oficiais abrem pelo worker de simulação, usando o relógio PostgreSQL e o fuso `America/Sao_Paulo`:

| Chefe | Abertura |
| --- | --- |
| Akainu | Domingo, 21h |
| Aokiji | Terça-feira, 21h |
| Kizaru | Quinta-feira, 21h |

A duração continua sendo a configuração vigente de cada almirante. Os dez segundos do aviso global na abertura não definem a duração da batalha. O calendário público acompanha `weeklyBoss.schedule`, com fuso, dia da semana, hora, próxima abertura, duração e estado da configuração de cada chefe.

## Configuração e operação

Uma instalação nova continua com configuração nula. A configuração inicial é um ato administrativo explícito: revisar e salvar o perfil de cada almirante no painel existente, com `balanceApproved=true`, posições válidas de Marineford e duração entre 1 e 180 minutos. Os três perfis aprovados ficam em `weekly_boss_settings.config.profiles`. O JSON histórico do Akainu permanece preservado e não é promovido automaticamente a um perfil aprovado.

Depois dessa configuração, nenhum jogador ou administrador precisa estar conectado ou apertar um botão de abertura. A partição zero do worker coletivo reconcilia o calendário em cada ciclo. Configuração ausente, não aprovada ou incompatível com a geometria impede a abertura e gera uma entrada `schedule_blocked` na auditoria, limitada a uma por motivo e ocorrência. Uma configuração corrigida durante a janela válida pode abrir o encontro com o prazo original.

Os controles administrativos de configuração, teste privado e cancelamento permanecem disponíveis. O ensaio privado continua separado e sem recompensas. O comando legado `activate` só pode reconciliar a ocorrência válida do calendário; fora da janela é recusado com `weekly_boss_scheduled_only`. Ele não abre uma edição adicional, não reabre uma edição encerrada e não estende a duração. A HUD não oferece abertura manual.

## Persistência e recuperação

Cada encontro usa um UUID próprio e uma chave durável de ocorrência, como `weekly:akainu:2026-12-06`, formada pelo almirante e a data local de Brasília. A migração `0105_weekly_boss_schedule.sql` adiciona a chave única e permite autoria do sistema somente quando existe essa identidade em um evento oficial. Registros anteriores, configurações, aprovações e recibos de recompensa são preservados.

A transação trava a configuração antes de criar a ocorrência. A restrição única protege tentativas concorrentes e reinícios. O evento registra `opened_at` no horário do calendário e `closes_at` no fim calculado a partir desse horário. A simulação começa no momento real de recuperação, sem acumular dano retroativo. Um retorno do servidor depois da janela não abre uma edição atrasada; uma edição cancelada ou vencida não é reaberta naquela semana.

A chave histórica do canal no banco continua `boss_id='akainu'`; o almirante real está em `config.admiralId` e `simulation.mobs[0].weeklyBossId`. O agendamento não renumera essa estrutura nem altera o calendário do Desafio das Sete Lâminas.

O runtime recebe somente a permissão adicional de inserir `occurrence_key`; não recebe permissão de reescrever essa identidade. A migração cobre a role existente e `infra/postgres/grant-auth.sql` cobre uma role criada depois da migração.

## Recompensas preservadas

Os três encontros usam `weekly-boss-loot.ts`, com os mesmos itens, quantidades, critérios e sorteios do Akainu. Cada participante elegível tem duas rolagens independentes: 0,5% para um Fragmento de Akuma no Mi rank B e 0,5% para um Fragmento de Haki, dividido igualmente entre Armamento e Observação. Os participantes elegíveis que estão entre os dez maiores danos recebem o bônus vigente de 1 ponto percentual em cada categoria. A entrega usa o Correio.

Cada evento e personagem possuem um recibo imutável, inclusive quando nenhuma rolagem resulta em item. Repetir o worker não sorteia de novo. Os direitos semanais legados continuam limitados ao ciclo semanal; participar dos três chefes não triplica esse direito separado. A elegibilidade de combate continua na função compartilhada de `weekly-boss-rules.cjs`.

## Arquivos e verificação

- `weekly-boss-schedule.ts`: calendário puro e projeção pública.
- `weekly-boss-scheduler.ts`: validação, transação, criação e auditoria.
- `weekly-boss-worker.ts`: integração na simulação existente.
- `weekly-boss.ts`: calendário no snapshot e compatibilidade do comando legado.
- `tests/foundation/weekly-boss-schedule.test.mts`: fronteiras de horário, data local, virada de ano, ano bissexto e fuso IANA.
- `tests/integration/server-weekly-boss-schedule.test.mts`: abertura sem operador, concorrência, reinício, cancelamento, configurações, role de runtime, três recibos de loot e direito semanal único.

As integrações usam PostgreSQL descartável indicado por `TEST_DATABASE_URL`. `weekly-boss-schedule-support.mts` substitui somente a fronteira do relógio do banco nas fixtures; transações, locks, constraints, worker e recompensas são reais. Os testes de combate anteriores e os harnesses de navegador agora criam a ocorrência pelo worker agendado.

Publicar o cliente não atualiza o backend: a instalação que executa o servidor deve aplicar as migrações, atualizar os grants pelo fluxo existente e reiniciar o worker na versão correspondente. O estado de produção e a configuração real não são inferidos dos testes locais.
