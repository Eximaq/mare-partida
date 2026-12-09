# Liga do Coliseu

PvP ranqueado individual com pareamento por elo e poder, adversários reais online
ou offline e combate automático assistível no Coliseu de Dressrosa. A entrada
fica em **Modos → Liga do Coliseu**, no jogo autenticado. A demonstração local
não cria adversários, placares ou recompensas fictícias.

## Fluxo

1. O jogador retorna ao porto e abre a aba Arena.
2. A HUD mostra seu retrato real, elo, divisão, progresso e desafios restantes
   no formato **10 / 10**, além de um hall de até cinco adversários. Cada linha
   mostra retrato, nome, classe, nível, poder, elo e o botão **Lutar**.
3. O jogador escolhe um dos adversários oferecidos pelo servidor. O comando
   envia o identificador do hall e o personagem escolhido. O servidor confirma
   que essa oferta ainda é válida, lê equipamentos, talentos, fruta e Haki
   atuais e congela as duas configurações para aquela luta. A janela da Liga
   se fecha imediatamente e **Preparando combate** fica centralizado sobre o
   jogo, com os controles de fundo bloqueados durante a confirmação.
4. O servidor executa o combate de ambos automaticamente, usando o mesmo motor
   de combate PvP das outras atividades e a navegação do mapa de Dressrosa.
5. Desafio, resultado, pontos e reprodução são persistidos na mesma transação.
   A visualização ocupa a tela fora da janela de abas e começa com a câmera
   próxima dos dois combatentes, sem panorama ou controle de ampliar o mapa.
   Ela acompanha a sequência real de posições, ataques, habilidades e vida.
   A barra superior reúne retratos, nomes, vida e cronômetro; os controles curtos
   ficam no rodapé. Ao terminar a reprodução, vitória verde ou derrota vermelha
   aparece sobre o cenário escurecido, com a animação compartilhada dos modos PvP.
6. A luta permanece disponível na aba Histórico. Pausa, velocidade e
   repetição alteram somente a visualização.

O defensor não precisa abrir o jogo nem sair da atividade em que está. A luta
usa sua configuração persistida. **Somente quem inicia o desafio altera seus
pontos, vitórias e cota diária.** Defender offline não provoca perdas repetidas
de elo, consumo de poções ou alteração do personagem do oponente.

Uma resposta de rede perdida é recuperada pelo protocolo de comandos existente,
com o mesmo `requestId`. Fechar a HUD ou desconectar não cancela um desafio já
confirmado. Falha antes da confirmação e ausência de oponente compatível não
consomem desafio nem alteram os pontos.

## Regras iniciais

Os parâmetros ficam em `coliseu-rules.js`; o calendário fica em
`mare_game.coliseu_settings`. São regras próprias do PvP: a progressão coletiva
da tripulação continua independente.

| Regra | Implementação |
|---|---|
| Cota | 10 desafios iniciados por personagem e por dia |
| Renovação | Às 00h em UTC−3; não acumula desafios do dia anterior |
| Vitória | +10 pontos |
| Vitória sobre elo muito inferior | +5 quando o oponente tem pelo menos 400 pontos a menos |
| Derrota | −10, limitada ao saldo existente; o total não fica negativo |
| Empate | 0 pontos; o desafio é consumido |
| Duração máxima | 90 segundos de combate; os dois vivos ao término resultam em empate |
| Controle | Automático obrigatório para os dois personagens |
| Poções | Bloqueadas no motor do Coliseu, nos comandos e na HUD |
| Vida e energia iniciais | Restauradas para o duelo, sem alterar a vida do defensor no mundo |
| Escala ofensiva PvP | 25% do dano calculado, aplicada uma vez no motor compartilhado; inclui ataques, habilidades e dano periódico |
| Temporada inicial | 56 dias, com início em 06/12/2026 às 00h UTC−3 |
| Reinício de temporada | Nova classificação a partir de Bronze V; resultados antigos preservados |

A duração de oito semanas é a configuração inicial. Com dez desafios por dia,
ela permite uma disputa pelos sete elos sem exigir uma temporada perfeita para
chegar ao último. A primeira temporada encerra em **31/01/2027 às 00h UTC−3**.
Depois que uma temporada é criada, alterar retroativamente sua âncora ou duração
é rejeitado para proteger os pontos e as recompensas já registrados.

A redução de dano também vale para os outros consumidores do motor PvP, como
Guerra dos Reinos e God Valley. Reflexos proporcionais preservam a porcentagem
do dano já recebido; contra-ataques independentes passam pela redução normal.
O dano PvE conserva suas regras. O limite de 90 segundos continua valendo, e
frutas com alto dano concentrado ainda podem produzir duelos curtos.

