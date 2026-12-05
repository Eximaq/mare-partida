# Avisos públicos de eventos

## Comportamento

Boss semanal, God Valley, Desafio das Sete Lâminas e Guerra dos Reinos compartilham uma faixa de avisos passivos. Receber um aviso não abre diálogo, não muda o foco, não inscreve o personagem, não desloca o jogador e não reproduz som. O botão do aviso abre somente os detalhes do modo; os comandos normais continuam validando a entrada.

Cada ocorrência mantém seu identificador, horário original de abertura e expiração em **10 segundos**. O aviso aparece somente nessa janela da abertura. Quem chega quatro segundos depois vê os seis segundos restantes; quem entra ou reconecta depois do décimo segundo recebe apenas o indicador comum da aba, quando o modo ainda estiver disponível. Atualizar a tela ou reiniciar o servidor não cria uma nova janela. Se o evento terminar ou for cancelado nesses dez segundos, o aviso mostra o estado atualizado até o prazo original; a duração do combate não é alterada.

No desktop aparecem até duas linhas; no celular, uma. O botão “Mais” permite consultar os demais eventos simultâneos. O indicador comum da aba continua refletindo a disponibilidade real do modo. Pendências de recompensas, Impel Down, masmorras e outros sistemas mantêm seus indicadores próprios.

## Fonte dos horários e estados

| Modo | Início do aviso | Identidade |
| --- | --- | --- |
| Boss semanal | `weekly_boss_events.opened_at` da ocorrência oficial | `weekly-boss:<uuid>` |
| Sete Lâminas | Abertura diária do calendário existente, às 20h | `sword-event:<data de Brasília>` |
| God Valley | Abertura das inscrições do calendário existente, às 17h30 | `god-valley:<data de Brasília>` |
| Guerra dos Reinos | Preparação do calendário existente, sábado às 13h45 | `kingdom-war:<data da edição>` |

O calendário usa `America/Sao_Paulo`, independentemente do fuso do navegador ou do host. A virada de dia não reapresenta avisos antigos. A mudança de inscrição/preparação para combate também não gera outro aviso: cada edição tem uma única janela de abertura. God Valley considera todas as salas da edição: uma sala cancelada não oculta outra em combate. O indicador comum de God Valley e Guerra dos Reinos só confirma combate disponível depois de verificar o estado persistido; a disponibilidade de inscrição/preparação continua obedecendo ao calendário existente.

Ensaios administrativos em `mode='test'` nunca são publicados na faixa geral. O leitor consulta dados públicos, não cria instâncias, não altera presença e não distribui recompensas.

## Transporte e custo

`eventAnnouncements` faz parte de `online-state` e dos frames compactos já utilizados pelo jogo. A publicação não depende de alterar a versão do personagem nem de o jogador participar da arena. Não há conexão ou polling adicional no navegador.

O backend compartilha a projeção pública por pool de banco/processo por até 500 ms, incluindo leituras concorrentes. Pools diferentes têm caches separados. Falhas não ficam retidas no cache. No reaproveitamento, o relógio da resposta avança e os avisos expirados são filtrados, sem modificar o snapshot compartilhado nem consultar novamente o banco. Assim, um cache criado pouco antes do décimo segundo não reapresenta o aviso a quem chega depois. A identidade e a expiração absoluta de cada aviso permanecem inalteradas; os indicadores de disponibilidade têm duração independente.

O frontend ancora `serverNow` em `performance.now()`. Reapresentar o mesmo snapshot não reinicia o relógio. A expiração também é conferida ao retornar à aba, e textos do servidor são inseridos como texto, sem interpretar HTML.

## HUD e publicação

`event-notifications.js/css` implementam a faixa; `hud-event-theme.css` reaproveita a paleta e o ornamento náutico do jogo. Cinzel 600 identifica os títulos e Barlow Semi Condensed 400/600 mantém a leitura dos controles. As fontes WOFF2 e suas licenças ficam no próprio pacote, sem requisição a provedores externos.

`tools/build_pages.py` inclui os três arquivos de apresentação. O workflow Pages executa `tests/event-announcements-browser.cjs` e guarda capturas de desktop e celular. A publicação estática não aplica migrações nem atualiza o serviço autoritativo: o rollout do backend deve incluir as migrações 0105/0106 e o worker, conforme [calendário semanal](WEEKLY-BOSS-SCHEDULE.md).

## Verificação

- `tests/integration/server-event-announcements.test.mts`: projeção para não participantes em estado completo/frame, duração, reconexão, encerramento, eventos privados, virada de dia, salas concorrentes e cache por banco.
- `tests/foundation/direct-game.test.mts`: atualização dos avisos por frame sem comando de personagem nem recarga completa.
- `tests/notification-system.test.cjs`: contadores dos modos e preservação de recompensas pendentes.
- `tests/event-announcements.test.cjs` e `tests/weekly-calendar-ui.test.cjs`: normalização, relógio, calendário e apresentação de recompensas.
- `tests/event-announcements-browser.cjs`: interação passiva, foco, navegação, fontes reais, recursos, expiração e layout desktop/celular.
