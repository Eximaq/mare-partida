# Rebranding V4 — implementação das janelas internas

## Referência e escopo

Implementação do `Kaizoku_Idle_Rebranding_Completo_V4.zip` e do suplemento Guerra dos Reinos/God Valley, autorizada pelo proprietário em 4 de dezembro de 2026. São 78 entradas V4 e quatro suplementares; uma entrada pode representar uma família de estados, não necessariamente uma janela exclusiva.

SHA256 do arquivo V4 aprovado: `6395b817f826b20e551af2eb463b8cbd68d04bed3890af86c55e0431525d4730`.
Base da implementação: `392b6b38d3b4696b0731d32b1b2bb46a822f2b7d`.
As versões selecionadas em `mapa_implementacao.json` prevalecem sobre estudos anteriores. O ZIP de referência não é empacotado no jogo. Na correção de fidelidade, somente os PNGs aprovados de Coby e BETA são incluídos para recorte das ilustrações por CSS; textos, preços e controles continuam sendo HTML funcional.

O escopo visual compreende vidro escuro, molduras douradas finas, títulos serifados, ornamentação náutica discreta e arte canônica do jogo. Conteúdo, ações e valores são HTML e dados reais; as propostas não são usadas como imagens de interface.

A HUD principal, cartaz fixo do personagem, barras, hotbar, menus de acesso, Canal do Porto, mapa jogável e placar compacto permanente de God Valley permanecem fora do rebranding. As abas de Social, Grupo e Tripulação continuam destinos independentes. Custos, chances, requisitos, APIs, permissões, saves e índices de catálogo permanecem definidos pelos sistemas atuais.

## Organização dos estilos

| Arquivo | Responsabilidade |
| --- | --- |
| `rebrand-v4.css` | Moldura comum das janelas abertas; Perfil, Jornal, Configurações, lojas, Coby, BETA, poções, Expedição e confirmações internas. |
| `rebrand-progression.css` | Talentos, Inventário, Personagem, Forja, Conquistas, Haki, compêndios e Hierarquia. |
| `rebrand-social.css` | Mercado, Amigos, Correio, Trocas, Grupo e Tripulação. |
| `rebrand-adventures.css` | Contratos, mapa, Impel Down, chefes, Guerra dos Reinos e God Valley. |

Os quatro arquivos são carregados por `index.html` e `ui-preview.html` e incluídos no build com a mesma política de versionamento dos recursos existentes. Seletores ficam limitados a janelas abertas; não há redefinição global de `:root`, das barras ou dos controles permanentes.

## Adaptações ao jogo implementado

- Informações repetidas e orientações secundárias foram condensadas ou movidas para expansões de ajuda, filtros e detalhes. Custos, consequências e bloqueios continuam disponíveis antes das ações.
- O enquadramento de Talentos apresenta os 21 nós originais. Forja usa seis materiais de equipamento ou cinco pérolas conforme a operação existente, sem copiar números ilustrativos da arte.
- Progresso de Impel Down contabiliza andares concluídos, enquanto a recompensa seguinte permanece separada. XP de profissão e XP creditado na semana não são confundidos.
- Correio seleciona uma entrega para leitura local. Selecionar não marca, arquiva ou resgata mensagens automaticamente.
- Coby e BETA usam as ilustrações das propostas selecionadas e controles nativos. Preços vêm da oferta atual. Nenhuma compra é realizada por abrir a janela.
- A Forja perdeu o retrato e a coluna de Shimotsuki Kozaburo por solicitação posterior do proprietário. As regras expansíveis passaram para a área da operação; o espaço recuperado amplia seleção, comparação e ação.
- O Jornal possui abas independentes Bem-vindo e Atualizações. A abertura permanece manual; ofertas encaminham aos destinos já existentes. Votação e preferência de abertura automática presentes no estudo visual foram omitidas, pois não possuem fluxo implementado. O histórico de XP profissional também não é exposto pela API atual.
- Vagas de God Valley pertencem à sala selecionada; a quantidade de salas da edição é informativa. Moedas e recompensas de cada guerra permanecem distintas.
- Funcionalidades ainda indisponíveis, como áreas públicas do Perfil, continuam mostrando o estado atual; não foram inventados serviços para preencher as imagens.
- Em telas estreitas, colunas se empilham e o conteúdo pode rolar verticalmente, mantendo acesso aos controles.

## Cobertura das referências

