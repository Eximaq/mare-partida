# Complementos da revisão online — PR #449

A referência estrutural é o jogo online. O visual permanece no rebranding V4: superfícies escuras, molduras douradas e as fontes locais já integradas. Esta revisão continua na branch do PR #449.

## Alterações

| Área | Resultado |
|---|---|
| Tripulação | As oito abas ficam na horizontal, acima do conteúdo. A faixa rola lateralmente quando necessário; o conteúdo não vira uma coluna estreita ao lado das abas. A visão geral mantém o resumo do navio em uma coluna auxiliar no desktop e abaixo no celular. |
| Mercado dos Mares — ofertas | Busca e filtros em uma coluna vertical à esquerda. A grade de ofertas recebe a área principal; a ficha do item fica à direita no desktop e abaixo das ofertas em larguras intermediárias. |
| Mercado — Anunciar | Mantém a estrutura própria de seleção e publicação; a mudança da busca de ofertas não reposiciona este formulário. |
| HUD-014 — contratos profissionais | Os componentes da profissão e dos objetivos semanais recebem o mesmo acabamento V4 do quadro de contratos, incluindo progresso, conclusão, carregamento e nova tentativa. |
| HUD-069 — Meu Perfil / Personalizar | O online deixa de apresentar uma área vazia: mostra o estado de desenvolvimento já existente no cliente local. Isso não reintroduz a edição de classe ou facção. |
| HUD-078 — Expedição | O rodapé passa a usar a versão e o modo da sessão. Uma sessão online não aparece como DEMO LOCAL. Antes da inicialização, o HTML exibe apenas KAIZOKU IDLE. |

As alterações preservam comandos, permissões, saldos, preços, recompensas e saves. Os seletores de layout do Mercado são restritos à consulta de ofertas. Não foram criados novos sistemas de jogo nem duplicados os renderizadores existentes.

## O que faltava nas comparações

O relatório anterior não tinha uma imagem equivalente do PR para 56 das 82 referências. A auditoria do código em `f8f3ea9d8ae5b4a53b66d0d98bcc0f5c6569d9e2` encontrou 37 referências com implementação V4, 15 relacionadas às famílias cujo layout foi ajustado, um acabamento profissional a completar, um estado de desenvolvimento intencional e duas lacunas concretas. Ausência de captura não significa ausência de implementação. A tabela abaixo registra a cobertura de código, não uma aprovação visual de todos os estados.

