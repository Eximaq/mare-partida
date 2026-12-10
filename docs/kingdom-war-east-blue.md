# Guerra dos Reinos · East Blue

Acesse **Modos de Jogo → Guerra dos Reinos → East Blue** no jogo online. Durante a preparação, use **Participar** com cada personagem e inscreva a tripulação com o capitão. **Montar equipe** permite escolher os participantes pelos retratos. A aba **Classificação** reúne tripulações, domínio confirmado, alianças e benefícios. O painel abre a ilha por clique, clique direito ou toque. Em telas menores, a gaveta de detalhes abre ao selecionar uma ilha e pode ser recolhida. Durante um confronto, a arena aparece acima das ordens estratégicas.

## Ordens e deslocamentos

- **Ocupar:** selecione a equipe e envie. Os personagens chegam à ilha livre em cinco segundos, ficam defendendo e confirmam o domínio automaticamente quando há um defensor próprio conectado. A mesma equipe não precisa voltar ao porto nem ser selecionada novamente.
- **Atacar:** o mapa mostra o embarque por cinco segundos. Com todos os participantes prontos, o combate começa sem outra contagem. O limite de vinte segundos só atende carregamentos ainda pendentes; quando todos ficam prontos, a batalha pode começar antes desse limite.
- **Defender:** envia reforços disponíveis; **Retirar** traz defensores ao porto. As viagens duram cinco segundos. Cancelar uma ordem que ainda estava na fila libera a equipe no porto imediatamente.
- As ilhas mostram nome e retrato dos defensores, incluindo adversários. O painel da ilha lista a defesa completa; a seleção mantém foco, marcações e rolagem durante consultas ao servidor.
- Os barcos usam o recorte original da arena e os horários autoritativos de partida e chegada. O nome acompanha cada barco na ida e na volta. Movimento reduzido mostra a posição de destino com identificação; fechar o painel suspende o desenho, e reabri-lo não repete viagens encerradas.

As novas viagens são projetadas em `voyages`, e a convocação informa `startsAt` separadamente do prazo de carregamento `until`. Atualize frontend e backend juntos para ativar o fluxo completo; esta revisão não exige migração adicional. O calendário, os limites, as regras de aliança e as fórmulas de recompensas permanecem os mesmos.

## Apresentação do resultado dos confrontos

Cada batalha acompanhada pelo personagem apresenta vitória ou derrota somente
depois do registro definitivo do servidor. O lado real do combatente determina
o resultado, inclusive quando ele apoia uma tripulação aliada. A saída da arena
ou a perda da vida, isoladamente, não define o vencedor. Confrontos anulados ou
sem atacantes não disparam derrota, e consultar registros antigos não repete o
efeito. A classificação final da edição continua disponível na aba existente.

## Operação

O calendário usa `America/Sao_Paulo`. Em cada sábado, a preparação abre às 13h45, as ordens abrem às 14h, a fila fecha às 14h30 e a edição publica o resultado às 14h34. O identificador é a data do sábado em Brasília. A migração `0096_kingdom_war.sql` deve ser aplicada antes de ligar o servidor atualizado.

A configuração de horários relativos, territórios, benefícios e durações está em `kingdom-war.js`. Novas convocações usam `kingdom-war-bastion`, o **Bastião dos Reinos**. Batalhas já persistidas com `impel-down` continuam usando a geometria e a apresentação de Impel Down. Para cadastrar outra arena, registre sua navegação e suas entradas opostas em `kingdom-war-combat.cjs` e sua apresentação em `kingdom-war-presentation.js`. A batalha existe numa instância da edição e seus recursos de combate ficam separados dos recursos do mapa normal.

O servidor serializa o estado da edição numa transação por alteração. A fila usa uma sequência da edição. Cada tripulação pode ocupar até três ilhas, incluindo ocupações provisórias. Uma batalha já convocada reserva uma vaga. A próxima ordem aguarda essa vaga enquanto a batalha é resolvida. Se a tripulação atingir três ocupações, novas ordens são recusadas e as ordens pendentes dela são canceladas ao chegar à frente da fila, liberando os participantes que ainda estavam no porto. Uma ordem de apoio ainda pendente mantém sua reserva pelo prazo de 30 segundos. O servidor usa a sessão de jogo e a presença recente no modo para inscrição, reconexão e emissão de ordens. A preparação encerra uma caçada comum com o retorno já utilizado pelo jogo. Quem estiver numa atividade de grupo, Impel Down ou chefe semanal recebe a orientação para concluir ou sair dessa atividade.