A tabela identifica o componente existente atendido; não comprova igualdade visual das 82 entradas. Os estilos acima completam a composição quando não é necessário alterar o renderer. Estudos de fluxo aproveitam os handlers e estados já implementados; não são novas regras de produto.

| ID | Referência selecionada | Componente / adaptação |
| --- | --- | --- |
| HUD-001 | Talentos — Atirador | `talent-ui.js` — Árvore inteira, progressão e detalhe lateral. |
| HUD-002 | Inventário — comparação de item | `game.js, character-studio.js` — Personagem, atributos, mochila, comparação e aparência com bloqueios reais. |
| HUD-003 | Forja — Fundir equipamentos | `forge-ui.js, game.js` — Operação central, seleção lateral, filtros e regras expansíveis. |
| HUD-004 | Forja — Fundir pérolas | `forge-ui.js, game.js` — Operação central, seleção lateral, filtros e regras expansíveis. |
| HUD-005 | Forja — Aprimorar | `forge-ui.js, game.js` — Operação central, seleção lateral, filtros e regras expansíveis. |
| HUD-006 | Forja — Imbuir | `forge-ui.js, game.js` — Operação central, seleção lateral, filtros e regras expansíveis. |
| HUD-007 | Forja — Reforja | `forge-ui.js, game.js` — Operação central, seleção lateral, filtros e regras expansíveis. |
| HUD-008 | Forja — Desmontar | `forge-ui.js, game.js` — Operação central, seleção lateral, filtros e regras expansíveis. |
| HUD-009 | Forja — Reparar | `forge-ui.js, game.js` — Operação central, seleção lateral, filtros e regras expansíveis. |
| HUD-010 | Contratos — Diárias | `contracts-board.js, game.js` — Períodos independentes, lista, progresso e recompensa reais. |
| HUD-011 | Contratos — Semanais | `contracts-board.js, game.js` — Períodos independentes, lista, progresso e recompensa reais. |
| HUD-012 | Contratos — Jornada | `contracts-board.js, game.js` — Períodos independentes, lista, progresso e recompensa reais. |
| HUD-013 | Contratos — Mensais | `contracts-board.js, game.js` — Períodos independentes, lista, progresso e recompensa reais. |
| HUD-014 | Contratos — Profissionais | `contracts-board.js, game.js` — Períodos independentes, lista, progresso e recompensa reais. |
| HUD-015 | Mapa do Arquipélago | `voyage-ui.js` — Mapa original e preparação da viagem. |
| HUD-016 | Impel Down | `game.js` — Andares, progresso concluído e próximo resgate separados. |
| HUD-017 | Masmorra de Chefes | `boss-dungeon-ui.js` — Chefes, condições e preparação; regras atuais preservadas. |
| HUD-018 | Boss Semanal | `weekly-boss-ui.js` — Chefes semanais, participantes e recompensas. |
| HUD-019 | Desafio das Sete Lâminas | `boss-dungeon-ui.js` — Chefes, condições e preparação; regras atuais preservadas. |
| HUD-020 | Mercado — consulta | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-021 | Mercado — Anunciar | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-022 | Mercado — Minha Proposta | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-023 | Mercado — Minhas Vendas | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-024 | Mercado — Minhas Compras | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-025 | Mercado — comprar e propor | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-026 | Mercado — anúncio por leilão e lote | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-027 | Mercado — propostas, vendas e entregas | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-028 | Mercado — filtros, ajuda e estados | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-029 | Mercado — nove confirmações | `market-online-ui.js` — Consulta, anúncio, proposta, compra, histórico e confirmações existentes. |
| HUD-030 | Amigos — busca e lista | `social-ui.js` — Destinos separados; leitura selecionada de correio sem resgate automático. |
| HUD-031 | Correio — estado vazio | `social-ui.js` — Destinos separados; leitura selecionada de correio sem resgate automático. |
| HUD-032 | Trocas — convites e histórico | `social-ui.js` — Destinos separados; leitura selecionada de correio sem resgate automático. |
| HUD-033 | Tripulação — entrada e recrutamento | `crew-ui.js` — Abas atuais, recrutamento, requisitos, profissão e contribuições reais. |
| HUD-034 | Amigos — primeiro acesso | `social-ui.js` — Destinos separados; leitura selecionada de correio sem resgate automático. |
| HUD-035 | Grupo — Equipe | `party-ui.js` — Equipe, Convites e Aventura; HUD compacta permanente preservada. |
| HUD-036 | Grupo — Convites | `party-ui.js` — Equipe, Convites e Aventura; HUD compacta permanente preservada. |
| HUD-037 | Grupo — Aventura | `party-ui.js` — Equipe, Convites e Aventura; HUD compacta permanente preservada. |
| HUD-038 | Tripulação — requisitos de criação | `crew-ui.js` — Abas atuais, recrutamento, requisitos, profissão e contribuições reais. |
| HUD-039 | Tripulação — Minha profissão | `crew-ui.js` — Abas atuais, recrutamento, requisitos, profissão e contribuições reais. |
| HUD-040 | Loja de Kairoseki — catálogo completo | `game.js` — Catálogo agrupado, preços vivos, ajuda completa e compra existente. |
| HUD-041 | Amigos, perfil e comunicação no Canal do Porto | `social-ui.js` — Destinos separados; leitura selecionada de correio sem resgate automático. |
| HUD-042 | Correio — entregas, resgate e histórico | `social-ui.js` — Destinos separados; leitura selecionada de correio sem resgate automático. |
| HUD-043 | Trocas — oferta, travas, confirmação e comprovante | `social-ui.js` — Destinos separados; leitura selecionada de correio sem resgate automático. |
| HUD-044 | Grupo — equipe, preparação e HUD compacta | `party-ui.js` — Equipe, Convites e Aventura; HUD compacta permanente preservada. |
| HUD-045 | Tripulação — criação, bandeira e entrada | `crew-ui.js` — Abas atuais, recrutamento, requisitos, profissão e contribuições reais. |
| HUD-046 | Tripulação — Visão geral e Membros | `crew-ui.js` — Abas atuais, recrutamento, requisitos, profissão e contribuições reais. |
| HUD-047 | Tripulação — Profissão e Missões coletivas | `crew-ui.js` — Abas atuais, recrutamento, requisitos, profissão e contribuições reais. |
| HUD-048 | Tripulação — Navio e Tesouraria | `crew-ui.js` — Abas atuais, recrutamento, requisitos, profissão e contribuições reais. |
| HUD-049 | Tripulação — Loja e Recrutamento | `crew-ui.js` — Abas atuais, recrutamento, requisitos, profissão e contribuições reais. |
| HUD-050 | Grupo e Tripulação — confirmações e estados | `party-ui.js, crew-ui.js, game.js` — Estados e confirmações existentes; comandos e permissões preservados. |
| HUD-051 | Loja de Kairoseki — ajuda, compra e retorno | `game.js` — Catálogo agrupado, preços vivos, ajuda completa e compra existente. |
| HUD-052 | Mercador do Porto | `game.js` — Quantidade, custo total e compra de poções existentes. |
| HUD-053 | Coby — Visual Completo | `index.html, game.js` — Coby original, descrição em HTML, preço vivo e botão nativo. |
| HUD-054 | BETA — pacote de apoio | `apps/account-client/game-ui.js` — Luffy original, benefícios em HTML e checkout existente. |
| HUD-055 | Personagem — status e atributos | `game.js, character-studio.js` — Personagem, atributos, mochila, comparação e aparência com bloqueios reais. |
| HUD-056 | Aparência — requisito de VIP | `game.js, character-studio.js` — Personagem, atributos, mochila, comparação e aparência com bloqueios reais. |
| HUD-057 | Inventário — aba Visual | `game.js, character-studio.js` — Personagem, atributos, mochila, comparação e aparência com bloqueios reais. |
| HUD-058 | Conquistas | `achievement-ui.js` — Categorias, metas e recompensas. |
| HUD-059 | Haki — requisitos de acesso | `haki-ui.js, game.js` — Requisitos atuais e árvores; probabilidades mantidas. |
| HUD-060 | Haki — árvore (estudo de laboratório) | `haki-ui.js, game.js` — Requisitos atuais e árvores; probabilidades mantidas. |
| HUD-061 | Compêndio Akuma no Mi | `compendium-ui.js` — Catálogo, registro e regras próprias do modo online/demonstração. |
| HUD-062 | Compêndio de Espadas | `sword-compendium-ui.js` — Composição CSS da coleção e do detalhe; renderer preservado. |
| HUD-063 | Hierarquia dos Mares — Marinha | `hierarchy-ui.js` — Hierarquia, ranking global e tripulações com ordem atual. |
| HUD-064 | Hierarquia dos Mares — ranking global | `hierarchy-ui.js` — Hierarquia, ranking global e tripulações com ordem atual. |
| HUD-065 | Hierarquia dos Mares — ranking de tripulações | `hierarchy-ui.js` — Hierarquia, ranking global e tripulações com ordem atual. |
| HUD-066 | Meu Perfil — Visão geral | `player-hub.js` — Quatro abas independentes; privacidade e áreas em desenvolvimento preservadas. |
| HUD-067 | Meu Perfil — Equipamentos | `player-hub.js` — Quatro abas independentes; privacidade e áreas em desenvolvimento preservadas. |
| HUD-068 | Meu Perfil — Mural | `player-hub.js` — Quatro abas independentes; privacidade e áreas em desenvolvimento preservadas. |
| HUD-069 | Meu Perfil — Personalizar | `player-hub.js` — Quatro abas independentes; privacidade e áreas em desenvolvimento preservadas. |
| HUD-070 | Jornal do Morgan — Bem-vindo | `player-hub.js` — Jornal, imagem original e publicações existentes. |
| HUD-071 | Jornal do Morgan — Atualizações | `player-hub.js` — Jornal, imagem original e publicações existentes. |
| HUD-072 | Configurações — Geral | `player-hub.js` — Cinco categorias, controles nativos e preferências existentes. |
| HUD-073 | Configurações — Áudio | `player-hub.js` — Cinco categorias, controles nativos e preferências existentes. |
| HUD-074 | Configurações — Gráficos | `player-hub.js` — Cinco categorias, controles nativos e preferências existentes. |
| HUD-075 | Configurações — Interface e controles | `player-hub.js` — Cinco categorias, controles nativos e preferências existentes. |
| HUD-076 | Configurações — Acessibilidade | `player-hub.js` — Cinco categorias, controles nativos e preferências existentes. |
| HUD-077 | Poções automáticas | `index.html, game.js` — Popover interno de poções; atalho permanente preservado. |
| HUD-078 | Expedição — painel interno | `game.js` — Painel aberto da Expedição; acesso e progresso preservados. |
| HUD-079 | Guerra dos Reinos — Mapa | `kingdom-war-ui.js` — Nove ilhas originais, seleção e preparação existentes. |
| HUD-080 | Guerra dos Reinos — Classificação | `kingdom-war-ui.js` — Classificação e benefícios; Moeda do Comandante preservada. |
| HUD-081 | God Valley — Guerra | `god-valley-war-ui.js` — Sala, vagas, facções, inscrição e cancelamento atuais. |
| HUD-082 | God Valley — Loja | `god-valley-war-ui.js` — Dois produtos, saldo e entrega pelo Correio atuais. |