| Referência | Tela | Tratamento nesta revisão | Implementação |
|---|---|---|---|
| HUD-003 | Forja — Fundir equipamentos | V4 existente; falta captura equivalente | [forge-ui.js](../forge-ui.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-004 | Forja — Fundir pérolas | V4 existente; falta captura equivalente | [forge-ui.js](../forge-ui.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-006 | Forja — Imbuir | V4 existente; falta captura equivalente | [forge-ui.js](../forge-ui.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-007 | Forja — Reforja | V4 existente; falta captura equivalente | [forge-ui.js](../forge-ui.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-008 | Forja — Desmontar | V4 existente; falta captura equivalente | [forge-ui.js](../forge-ui.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-009 | Forja — Reparar | V4 existente; falta captura equivalente | [forge-ui.js](../forge-ui.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-011 | Contratos — Semanais | V4 existente; falta captura equivalente | [contracts-board.js](../contracts-board.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-012 | Contratos — Jornada | V4 existente; falta captura equivalente | [contracts-board.js](../contracts-board.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-014 | Contratos — Profissionais | Acabamento profissional complementado | [game.js](../game.js) · [rebrand-adventure.css](../rebrand-adventure.css) · [tests/rebrand-adventure-browser.cjs](../tests/rebrand-adventure-browser.cjs) |
| HUD-015 | Mapa do Arquipélago | V4 existente; falta captura equivalente | [rebrand-adventure.css](../rebrand-adventure.css) · [voyage-ui.js](../voyage-ui.js) |
| HUD-017 | Masmorra de Chefes | V4 existente; falta captura equivalente | [boss-dungeon-ui.js](../boss-dungeon-ui.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-018 | Boss Semanal | V4 existente; falta captura equivalente | [weekly-boss-ui.js](../weekly-boss-ui.js) · [rebrand-adventure.css](../rebrand-adventure.css) |
| HUD-021 | Mercado — Anunciar | Família abrangida pelos ajustes de estrutura | [market-online-ui.js](../market-online-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-022 | Mercado — Minha Proposta | Família abrangida pelos ajustes de estrutura | [market-online-ui.js](../market-online-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-023 | Mercado — Minhas Vendas | Família abrangida pelos ajustes de estrutura | [market-online-ui.js](../market-online-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-024 | Mercado — Minhas Compras | Família abrangida pelos ajustes de estrutura | [market-online-ui.js](../market-online-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-025 | Mercado — comprar e propor | Família abrangida pelos ajustes de estrutura | [market-online-ui.js](../market-online-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-026 | Mercado — anúncio por leilão e lote | Família abrangida pelos ajustes de estrutura | [market-online-ui.js](../market-online-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-027 | Mercado — propostas, vendas e entregas | Família abrangida pelos ajustes de estrutura | [market-online-ui.js](../market-online-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-028 | Mercado — filtros, ajuda e estados | Família abrangida pelos ajustes de estrutura | [market-online-ui.js](../market-online-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-030 | Amigos — busca e lista | V4 existente; falta captura equivalente | [social-ui.js](../social-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-032 | Trocas — convites e histórico | V4 existente; falta captura equivalente | [social-ui.js](../social-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-034 | Amigos — primeiro acesso | V4 existente; falta captura equivalente | [social-ui.js](../social-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-036 | Grupo — Convites | V4 existente; falta captura equivalente | [party-ui.js](../party-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-037 | Grupo — Aventura | V4 existente; falta captura equivalente | [party-ui.js](../party-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-038 | Tripulação — requisitos de criação | Família abrangida pelos ajustes de estrutura | [crew-ui.js](../crew-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-039 | Tripulação — Minha profissão | Família abrangida pelos ajustes de estrutura | [crew-ui.js](../crew-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-041 | Amigos, perfil e comunicação no Canal do Porto | V4 existente; falta captura equivalente | [social-ui.js](../social-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-042 | Correio — entregas, resgate e histórico | V4 existente; falta captura equivalente | [social-ui.js](../social-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-043 | Trocas — oferta, travas, confirmação e comprovante | V4 existente; falta captura equivalente | [social-ui.js](../social-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-044 | Grupo — equipe, preparação e HUD compacta | V4 existente; falta captura equivalente | [rebrand-social.css](../rebrand-social.css) · [party-ui.js](../party-ui.js) |
| HUD-045 | Tripulação — criação, bandeira e entrada | Família abrangida pelos ajustes de estrutura | [crew-ui.js](../crew-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-047 | Tripulação — Profissão e Missões coletivas | Família abrangida pelos ajustes de estrutura | [crew-ui.js](../crew-ui.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-048 | Tripulação — Navio e Tesouraria | Família abrangida pelos ajustes de estrutura | [rebrand-social.css](../rebrand-social.css) · [crew-ui.js](../crew-ui.js) |
| HUD-049 | Tripulação — Loja e Recrutamento | Família abrangida pelos ajustes de estrutura | [rebrand-social.css](../rebrand-social.css) · [crew-ui.js](../crew-ui.js) |
| HUD-050 | Grupo e Tripulação — confirmações e estados | Família abrangida pelos ajustes de estrutura | [rebrand-social.css](../rebrand-social.css) · [crew-ui.js](../crew-ui.js) · [game.js](../game.js) |
| HUD-051 | Loja de Kairoseki — ajuda, compra e retorno | V4 existente; falta captura equivalente | [game.js](../game.js) · [rebrand-social.css](../rebrand-social.css) |
| HUD-052 | Mercador do Porto | V4 existente; falta captura equivalente | [rebrand-character.css](../rebrand-character.css) · [game.js](../game.js) |
| HUD-054 | BETA — pacote de apoio | V4 existente; falta captura equivalente | [apps/account-client/game-ui.js](../apps/account-client/game-ui.js) · [rebrand-character.css](../rebrand-character.css) |
| HUD-056 | Aparência — requisito de VIP | V4 existente; falta captura equivalente | [game.js](../game.js) · [rebrand-character.css](../rebrand-character.css) |
| HUD-057 | Inventário — aba Visual | V4 existente; falta captura equivalente | [game.js](../game.js) · [rebrand-progression.css](../rebrand-progression.css) |
| HUD-060 | Haki — árvore (estudo de laboratório) | V4 existente; falta captura equivalente | [rebrand-progression.css](../rebrand-progression.css) · [tests/rebrand-character-browser.cjs](../tests/rebrand-character-browser.cjs) |
| HUD-062 | Compêndio de Espadas | V4 existente; falta captura equivalente | [rebrand-progression.css](../rebrand-progression.css) |
| HUD-063 | Hierarquia dos Mares — Marinha | V4 existente; falta captura equivalente | [rebrand-progression.css](../rebrand-progression.css) · [tests/rebrand-character-browser.cjs](../tests/rebrand-character-browser.cjs) |
| HUD-064 | Hierarquia dos Mares — ranking global | V4 existente; falta captura equivalente | [rebrand-progression.css](../rebrand-progression.css) · [tests/rebrand-character-browser.cjs](../tests/rebrand-character-browser.cjs) |
| HUD-065 | Hierarquia dos Mares — ranking de tripulações | V4 existente; falta captura equivalente | [rebrand-progression.css](../rebrand-progression.css) · [game.js](../game.js) · [tests/rebrand-character-browser.cjs](../tests/rebrand-character-browser.cjs) |
| HUD-068 | Meu Perfil — Mural | Estado de desenvolvimento existente | [rebrand-character.css](../rebrand-character.css) · [player-hub.js](../player-hub.js) |
| HUD-069 | Meu Perfil — Personalizar | Estado vazio online corrigido | [rebrand-character.css](../rebrand-character.css) · [player-hub.js](../player-hub.js) |
| HUD-070 | Jornal do Morgan — Bem-vindo | V4 existente; falta captura equivalente | [player-hub.js](../player-hub.js) · [player-hub.css](../player-hub.css) |
| HUD-071 | Jornal do Morgan — Atualizações | V4 existente; falta captura equivalente | [player-hub.js](../player-hub.js) · [player-hub.css](../player-hub.css) |
| HUD-073 | Configurações — Áudio | V4 existente; falta captura equivalente | [player-hub.js](../player-hub.js) · [rebrand-character.css](../rebrand-character.css) |
| HUD-074 | Configurações — Gráficos | V4 existente; falta captura equivalente | [player-hub.js](../player-hub.js) · [rebrand-character.css](../rebrand-character.css) |
| HUD-075 | Configurações — Interface e controles | V4 existente; falta captura equivalente | [player-hub.js](../player-hub.js) · [rebrand-character.css](../rebrand-character.css) |
| HUD-076 | Configurações — Acessibilidade | V4 existente; falta captura equivalente | [player-hub.js](../player-hub.js) · [rebrand-character.css](../rebrand-character.css) |
| HUD-077 | Poções automáticas | V4 existente; falta captura equivalente | [index.html](../index.html) · [rebrand-character.css](../rebrand-character.css) |
| HUD-078 | Expedição — painel interno | Identificação online corrigida | [rebrand-character.css](../rebrand-character.css) · [index.html](../index.html) · [ui-system.js](../ui-system.js) |

## Validação desta revisão

- Passaram 20 verificações focadas de perfil, contratos, grupo e elo da tripulação. O caso de Personalizar reproduziu a área vazia online antes da correção e passou depois dela.
- Passaram a análise sintática de `game.js`, `player-hub.js` e do novo roteiro de navegador, além de `git diff --check`.
- O build local não pôde ser concluído no checkout parcial: faltam os PNGs do pacote `tools/paper-doll-96-v3/assets`. Isso não constitui resultado de build do checkout completo.
- A execução local do Chromium ficou indisponível: não há binário instalado e o download padrão retornou HTTP 403. Nenhuma captura nova local foi declarada aprovada.
- O workflow existente **Central do Navegante HD** agora executa `tests/rebrand-social-layout-browser.cjs` e guarda evidências com a etiqueta `preserve-evidence` do PR. O roteiro usa os renderizadores reais e a ordem real dos CSS de `index.html`, com respostas de servidor demonstrativas, em 1440, 900 e 390 pixels. Confere abas horizontais, filtros laterais, seleção de oferta, busca, Anunciar e contratos profissionais. As capturas são de componentes com dados controlados, não do servidor online.

Comandos locais:

```sh
node --test tests/player-hub.test.cjs tests/contracts-board.test.cjs tests/party-ui.test.cjs tests/crew-elo-ui.test.cjs
node --check game.js
node --check player-hub.js
node --check tests/rebrand-social-layout-browser.cjs
git diff --check
```

Execução visual em ambiente com Chromium:

```sh
MARE_QA_DIR=/tmp/mare-captain-hd/rebrand-complementos node tests/rebrand-social-layout-browser.cjs
```

As evidências históricas dos outros relatórios correspondem aos commits ali indicados. A nova geometria deve ser lida junto às capturas e ao resultado do workflow desta revisão; não foi repetida uma suíte visual de todas as 82 referências.