A produção territorial acumula horas completas e é liquidada no acesso ao estado online. A saída da tripulação grava a hora da perda do benefício. O estado da edição, as batalhas e os períodos já creditados ficam persistidos no PostgreSQL. Se o simulador perder mais de cinco segundos de um combate, a convocação é anulada e a última posse confirmada é restaurada.

## Recompensa de participação

Cada edição entrega **1 Moeda do Comandante** por personagem elegível, pelo Correio. Contam dano que retira vida de um adversário, cura que recupera vida de um aliado, efeitos de suporte aplicados no combate, conquista executada e guarnição ativa na confirmação de uma ilha. As ações automáticas seguem os mesmos critérios. Presença, convocação sem ação e entrada na arena não bastam. A elegibilidade permanece no registro mesmo em caso de derrota, desconexão ou retirada posterior. O Correio usa edição e personagem como chave única. Uma mochila cheia adia o resgate da carta.

A Guerra já registra domínio, tempo territorial e seus benefícios. A moeda negociável é separada das Moedas de Contribuição da Tripulação, obtidas pelas missões próprias de Tripulação. Esta entrega não altera esse saldo.

## Arte

### Bastião dos Reinos

A arena de combate é uma fortaleza portuária original de **2304 × 1536** unidades. O bastião central e as torres formam o horizonte norte; portões opostos identificam os lados; jardins, canhões, luminárias, suprimentos e embarcações ocupam a periferia. O piso de pedra tem **1792 × 768** unidades livres. As duas formações de até **12 personagens** usam três colunas e quatro linhas, com 64 unidades entre posições e distâncias espelhadas ao centro. O combate continua automático e autoritativo no servidor.

As cinco pranchas novas em `assets/kingdom-war/bastion/` fornecem 25 recortes de objetos, seis materiais e 117 instâncias posicionadas. A procedência, os hashes, os recortes e os prompts de criação estão em `assets.manifest.json`, `atlas.json` e `prompts.json`. Nenhuma imagem de outro mapa é importada por essa cena. A infraestrutura de movimento ambiental compartilhada é a mesma dos mapas vivos do projeto.

Folhagens e panos respondem ao vento; barcos oscilam junto ao cais; braseiros têm fogo, luz e fumaça; o mar anima apenas fora da terra e das docas. As aves cruzam o horizonte. O relógio ambiental congela quando a aba fica oculta, a arena é fechada ou a classificação é aberta, e respeita a preferência do sistema por movimento reduzido. O botão **Pausar ambiente** conserva a atualização dos combatentes recebidos do servidor.

No celular, **Seguir personagem** começa ativo para preservar a leitura do combate. O mesmo botão alterna para a visão completa da arena. O cenário começa a carregar durante a preparação do modo, e o cliente só envia `ready` quando o mapa indicado pelo servidor está pronto. Um identificador desconhecido ou uma imagem com falha não confirma o carregamento.

| Responsabilidade | Arquivos |
| --- | --- |
| Geometria compartilhada e navegação autoritativa | `kingdom-war-map-data.js`, `kingdom-war-navigation.cjs`, `kingdom-war-combat.cjs` |
| Materiais, objetos e animação | `kingdom-war-art-data.js`, `kingdom-war-terrain.js`, `kingdom-war-arena.js` |
| Seleção de mapa, câmera e profundidade com personagens | `kingdom-war-presentation.js`, `kingdom-war-ui.js`, `kingdom-war-ui.css` |
| Barcos, rotas e nomes no mapa estratégico | `kingdom-war-voyages.js`, `kingdom-war-voyages.css` |
| Entradas e distribuição | `index.html`, `ui-preview.html`, `tools/build_pages.py`, `.dockerignore`, `infra/docker/game-server.Dockerfile` |