## Verificação e evidência

Os testes específicos de apresentação estão em `tests/rebrand-{progression,social,adventures,storefront}.test.cjs`. Os testes de browser das famílias preservam as verificações de comandos e estados, atualizando apenas contratos geométricos incompatíveis com a composição aprovada.

A workflow `.github/workflows/rebrand-v4.yml` produz capturas de desktop e celular, executa interações e publica artefatos de QA. `tests/rebrand-v4-browser.cjs` serve a versão da base e a versão nova com os mesmos recursos e fixture, comparando a geometria e os estilos computados dos acessos permanentes. `tests/rebrand-wars-browser.cjs` usa os componentes reais e dados determinísticos de teste, sem conta online ou chamadas a serviços de produção.

Essa comparação automatizada verifica regressões do jogo e preservação da HUD permanente. Ela não carrega os PNGs aprovados e não mede fidelidade às propostas. Na correção posterior ao PR #445, as referências selecionadas foram reabertas por família para confrontar hierarquia, composição, escala, arte e estados; capturas reais são usadas na revisão visual. Novos ornamentos sociais em SVG recriam silhuetas e não representam cópias exatas das pinturas aprovadas.

Comandos de validação local:

```sh
node --test tests/rebrand-*.test.cjs tests/captain-hd.test.cjs tests/player-hub.test.cjs tests/journal-welcome.test.cjs tests/ui-system.test.cjs
node tests/rebrand-wars-browser.cjs --validate-fixtures
python3 tools/build_pages.py --renderer-fixture
git diff --check
```

A suíte geral é executada separadamente. Falhas preexistentes só são tratadas como tal após reprodução em uma cópia isolada da base, com igualdade das fontes relevantes. O PR registra os resultados efetivos e as evidências de navegador antes do merge; este documento não substitui o resultado dos checks do commit correspondente.
