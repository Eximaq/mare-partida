# Revisão de legibilidade das HUDs — 09/12/2026

## Objetivo e estado da entrega

Reduzir espaço sem função, repetição de texto e controles sem ação nas HUDs do jogo, preservando o espaço necessário para compreender itens, requisitos e operações. A revisão concentrou-se no Mercado dos Mares, na Hierarquia dos Mares, no Compêndio de Espadas e na central de Utilidades. A base usada para as comparações foi `4ee12b77`.

Este documento registra mudanças e verificações locais. **PR, merge e publicação estão pendentes neste registro**; a aprovação local de um teste não comprova uma publicação. O build estático completo encontrou uma limitação do checkout esparso, detalhada ao final.

## Critérios adotados

- Manter nome, valor, estado e ação principal identificáveis sem ler um bloco inteiro de texto.
- Remover informação duplicada e reservar explicações extensas para ajuda ou detalhes expansíveis.
- Usar os componentes de item já conhecidos pelo jogador, com os mesmos dados exibidos no inventário.
- Preservar requisitos, saldos, taxas, confirmações, estados indisponíveis e motivos de bloqueio necessários à decisão.
- Trocar controles permanentemente inertes por informação ou uma ação útil; manter desabilitados os controles que dependem de uma condição real, como uma operação em andamento.
- Verificar teclado, foco, Escape, telas estreitas e paisagem. Nos novos serviços de Utilidades, manter a área interativa inteira do cartão e alvos superiores a 44 px nos cenários medidos.
- Preservar a identidade náutica, as artes existentes, o catálogo, os saves e as regras econômicas. Não introduzir nova arte ou dependência de interface.

## Mudanças implementadas

### Mercado dos Mares

Arquivos principais: `market-online-ui.js`, `game-tooltips.js`, `game.js` e `rebrand-social.css`.

Os itens do Mercado passaram a usar a HUD compartilhada de item do inventário. A prévia abre ao passar o ponteiro e ao receber foco de teclado. Escape fecha a prévia; a troca de conteúdo também a recolhe. A integração cobre as ofertas e as identidades de item nas abas Anunciar, Propostas, Vendas e Compras.

Os atributos exibidos vêm do snapshot do anúncio. Não se recalculam atributos, poder ou comparação a partir do catálogo. O catálogo complementa a apresentação com ícone, descrição e informações canônicas, incluindo a descrição de pérolas. Rank, quantidade, aprimoramento, durabilidade e sockets disponíveis no snapshot permanecem identificáveis.

A grade ficou mais compacta, com busca e ordenação acessíveis e filtros adicionais expansíveis. O botão de limpar filtros aparece quando existe algo a limpar. O saldo disponível fica em uma faixa menor; reservas e recebimentos não nulos ficam em detalhes expansíveis. Os nomes das abas foram reduzidos para **Propostas**, **Vendas** e **Compras**. Os estados de detalhes preservam a escolha do jogador durante a atualização da interface.

Também foram revistas as abas Anunciar, Propostas, Vendas, Compras, Câmbio e Poupança. No Câmbio, os valores entregues e recebidos por lote têm rótulos próprios. Na Poupança, foi removido o ícone Berry indevido que um pseudo-elemento legado adicionava ao saldo de Kairoseki. A confirmação textual de recebimento passou a usar “Valor da venda recebido.”, compatível com ambas as moedas. Os comandos, cálculos, reservas e confirmações financeiras foram preservados.

### Hierarquia dos Mares

Arquivos principais: `hierarchy-ui.js`, `rebrand-progression.css` e a integração de foco em `game.js`.

As facções ficam no topo. O resumo reúne patente atual, título exibido e bônus permanente. Uma placa mais larga apresenta a próxima patente ou a patente consultada, eliminando a repetição de placas que comprimiam a leitura.

A trilha usa insígnias com nomes acessíveis; em telas estreitas, o seletor permite consultar as patentes sem quebrar seus nomes em colunas estreitas. Ao consultar outra patente, a ação disponível é **Voltar à minha patente**. A promoção continua condicionada aos requisitos reais e à sincronização. O foco de retorno considera o controle visível no mobile.

