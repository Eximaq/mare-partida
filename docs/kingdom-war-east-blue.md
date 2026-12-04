# Guerra dos Reinos · East Blue

Acesse **Modos de Jogo → Guerra dos Reinos → East Blue** no jogo online. Durante a preparação, use **Entrar na preparação** com cada personagem e inscreva a tripulação com o capitão. A lista do capitão permite escolher o elenco e exibe os retratos dos participantes. A aba **Classificação** reúne a lista de tripulações, o domínio confirmado, as alianças e os benefícios. O painel abre a ilha por clique, clique direito ou toque. Em telas menores, a gaveta de detalhes abre ao selecionar uma ilha e pode ser recolhida. Durante um confronto, a arena aparece acima das ordens estratégicas.

## Operação

O calendário usa `America/Sao_Paulo`. Em cada sábado, a preparação abre às 13h45, as ordens abrem às 14h, a fila fecha às 14h30 e a edição publica o resultado às 14h34. O identificador é a data do sábado em Brasília. A migração `0096_kingdom_war.sql` deve ser aplicada antes de ligar o servidor atualizado.

A configuração de horários relativos, territórios, benefícios e durações está em `kingdom-war.js`. A configuração da arena inicial é `impel-down`. Para cadastrar outra arena, registre sua navegação e suas entradas opostas em `kingdom-war-combat.cjs` e a apresentação no cliente. A arena atual usa o layout, a arte e as colisões de Impel Down. A batalha existe numa instância da edição e seus recursos de combate ficam separados dos recursos do mapa normal.

O servidor serializa o estado da edição numa transação por alteração. A fila usa uma sequência da edição. Cada tripulação pode ocupar até três ilhas, incluindo ocupações provisórias. Uma batalha já convocada reserva uma vaga. A próxima ordem aguarda essa vaga enquanto a batalha é resolvida. Se a tripulação atingir três ocupações, novas ordens são recusadas e as ordens pendentes dela são canceladas ao chegar à frente da fila, com o retorno normal. Uma ordem de apoio ainda pendente mantém sua reserva pelo prazo de 30 segundos. O servidor usa a sessão de jogo e a presença recente no modo para inscrição, reconexão e emissão de ordens. A preparação encerra uma caçada comum com o retorno já utilizado pelo jogo. Quem estiver numa atividade de grupo, Impel Down ou chefe semanal recebe a orientação para concluir ou sair dessa atividade.

A produção territorial acumula horas completas e é liquidada no acesso ao estado online. A saída da tripulação grava a hora da perda do benefício. O estado da edição, as batalhas e os períodos já creditados ficam persistidos no PostgreSQL. Se o simulador perder mais de cinco segundos de um combate, a convocação é anulada e a última posse confirmada é restaurada.

## Recompensa de participação

Cada edição entrega **1 Moeda do Comandante** por personagem elegível, pelo Correio. Contam dano que retira vida de um adversário, cura que recupera vida de um aliado, efeitos de suporte aplicados no combate, conquista executada e guarnição ativa na confirmação de uma ilha. As ações automáticas seguem os mesmos critérios. Presença, convocação sem ação e entrada na arena não bastam. A elegibilidade permanece no registro mesmo em caso de derrota, desconexão ou retirada posterior. O Correio usa edição e personagem como chave única. Uma mochila cheia adia o resgate da carta.

A Guerra já registra domínio, tempo territorial e seus benefícios. A moeda negociável é separada das Moedas de Contribuição da Tripulação, obtidas pelas missões próprias de Tripulação. Esta entrega não altera esse saldo.

## Arte

A pintura marítima de 1536 × 1024, gerada no ChatGPT Pro, reúne as nove ilhas no mesmo mar. Cada ilha tem seu botão independente e o nome na base da ilha e o benefício em verde luminoso logo abaixo. A posição de Loguetown no centro é estratégica. As artes e o mar estão separados dos controles de ilha. A interface reutiliza os emblemas de facção e as bandeiras das tripulações. Os padrões de conquista e leitura territorial foram estudados em [Lords of Kingdoms](https://play.google.com/store/apps/details?id=general.thankgames.com) e [Lords Mobile](https://apps.apple.com/us/app/lords-mobile-kingdom-wars/id1071976327). Para a revisão da HUD, foram consultados o [redesign de legibilidade de Anno 1800](https://news.ubisoft.com/en-gb/article/6xDLQxuay1FASfTGQyquJl/anno-1800-console-edition-accessibility-spotlight), os [marcadores contextuais de Sea of Thieves](https://www.seaofthieves.com/release-notes/2.0.15) e a [seleção de territórios em Guild Wars 2](https://www.guildwars2.com/en-gb/news/world-versus-world-guild-objective-claiming-deep-dive/).

## Verificação local

- `node --test kingdom-war.test.cjs` cobre calendário, elencos, autoridade, aliados, filas, provisão de guarnição, reconexão e combate de 12 contra 1 com o motor real.
- `node --import tsx --test tests/foundation/world-battle.test.mts tests/foundation/battle-client.test.mts` verifica regressões dos caminhos existentes.
- `node --import tsx --test tests/integration/server-kingdom-war.test.mts` usa `TEST_DATABASE_URL` de uma instância PostgreSQL local de teste. Exercita as migrações, autorização de leitura, vigência e créditos em consultas concorrentes.
- `npm run build`, `npm run typecheck` e `python tools/build_pages.py` verificam o servidor, a tipagem e o pacote estático.
- A conferência local em Chromium, em 1366 × 870 e 390 × 844, usa a interface real com respostas de teste. Verifica as nove ilhas, Loguetown central, menu por clique direito/toque, membro indisponível, envio de ordem e fechamento. A prévia também verifica as nove etiquetas dentro do mapa, a troca entre Mapa e Classificação e retratos renderizados a partir dos dados de aparência.
