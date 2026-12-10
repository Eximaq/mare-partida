# Minha Profissão — atividades e minigames

## Acesso e regras de participação

Em **Personagem → Minha Profissão**, o jogador consulta a profissão permanente,
o nível/XP profissional, a tarefa diária e o benefício da especialidade. Os
contratos semanais permanecem na área de tripulação. A escolha continua
entre as cinco profissões existentes, com a mesma confirmação da tripulação. A
tarefa pessoal não exige participar de uma tripulação.

A versão 2 usa **uma tentativa por personagem/dia para a profissão escolhida**.
`Iniciar atividade` registra o identificador e a semente no servidor. Consultar a
HUD não inicia a tarefa. Depois do início, fechar a janela, atualizar a página ou
reconectar retoma a mesma tentativa e as decisões já confirmadas. Não existe
botão para reiniciar ou refazer uma atividade encerrada.

Selecionar um material, distribuir ordens ou girar uma peça prepara a próxima
decisão. Os controles **Selar**, **Executar**, **Preparar**, **Fixar** e **Navegar**
aplicam consequências definitivas. A próxima etapa não corrige a anterior.
**Encerrar tentativa** exige a confirmação da própria interface e registra o
resultado parcial; simplesmente voltar para Minha Profissão mantém a tentativa
em andamento. Uma falha também consome a tentativa, inclusive quando rende 0 XP.

O prazo é o dia profissional, encerrado às **00h de Brasília (UTC−3)** pelo
relógio PostgreSQL. Não foi acrescentado um cronômetro curto de reflexo: o desafio
vem de decisões, sequência, recursos limitados e precisão. Os cenários são
reproduzíveis pela semente e possuem solução válida.

## Regras v2 por profissão

| ID | Profissão / minigame | Decisão e dificuldade |
| --- | --- | --- |
| `doctor` | Médico — Enfermaria da Tripulação | Três solicitações com sequência de cuidados. O jogador identifica os materiais pelos papéis e usa um estoque compartilhado limitado. Selecionar não revela se a escolha está certa; selar consome o kit, pontua suas partes corretas e encerra o atendimento. |
| `command` | Oficial de Comando — Manobra de Shanks | Três manobras com forças, reforços, cobertura e carga. Inimigos + reforços acima de aliados + cobertura exigem recuo; carga ameaçada com força suficiente exige proteção; as demais situações permitem avanço. Há quatro proteções, com custo de 1, 1 e 2 nas manobras sucessivas, e seis pontos de integridade. Uma ordem ruim pode gastar recursos necessários depois. |
| `cook` | Cozinheiro — Serviço do Baratie | Três receitas com estoque, ordem de ingredientes e fogo. As faixas de preparo ficam mais estreitas nas etapas seguintes. Preparar consome os ingredientes e fixa a qualidade; não permite refazer o fogo. É possível servir pratos imperfeitos ou confirmar preparo parcial com o estoque restante. |
| `carpenter` | Carpinteiro — Reparos do Navio | Três aberturas com peças de quatro, cinco e seis células, entre seis alternativas que incluem formas espelhadas. Girar é livre antes da confirmação. Fixar consome material e fecha aquela abertura, inclusive no erro; a peça utilizada não reaparece. |
| `navigator` | Navegador — Rota da Nami | Carta 7×5, marcos 1 e 2 nessa ordem e destino. O combustível é o custo da menor rota válida mais uma unidade. Deslocamento normal custa 1; entrar contra corrente custa 2. Voltar também gasta. Tempestade consome 2 sem mover o navio. Marcos já alcançados não perdem nem duplicam pontos. |

No Navegador, acabar o combustível encerra a tentativa, exceto quando o navio já
está no destino com ambos os marcos: nesse caso ainda pode confirmar a chegada.
A seta de uma corrente permanece visível também sobre o marco ou o navio.

## Desempenho e XP