O ranking ganhou mais espaço para nomes e poder. Em larguras pequenas, o poder ocupa uma linha própria. Foram removidas a nota técnica de serviço e instruções redundantes; permanecem estados de carregamento, falha, ausência de jogadores e indisponibilidade do ranking no modo local. Custos, bônus, títulos e exclusão de moedas bloqueadas ou reservadas não foram alterados.

### Compêndio de Espadas

Arquivos principais: `sword-compendium-ui.js` e `sword-compendium-ui.css`.

O resumo de coleção e bônus ficou menor; os seis ranks usam uma navegação compacta com contagens e rótulos acessíveis. A galeria mostra mais espadas na abertura, com imagem, nome, bônus, progresso e condição de ativação próximos.

Espadas sem requisitos suficientes exibem quantos fragmentos faltam ou a necessidade de obter a espada completa, em vez de repetir um botão inerte. O botão de ativação aparece quando existe uma possibilidade real de ativar; durante sincronização, mantém o estado de espera. A ajuda **Como funciona** explica os cinco atributos, o consumo dos fragmentos ou da espada completa e a permanência do bônus.

Foram preservados os seis ranks, requisitos, percentuais, coleção, ativação e regras de sorteio. Não foram adicionadas taxas à galeria. A fixture do E2E completo foi atualizada para pular o tutorial após criar o personagem, sem alterar asserções econômicas.

### Utilidades

Arquivos: `utilities-ui.js` e `utilities.css`.

Os três cartões altos viraram linhas clicáveis com ícones de 52 px, título, descrição curta e a informação útil de cada serviço: responsável pela Forja, mercador das poções ou ocupação do Armazém. Foram removidos a introdução redundante, os falsos botões internos “Abrir…” e a segunda repetição da ocupação do Armazém.

A largura menor se aplica apenas à central de Utilidades. Os estilos e a lógica do Armazém foram preservados. Os três destinos, a navegação de retorno, a compra de poções e a transferência de itens continuam funcionando.

### Correções pontuais

- O detalhe de material no inventário deixou de renderizar o botão desabilitado **ITEM DE MATERIAL**. A classificação já está no cabeçalho; **ABRIR FORJA** permanece como ação útil.
- A ajuda de atalhos nas Configurações passou de “F forja” para **F utilidades** e informa que a mesma tecla fecha o painel.
- O seletor CSS da ajuda contextual ganhou especificidade suficiente para preservar sua apresentação de texto e área de toque, sem receber a decoração genérica de outros botões.

## Medidas antes e depois

As medidas abaixo vêm de capturas e geometria do DOM com os mesmos dados demonstrativos, viewport e escala de HUD em cada par. São medidas de apresentação, não de desempenho. Textos, quantidade de anúncios e preferências de escala podem alterar os valores em outras sessões.

| Área e cenário | Antes | Depois | Resultado observado |
| --- | ---: | ---: | --- |
| Mercado, 1440 × 900: ofertas na primeira linha | 4 | 6 | Mais ofertas comparáveis na abertura |
| Mercado, 1440 × 900: altura útil da área rolável | 413,3 px | 473,0 px | Mais espaço para conteúdo |
| Mercado, 390 × 844: altura útil da área rolável | 466,8 px | 578,4 px | Menor ocupação pelo cabeçalho |
| Mercado, 320 × 700: colunas de ofertas | 1 | 2 | Grade utilizável em tela estreita |
| Mercado, 844 × 390: altura útil da área rolável | 124,8 px | 167,0 px | Mais conteúdo acessível em paisagem |
| Hierarquia, 1440 × 900: maior linha do ranking | 68,7 px | 54,2 px | Menos quebras desnecessárias |
| Hierarquia, 1024 × 768: maior linha do ranking | 129,5 px | 84,9 px | Melhor distribuição entre nome e poder |
| Hierarquia, 320 × 700: maior linha do ranking | 172,8 px | 149,1 px | Leitura preservada com menor altura |
| Hierarquia, 390 × 844: maior linha do ranking | 98,0 px | 119,9 px | Aumento intencional para poder em linha própria |
| Utilidades, 1440 × 900: tamanho da janela | 918 × 443,8 px | 576 × 385,5 px | Janela proporcional aos três destinos |
| Utilidades, 390 × 844: altura da janela | 610,9 px | 412,7 px | Redução aproximada de 32% |

