# Talentos, inventário, forja, contratos e aventuras

As entradas HUD-001 a HUD-019 usam os componentes que o jogo abre pelos menus. A apresentação está em `rebrand-adventure.css`. As mudanças de marcação preservam identificadores de ações, dados dos itens, custos, confirmação e chamadas de compra ou entrada. O mapa atrás da janela e a HUD permanente não recebem a decoração deste lote.

## Origem das artes

A bússola horizontal vem do cabeçalho de Contratos Diários V1. O calendário vazio e o retrato da navegadora são recortes da proposta de Contratos Mensais V1. Só as peças decorativas foram extraídas. O nome dos contratos, abas, mensagens, valores, estados e botões continuam em HTML. Os três arquivos ficam em `assets/ui/rebrand-adventure/`. Ferreiro, bigorna, ilhas, chefes, ícones de recursos, equipamento e personagem usam as artes do jogo.

## Matriz reproduzível

Cada linha tem uma captura da janela dentro do jogo e uma captura do mesmo viewport da proposta. As informações de demonstração não são entregues ao jogo. Uma captura local não comprova uma transação online nem fidelidade pixel a pixel.

| ID | Componente principal | Conferência realizada | Diferença ou limite |
|---|---|---|---|
| 001 | talent-ui.js | Atirador, zoom da árvore, seleção com teclado e painel lateral | Árvore e pontos dependem da distribuição real. O desenho dos caminhos e fundos continua sob controle do renderizador existente. |
| 002 | game.js, inventoryTopbar | Título e bolsa, personagem, mochila e comparação ativa | Arma de Curandeiro inspecionada com Atirador. O resultado é o calculado pelo jogo. |
| 003 | forge-ui.js, fusion | Equipamentos, seis posições em duas fileiras, seleção e resultado separados | Nenhum material foi consumido. |
| 004 | forge-ui.js, fusion | Troca para pérolas, cinco posições e resultado específico | Mochila da captura não contém pérolas. |
| 005 | forge-ui.js, upgrade | Seleção de mosquete, bigorna, prévia dentro da operação e ferreiro à direita | Custo, chance e poder são os calculados. |
| 006 | forge-ui.js, imbue | Abertura dos encaixes e das pérolas compatíveis | O mosquete comum da captura não tem encaixes. |
| 007 | forge-ui.js, reforge | Abas de reforja e extras da peça com valores reais | O jogo oferece ação por linha de atributo. Não foi acrescentado um sorteio de demonstração. |
| 008 | forge-ui.js, dismantle | Seleção vazia, contagem, fragmentos e bloqueio da desmontagem | Sem desmontagem confirmada na captura. |
| 009 | forge-ui.js, repair | Reparo individual, durabilidade e reparo em lote | O mosquete apresenta desgaste para comparar a prévia. |
| 010 | contracts-board.js, daily | Missões, progresso, recompensas e arte lateral | O catálogo real de atividades complementa o período offline durante o teste. |
| 011 | contracts-board.js, weekly | Mudança do período e do resumo | A lista usa a mesma fonte de atividades da semana durante o teste. |
| 012 | contracts-board.js, journey | Objetivos de jornada em linhas, rolagem, contagens e recompensas | Estados avançados e resgates dependem do progresso. |
| 013 | contracts-board.js, monthly | Estado vazio com calendário da referência | A oferta mensal continua dependente da lista real. |
| 014 | contracts-board.js, MareCrewUI.contracts | Renderizador profissional com resposta controlada de profissão e duas missões | A navegação online de tripulação não foi autenticada. O teste injeta dados só na página de captura. |
| 015 | voyage-ui.js | Mapa de East Blue, seleção da Ilha Dawn e painel de destino | Viagem não foi confirmada pela captura. |
| 016 | voyage-ui.js, Impel Down | Seleção de andar, inimigo e marcos à direita | O inimigo é escolhido pelas regras de encontro. Não foi forçado um Helmeppo para reproduzir o exemplo. |
| 017 | boss-dungeon-ui.js | Lista de chefes e detalhe de Alvida | Nível, disponibilidade e prêmios são do personagem de teste. |
| 018 | weekly-boss-ui.js | Encontros, seleção de almirante e regras de entrada | Sessão, relógio e permissões são controlados no teste. |
| 019 | weekly-boss-ui.js | Sete chefes, seleção e estado da agenda | A programação do servidor é simulada apenas na captura. |

Os fundos do mapa, personagens, quantidades, estado dos contratos e ordem de disponibilidade variam com o jogador. A sobreposição também revela diferenças no tamanho da tipografia e espaçamento dos painéis, no agrupamento de nós da árvore e na densidade das linhas. O lote tem verificação de navegação e comparação de composição. A correspondência exata de cada detalhe artístico continua sujeita à revisão visual.

![Amostra das referências, janelas reais e sobreposições em talentos, forja, contratos e Sete Lâminas](rebranding-v4-evidencias/aventuras-amostra.webp)

## Reproduzir

Com Playwright e Chromium disponíveis no ambiente do projeto, use:

```sh
python tests/run_honors_hd_browser.py tests/rebrand-adventure-browser.cjs --offline
python tools/compare_rebrand_adventure.py "/caminho/Kaizoku_Idle_Rebranding_Completo_V4.zip" tmp/honors-hd tmp/rebrand-comparacoes
```

A primeira verificação cria uma sessão local isolada e abre as 19 telas em dimensões de 1446 × 1087 até 1530 × 1028, conforme cada referência. Renderiza tanto a janela como o viewport integral. Não há injeção de CSS de teste. A segunda produz uma imagem por ID com referência, captura real e sobreposição de 50%. A comparação rejeita dimensões divergentes. O ZIP e as evidências completas permanecem fora do Git.

A árvore de talentos passou em oito tamanhos. Foram verificados 21 nós, a interação com a seleção e o retorno à árvore no celular. Na forja, as quatro operações exercitadas passaram em nove tamanhos entre 1920 × 1080 e 360 × 740, incluindo a apresentação dos materiais, a chance real de sucesso e o acesso às ações. A execução completa verificou também o resultado de falha e de sucesso, modo de movimento reduzido, equipamento comum sem encaixes, restauração da navegação e mochila vazia.

O ensaio de contratos passou em oito tamanhos (1920 × 1080 a 360 × 800, incluindo celular na horizontal), verificando os períodos, objetivos profissionais e a ausência de rolagem horizontal.

O ensaio `tests/weekly-glass-browser.cjs` passou com seleção de almirantes, encontro válido e bloqueado, agenda das Sete Lâminas e controles administrativos exclusivos em sessão controlada nos tamanhos de desktop e celular.

Na verificação Node que cobre contratos, talentos, forja, viagem, masmorras e boss semanal passaram 37 de 38 testes. A falha foi reproduzida separadamente com os arquivos de `origin/main` em `5eae66a089dfa7f0383f20db1e03fa6ee1958333`. É a asserção de intervalo de ataque de chefe em `tests/boss-dungeons.test.cjs`, linha 42, `p.attackSec >= baseProfile.attackSec / 2.25`. Nenhuma fórmula nem tolerância dessa verificação foi alterada neste lote.