O desempenho inicia em **0%** e contabiliza trabalho útil confirmado, sem
recompensar cliques, substituições de seleção ou visitas repetidas ao mesmo marco.
Cada um dos três objetivos pode contribuir até 300 pontos internos, totalizando
900. A pontuação apresentada é `floor(pontos / 9)`, entre 0 e 100.

```text
XP nominal = floor(50 × desempenho / 100)
XP creditado = min(XP nominal, espaço restante até o teto profissional)
```

| Exemplo | Desempenho | XP nominal |
| --- | ---: | ---: |
| Entrar e sair sem trabalho confirmado | 0% | 0 |
| Um atendimento perfeito entre três | 33% | 16 |
| Dois objetivos perfeitos entre três | 66% | 33 |
| Trabalho com 76% de desempenho | 76% | 38 |
| Execução perfeita | 100% | 50 |

A qualidade fica vinculada a cada objetivo: um erro posterior não retira pontos
já conquistados. No Médico e no Comando, cada uma das três partes corretas vale
100 pontos do objetivo. Na Carpintaria, a proporção de células corretamente
encaixadas considera também o material fora do contorno. No Navegador, cada marco
válido vale 300 pontos e a confirmação da chegada completa os últimos 300.

Na Cozinha, cada prato soma até 120 pontos pelos ingredientes, 80 pela sequência
e 100 pelo fogo. Confirmar o preparo registra 90% da qualidade obtida; servir
conclui os 10% restantes. Assim, desconectar ou encerrar depois de preparar já
preserva trabalho útil, sem conceder o total antes de servir.

O máximo continua **50 XP de profissão por dia**, adicional aos contratos
semanais. Não concede XP de combate ou de tripulação e não consome o limite
semanal de 1.000 XP. O teto profissional continua em 10.800 XP; o servidor limita
o crédito ao espaço restante. Mesmo no teto, grava o recibo terminal com 0 XP e
não deixa a atividade pendente.

## Estados e compatibilidade

As novas tentativas usam `version: 2`. O estado das regras é um dos seguintes:

- `playing`: tentativa ainda aberta;
- `complete`: todos os objetivos concluídos com desempenho perfeito;
- `failed`: recursos ou decisões esgotados, ou atividade encerrada com resultado parcial;
- `abandoned`: encerramento voluntário confirmado;
- `expired`: prazo diário encerrado.

`round` conta os objetivos já decididos; `progress` conta os objetivos perfeitos
ou marcos atingidos. A interface usa `round` para a etapa e `score` para o
resultado. Não se deve calcular XP pelo número de etapas nem pela quantidade de
cliques. O limite de 256 ações encerra a v2 com o desempenho obtido, sem reinício.

O código v1 está encapsulado sem alteração dentro de
`profession-daily-rules.js`. Uma tentativa emitida antes da atualização conserva
sua versão, semente e replay. Uma conclusão v1 válida mantém o prêmio original
de 50 XP, sujeito ao teto profissional, mesmo quando sua antiga pontuação é
inferior a 100. Abandono ou expiração de v1 incompleta rende 0 XP; a antiga
pontuação inicial não se transforma em recompensa. Novos inícios sempre usam v2.

## Protocolo e persistência autoritativos

O módulo de regras é compartilhado entre navegador e servidor e não acessa
relógio, armazenamento ou saldo. O servidor sempre escolhe a profissão do
personagem autenticado, gera o desafio pela semente persistida e reproduz as
ações aceitas antes de calcular o resultado.

Os payloads abaixo fazem parte do envelope autenticado de comandos já existente:

| Comando | Payload | Comportamento |
| --- | --- | --- |
| `profession.daily.start` | `{}` | Cria a única tentativa daquele dia, ou devolve a existente. Repetir não troca a semente nem apaga o resultado. |
| `profession.daily.step` | `{ attemptId, sequence, action }` | Acrescenta uma ação estrita ao histórico, com sequência de 0 a 255. O índice deve corresponder ao próximo registro. Reenviar exatamente a mesma ação no mesmo índice é idempotente; reescrever um índice ou pular a sequência é rejeitado. |
| `profession.daily.finish` | `{ attemptId }` | Finaliza o estado já salvo, inclusive para encerrar voluntariamente com desempenho parcial ou zero. Não recebe XP ou pontuação do cliente. |

`finish` conserva `actions?` para clientes v1 existentes, com 1–256 ações e
preservação do prefixo já registrado. Na v2, uma lista enviada só é aceita se for
**idêntica** ao histórico que o servidor já possui: não serve para enviar uma
nova solução completa nem apagar decisões anteriores.
Depois de um recibo terminal, a prova v1 também precisa ser idêntica à já
registrada; uma extensão ou substituição é recusada.

A última ação de uma atividade concluída ou falha já registra o resultado e o XP
na mesma transação; não depende de um segundo clique de resgate. Concorrência,
repetição de envio e falha no recibo do comando não podem duplicar decisões,
crédito ou conclusão. Tentativa de outro personagem, ação inválida e metadados
de recompensa enviados pelo cliente são recusados.

O retorno de `readProfession().daily` e de `receipt.professionDaily` inclui:

```ts
{
  available: boolean,
  dayKey: string,
  serverNow: number,
  nextResetAt: number,
  rewardXp: 50,
  completed: boolean,
  score: number,
  earnedXp: number,
  awardedXp: number,
  capped: boolean,
  outcome: null | 'playing' | 'complete' | 'failed' | 'abandoned' | 'expired',
  attempt: null | {
    id: string,
    seed: number,
    startedAt: number,
    version: 1 | 2,
    actions: ProfessionDailyAction[],
    revision: number // sempre igual a actions.length
  }
}
```

**`completed` significa que há um recibo final e a tentativa foi utilizada**,
mesmo em falha ou com 0 XP; não significa execução perfeita. `outcome` distingue
o resultado. `earnedXp` mostra o valor nominal pelo desempenho e `awardedXp` o
crédito efetivo; `capped` sinaliza a redução pelo teto da profissão.

Durante uma falha de conexão, a UI mantém a decisão pendente e tenta confirmar a
mesma ação. Só o histórico recebido do servidor reconstrói o progresso oficial.
A resposta pode ter se perdido depois de a ação ter sido gravada; por isso uma
nova consulta/reconciliação precede qualquer decisão diferente. A indicação de
XP recebido exige confirmação do servidor.

GET continua somente leitura. Ao virar o dia, a consulta apresenta a atividade
do dia atual. O próximo comando profissional aceito liquida uma tentativa
anterior ainda aberta como expirada e credita sua parte válida uma única vez,
no registro do dia original. Um `finish` explícito de tentativa anterior pode
liquidá-la sem reabri-la. O retorno permanece o dia atual; esta versão não expõe
um campo de resultado anterior nem uma lista histórica na HUD.

## Migrações e atualização do servidor

A migração `0119_profession_daily_minigames.sql` criou tentativas e recibos.
A nova `0132_profession_daily_single_attempt.sql`:

- permite versões 1 e 2 sem converter sementes ou resultados antigos;
- cria `profession_daily_decisions`, com inserções por tentativa/índice;
- acrescenta `outcome` aos recibos, preservando os anteriores como `complete`;
- permite recibos com histórico vazio para encerramento sem progresso;
- permite liquidar trabalho de dias anteriores e vários desses recibos no mesmo comando;
- conserva a unicidade por personagem/dia e por tentativa;
- concede à role runtime leitura e inserção, sem permissão para reescrever ou apagar decisões/recibos.

`infra/postgres/grant-auth.sql` acompanha as novas permissões. A migração pode
ser reaplicada sem reinicializar tentativas, alterar XP já recebido ou duplicar
linhas. O bloqueio da profissão serializa o crédito diário com o semanal e com
o mesmo teto de XP.