### Pareamento e população pequena

O pareamento considera configurações persistidas de personagens reais, sem
depender da presença online e sem preencher a lista com bots. Personagens da
mesma conta ficam fora do pareamento.

O grupo preferencial tem diferença de até 400 pontos e relação de poder de até
1,35 entre o mais forte e o mais fraco. Para completar até cinco vagas, o hall
aceita diferença máxima de 800 pontos e relação de poder de 1,75. O grupo
preferencial vem primeiro; dentro dele, a proximidade de pontos é o sinal
principal e o poder ajusta a ordem. O servidor determina a lista; o jogador
escolhe com quem lutar.

Os três adversários mais recentes têm menor prioridade dentro de cada faixa,
sem retirar vagas de uma população pequena. Uma população de apenas dois
jogadores ainda pode jogar. Se houver menos de cinco compatíveis, só os
personagens reais disponíveis aparecem. Se nenhum respeitar os limites, a HUD
informa a ausência de adversários e mantém a cota.
Esses limites são deliberados: ampliar a população usando jogadores offline
não significa aceitar qualquer diferença de força.

A lista fica persistida por personagem, temporada, dia e número de desafios
usados. Atualizar a página, reabrir a janela ou alternar o filtro do Ranking
preserva as ofertas enquanto ao menos um adversário continua elegível. O hall
renova após um desafio confirmado, na virada do dia ou da temporada. Se todos
os adversários deixarem de ser elegíveis, a leitura autoritativa gera outra
lista; não há botão de sorteio ou renovação livre. Uma lista vazia fica em cache
por 30 segundos, medidos pelo relógio do servidor, e pode detectar novos
personagens compatíveis na atualização seguinte ao prazo. Mudanças de dia,
temporada ou tentativa renovam o hall independentemente desse cache.

Os dados visíveis são atualizados, e a compatibilidade é conferida novamente
ao clicar em **Lutar**. Um oponente que sair da faixa aparece indisponível.
Hall antigo, alvo fora da lista, personagem da mesma conta e mudança de poder
ou elo que ultrapasse os limites são rejeitados antes de consumir a tentativa.

### Sete elos

Os nomes, emblemas e cores seguem os elos da tripulação. Cada divisão do Coliseu
tem 100 pontos. Bronze começa em V; os seguintes começam em IV.

| Elo | Divisões | Entrada |
|---|---|---:|
| Bronze | V → IV → III → II → I | 0 |
| Prata | IV → III → II → I | 500 |
| Ouro | IV → III → II → I | 900 |
| Platina | IV → III → II → I | 1.300 |
| Diamante | IV → III → II → I | 1.700 |
| Mestre dos Mares | IV → III → II → I | 2.100 |
| Lenda dos Mares | IV → III → II → I | 2.500 |

Bronze I sobe diretamente para Prata IV. As derrotas também podem causar queda
de divisão ou de elo. Lenda dos Mares I começa em 2.800 pontos; os pontos
continuam subindo para desempatar o ranking, sem criar um oitavo elo.

## As quatro abas

Todas as abas compartilham o destaque da temporada e um contador no formato
`11D11:02:03`, derivado de `endsAt` e do horário do servidor. O relógio atualiza
a cada segundo sem reconstruir tabelas ou perder o foco. Ao encerrar, fica em
`00D00:00:00`; a API continua sendo a autoridade sobre desafios e recompensas.

**Arena:** retrato do personagem atual, elo central, barra de progresso,
desafios restantes, cinco ofertas de adversários quando houver população
compatível e explicação da pontuação. A reprodução tem sua própria superfície, com pausa,
velocidade, visão da arena, reinício e retorno à Liga.

**Ranking:** Top 30, em páginas de dez jogadores. O único filtro é a facção:
Todas, Pirata, Marinha, Exército Revolucionário e Governo Mundial. Não há
filtro por classe/elo. O retrato real fica à esquerda do nome em cada linha e
na posição fixa do próprio jogador. Cada linha mostra posição, nome,
classe, nível, Hierarquia dos Mares, poder, elo, pontos e vitórias absolutas.
Nome e hierarquia usam a cor da facção; o elo mantém sua própria cor. A linha
do próprio jogador fica destacada abaixo da lista. O desempate usa vitórias,
data de atualização e identificador para produzir uma ordem estável.
O poder na lista é o registrado na última participação daquele personagem no
Coliseu. O pareamento sempre recalcula a configuração atual antes de congelar a
luta, independentemente desse valor mostrado na classificação.

