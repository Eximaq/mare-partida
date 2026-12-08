# Tarefas diárias das profissões

## Acesso e experiência

Em **Personagem → Minha Profissão**, o jogador consulta a profissão permanente
do personagem, seu nível e o progresso profissional. Quem ainda não escolheu usa
a mesma seleção de cinco profissões e a mesma confirmação da tripulação. A tarefa
pessoal continua disponível sem fazer parte de uma tripulação.

**Tarefa Diária** abre apenas o minigame da profissão escolhida. Os avisos de
pendência seguem o sistema existente do botão Personagem e do seu submenu. A
pendência deriva do estado confirmado pelo servidor; consultar ou fechar a janela
não conclui a tarefa.

| ID | Profissão | Minigame | Objetivo |
| --- | --- | --- | --- |
| `doctor` | Médico | Enfermaria da Tripulação | Organizar os materiais e selar três kits de cuidados |
| `command` | Oficial de Comando | Manobra de Shanks | Coordenar avanço, proteção e recuo em três manobras |
| `cook` | Cozinheiro | Serviço do Baratie | Selecionar ingredientes, ajustar o fogo e servir três pedidos |
| `carpenter` | Carpinteiro | Reparos do Navio | Girar e encaixar três peças de madeira no casco |
| `navigator` | Navegador | Rota da Nami | Visitar dois marcos e chegar ao destino evitando tempestades |

As jogadas incorretas permitem correção. A navegação permite desfazer passos e
recuperar energia; o desafio sempre é gerado com uma rota solucionável. A
pontuação final resume os erros, mas não altera a recompensa.

## Recompensa e calendário

- A recompensa nominal é **50 XP de profissão**, uma vez por personagem/dia.
- O dia muda às **00h de Brasília (UTC−3)**, pelo relógio PostgreSQL e pelo
  calendário já utilizado pelo login diário.
- O XP é adicional aos contratos semanais e não consome nem aumenta o limite
  semanal de 1.000 XP. Não concede XP de combate ou XP de tripulação.
- O teto profissional existente continua em 10.800 XP. Perto dele, o crédito é
  limitado ao valor restante; no teto, a tarefa conclui com 0 XP recebido. O
  recibo informa `awardedXp`, evitando uma pendência impossível de resolver.
- Iniciar, reiniciar, consultar, falhar ou fechar não concede XP. O desafio do
  mesmo dia conserva a tentativa e a semente; uma nova data gera outro desafio.

## Fluxo autoritativo

`profession-daily-rules.js` é um módulo determinístico compartilhado por navegador
e servidor. O navegador usa suas transições para jogar; o servidor gera o desafio
novamente e reproduz a lista de ações antes de aceitar uma conclusão. O módulo
não acessa armazenamento, relógio ou saldo.

`profession.daily.start` recebe `{}` e retorna uma tentativa com UUID, semente
uint32 e versão. Repetir o comando no mesmo dia preserva a tentativa. A profissão
vem do personagem autenticado, nunca do payload.

`profession.daily.finish` recebe `{ attemptId, actions }`. O contrato aceita
somente ações estritas, com até 256 entradas. Provas inválidas, incompletas, de
outra profissão, de outro personagem ou de um dia anterior são rejeitadas.

A migração `0118_profession_daily_minigames.sql` cria as tentativas e os recibos
com unicidade por personagem/dia. O crédito profissional, a versão do personagem
e o recibo pertencem à mesma transação. Repetições e envios concorrentes não
duplicam a recompensa. A role runtime pode ler e inserir, sem reescrever esses
registros.

`readProfession().daily` e `receipt.professionDaily` fornecem:

```ts
{
  available, dayKey, serverNow, nextResetAt,
  rewardXp: 50, completed, awardedXp,
  attempt: { id, seed, startedAt, version: 1 } | null
}
```

O contador visual usa `serverNow` e o tempo monotônico do navegador. A data do
computador do jogador não determina o prêmio. A interface aguarda a confirmação
antes de anunciar o crédito e permite repetir explicitamente um envio que
falhou. O recibo do servidor resolve uma resposta perdida sem novo prêmio.

## Arte e interação

Os cinco cenários WebP em `assets/ui/profession-daily/scenes/` foram gerados para
esta implementação em 08/12/2026, com a direção aprovada pelo proprietário:
pixel art colorida inspirada em One Piece, mar turquesa, madeira dourada e áreas
centrais livres. São fundos de 1672 × 941, codificados em WebP, sem HUD ou botões
embutidos. Os retratos de Chopper, Shanks, Sanji, Franky e Nami reutilizam os
arquivos aprovados de `assets/ui/crew/portraits/`.

Peças, controles, indicadores e animações são elementos reais da interface.
As cenas ficam claras; o vidro escuro e o bronze são usados nas molduras e
controles. Teclado e toque têm alternativas às interações com o mouse, e o
movimento reduzido preserva a leitura e o retorno das jogadas.

## Arquivos e verificação

- `profession-panel.js` / `.css`: seleção, resumo, tarefa, comandos e relógio.
- `profession-daily-ui.js` / `.css`: cinco cenas jogáveis e seus controles.
- `profession-daily-rules.js`: desafios, estado, ações e replay.
- `apps/game-server/src/characters/profession-daily.ts`: persistência e crédito.
- `packages/shared/src/schemas/profession-daily.ts`: contrato dos comandos/DTO.
- `tests/profession-daily-rules.test.cjs`: cinco jogos, erros, provas e sementes.
- `tests/profession-daily-ui-browser.cjs`: jogos reais por mouse/teclado, envio,
  erro de conexão, desmontagem e dimensões móveis.
- `tests/profession-panel-browser.cjs` e `tests/profession-character-browser.cjs`:
  painel, escolha, avisos, navegação e integração com a HUD.
- `tests/integration/server-profession-daily.test.mts`: PostgreSQL real,
  propriedade, concorrência, calendário, permissões e XP.

## Publicação

O build estático inclui os novos módulos e cenários. No pacote compacto do Pages,
os cinco fundos usam a distribuição de assets já existente, vinculada ao SHA
exato da publicação; isso preserva a qualidade e o orçamento do pacote. O build
online completo mantém os arquivos locais. A imagem Docker inclui o
núcleo de replay; `.dockerignore` permite seu envio ao contexto de build.
A publicação no Pages não atualiza o servidor online. Para ativar o prêmio
online, é necessário aplicar a migração 0118 e executar a nova versão do servidor
no fluxo existente de atualização. Sem a migração, `daily.available` fica falso
e a profissão anterior continua funcionando.
