# Expedição da Tripulação — Rei dos Mares

## Acesso e combate

**Tripulação → Expedição → Desafiar** abre a Enseada do Rei dos Mares, uma arena
aquática compacta de 768 × 576 unidades. Somente o desafiante entra no convés.
O Rei usa a arte aprovada no PR #502: corpo ancorado, repouso e investida do
pescoço. O corpo permanece no mar, com um ponto de contato ao alcance das classes
corpo a corpo. A ressaca alcança toda a área jogável.

Cada personagem com tripulação e profissão tem **uma tentativa por dia de
Brasília**, renovada às 00h. A duração máxima é de **90 segundos**. O Rei recebe
e contabiliza dano, mas não morre nem concede drops de caçada. A derrota do
personagem também encerra o desafio. Abandonar usa a tentativa e não concede
recompensa. Uma desconexão permite retomar a mesma tentativa; o relógio do
servidor continua correndo.
O botão **Fechar e retomar** libera a tela sem enviar abandono, inclusive após
perda de controle entre abas. O relógio continua no servidor; reabrir recupera
o tempo restante e o mesmo identificador de tentativa.

Classes, frutas, Haki e poções usam o combate existente. O jogador pode alternar
o ataque automático, usar habilidades e se mover por teclado ou toque. A HUD
mostra tempo, dano, vida, energia e moedas previstas; a conclusão apresenta
somente as recompensas confirmadas pelo servidor. As artes são preparadas antes
de pedir a entrada, para que uma falha de carregamento não gaste a cota diária.

## Moedas e contribuição profissional

Para dano positivo, a recompensa pessoal é:

```text
min(8, max(2, floor(2.5 × log10(1 + dano / 150))))
```

Sem dano válido ou após abandono, a recompensa é zero. O arredondamento produz
faixas de pontuação, com crescimento logarítmico e teto de 8 moedas.

| Dano | Moedas de Contribuição |
|---:|---:|
| 1.000 | 2 |
| 10.000 | 4 |
| 100.000 | 7 |
| 1.000.000 | 8 |

O primeiro resultado válido de cada profissão por tripulação/dia fornece
**10 materiais e 40 XP de tripulação**. Outros integrantes da mesma profissão
adicionam 1 material cada, até **12 materiais por profissão/dia**. Os cinco
ofícios podem somar 200 XP de tripulação por dia. O material é coletivo; as
moedas pertencem ao desafiante.

| Profissão | Material | Instalação |
|---|---|---|
| Médico | Suprimentos médicos | Enfermaria |
| Oficial de Comando | Planos de combate | Posto de comando |
| Cozinheiro | Provisões | Cozinha |
| Carpinteiro | Madeira naval | Oficina |
| Navegador | Cartas náuticas | Navegação |

As obras passam a exigir materiais além do Berry e do nível da tripulação.
Cada instalação usa o material de sua profissão; casco e armazém exigem os cinco
materiais. Os quatro aprimoramentos custam 20, 50, 80 e 100 unidades de cada
material exigido. Completar a instalação própria, o casco e o armazém consome
750 unidades de cada ofício: **75 contribuições diárias de base**, ou menos com
participantes adicionais. Essa é uma referência de produção de materiais;
Berry e nível continuam sendo requisitos independentes. Instalações já
construídas permanecem no nível atual e não recebem cobrança retroativa.

A doação pessoal máxima é de **2.000 Berry por dia**. A loja também oferece
**Estrela de Laugh Tale** e **Âncora de Kairoseki** por **50 Moedas de
Contribuição cada**, vinculadas ao personagem e com limite de **uma unidade de
cada por semana de Brasília**. O fragmento de Akuma Rank C mantém preço e
requisitos existentes.

## Servidor, persistência e retomada

O cliente envia apenas intenções em `crew.expedition`:

- `begin` solicita uma nova entrada.
- `advance` acompanha a tentativa e pode incluir um comando de combate.
- `leave` abandona a tentativa identificada.

O protocolo não aceita dano, horário, moedas, materiais ou preços enviados pelo
navegador. O servidor fixa equipamento, atributos, profissão e tripulação na
entrada. O identificador da tentativa é privado ao dono; o recibo do comando
mantém a proteção existente contra repetição.

`crew-expedition-combat.cjs` executa o combate compartilhado com um inimigo
imortal. `characters/crew-expedition.ts` controla relógio, entrada, cota,
consumo de poções, projeção pública e liquidação. O worker mantém o mundo
original congelado enquanto a tentativa está ativa, sem caçada, regeneração
ou poções paralelas. O retorno preserva os recursos do mundo e restaura a opção
de caçada anterior sem compensar o período com um avanço acumulado.
Uma party não pode levar um desafiante ativo para outra instância. Preparação
ou combate de Crônicas, participação na Guerra dos Reinos ou inscrição em God
Valley devem ser encerrados antes de começar a expedição. Crônicas também
revalida cada integrante antes de consumir o Poneglyph e transferir a party.
Acompanhar ou abandonar uma tentativa existente continua permitido para
recuperar estados antigos.