**Histórico:** os 30 desafios mais recentes de quem iniciou a luta, com data,
retrato e nome do adversário, poder, elo, resultado, variação de pontos e botão para assistir
novamente. O conteúdo da reprodução é imutável: trocar equipamento depois não
reescreve a luta anterior.

Enquanto a luta estiver ativa e ainda não tiver sido assistida até o fim, a HUD
mostra **Em andamento** e preserva o elo anterior. Uma reprodução concluída em
2× revela seu resultado e mantém essa apresentação após recarregar a página,
sem liberar outro desafio antes do prazo do servidor. Esse registro contém no
máximo 30 IDs em `sessionStorage`, separado dos saves e sem armazenar resultados.

**Recompensas:** catálogo por elo e resgate ao término da temporada. A recompensa
é a do **elo final**, sem soma de todos os elos anteriores ou uso do maior elo
temporário. É necessário ter disputado ao menos um desafio na temporada. Os
sete elos têm molduras náuticas próprias em `assets/ui/coliseu/frames/`, títulos
centralizados e cartões de altura uniforme. As molduras são decoração da HUD;
não representam as skins de recompensa que continuam pendentes.
Os PNGs gerados ficam preservados em `assets/ui/coliseu/source/`; o runtime usa
WebP sem perda, com igualdade RGBA verificada, economizando 28,9% nos arquivos.

| Elo final | Berry | Título | Skin |
|---|---:|---|---|
| Bronze | 25.000 | — | — |
| Prata | 50.000 | — | — |
| Ouro | 100.000 | — | — |
| Platina | 200.000 | — | — |
| Diamante | 350.000 | Gladiador de Diamante | Pendente |
| Mestre dos Mares | 500.000 | Mestre do Coliseu | Pendente |
| Lenda dos Mares | 750.000 | Lenda do Coliseu | Pendente |

**As skins permanecem pendentes por decisão do proprietário nesta etapa.** Não
há novo cosmético equipável, concessão de item ou dependência das artes geradas
para estudos. O recibo de recompensa guarda `skin_pending` para preservar o
direito da temporada enquanto os visuais não forem implementados. Berry e
título têm resgate único e transacional. Os títulos usam o seletor de títulos
existente do personagem.

## Arquitetura e segurança do estado

| Arquivo | Responsabilidade |
|---|---|
| `coliseu-rules.js` | Pontuação, divisões, calendário, pareamento e catálogo de recompensas |
| `coliseu-combat.cjs` | Simulação automática, navegação Dressrosa e sequência imutável de quadros |
| `apps/game-server/src/characters/coliseu.ts` | Leitura autoritativa, desafios, cota, ranking, histórico e resgate |
| `apps/game-server/src/characters/coliseu-presentation.ts` | Projeção pública de poses Zoan, ataques e efeitos visuais A/S, sem expor jobs de combate executáveis |
| `apps/game-server/migrations/0114_coliseu_ranked.sql` | Tabelas, índices, recibos e permissões restritas de runtime |
| `apps/game-server/migrations/0124_coliseu_opponent_halls.sql` | Hall persistente por tentativa, identificadores de ofertas e permissões de runtime |
| `packages/shared/src/schemas/coliseu.ts` | Intenções e recibos aceitos pelo protocolo |
| `coliseu-ui.js` / `coliseu.css` | Abas, pareamento, retrato, tabelas e estados de conexão |
| `coliseu-arena.js` | Reprodução Canvas, aparências reais, câmera e controles de visualização |
| `assets/ui/coliseu/manifest.json` | Proveniência e integridade das sete molduras geradas para a Liga |
| `dressrosa-colosseum*.js` | Mapa modular, geometria, navegação, materiais e arquitetura |

As APIs `GET /v1/characters/:id/coliseu?faction=...` e
`GET /v1/characters/:id/coliseu/matches/:matchId` exigem sessão e propriedade
do personagem. O replay é acessível ao desafiante proprietário. Os comandos
usam `action: "coliseu.execute"`, com
`payload: {op: "challenge", hallId: "UUID", opponentId: "UUID"}` ou
`payload: {op: "claim", seasonId: "coliseu-N"}`. A seleção só é aceita quando
o ID pertence ao hall emitido para aquele personagem e à tentativa atual.
Não aceitam resultado, dano, pontos, relógio ou opção de poções do cliente.