O desenho aplica princípios estudados em fontes oficiais: a [produção de ambientes de VALORANT](https://playvalorant.com/en-gb/news/dev/the-art-of-valorant-map-environments/) orientou a clareza do piso e a concentração de detalhes fora do combate; o [sistema territorial de Guild Wars 2](https://www.guildwars2.com/en-gb/news/world-versus-world-guild-objective-claiming-deep-dive/) orientou a relação entre fortificações, identidade de equipe e apresentação contextual. São referências de composição e leitura; os recursos visuais foram criados para o projeto.

### Mapa estratégico de East Blue

A pintura marítima de 1536 × 1024, gerada no ChatGPT Pro, reúne as nove ilhas no mesmo mar. Cada ilha tem seu botão independente e o nome na base da ilha e o benefício em verde luminoso logo abaixo. A posição de Loguetown no centro é estratégica. As artes e o mar estão separados dos controles de ilha. A interface reutiliza os emblemas de facção e as bandeiras das tripulações. Os padrões de conquista e leitura territorial foram estudados em [Lords of Kingdoms](https://play.google.com/store/apps/details?id=general.thankgames.com) e [Lords Mobile](https://apps.apple.com/us/app/lords-mobile-kingdom-wars/id1071976327). Para a revisão da HUD, foram consultados o [redesign de legibilidade de Anno 1800](https://news.ubisoft.com/en-gb/article/6xDLQxuay1FASfTGQyquJl/anno-1800-console-edition-accessibility-spotlight), os [marcadores contextuais de Sea of Thieves](https://www.seaofthieves.com/release-notes/2.0.15) e a [seleção de territórios em Guild Wars 2](https://www.guildwars2.com/en-gb/news/world-versus-world-guild-objective-claiming-deep-dive/).

## Verificação local

- `node --test kingdom-war.test.cjs` cobre calendário, elencos, autoridade, aliados, filas, provisão de guarnição, reconexão e combate de 12 contra 1 com o motor real.
- `node --test tests/kingdom-war-flow.test.cjs tests/kingdom-war-voyages.test.cjs` cobre ocupação com defesa imediata, início em cinco segundos, carregamento lento, cancelamento sem viagem fictícia, rotas de ida e volta e formação de doze barcos dentro do mapa.
- `node --test tests/kingdom-war-arena.test.cjs tests/kingdom-war-render.test.cjs tests/kingdom-war-render-assets.test.cjs tests/kingdom-war-presentation.test.cjs` verifica a formação de 24 personagens, navegação, confronto autoritativo, compatibilidade de arenas antigas, cinco PNGs reais, profundidade, água, câmera e suspensão ambiental.
- `NODE_PATH=/caminho/qa-tools/node_modules node --test tests/kingdom-war-ui-arena.dom.cjs` executa a interface publicada em JSDOM com Canvas nativo; requer JSDOM instalado fora do projeto. Cobre carregamento por arena, controles locais, celular e ciclo de visibilidade. Esse teste não mede layout de navegador.
- `NODE_PATH=/caminho/qa-tools/node_modules node --test tests/kingdom-war-ui-strategy.dom.cjs tests/kingdom-war-voyages.dom.cjs` verifica seleção, foco durante polling, guarnições adversárias, contagens visíveis e limpeza das animações ao trocar sessão.
- `node --import tsx --test tests/foundation/world-battle.test.mts tests/foundation/battle-client.test.mts` verifica regressões dos caminhos existentes.
- `node --import tsx --test tests/integration/server-kingdom-war.test.mts` usa `TEST_DATABASE_URL` de uma instância PostgreSQL local de teste. Exercita as migrações, autorização de leitura, vigência e créditos em consultas concorrentes.
- `node --import tsx --test --test-concurrency=1 tests/integration/server-kingdom-war-flow.test.mts tests/integration/server-kingdom-war-elo.test.mts` cobre aparência pública de adversários, hidratação dos combatentes antes do timeout, reconexão e créditos sem duplicação.
- `npm run build`, `npm run typecheck` e `python tools/build_pages.py` verificam o servidor, a tipagem e o pacote estático.
- A conferência local em Chromium, em 1366 × 870 e 390 × 844, usa a interface real com respostas de teste. Verifica as nove ilhas, Loguetown central, menu por clique direito/toque, membro indisponível, envio de ordem e fechamento. A prévia também verifica as nove etiquetas dentro do mapa, a troca entre Mapa e Classificação e retratos renderizados a partir dos dados de aparência.