Para ativar a mudança online, aplicar as migrações no fluxo existente, atualizar
os grants e executar a nova versão do servidor junto do frontend correspondente.
O build estático já inclui os módulos profissionais; a imagem do servidor precisa
conter `profession-daily-rules.js`, já permitido pelo `.dockerignore`. Publicar o
Pages não aplica migração nem atualiza o backend. Se a 0132 não estiver disponível,
a nova API mantém `daily.available: false` e preserva as demais funções da profissão.

## HUD e contratos semanais

A HUD de Minha Profissão usa resumo compacto de nível/XP, atividade diária e
benefício, explicações no “?” vermelho e cores mais distintas por profissão.
Os contratos continuam na área de tripulação, com sua apresentação compacta e
ajuda contextual próprias. Cenários e ícones existentes
são reutilizados. Não há nova coleção de imagens nem recompensa por aparência.
Os controles funcionam por mouse, teclado e toque; movimento reduzido continua
separado das decisões do jogo. A UI evita rolagem interna onde o espaço permite.

Os contratos semanais continuam acumulativos; a regra de tentativa única não
se aplica a caça, coleta ou doação. Os novos contratos alternam o alvo dentro do
conjunto elegível, usando o personagem e o ciclo semanal, preservando mapas
liberados e proximidade de nível. Com o mesmo conjunto e mais de uma alternativa,
as semanas consecutivas variam o alvo; se só houver um alvo adequado, ele pode
repetir. Contratos já emitidos ficam preservados. Valores de XP e limite semanal
não foram alterados.

## Arquivos e validação

- `profession-panel.js` / `.css`: resumo, estado confirmado, tentativa e relógio.
- `profession-daily-ui.js` / `profession-daily.css`: jogos, decisão pendente, ajuda e resultado.
- `profession-daily-rules.js`: versões 1/2, geração, pontuação, replay e encerramento.
- `crew-ui.js`: apresentação compacta dos contratos e ajuda contextual.
- `apps/account-client/game-session.js`: validação dos payloads no cliente online.
- `apps/game-server/src/characters/profession-daily.ts`: histórico, retomada e crédito.
- `apps/game-server/src/characters/crew-profession-rules.ts`: rotação semanal de alvos.
- `packages/shared/src/schemas/profession-daily.ts`: comandos e snapshot tipados.

Verificações focadas de regras, cliente, schemas e contratos:

```sh
node --check profession-daily-rules.js
node --test tests/profession-daily-rules.test.cjs tests/profession-session-intent.test.cjs
node --import tsx --test --test-concurrency=1 tests/foundation/profession-daily-command.test.mts tests/foundation/profession-weekly-rotation.test.mts tests/foundation/crew-professions.test.mts
```

Integração com PostgreSQL real, usando `TEST_DATABASE_URL` de um banco de testes:

```sh
node --import tsx --test --test-concurrency=1 tests/integration/server-profession-daily.test.mts tests/integration/server-crew-professions.test.mts
```

A integração cobre propriedade, persistência e retomada, concorrência, resultado
parcial e zero, teto profissional, rollback, virada de Brasília, compatibilidade
v1 e permissões. O teste de regras também resolve as cinco profissões em sementes
variadas e verifica que decisões repetidas não geram pontos extras.

Testes de navegador real usam o runtime Playwright/Chromium existente:
`profession-daily-ui-browser.cjs`, `profession-panel-browser.cjs`,
`profession-character-browser.cjs` e `profession-contracts-browser.cjs`.
`CHROME_PATH` permite indicar o executável disponível e `MARE_QA_DIR` direciona as
capturas nos testes que o suportam. A suíte visual não foi adicionada como nova
dependência do projeto. O workflow `profession-daily.yml` executa a parte focada
de regras, cliente, contrato e PostgreSQL.