O bloqueio de atividade dura o tempo do duelo confirmado. O worker de combate
do mundo interrompe sua evolução nesse intervalo e ajusta seu relógio, evitando
consumo de poções ou recuperação de tempo acumulado em uma caçada paralela.
O defensor não recebe esse bloqueio. A aquisição de controle, a versão do estado,
os recibos idempotentes e os bloqueios de conta/personagem seguem o protocolo
autoritativo existente.

O mapa e as molduras são carregados sob demanda e ficam fora do download
inicial. A entrada na arena troca a superfície visual; não reescreve a posição
persistida do personagem nem cria um destino de exploração mundial.
Sua plataforma, pontes, água e arquibancadas usam a geometria compartilhada
descrita em [DRESSROSA-COLOSSEUM.md](DRESSROSA-COLOSSEUM.md). O pacote publicado
versiona os módulos e fornece as artes, mantendo essas artes fora do download
inicial do jogo. O módulo compartilhado usa extensão `.js` para que servidores
estáticos e o gateway o sirvam com MIME JavaScript e cache versionado.

Antes de começar a reprodução, a arena prepara as poses e transformações
presentes nos quadros. Escala, direção e tempo de impacto seguem as artes
aprovadas. Efeitos de frutas são desenhados nas camadas anterior e posterior
dos personagens; a apresentação não executa ataques nem recalcula resultados.

## Verificação e implantação

Os resultados observados, limites da evidência e falhas preexistentes comparadas
com a `main` estão em [COLISEU-VALIDACAO.md](COLISEU-VALIDACAO.md).

O workflow `.github/workflows/coliseu-ranked.yml` verifica regras, simulação,
quota, protocolo HTTP, repetição, recompensas e HUDs desktop/celular. Comandos
locais principais:

```bash
npm run build
npm run typecheck
node --test tests/coliseu-rules.test.cjs tests/coliseu-hall.test.cjs tests/coliseu-hall-ui.test.cjs tests/coliseu-combat.test.cjs tests/coliseu-arena.test.cjs tests/coliseu-ui.test.cjs tests/coliseu-ui-presentation.test.cjs tests/pvp-damage-scale.test.cjs
node --import tsx --test tests/foundation/coliseu-command.test.mts tests/foundation/coliseu-matching.test.mts tests/foundation/coliseu-replay.test.mts tests/foundation/coliseu-presentation.test.mts tests/foundation/docker-context.test.mts
node --import tsx --test --test-concurrency=1 tests/integration/server-coliseu.test.mts tests/integration/server-coliseu-http.test.mts tests/integration/server-coliseu-hall.test.mts
python3 tools/build_pages.py
node --test tests/coliseu-pages.cjs
node tests/dressrosa-colosseum-browser.cjs
COLISEU_DIST=1 node --import tsx tests/coliseu-arena-browser.cjs
COLISEU_DIST=1 COLISEU_NATIVE=1 node --import tsx tests/coliseu-arena-browser.cjs
COLISEU_DIST=1 COLISEU_FRUIT=1 node --import tsx tests/coliseu-arena-browser.cjs
COLISEU_DIST=1 MARE_COLISEU_REPLAY=/caminho/authoritative-replay.json node tests/coliseu-flow-browser.cjs
node tests/coliseu-ui-browser.cjs
```

Integrações exigem `TEST_DATABASE_URL` para um PostgreSQL isolado; o helper cria
e remove bancos descartáveis. Os testes de navegador exigem Playwright e
Chromium, aceitam `CHROME_PATH` e salvam evidências fora do repositório usando
`MARE_QA_DIR`. O teste de arena usa uma luta produzida pelo simulador autoritativo,
no pacote publicado. A rodada normal cobre desktop e celular; a variante
`COLISEU_NATIVE=1` verifica no desktop caminhada e ataque do personagem com
aparência e equipamentos comuns. Os testes isolados de HUD exercitam respostas
de API de teste identificadas. `COLISEU_FRUIT=1` usa Phoenix e Mera para verificar
transformação, pose especial, aura corporal e efeitos reais nos dois viewports.
O gate `coliseu-flow-browser` reutiliza o JSON produzido por esse teste e conecta
a HUD ao renderer real, verificando seleção, abertura da arena, dimensionamento
do Canvas, controles, Histórico e descarte ao sair.

Para ativar em um servidor existente, aplicar as migrações com o procedimento
normal do projeto, publicar o runtime que inclui os novos módulos e publicar o
frontend correspondente. O novo módulo não fica funcional em produção apenas
com a troca do HTML: ele depende da API e das migrações 0114 e 0124. As capturas locais,
o build e o commit não são evidência de implantação pública.