Para o Compêndio, o indicador foi a quantidade de cartões **inteiros** visíveis na abertura:

| Viewport | Antes | Depois |
| --- | ---: | ---: |
| 1440 × 900 | 5 | 8 |
| 1280 × 720 | 5 | 6 |
| 1024 × 768 | 4 | 6 |
| 390 × 844 | 2 | 4 |
| 360 × 700 | 2 | 3 |
| 320 × 640 | 2 | 2 |
| 844 × 390 | 0 | 2 |

No desktop de 1440 × 900, a janela do Compêndio passou de aproximadamente 1244 × 714 px para 1098 × 633 px. Em 320 px de largura, a prioridade foi manter o texto mais claro, sem exigir aumento artificial da quantidade visível.

## HUDs preservadas e oportunidades futuras

A varredura também considerou outras telas em uso. Os pontos abaixo não representam mudanças implementadas nesta entrega.

| Área | Decisão nesta rodada | Motivo ou oportunidade futura |
| --- | --- | --- |
| Forja | Preservada | Tela funcional própria, com operações e confirmações que precisam de espaço. Validado o acesso a partir de Utilidades. |
| Correio | Preservado | Fluxo de recebimento e anexos fora da reformulação visual desta rodada. |
| Armazém | Layout e regras preservados | Transferência e persistência verificadas. Futuramente, avaliar células vazias e paginação quando existe apenas uma página. |
| Conquistas | Preservadas | Progresso e ações já ajudam a identificar o próximo objetivo. |
| Grupo | Abas preservadas | A separação entre informações e ações tem função clara. |
| Impel Down e God Valley | Regras expansíveis preservadas | Mantêm explicações disponíveis sem ocupar permanentemente o espaço principal. |
| Painéis de profissão | Preservados | Ilustração e objetivo ajudam a compreender o minijogo; avaliar compactação específica apenas em telas baixas. |
| Contratos | Sem mudança | Quando um ciclo não tem recompensa final configurada, avaliar ocultar o bloco “A DEFINIR”, preservando progressão e recompensas reais. |
| Compêndio de frutas | Sem reformulação | Os efeitos já usam expansão. Há oportunidade de reduzir repetições de tipo, raridade e regra de bônus. |
| Masmorras concluídas | Sem mudança | Avaliar substituir a repetição de texto e botão desabilitado de conclusão por um estado único após o resgate. |

## Verificação executada

### Testes unitários focados

O grupo abaixo passou com **18 testes aprovados e nenhuma falha**:

```bash
node --test tests/game-tooltips.test.cjs tests/inventory-comparison.test.cjs tests/inventory-components.test.cjs tests/hierarchy.test.cjs tests/character-hud-hierarchy.test.cjs tests/ui-shortcut-toggle.test.cjs tests/player-hub.test.cjs
```

Também foram confirmadas execuções isoladas de `tests/inventory-components.test.cjs` (2/2), `tests/player-hub.test.cjs` (1/1), `tests/hierarchy.test.cjs` (5/5) e do contrato `tests/foundation/hierarchy-client.test.mts` (1/1). Para resolver ausências do checkout, foram restaurados 23 PNGs do inventário, com 421.443 bytes no total, e o ícone original `icones_menu_pirata/png/48/configuracoes.png`, com 913 bytes. Os blobs foram verificados e não geraram alterações no diff.

O consumidor `tests/honors-hd.test.cjs` também passou (6/6) com a expectativa de consulta atualizada para a ação de retorno. As expectativas de placa e geometria nos testes `honors_hd_browser.cjs` e `collection-glass-browser.cjs` foram adaptadas ao layout solicitado; esses dois testes completos não foram executados localmente nesta revisão.

### Navegador e fluxos completos

