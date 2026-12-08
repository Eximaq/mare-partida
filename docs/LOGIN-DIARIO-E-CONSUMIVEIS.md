# Login diário, consumíveis de forja e vínculo de Impel Down

## Regras do login diário

O calendário é semanal, de segunda a domingo, com virada à meia-noite de Brasília (UTC−3). Cada personagem precisa acumular **3 horas de jogo no próprio dia** para resgatar a recompensa daquele dia. O tempo não passa para o dia seguinte; recompensas não resgatadas expiram.

| Dia | Recompensa | Vínculo / conteúdo |
|---|---|---|
| 1 — Segunda | Estrela de Laugh Tale | Vinculada ao personagem |
| 2 — Terça | Âncora de Kairoseki | Vinculada ao personagem |
| 3 — Quarta | Caixa de Berry | 1.000–25.000 Berry, extremos inclusivos |
| 4 — Quinta | Caixa de Berry | 2.000–35.000 Berry, extremos inclusivos |
| 5 — Sexta | Caixa de Equipamento | Comum, Incomum ou Raro |
| 6 — Sábado | Caixa de Equipamento | Comum, Incomum ou Raro |
| 7 — Domingo | Caixa de Equipamento Épico | Épico |

Caixas de equipamento usam o nível atual do personagem **ao abrir**. Os sorteios, o consumo da caixa e a entrega do resultado são autoritativos. Caixas de Berry sorteiam inteiros uniformes dentro do intervalo; as caixas dos dias 5/6 sorteiam entre as três raridades permitidas. As recompensas dos dias 3–7 não recebem vínculo adicional.

O servidor mede presença por renovações válidas do controlador do personagem. Uma caçada automática conectada também conta. Lacunas de mais de 120 segundos, reconexões e mudanças de controlador iniciam uma nova referência, sem creditar o intervalo ausente. Horário ou contagem enviados pelo navegador não concedem tempo.

`dailyLogin.claim` aceita payload vazio. Recompensa, inventário, ledger, versão e recibo são gravados na mesma transação. Repetição da requisição devolve o recibo; a unicidade por personagem/dia impede outro resgate. Mochila cheia e rollback preservam o direito de resgatar.

## HUD e acesso

`daily-login-ui.js` monta o botão **Login Diário** imediatamente abaixo de **Indicar**, no mesmo dock e com as mesmas dimensões. A janela reutiliza vidro escuro, bordas douradas, tipografia e molduras de raridade do jogo. Exibe os sete dias, a meta de três horas, a virada do calendário, estados de resgate e destaque para o prêmio épico.

O relógio de referência vem do servidor. A interface não aumenta o tempo jogado por conta própria. A janela suporta mouse, toque e teclado; protege os atalhos do jogo, mantém foco e acomoda telas estreitas com rolagem interna.

Referências de organização visual consultadas: [Unity — Daily rewards](https://docs.unity.com/en-us/services/solutions/daily-rewards) e [Mobile Game UI — Behance](https://www.behance.net/gallery/141238939/Mobile-Game-UI). A identidade visual é a das HUDs existentes, sem reutilização de imagens dessas referências.

## Forja

Os dois slots opcionais ficam abaixo da prévia dos atributos, no espaço à direita indicado pelo proprietário. Reutilizam o formato dos slots de inventário. O `?` vermelho abre a explicação por hover, foco ou clique/toque.

- **Estrela de Laugh Tale:** garante sucesso na próxima tentativa e consome uma unidade. Custos normais de Berry e fragmentos continuam aplicados.
- **Âncora de Kairoseki:** preserva o aprimoramento se uma tentativa arriscada falhar. Consome uma unidade nessa tentativa, inclusive quando ela tem sucesso.
- Com a Estrela selecionada, a Âncora é preservada. Também é preservada em níveis nos quais a regra normal já não permite regressão.
- Selecionar ou retirar um consumível do slot não o consome. Itens bloqueados, reservados ou vinculados a outro personagem não podem ser usados.

O comando de forja aceita `successItemId` e `protectionItemId`. Validação, custos, consumo, resultado e sequência compartilham a operação atômica já existente.

## Pérolas de Impel Down

Caixas e pérolas concedidas por Impel Down ficam vinculadas ao personagem. O vínculo acompanha abertura, fusão, instalação e remoção. `socketBindings` mantém o dono de cada pérola instalada: o equipamento fica indisponível para negociação enquanto a pérola vinculada estiver nele, sem vínculo permanente no equipamento.

A migração `0116_impel_reward_binding.sql` atualiza itens antigos identificáveis de Impel Down. Cancela somente anúncios/trocas atingidos pela restrição, devolve itens pelo correio existente e estorna propostas na moeda original. Recibos e negociações concluídas permanecem históricos.

## Catálogo e arte

Os índices anteriores permanecem intactos. Foram acrescentados os índices 255–260: `laugh-tale-star`, `kairoseki-anchor`, `berry-box-small`, `berry-box-large`, `daily-equipment-box` e `daily-epic-equipment-box`.

As quatro primeiras imagens foram geradas para este pedido: estrela náutica dourada com gema, âncora de pedra azul acinzentada e duas caixas de moedas com silhuetas distintas. Os PNGs transparentes em `assets/ui/items-hd/` têm 192×192 pixels; a exportação usa nearest-neighbor. As caixas de equipamentos reutilizam a arte aprovada `assets/ui/boss-dungeons/reward-chest.png`.

## Integração e operação

- Regras compartilhadas: `daily-login-system.js`, `reward-items.js`, `forge-system.js` e `prison-system.js`.
- Servidor: `characters/daily-login.ts`, comandos autoritativos, presença em `auth/service.ts` e schema compartilhado.
- Banco: aplicar `0115_daily_login.sql` e `0116_impel_reward_binding.sql`; usar os grants atualizados antes de iniciar o novo runtime.
- O novo frontend mantém resgate indisponível se `online.dailyLogin` ainda não existir no servidor.
- O workflow de Pages publica a demonstração estática. O login diário usa a sessão autenticada do jogo online e exige atualização do servidor/portal correspondente.

## Regressões específicas

Regras: `daily-login-system.test.cjs`, `daily-login-client.test.cjs`, `forge-boosters.test.cjs`, `reward-items.test.cjs` e `reward-consumable-client.test.cjs`.

PostgreSQL: `server-daily-login.test.mts`, `server-forge-boosters.test.mts`, `server-reward-items.test.mts`, além dos consumidores de inventário/prisão e privilégios de autenticação.

Navegador: `daily-login-ui-browser.cjs`, `forge-boosters-browser.cjs`, `forge-daily-flow-browser.cjs` e o teste existente `forge-upgrade-browser.cjs`. O fluxo completo usa o jogo real para aprimoramento garantido, falha protegida e abertura das caixas; somente o transporte autenticado do calendário é substituído no teste visual. Resgate e contagem reais são verificados separadamente com PostgreSQL.