Moedas, estoque, XP, versão do personagem e recibos são confirmados na mesma
transação. O bloqueio da tripulação serializa a produção diária das profissões;
uma falha reverte todos os créditos. A recompensa coletiva fica vinculada à
tripulação e à profissão registradas na entrada. Consultar novamente ou
reconectar não cria outra tentativa nem outro prêmio.

## Outros ajustes desta entrega

- Os três almirantes semanais e os sete chefes das Sete Lâminas passam a nascer
  com **1.000.000 HP**. As demais regras dos eventos são preservadas. Encontros
  que já estavam em andamento mantêm seu progresso e seus ataques ao atualizar
  o servidor; não são curados nem reiniciados durante a migração de combate.
- Nas **Masmorras de Chefes**, uma seta indica o baú de uma vitória confirmada,
  inclusive fora da câmera. Ela desaparece após o resgate ou ao sair do mapa.
  A expedição do Rei dos Mares confirma sua recompensa automaticamente ao
  encerrar, sem criar um resgate de baú adicional.

## Atualização do servidor do jogo

Frontend, servidor e banco precisam receber a mesma entrega. Publicar os
arquivos estáticos, isoladamente, não ativa a expedição online.

1. Atualize a fonte pelo fluxo normal de implantação e pare API/workers antes
   de trocar a versão em execução.
2. Instale as dependências e compile: `npm ci --ignore-scripts` e
   `npm run build`, com a versão de Node indicada em `.node-version`.
3. Execute o migrador normal do ambiente (`npm run db:migrate`, com a
   configuração já existente do servidor). Ele deve aplicar
   **`0132_crew_expedition.sql`**. A migração é aditiva e pode ser reaplicada
   pelo mecanismo idempotente existente sem apagar progresso.
4. Para instalações Docker, utilize o Dockerfile atualizado: ele inclui o
   combate, o mapa e a geometria do Rei no pacote do servidor. O provisionamento
   de papéis deve usar o `infra/postgres/grant-auth.sql` desta versão; a migração
   também atualiza os grants de um papel de runtime já existente.
5. Reinicie API e workers com a versão compilada correspondente e publique o
   frontend do mesmo commit.
6. Confira a aba Expedição, uma entrada individual, encerramento/retomada,
   crédito único de materiais/moedas e o saldo da tripulação. O retorno ao mapa
   deve preservar a caçada anterior. Confira também a seta do baú numa masmorra
   concluída e os HP dos próximos eventos.

Não há importação de saves, concessão retroativa de recursos nem alteração de
credenciais, hospedagem ou DNS nesta entrega.

### Disponibilidade das artes no pacote compacto

O fluxo atual de Pages mantém parte do catálogo fora do pacote estático e
resolve os arquivos em `raw.githubusercontent.com`, no commit da publicação.
Esses downloads são anônimos. Antes de publicar, o teste de Pages deve confirmar
que essa origem entrega as artes; um repositório privado não oferece seus
arquivos por esse acesso público. Um build concluído não comprova que os
downloads externos estejam disponíveis.

Na verificação desta entrega, os mesmos arquivos de Luffy e da base modular
retornaram HTTP 404 tanto no commit da PR quanto na `main`, embora estivessem
presentes no Git com conteúdo idêntico. A distribuição precisa de uma origem
acessível ao navegador pelo fluxo de hospedagem do projeto, mantendo o código
privado. Não há alteração dessa infraestrutura neste PR. O teste de download
permanece obrigatório; não basta recolocar apenas os arquivos usados pela
verificação no pacote para contornar a falha.

## Verificação focada

```sh
npm run build
npm run typecheck
python3 tests/crew_expedition_build_test.py
node --test tests/crew-expedition-*.test.cjs tests/sea-king-draft.test.cjs tests/event-boss-health.test.cjs tests/dungeon-chest-guide.test.cjs tests/weekly-boss-battle.test.cjs tests/weekly-boss-admirals.test.cjs tests/daily-sword-boss-combat.test.cjs
node --import tsx --test tests/foundation/crew-expedition-*.test.mts
node --import tsx --test --test-concurrency=1 tests/integration/server-crew-expedition-economy.test.mts tests/integration/server-crews.test.mts tests/integration/server-crew-professions.test.mts tests/integration/server-crew-shop-appearance.test.mts tests/integration/server-crew-elo.test.mts
node tests/crew-expedition-browser.cjs
node tests/crew-expedition-arena-browser.cjs
node tests/crew-expedition-player-browser.cjs
node tests/dungeon-chest-guide-browser.cjs
python tools/build_pages.py
```

As integrações usam PostgreSQL descartável via `TEST_DATABASE_URL`. Os testes
de navegador precisam de Playwright/Chromium. O workflow `crew-expedition.yml`
reproduz essas verificações em CI; o build completo de distribuição continua
no workflow normal de Pages.