| Teste ou verificação | Resultado observado |
| --- | --- |
| `node tests/market-grid-browser.cjs` | Aprovado em 6 viewports; grade, tooltip e adaptação às telas estreitas |
| `node tests/market-online-browser.cjs` | E2E aprovado; filtros, propostas, anúncio, compra, venda, recebimento, confirmações e entrega pelo Correio |
| `node tests/rebrand-social-layout-browser.cjs` | 14 cenários aprovados; busca acima das ofertas, seleção, filtros, menus de moeda e abas, com Tripulação e Contratos preservados |
| Outras abas do Mercado | 18 estados: 6 abas × 3 viewports; zero erros de JavaScript, overflow horizontal real ou recursos visuais faltantes |
| Tooltip nas quatro abas com itens | Hover, foco e Escape aprovados; atributos iguais ao snapshot; fruta, quantidade e descrição canônica de pérola preservados |
| `node tests/hierarchy-readability-browser.cjs` | Aprovado em 5 viewports, incluindo títulos longos das 4 facções em 320 px |
| `node tests/hierarchy-online-browser.cjs` | E2E aprovado; promoções com custos de 15 e 30 moedas, estoque bloqueado excluído, título, ranking por facção/geral/tripulações e retorno de foco no mobile |
| `node tests/sword-compendium-density-browser.cjs` | Aprovado nos 6 ranks e 7 viewports; estados offline, fragmentos, ativável, ativa e ocupado; ajuda por teclado e coleção preservada |
| `node tests/sword-compendium-browser.cjs` | E2E aprovado; 6 ranks, 5 atributos, ativação de Shusui e bônus acumulado de +2% para +4%, desktop/mobile/paisagem, sem taxas na galeria |
| `node tests/utilities-browser.cjs` | E2E aprovado; atalhos e destinos, compra real de 2 poções por 70 Berry, depósito, reload sem duplicação e retirada preservando item/refinamento/soquetes; desktop e mobile |

Os E2E completos foram executados contra um servidor loopback com os arquivos atuais e fallback de assets originais fora da worktree. Nesta sessão, o comando foi `python /workspace/scratch/382240d06746/with-local-game.py node tests/<teste>.cjs`; o wrapper definiu `MARE_TEST_URL`, `NODE_PATH` e `CHROME_PATH`. As fixtures de rede dos testes permaneceram isoladas de serviços reais.

O smoke de carregamento real também alcançou `map.navigation.ready === true`, com 164/164 linhas, zero `pageerror`, renderer `native-hd` e personagem sem erro de asset. O porto e os NPCs foram conferidos em captura. Essa verificação não substitui a exportação completa.

A sintaxe dos módulos tocados e `git diff --check` foram verificadas durante a implementação. O workflow `inventory-visual.yml` passou a incluir os arquivos de Hierarquia e Espadas nos gatilhos e a executar os testes focados de legibilidade/densidade, além do teste da grade do Mercado.

## Limitações e pendências registradas

### Build estático bloqueado por assets ausentes

```bash
python tools/build_pages.py --static-demo
```

O comando falhou em `verify_release()`, antes de gerar `dist`, por ausência de `tools/paper-doll-96-v3/assets/appearance3-face-almond-feminino-east.png`. A inspeção encontrou **2.122 PNGs referenciados nesse pack, todos ausentes no checkout e presentes no HEAD**. Os scripts de build/release não foram alterados. O pack inteiro não foi materializado para esta revisão de HUD.

O primeiro bloqueio demonstrado é do checkout esparso. As etapas posteriores do build não foram validadas nesta execução; portanto, este registro não declara o build aprovado.

### Falha preexistente no sorteio de espadas

```bash
node --test tests/sword-compendium.test.cjs
```

Resultado: **3 testes aprovados e 1 falha**. A asserção da linha 33 espera `10` para `S.roll(() => .9999)`, mas recebe `0`. A mesma falha foi reproduzida com os arquivos da base `4ee12b77`. A revisão não alterou a regra de sorteio nem relaxou essa asserção. O caso fica registrado para investigação própria, separado da apresentação e do E2E de ativação aprovado.

### Publicação

O histórico de checks do commit final, o PR, o merge e o resultado do workflow de Pages devem ser conferidos no fechamento da entrega. Nenhum desses estados é declarado concluído por este documento.
