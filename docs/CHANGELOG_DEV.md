## 5/12/2026 — Profissões no Quadro de Contratos (PR #451)

## Seletores do Mercado e resgate de missões individuais

- Mercado usa o seletor de vidro da HUD em todos os formulários. As abas ocupam uma linha com rolagem horizontal quando necessário.
- O cliente valida os IDs individuais diários e semanais pelo catálogo de contratos. O servidor mantém o controle de progresso, resgate e recompensas.
- Cobertura adicionada aos testes existentes de contratos e layout do Mercado.

O Quadro de Contratos deixa de empilhar o perfil profissional e a lista da semana no desktop. A regra de largura integral do painel antigo passa a valer apenas para o layout sem o perfil lateral. No celular, os controles Minha profissão e Contratos dão acesso aos dois painéis. Nível e XP ficam em destaque dourado, e o bônus ativo e contratos concluídos ganham contraste em verde. A alteração parte de `a2ff79591` e dispensa migração de dados.

A comparação no Chromium reproduziu o recorte em 1440 × 950 e confirmou o cartão inteiro após a correção. A verificação também cobre o desktop em 1366 × 768 e o painel Minha profissão em 390 × 844. O teste com respostas controladas confirma que o Quadro carrega os dados profissionais e mantém os contratos da jornada após a troca de aba. A suíte de Elo confere a previsão de pontos nos detalhes das missões e o crédito efetivo em Concluídas.

## 4/12/2026 — Tipografia e panorama de God Valley no PR #449

A fonte dos títulos, rótulos e contadores foi ajustada às referências das guerras e das quatro janelas de personagem revisadas. God Valley exibe mais da costa e dos acampamentos com um novo enquadramento do panorama disponível. Base da revisão `8026c754b`.

As [capturas de antes e depois e os testes](rebranding-v4.md#tipografia-e-panorama-de-god-valley) registram as versões desktop e celular.

## 4/12/2026 — Fidelidade visual do rebranding no PR #449

Refinadas as duas abas de God Valley e as duas de Guerra dos Reinos. Coby, requisitos de Haki, Meu Perfil e Configurações ganharam proporções e acabamento mais próximos das pranchas. A branch parte de `26750b6a2` e a atualização é visual, sem migração de saves.

As capturas de antes e depois, os testes executados e as diferenças restantes estão na [matriz do rebranding V4](rebranding-v4.md#revisão-visual-de-4-de-dezembro-de-2026).

## Impel Down e ranking do Boss Semanal

- O andar passou a determinar os atributos da prisão. A curva geométrica por faixas mantém HP, ataque, defesas, velocidade e precisão crescentes, inclusive ao sair de um andar de chefe. A identidade, os marcos e o requisito do nível 200 para o último andar foram preservados.
- Monstros dos mapas e de Impel Down aplicam fator de ataque 1,6 em lugar de 0,8 antes da mitigação. Chefes semanais e de masmorra mantêm o fator anterior.
- O ranking de dano ao chefe semanal aparece durante o encontro oficial e mostra até dez participantes ordenados pelo dano efetivo. Entre os elegíveis à vitória, os dez primeiros do ranking recebem +1 ponto percentual em cada um dos dois sorteios existentes (Rank B e Haki).
- O servidor mantém pontos de atributo e pontos de talento independentes. Subir de nível concede pontos de atributo. Novos pontos de talento vêm do resgate de conquistas.

## Recargas e alcance das habilidades

- Dicas, barra de habilidades e painel do personagem exibem segundos inteiros, arredondados para cima. A duração de combate mantém a precisão. Descrições de itens e efeitos mostram a distância em passos.
- Recargas-base do Mago passam de 7/14 para 6/11 s, do Curandeiro de 10/16 para 8/13 s e do Ciborgue de 12/15 para 10/13 s. Cliente e servidor usam a mesma fórmula para os bônus de fruta, facção e Destreza. Recargas que já estão em andamento conservam o tempo restante.

## 01/12/2026 — Oferta de Coby e saldos na HUD móvel

Base `ac8b1422a`, PR #415. O acesso à oferta fica abaixo do BETA. A compra custa 1.000.000 de Berry e entrega um Visual Completo negociável. Berry, Kairoseki e VIP voltam ao perfil compacto do celular. [Implementação e verificação](VISUAL-COMPLETO-COBY.md).

## 01/12/2026 — Poções automáticas, conversas e desmontagem

Base `ebd793cd5`, branch `feature/pocoes-chat-combate-desmontagem`. Acrescenta a engrenagem de poções Q/E com recarga autoritativa compartilhada, respostas e menções por canal, seleção da Forja por raridade e nova curva de ataque dos monstros. A migração `0093` preserva mensagens e preferências já registradas.

[Medições de combate, compatibilidade e testes](POCOES-CHAT-COMBATE-FORJA.md).

## 30/11/2026 — Vidro preto, chat, títulos e recompensas

- Compacta os canais do porto, lista títulos em Meu Perfil e adiciona ações sociais a personagens e remetentes no chat.
- Acrescenta o canal privado de Tripulação, a arte de agradecimento e o cursor fornecidos.
- Ajusta Jornada, fusão, drop e contribuição dos equipamentos.
- [Regras, migrações e validação](HUD-SOCIAL-E-RECOMPENSAS.md).

## 30/11/2026 — Cadência, ameaça da caçada, Impel Down e aparência VIP

- Ajusta as escalas de atributos, limita o básico a 2/s e calibra a ameaça da caçada separadamente da prisão.
- Impel Down aumenta a pressão a partir do andar 76. O andar 100 exige nível 200.
- Exige VIP ativo e Lobby para editar a aparência. Uma barra verde junto às habilidades acompanha a preparação.
- [Fórmulas, ensaios e projeção](BALANCEAMENTO-COMBATE-E-APARENCIA.md).

## 29/11/2026 — Combate HD, jogadores remotos e Jornal do Morgan

## 29/11/2026 — Ataques HD prontos antes do golpe

- Os clipes da direção e da arma atuais são preparados em segundo plano. O relógio da ação só começa com a animação disponível.
- O cliente online prepara o combate antes de confirmar viagem, habilidade, caçada, grupo ou arena. A simulação autoritativa e as regras de dano foram preservadas.
- A preparação reduz trabalho repetido e divide o orçamento de composição entre o personagem e os vizinhos.
- Cache vazio no Chromium: adaga #12 e Ciborgue #118 desenharam o clipe correto desde o primeiro quadro. Ataques repetidos nas quatro direções fizeram zero novas solicitações de ZIP e zero recomposições.


Base `60115c2f`, branch `fix/combate-visual-e-jornal`. As adagas #12 e #13 no Sul agora montam roupas e estilos de cabelo e olhos para pele Clara. O mapa usa o mesmo compositor e o manifesto aprovado da bancada para o personagem local e para os demais jogadores. A preparação exibe a primeira pose HD pronta e mantém uma pose compatível durante as transições. Os pacotes HD já verificados são compartilhados com descarte limitado por memória.

O Jornal do Morgan passa a receber publicações gerais do servidor. Lotes antigos podem ser importados pela identificação de origem e recompensa, preservando anexos e recibos no Correio. [Carregamento e medidas](CARREGAMENTO-E-RENDERIZACAO-HD.md) · [Publicações e migração do Correio](CENTRAL-NAVEGANTE-HD.md).

## 28/11/2026 — Compêndio de Espadas

Base `36185051`, branch `feature/mapa-conchas-previa` (PR #402). A galeria usa a referência de vidro preto do proprietário, com ranks selecionáveis, progresso de fragmentos por espada e botões para cada estado. As chances de drop saíram da HUD. As 40 imagens existentes continuam na galeria.

Bônus por espada ativa nos cinco atributos: E +0,5%, D +0,75%, C +1%, B +1,5%, A +2% e S +3%. O cliente e o servidor derivam o bônus a partir das ativações salvas. O carregamento reconhece a revisão anterior de combate. [Tabela e verificação](DESAFIO-SETE-LAMINAS.md).

## 28/11/2026 — Caminhada dos monstros e aba Visual

Base `571e46d6`, branch `feature/mapa-conchas-previa` (PR #402). A patrulha neutra volta ao navegador, à caçada online e à Party, com destinos alcançáveis, pausas e retomada após a perseguição. Os pontos de renascimento continuam registrados no mesmo slot. A aba Visual exibe a coleção sem o botão de resgate inicial.

A versão anterior dos combates é reconhecida sem alterar HP, posições ou ataques pendentes. Validação no Chrome registrou deslocamento dos 270 monstros comuns em 37 mapas, mantendo neutralidade, perseguição e respawn. O mesmo ensaio abriu a coleção Visual. [Regras da patrulha](REBALANCEAMENTO-MONSTROS.md) e [coleção visual](COSMETICOS-VISUAL.md).

## 28/11/2026 — Validação do Visual Completo do Luffy (PR 398)

Base `663ce1cf`. O seletor reaproveita as variantes por classe e empunhadura, com um clipe base da classe para armas sem registro. O manifesto native96 foi atualizado e as verificações de catálogo, Conchas, viagem e continuidade visual foram alinhadas ao comportamento atual. Os índices de itens, saves, sprites e regras de combate são compatíveis com a versão anterior. [Detalhes](VISUAL-COMPLETO-LUFFY.md)

## 04/11/2026 — Personagem visível ao conjurar Akuma no Mi

- Branch `fix/akuma-player-visibility`, base `47d41506` (PR244 integrado).
- Corrigida troca temporária de guarda-roupa em `game.js`/`paper-doll-96-lobby.js`: a pose sem arma é pré-composta no bundle equipado e selecionada sem mutar inventário ou aparência.
- Atualizada a revisão native96 em `tools/paper-doll-96-v3/player-pack.json`; sem novos assets ou gerações.
- Regressão de navegador: 56 casts, 448 quadros, M/F, quatro direções, sete classes, pose online, zero pixels ausentes e zero recargas de fontes durante o cast. Antes da correção, o primeiro quadro retornava zero pixels.
- Node: 38 testes pertinentes aprovados, além dos contratos lobby96 e demais armas. Build Pages e integridade da release aprovados. Captura local fora do repositório: `mare-akuma-visibility-evidence/akuma-cast-visible.png`.
- Saves, regras de combate, efeitos, Beri e Zoans preservados. Sem teste em servidor remoto; adapter visual online validado isoladamente. Rollback: reverter este commit por PR.

## 04/11/2026 — 56 equipamentos PixelLab e camadas por slot

Branch feature/equipment-56-native, base f4cfbbe1 (PR238 preservado). 56 itens append-only (129–184), 56 ícones transparentes 128×128 e 80 encaixes nativos M/F. Cintos e capas perdem somente a contribuição visual, inclusive antigos; mantos de torso permanecem visíveis. 19 testes Node, 2 TypeScript, 4.992 quadros no Chrome e comparações com zero pixels de diferença na região do avatar antes/depois de equipar e recarregar. Pacote estático validado. [Arquivos, regras, custo PixelLab e limites da validação](art/equipment-56/README.md).

## 03/11/2026 — Ilha dos Anjos, Satori e ambiente

Skypiea 75–80 integrada com o mapa existente, Satori normal Nv.77 e Walking/Attack nas quatro direções. Nuvens decorativas móveis, transponíveis e à frente; buracos sob elas preenchidos com upperTerrain nativo. Pool leve de vento azul e poeira dourada em Alabasta. Paisagem da HUD gerada no ChatGPT. 14 testes Node, Chrome e build estático aprovados. [Fontes, arquivos, validação e limites](SKYPIEA.md).

## 02/11/2026 — Nove chefes reais nas masmorras

Integração dos nove personagens existentes na conta PixelLab atual, com Walking/Attack/Hurt, níveis 10–90, escala visual revisada e atributos comuns do próprio nível ×2,5. Alvida/Morgan preservam cinco fragmentos E, XP/Berry e resgate único; os sete seguintes registram vitória sem inventar recompensas. HUD vertical, retratos HD e carregamento somente do chefe em uso. Sem geração nem consumo de créditos. [Origem, IDs, proporções, tabela numérica, testes e limites online](NINE-DUNGEON-BOSSES.md). Branch feature/nine-dungeon-bosses, base inicial 8362794; PRs #204/#206 integrados em fa2b0ce, com assinatura do motor autoritativo preservada e teste de recuperação de batalha antiga.

## 01/11/2026 — Confirmações, menus, fragmentos e avisos compartilhados

Fragmentos E–S corrigidos; resumos de consumo/resultado/risco; listas abertas no material aprovado; fila compacta de recebimentos com ícones reais. Preservação verificada de 82 estados × 14 superfícies da HUD. Branch feature/hud-shared-standardization integrada à main 4fd85f9 após o merge do #203. Operações online preservam autoridade, versão e replay do servidor; 98 testes de fundação e regressão Chromium online aprovados. [Auditoria, arquivos, testes e compatibilidade](HUD-SHARED-STANDARDIZATION.md).

## 01/11/2026 — Haki, compactação das HUDs e encaixes de patentes

Controles ativos do Haki no topo; árvores conectadas e painel único de investimento. Forja com 38,6% menos área e prévia de atributos próxima. Revisão de 20 telas/estados e preservação das âncoras de chat/menus/barras. Encaixe proporcional dos símbolos dos 32 patamares nas quatro facções. Sem alteração de servidor, saves, economia ou combate. [Medidas, arquivos, testes, compatibilidade e pendências](HUD-DENSITY-HAKI.md). Branch `feature/haki-hud-density`, base inicial `02d409b`.

## 31/10/2026 — Refino do inventário e ícones HD (PR 172, em revisão)

Reconstrução PixelLab Pro de 102 ícones e componentes dourados; tipografia local Alegreya SC/Sans, atributos legíveis, rótulos compactos sem sobreposição e ações Equipar/Bloquear/Vender diretamente/Forja. Mercado/Cofre ocultados. Custos: 390 gerações. Sem mudar saves ou sprites de combate. Dez entradas Node, testes de inventário em fonte/dist e HUD passaram; build Pages aprovado. [Fontes, arquivos, testes e limites](INVENTORY-HD-REFINEMENT.md).

## 31/10/2026 — Yami e Mera Rank S

- Duas frutas S append-only, três slots, auras passivas e seis habilidades integradas ao controlador avançado existente. PNG/JSON fornecidos preservados: 26 arquivos, 361 quadros.
- Proporções aprovadas: tamanho/alcance Yami −40%; tamanho/contato Hibashira +40%. Âncoras das auras, desenho do pilar e contato de chão de Liberation revisados em navegador.
- Regras, parâmetros iniciais, validação, compatibilidade e rollback em [RANK-S-YAMI-MERA.md](RANK-S-YAMI-MERA.md). Branch feature/rank-s-yami-mera, base c24f885. Evidências e dados de QA fora do repositório.

## 31/10/2026 — HUD de personagem em pergaminho

- Painel fornecido pelo proprietário integrado ao perfil compacto, com HP/energia/XP dinâmicos e cartaz expansível. Nome em Alabasta Pirate local; caracteres ausentes preservados pela fonte de apoio.
- Bounty fixo em 0 e Em breve, independente das moedas. Retratos reutilizam o renderer existente; saves e regras de jogo preservados.
- Validação responsiva, teclado, Haki, atributos, transição, reload e build documentados em [CHARACTER-PARCHMENT-HUD.md](CHARACTER-PARCHMENT-HUD.md).

# 30/10/2026 — Sprites atuais: propriedade exclusiva, falhas e cache

- Base f095720 (merge PR157), branch fix/current-player-sprite-ownership. Diagnóstico completo e regras vigentes em [SPRITES-ATUAIS-FONTE-UNICA.md](SPRITES-ATUAIS-FONTE-UNICA.md).
- Confirmados e retirados do jogador: três instâncias antigas (catálogo mais review84), cadeia native96→review84→modular/class84/faction56, queries de opt-out/DEV, editor antigo e preloads de corpos Zoan antigos. Metadados de combate, NPCs, efeitos e bancadas históricas preservados.
- Humanos usam exclusivamente o compositor native96 em criação/editor/retrato/inventário/mundo/combate. Formas atuais usam exclusivamente SpriteCombatV2. Atraso deixa transparência temporária; falha gera aviso e diagnóstico limitado, sem imagem substituta nem loop de rede. Timings Tori/Uma/Inu continuam9×12fps/contato4 sem ler o tamanho de imagens antigas.
- Release derivada dos manifests existentes:978 PNGs e dimensões, fingerprint estável em checkout Windows/Linux, módulos/imagens versionados, bloqueio de paths fora da lista/dimensões inválidas e proteção contra promessas atrasadas. Build valida release antes de reconstruir dist. Nenhum PNG ou animação redesenhado; nenhum crédito PixelLab consumido.
- Arquivos: game.js; character-appearance.js; combat-registry.js; paper-doll-96-lobby.js; sprite-combat-v2.js; zoan-art.js; neko/ushi/wolf/ryu/hoya-system.js; rank-c-expansion.js; dev-tools.js; index.html; ui-preview.html; ui-hud.css; tools/build_pages.py; novo tools/player96_release.py; tools/paper-doll-96-v3/player-pack.json. Testes novos current-player-release/current-player-sprites, player_sprite_ownership_browser e player96_release_test; atualizados headgear-visibility/headgear_visibility_browser, paper-doll-96-lobby/paper_doll_96_lobby_browser, neko-system, render-depth-collision-sprite-loading, pages_cache_browser, sprite_combat_v2_browser e zoan_scale_walk_browser. Workflows paper-doll-96-lobby/paper-doll-visual e README/rotas/guias anteriores atualizados com a política que os substitui.
- Testes reais já concluídos:183 testes Node na suíte aplicável (zero falhas), incluindo timing sem imagens;3 testes Python de release; sintaxe24 módulos/testes; build_pages; cache Pages113 recursos sem solicitar game.js obsoleto, save preservado; aparência com confirmação/rollback/persistência e seis viewports; capacetes480 poses,480 independências do cabelo e480 restaurações, sem problemas; inventário M/F com bandana/capacete,10 toggles rápidos, reload e falha de storage; lobby192 comparações pixel a pixel,28 perfis,48 prévias de ataque, oito viewports, limites48 imagens/2 bundles/8 previews/6 cargas; armas24+20 lutas,40 abates fixture,103 naturais nas cinco classes adicionais e desarmado; SpriteCombatV2:26 personagens,1.410 poses, HP/Hurt/skills/saves, zero requisições dos corpos antigos; oito formas/4 direções/4.608 amostras de caminhada; transições reaisT nos dois sentidos,17 quadros, equip/desequip e reload.
- Carregamento: ensaio com manifesto atrasado, menu/entrada na caça ainda operacionais; quatro flags antigas preservam feminino/violeta; PNG404 e PNG antigo com dimensões incorretas ficam transparentes e diagnosticados, uma requisição por arquivo quebrado, reload recupera; promessa antiga falhando não sobrescreve a aparência nova. Zero requisições do antigo corpo humano nos casos validados.
- Evidências de30/10/2026 guardadas fora do repositório, em Mare-Partida-Bases-Personagens/Sprint-Sprites-Atuais: previews/release, lobby, headgear, helmet-materials, armas e capturas manuais de criação/lobby/inventário. Nenhum save ou evidência em massa incluído no commit. Avaliação manual em sessão própria do agent-browser, também na saída dist; sem exceções da página. Amostra curta de transformações: mediana16,7ms e heap38MB (amostra local, não benchmark de produção).
- Compatibilidade: saves/atributos/inventário preservados; aparência sem confirmação fica em rascunho; defaults legados válidos; cabelo e ocultação do capacete mantidos. Equipamento sem arte atual é identificado e não recebe peça fictícia. Esta sprint não gera essa arte. Nenhum service worker ativo ou sobrescrita por NPC foi confirmado como causa.
- CI: bancadas históricas isoladas permanecem. Testes antigos que exigiam o jogador84 no jogo raiz foram arquivados no workflow e substituídos pela cobertura current/native96; os arquivos históricos não foram apagados. Regressões futuras devem usar a fonte atual e passar pela validação de release.
- Rollback: reverter o commit por PR; não apagar saves nem usar force-push. Retornar à versão anterior também retorna às cadeias de fallback documentadas. Pendências: acompanhamento dos checks remotos após o push; revisão artística de novos itens permanece fora do escopo.

# 30/10/2026 — Seleção de facções: emblemas HD e Marinha

- Base 6268c16 (merge PR156), branch feature/faction-selection-emblems. Os quatro sprites dos cards da Etapa 01 foram substituídos pelos recortes da imagem definitiva fornecida pelo proprietário, na ordem existente: Exército Revolucionário, Pirata, Marinha e Governo Mundial.
- Quatro PNGs de 912×912 com transparência real, recorte nativo, bordas preservadas e exportação sem perdas. Pixels RGB visíveis comparados à fonte: zero diferenças. Nenhuma geração PixelLab ou crédito consumido. Procedência e recortes em assets/ui/faction-emblems/source.json; detalhes em docs/FACCOES-EMBLEMAS-HD.md.
- Nome compartilhado exibido alterado para Marinha/MARINHA; ID marine, saves, cargos, itens, sprites antigos, bônus, classes e personalização preservados. CSS exclusivo dos emblemas mantém a imagem quadrada e centralizada no espaço anterior, sem aumentar os cards.
- Teste de navegador observado falhando antes da implementação e aprovado depois, na fonte e em Pages: oito resoluções, layout comparado à base, transparência, associação, seleção, hover, teclado, quatro facções salvas e navegação pelas três etapas. Quinze testes Node focados e regressão histórica de sprites/movimento/saves nas quatro facções aprovados. Novo job factionSelection; evidências fora do Git.

# 30/10/2026 — Sprint 3: Sua Aparência

- Base 4ea153f, branch feature/character-appearance-step3, dependente do PR155 (Sprint 2). Fluxo facção/nome → classe → aparência → confirmação. Voltar conserva o rascunho; confirmação grava o candidato antes de substituir o personagem vivo. Falha de armazenamento preserva os dados anteriores. A edição existente de classe/facção conserva o equipamento e também confirma a aparência.
- character-appearance.js compartilha estado versionado, validação, paletas e controles entre criação e Personagem → Aparência. Dois gêneros, 12 penteados de catálogo mais original/sem cabelo, dez cores de cabelo, cinco modelos de olhos, seis cores de íris, pele Natural e oito tonalidades. Gênero não altera classe ou atributos. Nenhum seletor novo de roupa, raça, voz, cicatriz ou acessório.
- Prévia com o compositor nativo existente, quatro direções, setas/seletores/paletas acessíveis, foco entre etapas e layout móvel. O rascunho usa um clipe, caches limitados e nenhuma gravação automática. appearance96 persiste os cosméticos; saves antigos mantêm o visual anterior até confirmar. Fallback antigo sincroniza cabelo preto/sem cabelo; DEV e ensaio temporário conservam isolamento.
- PixelLab Pro Flash: dois cabelos (Coque alto/Afro arredondado) e dois modelos de feições (Amendoado/Atento), piloto validado antes da expansão. Custo confirmado 24 gerações, saldo 1615,36 → 1591,36. 32 camadas PNG novas nos encaixes nativos, com Oeste espelhado de Leste. Sem alterar os PNGs anteriores. Procedência e instruções de expansão em docs/PERSONAGEM-APARENCIA-96.md.
- O proprietário identificou pele incorporada ao coque, pintada de roxo. A limpeza inicial de fragmentos não identificava essa matte. Foram separados testa, orelhas e pescoço, inclusive sombras castanhas, nos dois cabelos novos; a pele vem da cabeça canônica. Regressões reproduziram a testa roxa e a sombra na orelha antes da correção. Cores dos olhos usam índices de íris próprios e não alcançam pele, esclera ou contornos.
- Verificação local: 170 testes Node; build Pages/portal e quatro testes Python aprovados; testes de cache no navegador aprovados. Inventário nos dois corpos, lobby com 28 perfis, fallback84 e combate padrão das sete classes aprovados (44 confrontos, 40 abates de fixtures e 103 abates de auto-caçada acelerada nas demais classes). Resultados e limites no documento da sprint.
- Capacete visível continua ocultando o penteado sem apagar escolhas; ocultar/desequipar restaura estilo e cor. Testes novos de fluxo/persistência e de 480 poses, revisão visual em navegador, seis resoluções, alternância rápida e teclado. Testes históricos de criação atravessam a nova etapa e confirmação; fixtures padrão usam o gênero persistido. Novo job appearance96 na CI, sem evidências/saves no Git.

# 30/10/2026 — Sprint 2: capacetes, cabelo e visibilidade

- Base ed73c27 (merge PR154), branch feature/headgear-visibility. Política compartilhada em headgear-visibility.js; Capacete do Corsário (ID19) oculta todo cabelo, Bandana (ID18) preserva o penteado e modelos futuros podem definir hairOcclusion/hideHair. Nenhum PNG alterado, nenhuma geração PixelLab ou crédito consumido.
- Botão de olho no canto inferior direito da prévia do personagem no inventário, conforme ajuste do proprietário. Estados visível/oculto, tooltip, aria-pressed, foco, Enter/Espaço e área de toque. Regra do atalho global não bloqueia mais a ativação por Espaço nesse controle. Estilo específico evita comprimir o SVG com o padding geral dos botões.
- preferences.hideHeadgear é exclusivamente cosmético, lido por booleano estrito. Gravação precede a troca do estado vivo; falha de storage preserva o visual anterior. Equipamento, mochila, bônus, raridade, refino e atributos permanecem iguais; preferência continua após reload e transições. Os dois estados prontos compartilham a base do conjunto e permitem alternância imediata.
- O proprietário autorizou expressamente 96 px como visual padrão. player-pack.json separado vincula a liberação aos materiais/armas atuais; manifests históricos continuam de estudo. Query paperDoll96=0 mantém o fallback de 84 px e DEV não ativa 96 implicitamente. Formas Zoan preservadas. Criação/editor existentes usam a base atual e respeitam cabelo preto/sem cabelo e roupa-base; não foi criado um menu completo de personalização. Cache dos módulos dinâmicos recebe revisão própria.
- Auditoria visual: 480 poses nos dois corpos, quatro direções, Idle/Walk e seis gestos. Capacete independente do penteado/cor, oculto igual ao estado sem item e bandana preservando cabelo em 480 casos de cada critério, sem violações. Prévias comparativas em quatro direções e capturas desktop/móvel fora do Git.
- Inventário real: IDs18/19 nos dois corpos; equipar/retirar, dez alternâncias rápidas por caso, atributos/equipamento/mochila imutáveis, reload e rollback de storage. Posição verificada em 1366 e 393 px, SVG sem compressão; teclado e fallback/DEV cobertos. Auditoria axe-core da área do personagem: zero violações.
- Regressões locais: 163 testes Node, quatro testes Python de Pages/portal e build estático aprovados; lobby com 192 comparações de pixels, 28 perfis, 48 prévias, oito viewports, fallback e cache limitado; estrutural com 106 poses/1.908 capas sem violações; fallback de 84 px normal aprovado. Combate no padrão de 96 px: 20 confrontos, 20 abates de fixtures, retorno desarmado e 100 abates com spawns/IA nativos, 20 por classe, sem mortes. A auto-caçada usa simulação acelerada com data acompanhando a física, sem afirmar FPS real. Regressão adicional das 12 lâminas no padrão de 96 px: 24 confrontos e 20 abates de fixtures aprovados. CI recebe job headgear96 e tem resultado independente.

# 30/10/2026 — Armas PixelLab das demais classes

- Base 47f68fe (PR153), branch feature/weapons-other-classes-96. Dez armas existentes de Lutador, Atirador, Ciborgue, Estrategista e Curandeiro completam 22 itens nas sete classes do ensaio de 96 px. IDs 2/3, 4/5, 14/15, 16/17 e 31/32; [escopo, origem e reutilização](PAPER-DOLL-96-ARMAS-DEMAIS-CLASSES.md).
- Dez fontes equipadas e seis vistas South/North geradas/refinadas no PixelLab AI Pro, com transparência binária e margem 128, sem reduzir a arte. Compasso e relicário receberam novos designs Pro e sprites derivados deles após reprovação das primeiras propostas. Custo confirmado de 190 gerações (15 Create Pro e 4 Edit Pro); Workbench gratuito.
- Reutiliza gestos, pivôs e compositor anteriores. Punhos seguem o antebraço; manopla usa ataque desarmado; focos seguem a mão de canalização. Cajado usa a mão livre na frente e distante no perfil, com inclinação estável, evitando cobrir o rosto. Rifle, pistola e canhão têm vistas direcionais próprias. West espelha a composição East.
- Correções encontradas durante a revisão: peça distante atravessava cabelo/roupa por considerar somente o corpo neutro; máscara de cabeça removia a manopla sobre a palma levantada; cajado central cobria o rosto. Oclusão agora considera o personagem efetivamente vestido e recupera somente pixels nativos de mão realmente visíveis. Auditoria ampliada com cobertura de palma e contraprova de cajado sobre o rosto; o detector genérico anterior não cobria esses casos.
- Origem de projétil/feixe usa a ponta efetivamente composta no quadro 4; HP continua mudando na chegada/aquecimento existente. Nenhuma alteração de IDs, atributos, drops, alcance, tempos, saves ou PNGs de corpo, cabelo, rosto e roupa. As 12 lâminas anteriores e seus hashes permanecem iguais; efeitos somente Ame70/Trevas74.
- Validação local: 162 testes Node, quatro testes Python de Pages/portal e reconstrução estática aprovados. Contrato novo com 1.200 poses, 1.440 contatos e 240 casos de vistas; navegador com 16 materiais/vistas, 1.497 rotações, 2.400 composições e 800 espelhamentos, sem violações nos critérios medidos. Regressão das lâminas com 2.204 rotações, 2.880 composições, 960 espelhamentos e 24 confrontos/20 abates de fixtures aprovados.
- Lobby: 192 comparações de pixels, 28 perfis, 48 prévias de ataque e oito viewports aprovados; cache 48 imagens/2 bundles/8 prévias, pico de seis cargas. Isolamento de saves, fallback e zero requisições96 sem opt-in preservados. Auditoria estrutural: 106 poses e 1.908 casos de capa, sem violações; personagem normal com criação, aparência, reload, equipamento e isolamento DEV aprovado.
- Combate novo: 20 confrontos nos dois corpos, emissores no quadro 4 e dano na chegada, 20 abates de fixtures e retirada para ataque desarmado aprovados. Auto-caçada com spawns/IA nativos, sem criar monstros ou reduzir HP: 20/20/20/22/20 abates por Lutador/Atirador/Ciborgue/Estrategista/Curandeiro (102 no total), sem mortes, com XP e limites de cache preservados. Simulação acelerada avança Date.now junto à física, respeitando o respawn por data; não é uma medição de FPS em tempo real.
- Prévias finais de ícone → sprite Pro → masculino → feminino, quatro direções e oito quadros de ataque por item, sem luvas cosméticas. Materiais e contrato salvos também na base artística local reutilizável. Capturas, prompts e recibos ficam fora do Git; CI possui job separado e artifacts. Produção continua opt-in por ?paperDoll96=1. PR153 ainda aberto na preparação desta entrega; integrar a dependência antes de concluir o merge desta sprint.

# 30/10/2026 — Sprint1: armas PixelLab96 e empunhadura

- Base be2bad9 (merge PR152), branch feature/weapons-96-integration. Doze armas existentes de Espadachim/Gatuno, dois corpos, quatro direções e movimentos Idle/Walk/Attack; equipamento real no lobby e na caçada do opt-in paperDoll96=1. IDs, ícones de inventário, atributos, drops, relógio de dano, saves e Zoans preservados.
- Todas as fontes finais geradas na IA PixelLab Pro com direção artística Ultra HD Masterpiece; fontes nativas32/40/64/80/96 recebem apenas margem128, sem redução de imagem/paleta. Estudos anteriores rejeitados não entram no pacote. Custo confirmado:190 gerações,14 Create Pro e2 Edit Pro; Workbench exato gratuito.
- Ame final substituída pela 2ª variante (índice1), guarda circular, da galeria2823533c-c099-5562-8779-c2bb98eae0d8 escolhida pelo proprietário. Cabo ajustado em127 pixels no Workbench, lâmina/guarda preservadas. Efeitos equipados somente na Ame e Lâmina das Trevas.
- Contato distal da palma e variante de punho fechado envolvem o cabo; eixo nativo/fio externo, orientação por pose, profundidade por mão e margem de lâmina completa. West espelha East. Nenhum PNG existente de corpo, rosto, cabelo ou roupa alterado. Bancada sem luvas para inspeção, suporte a luvas reais preservado.
- Validação local final:161 testes Node, quatro testes Python de Pages/portal e build aprovados. Armas:1440 poses/2160 contatos no contrato; navegador12 materiais,2204 rotações,2880 composições e960 espelhamentos, sem violações nos critérios medidos. Lobby:192 comparações de pixels,28 perfis,48 prévias de ataque, oito viewports, isolamento de save e fallback aprovados; zero requisições96 sem opt-in. Regressões do personagem normal e da composição estrutural v10 aprovadas.
- Combate instrumentado:24 confrontos com equipamento real nos dois corpos, impacto no frame4,20 abates de inimigos de teste e retirada para ataque desarmado aprovados; zero erros de página. As criaturas são fixtures inseridas pelo navegador, sem alegação de percurso natural de auto-caçada.
- Comparações ícone/sprite/masculino/feminino, quatro direções e ataque da Ame revisados, sem luvas, com evidências fora do Git. Catálogo com proveniência, importador e contrato reutilizáveis evitam regenerar personagem/roupas por arma. Cópia artística local mantida separadamente. CI remoto executa sua própria auditoria e publica artifacts.
- Limites: lançamento96 geral, persistência de aparência e novas categorias não fazem parte desta sprint. Hurt/guard/death usam Idle; não são animações novas. Reversão: retirar o opt-in ou reverter somente esta sprint e reconstruir Pages. Aprovação artística futura continua separada dos detectores técnicos.
- [Fontes, encaixe, efeitos, validação e próximos passos](PAPER-DOLL-96-ARMAS.md).

# 30/10/2026 — Sprint pós-PR144: ensaio96 no lobby real

- Merge do PR144 confirmado em 9684c01; nova branch feature/paper-doll-96-player. O passo mínimo seguinte leva a biblioteca ao cenário jogável antes de substituir o combate publicado.
- Opt-in explícito paperDoll96=1: corpos masculino/feminino, cabelos, rostos, oito paletas de pele, dez paletas de cabelo, equipamento real e dois conjuntos temporários. Mesmos pixels/compositor do PR144, sem nova geração ou alteração de PNG.
- Direções legadas convertidas; West espelhado; altura96 aplicada ao nome/oclusão visual, preservando colisão, navegação e combate. Carregamento atômico de Idle/Walk, seis decodificações simultâneas e caches limitados.
- Janela de aparência revisa seis ataques nas quatro direções; gestos de ensaio sem armas ou dano. Caçadas e Zoans mantêm seus renderizadores atuais. Não há persistência96, migração, concessão ou mutação de equipamento.
- Validação local:160 testes Node e quatro testes Python aprovados; regressão completa do personagem normal aprovada. Chromium/Pages:192 comparações pixel a pixel com a bancada,28 perfis,48 prévias de ataque e oito resoluções/orientações. Aplicação/descarte/reload, movimento real, retorno do combate, caches e falha de manifesto aprovados. Zero erros de página e zero requisições96 no fluxo sem opt-in.
- Capturas recentes nas três resoluções desktop e no móvel, guardadas fora do repositório; workflow específico publica evidências como artifact. CI remoto tem resultado independente dos testes locais.
- Reversão de uso: retirar o parâmetro; de código: reverter somente esta sprint e reconstruir Pages. Próxima etapa: aprovação da escala no mapa, armas/emissão96 no combate e manifesto/persistência de lançamento separados.
- [Uso, arquivos, compatibilidade, testes e pendências](PAPER-DOLL-96-LOBBY.md).

# 30/10/2026 — Correção estrutural de oclusão96 (v10)

- Branch fix/paper-doll-structural-occlusion, checkpoint ed03bdf do PR#144. Corrigidas prioridade incondicional das mãos sobre capa, profundidade lateral ambígua, três contatos de cabeça femininos copiados de ombros e antebraços pintados sobre o dorso.
- 22 quadros em sete folhas North receberam superfície dorsal da matriz96 atual: nenhum pixel fora da região e nenhuma mudança de alpha.57 dos64 PNGs primários preservados. Máscaras, roupa-base e Torso reconsolidados; molde e contatos atualizados para reutilização.
- Auditoria independente reprovou o checkpoint defeituoso e aprovou a revisão na fonte e Pages.159 testes Node, quatro Python e44.840 combinações de aparência aprovados;618 composições South válidas idênticas ao checkpoint. Corpo, cabelo, rosto e equipamentos revistos no navegador.
- 84 folhas existentes atualizadas na Jade Dragon,85 salvamentos gratuitos e zero gerações. Produção e aprovação artística continuam separadas da validação técnica.
- [Causas, arquivos, testes, capturas, preservação e reversão](PAPER-DOLL-96-STRUCTURAL-V10.md).

# 30/10/2026 — Revisão global de roupas e anatomia96 (v9)

- Branch feature/paper-doll-96px-rebuild, base f796b44. Reproduzidos os defeitos enviados pelo proprietário: roupa-base incompleta, peitoral lateral aberto, mãos/luvas apagadas e ombro da cabeça desenhado sobre tecido. A aprovação dos detectores v8 não significava ausência dessas falhas.
- 318 medições nativas, lados de pulso resolvidos por cotovelos/pose anterior, rejeição de membros colapsados e profundidade dos braços normalizada; oeste espelhado.16 folhas anatômicas independentes dos itens para 424 poses.64 PNGs de corpo, pivôs e timing preservados.
- Dois peitorais refeitos com mangas curtas e peito fechado:32 folhas,848 quadros; roupa-base/foreground consolidados nas 416 poses móveis. Mãos têm prioridade sobre tecido/capa, luvas fechadas preservam dedos, cabeça limitada à gola. Capa mantida.
- Paletas explícitas de tecido removem pele embutida e pontos rosados.34 exports de material limpos sem mudança no alpha. Atlases anatômicos grandes reorganizados em 320 células idênticas, sem redimensionamento.
- 235 folhas prontas e24 fontes registradas na Jade Dragon;89 folhas distintas salvas (69 atualizadas,20 novas),123 operações gratuitas, incluindo ajuste cromático. Custo confirmado 69,9 gerações:38 de arte e 31,9 de medição. IDs de itens/galeria, atributos e saves preservados.
- Validação:158 testes Node autônomos; sete testes96 repetidos, quatro testes Python e build Pages aprovados. 44.840 combinações de aparência e 6.360 conjuntos específicos de mãos/ombros/tecido/capa passaram. Detector de encaixe: 224 matrizes, 424 poses e 112 estados, sem violações nos critérios medidos. Espelhamento: 3.286 composições, 842 quadros-fonte e 64 materiais sem divergências. Conferência final das paletas e antebraços registrada na entrega.
- Contrato, limites e rotinas reutilizáveis em PAPER-DOLL-96-FIT-CONTRACT.md. A bancada permanece isolada e depende de aprovação artística; sem ativação em produção ou merge automático.

# 30/10/2026 — Torso, pele e perfis96 (v8)

- Branch feature/paper-doll-96px-rebuild, base dd2cf8f; feedback posterior à v7 reproduzido com peles escuras. Pele clara removida das matrizes de bandana/capacete, cabeça com sombras próprias recoloridas e feições laterais compactas, oeste espelhado. Capacete19 oculta o cabelo inteiro e mantém a escolha para sua retirada.
- Torso liga o visual ao slot coat já existente: Casaco de Marinheiro6 e Casaco da Bruma7, dois corpos/quatro vistas. Dois jobs PixelLab com máscara,20 gerações confirmadas; pixels fora das máscaras preservados.28 folhas e832 quadros de movimento consolidados sem novas gerações.
- Peitoral segue corpo principal e profundidade dos braços; sprites consolidados comparados à montagem. Roupa-base das416 poses ajustada à anatomia para eliminar roupa íntima clara nas laterais. Oito moldes e rotina reutilizável de consolidação salvos.
- Validação: 158 testes Node autônomos e 44.840 combinações de aparência passaram. Auditoria específica, na fonte e no dist: 848 encaixes de Torso, 192 casos de pele/cabeça, 424 casos de capacete sem cabelo e 68.898 pixels de braços visíveis preservados, sem divergências nos critérios medidos. Build Pages e quatro testes Python aprovados. Detector final: 224 matrizes, 424 poses e 112 estados de interface, sem violações. Capturas atuais em 1920×1080, 1366×768 e 1280×720.
- Jade Dragon:215 folhas consolidadas,64 salvamentos desta revisão (33 atualizações,31 novas),22 fontes de geração vinculadas. IDs de itens, atributos, saves e referências históricas preservados; biblioteca ainda isolada, sem ativação em produção ou merge automático. Contrato e limites em PAPER-DOLL-96-FIT-CONTRACT.md.

# 30/10/2026 — Revisão canônica v7 dos encaixes96

Os defeitos de encaixe da revisão anterior foram confirmados. Dez cabelos e dez equipamentos foram refeitos no PixelLab (20 trabalhos, 200 gerações). Os seis rostos foram separados em feições limpas; corpo, pescoço, rosto, cabelo e acessórios agora compartilham a mesma lateral espelhada e sockets inteiros. Luvas e calçados usam a anatomia nativa de cada pose; capas têm tecido posterior completo. Ver [contrato e moldes reutilizáveis](PAPER-DOLL-96-FIT-CONTRACT.md). A bancada permanece isolada e a integração em produção continua pendente.

- Publicação: 172 folhas existentes atualizadas, IDs preservados, 184 folhas consolidadas e 20 fontes novas vinculadas à Jade Dragon. Sete moldes e contrato reutilizáveis.
- Verificação atual: 424 poses, 112 estados de interface, zero fragmentos soltos, pés descobertos, pixels semitransparentes ou rosto sobre cabelo no detector de encaixe. A revisão visual dos ciclos complementa as medições.
- Validação final:157 testes Node autônomos,103 scripts com sintaxe válida,4 testes Python e build Pages aprovados. Navegador:26.536 combinações e3.074 comparações exatas de FlipX passaram; fonte/dist sem saves criados. Referências, limites, capturas atuais e reversão em PAPER-DOLL-96-FIT-CONTRACT.md.
- Conciliação com origin/main preserva os sprites de combate, HUD, portal e mapas dos colaboradores. Conflitos apenas em README e changelog, com os dois históricos mantidos. Sem merge do PR ou ativação em produção.

## Histórico da revisão nativa v6 — 29/10/2026

- Branch feature/paper-doll-96px-rebuild, base b8103b4. Correção solicitada após rejeição visual; nenhum novo job pago.
- Cabeça neutra restaurada, cabelos sem olhos, faces sob cabelo e rampas adaptadas ao material. Corpo/underArms sem mandíbula antiga; tiras de cabeça/face/cabelo reconsolidadas.
- Dez equipamentos auditados: materiais independentes e 128 painéis completos de membros, sem transportar pele, mãos ou pernas com roupa/capa.
- Ordem do gesto por braço corrigida; luva fechada acompanha dedos reais, pés substituídos sob as botas e perna distante ocluída pela próxima.
- Templates nativos, JSON de contatos e módulos de limpeza/transporte salvos; contrato84 e saves preservados. Referências completas não reescritas; normalização de alpha das camadas documentada,25 bordas canônicas enumeradas.
- Validação específica em 424 poses e 416 painéis; resultados finais, commit e publicação na entrega. Aventura normal e criação feminina continuam fora da ativação desta etapa.

# 29/10/2026 — Locomoção96 completa e revisão de encaixes

- PR144, branch feature/paper-doll-96px-rebuild, base6ee815f. Produzidos14 ciclos pendentes: Idle4 e Walk8 quadros; quatro vistas nos dois corpos.
-4 cabelos novos e2 expressões discretas, paletas preservadas. FlipX leste→oeste em todos os cabelos, sem espelhar corpos.
- Cabeça neutra com orelhas/pescoço protegidos, rosto contido no alpha da cabeça, matriz compartilhada por socket e preservação de braços erguidos.
-416 poses medidas;456 correções em127 quadros resolvem rótulos trocados/colapsados. Capas presas aos ombros, roupas sobre a silhueta e68 pixels órfãos removidos de7 quadros e1 referência.
- Revisão adicional das matrizes:402 pixels residuais removidos em17 camadas de bandanas, elmos e capas; regressão no extrator preserva destaques superiores.
-161 folhas finais na Jade Dragon, com atualizações dos IDs existentes. Fontes, custos e evidências fora do Git; catálogo público sem credenciais/saves.
- Rotina de26.536 combinações,22 matrizes espelhadas e424 casos de contenção facial; validação final registrada na entrega.
- Sem migração de personagem publicado, save ou balanceamento. Documento PAPER-DOLL-96-PERSONALIZACAO.md atualizado; arte permanece em avaliação.

# 29/10/2026 — Personalização96 e correção de camadas

- Continuação do PR144, branch `feature/paper-doll-96px-rebuild`, base39efa85.
-6 cabelos,8 paletas de pele,10 de cabelo e10 equipamentos dos slots combinados, dois corpos/quatro vistas. Catálogo e IDs preservados.
- Hierarquia explícita por direção; rosto antes do cabelo, equipamento de cabeça depois; luvas posteriores ocultas pelo tronco e calças/calçados sem pele embutida.
-336 poses novas medidas para encaixe, textura de calça sobre a superfície real da perna, correção do colar/abertura das capas.
- Após rejeição artística dos rostos generativos, substituição por traços originais limpos com íris discretas; ajuste frontal do cabelo+1px conforme eixo dos olhos.
-20 folhas finais na Jade Dragon. Custos confirmados222,6; calibração/cópias/paletas/exportações exatas gratuitas. Fontes e evidências fora do Git.
- Testes de paletas, itens, geometria/contatos e navegador em6880 casos individuais+688 conjuntos; suíte/build e resultados finais na entrega.
- Sem migração de saves ou ativação em produção. Idle4 vistas e WalkN/W/E seguem pendentes; catálogo/rig preservam compatibilidade futura. Detalhes em PAPER-DOLL-96-PERSONALIZACAO.md.

# 29/10/2026 — Ataques modulares da base96 (PR144)

- Branch `feature/paper-doll-96px-rebuild`; continuação da base39fb1fd, com `origin/main` integrado sem descartar as atualizações de HUD dos colaboradores.
- Seis categorias anteriores, quatro direções, dois corpos:48 entradas,40 clips distintos, oito frames reais12FPS; tecnologia/disparo compartilham fontes idênticos.
- Margem nativa160/pivô80,128 preserva a escala96. Cabeça neutra, rosto, cabelo, roupa e oclusão dos braços independentes. Malha de roupa e sockets do modelo anterior; nenhum preenchimento temporal.
- PixelLab:333 medições e40 animações,153,3 gerações adicionais confirmadas. Lote de20 simultâneas; assinatura já habilitada pelo proprietário.80 folhas gratuitas por camada salvas na Jade Dragon, somando100 com as bases anteriores.
- Bancada carrega atlas sob demanda com caches limitados; controles de repetição e remoção das peças. Armas/flashes acrescentados pelo gerador em regiões laterais foram removidos por patches guardados; não são equipamento de produção.
- Testes: Node de rig, malha, montagem,48 entradas e contratos; navegador em400 quadros, referências sem diferença, bordas livres e save intocado. Suíte Node:148/148; navegador fonte e build público aprovados; `python tools/build_pages.py` concluído. Capturas atuais no pacote local `Ataques-96-v3`, fora do Git.
- Compatibilidade/rollback: aventura normal, catálogo, saves e trabalho de calças preservados. Desfazer somente o commit desta etapa remove a atualização da bancada. Revisão artística, Idle animado, demais caminhadas e integração no jogo permanecem pendentes.

## 29/10/2026 — Alubarna 01–05 e Skypiea (em revisão)

Cinco instâncias do mapa completo exportado pelo proprietário, em Alabasta, com Puppu Nv.53, Valentine Nv.58, Merry Christmas Nv.63, Double Finger Nv.68 e Mr.1 Nv.75. Escalas ordenadas, quatro direções, Hurt South e 50 spawns novos. Arco norte navegável sem alterar a arte. Skypiea recebe aba com conteúdo futuro. 107 arquivos Node, 7.285 frames nativos, navegador no fonte/dist, 25 abates por execução e backend aprovados. Sem geração paga ou merge/deploy automático. [Relatório](ALUBARNA.md).

## 29/10/2026 — Portal: cache do Pages e logo oficial

Branch `fix/portal-pages-cache`, base `2b3a48a`. Corrige HTML novo com CSS antigo no GitHub Pages: os dois builds agora compartilham hash de conteúdo nas URLs dos assets. Substitui a logo inicial pelo recorte transparente do emblema oficial enviado pelo proprietário, mantendo os arquivos anteriores e o cenário.

Reprodução anterior: logo de 1448 px e cabeçalho em bloco. Depois: 3 testes de build, 106 arquivos Node, ambos os builds e dez cenários de navegador passaram; nenhum carregamento do CSS antigo. Sem mudanças em saves/gameplay. [Fonte da logo, causa, testes e capturas](PORTAL-KAIZOKU.md).

## 29/10/2026 - Portal Kaizoku Idle: em breve

Branch `feature/portal-em-breve`, base `origin/main df7aa55`. O portal de login vira uma landing page de desenvolvimento com logo Kaizoku Idle, fundo original preservado, mensagem acessivel e layout responsivo. Build separado `tools/build_portal.py` gera `dist-portal/` com redirecionamento da raiz; somente assets explicitamente permitidos. Jogo, saves e trabalhos locais do checkout original preservados.

Validacao: 106 arquivos Node passaram, 2 testes do pacote passaram, builds Pages/portal passaram e Chromium conferido em sete resolucoes com teclado e movimento reduzido. Axe: zero violacoes automaticas, contraste dos ornamentos/texto com sombra revisado visualmente. Capturas locais em `docs/evidence-portal/`. Cloudflare e dominio ainda nao publicados; sem merge. [Configuracao, logo, testes e rollback](PORTAL-KAIZOKU.md).

## 29/10/2026 — Hurt South e escalas de dez personagens (merge e Pages aprovados)

Os 21 conjuntos passam a usar Hurt South em qualquer orientação por decisão do proprietário; Lobo/Hoya recebem seus novos Hurt e Kuroobi recebe ataque oeste e novas versões norte/leste. Marinheiro +100%, Hoya/Pearl +40%, Mr.3/Cabaji/Buchi +50%, Kuroobi/Chew +30%, Sham/Gin +20%. Cabeçalhos acompanham a arte sem alterar combate, projéteis, colisões ou saves. 106 arquivos Node, 6.044 frames RGBA originais, escalas/dano no navegador e build Pages aprovados. Merge e Pages autorizados explicitamente pelo proprietário; HUD aprovada do PR#147 preservada na integração. Sem geração paga. [Relatório](HURT-SOUTH-ESCALAS.md).

## 29/10/2026 — Cabine do Navegante aprovada e integrada

Lançamento no Pages autorizado pelo proprietário. Na preparação, removido o botão Personagem redundante trazido da prévia, com reprodução da regressão existente antes da correção. Os 145 testes Node autônomos passaram; E2E de Supa permanece separado, conforme o CI. Menu real conferido com seis atalhos.

Após a aprovação visual explícita do proprietário, a composição da prévia foi aplicada a `index.html`, compartilhando `ui-navigator.css`, a base visual e os assets aprovados. Scripts e regras de jogo preservados. Sem novas gerações PixelLab, merge ou deploy. Validação da entrada principal e limites em [HUD-NAVIGATOR-DIRECTION.md](HUD-NAVIGATOR-DIRECTION.md).

## 29/10/2026 — Nova prévia da Cabine do Navegante

Reformulação completa em `ui-preview.html`: cartão de capitão integrado, busto clicável, recursos sem molduras individuais, paleta de tinta e bronze fosco, navegação unificada e janelas discretas. Arte original PixelLab: 11 gerações confirmadas, 15 assets nativos, fontes locais OFL e receita versionada. Nenhuma imagem enviada pelo proprietário usada como referência. [Direção, capturas e verificações](HUD-NAVIGATOR-DIRECTION.md). Prévia aguardando aceite artístico; entrada principal preservada, sem merge/deploy. Cinco suítes focadas aprovadas; suíte completa com 145 aprovações e uma inicialização bloqueada pela ausência de Playwright.

## 29/10/2026 — HUD náutica com pixel art nativa

Revisão do PR #147 após avaliação visual do proprietário. Texturas pesadas foram substituídas por molduras discretas, superfícies calmas e líquidos de quatro tons com movimento suave. A largura visível não fica sob o contador; a preferência Reduzidas interrompe a animação. Os 19 WebPs somam 3.830 bytes. PixelLab autorizado: 10 gerações confirmadas, fontes e receita versionadas. [Direção, evidências e limites](HUD-PIXEL-REFINEMENT.md). Sem mudanças de save/combate, merge ou deploy.

## 29/10/2026 — Escalas Zoan e loops de caminhada

Após a publicação autorizada do PR#145, a branch `fix/zoan-scale-walk-frames` dobra o Cavalo, aumenta o Albatroz em50% e normaliza o tamanho aparente do Dachshund entre frente/costas/perfis. Loops direcionais passam a excluir entradas/saídas de repouso e a cauda congelada da Girafa norte. As três Zoans iniciais pré-carregam locomoção ao equipar; retratos mantêm encaixe limitado. PNGs, saves, dano, cadência, velocidades e colisões permanecem inalterados.

Validação:105 arquivos Node,5.957 frames RGBA preservados,4.608 amostras reais de caminhada das oito formas em quatro direções, E2E de21 conjuntos/sete especiais/20 abates/nove mapas/save no dist e build Pages aprovados. [Relatório, faixas de quadros, medidas e capturas](ZOAN-ESCALA-CAMINHADA.md). Ajuste aguardando revisão, sem merge/deploy automático.

## 28/10/2026 — Sprites PixelLab e combate visual v2 (em revisão)

Branch `feature/pixellab-sprites-combat-v2`, base `88dc017`. Os 21 conjuntos novos foram importados sem alterar seus 5.957 frames nativos. Renderizadores existentes, prévias e silhuetas usam os novos assets; Hurt visual de 180 ms acompanha a perda efetiva de HP e os sete especiais acompanham os eventos existentes, sem alterar dano, colisão, custos, recargas ou saves. Assets antigos e trabalho local do proprietário foram preservados.

Validação:104 arquivos de teste Node,97 scripts com sintaxe válida, comparação RGBA completa, seis regressões específicas de fruta, E2E no fonte e no Pages local com1.146 poses/sete especiais/20 abates/nove mapas/reload e capturas desktop/móvel. Existe uma falha antiga de cadência humana reproduzida também com fontes da main. Faltam Hurt do Lobo/Hoya, direções de Hurt dos demais e ataque oeste do Kuroobi. Não houve geração paga, merge ou deploy. [Relatório completo e pendências](SPRITES-COMBAT-V2.md).

## 28/10/2026 — Patrulha dos monstros e agressividade em Impel Down

Monstros das nove regiões caminham e fazem pausas perto do ponto fixo (raio máximo72px), respeitando colisões e controles. Permanecem neutros até receber dano; respawns e limites de perseguição são preservados. Em Impel Down, o adversário inicia a aproximação e o ataque sem provocação, atravessando a arena por navegação.

Regressões cobrem patrulha, bloqueios, isolamento de agressão, nove mapas, respawn persistente e aproximação/ataque contra jogador parado em Impel Down. Sem geração de arte ou alteração de atributos/recompensas. Validação:137 testes Node aprovados, testes de navegador das nove regiões e de Impel Down aprovados tanto na fonte quanto no pacote Pages; build estático concluído.

## 23/10/2026 — Animação da Katana da Maelstrom e upgrade da Nodachi de Fogo

Branch `feature/katana-maelstrom-slot-animation`, baseada na `main` `ffc9ca2`. A folha RGBA 256×256 fornecida pelo proprietário foi preservada como está; seus 16 quadros 64×64 animam o item na mochila e no equipamento em loop de 0,5 s. A imagem estática continua nos detalhes fora dos slots. A Nodachi de Fogo passa a Lendária pela escala existente; a Forja v4 migra cópias antigas de Épica, conserva os extras anteriores e completa os espaços da nova raridade com valores determinísticos. Sem mudança manual nos atributos base ou no combate.

Validação: 7 arquivos de teste Node passaram (incluindo 16 grupos do modelo da Forja), `node --check` passou em `game.js` e `forge-system.js`, e `python tools/build_pages.py` gerou o pacote estático. A folha no pacote é idêntica byte a byte à enviada. A inspeção automatizada do navegador não iniciou porque o ambiente não tem o módulo Playwright.

## 23/10/2026 — Animação de slot da Ame no Habakiri

Branch `feature/ame-no-habakiri-slot-animation`, baseada na `main` atual `05e714a`. A folha 256×256 RGBA enviada pelo proprietário foi preservada como PNG original e vinculada ao item Ame: 16 quadros 64×64, loop de 0,5 s na mochila e no equipamento. A imagem estática continua nos detalhes fora dos slots; sem alteração de raridade, atributos, combate ou saves.

Validação: teste novo da Ame, regressões de Nodachi, inventário compacto, raridades e quatro espadas (5/5); `python tools/build_pages.py` copiou a folha sem alterar bytes. A prévia local carregou, mas a inspeção visual dos dois slots foi interrompida pelo Escape físico durante o controle do navegador.

## 23/10/2026 — Compactação dos slots de equipamento

Branch `fix/inventory-equipment-slot-size`, base `001dde8`. O layout atual mantém sua composição: slots passam de 59 para 50 px, colunas laterais de 66 para 58 px, molduras de 37 para 31 px e ícones de 31 para 26 px; em telas até 360 px, slots de 46 px e conteúdo proporcional. Mochila, cores, raridades, dados e saves não mudam.

Validação: `node --test tests/inventory-compact.test.cjs` passou (1/1); preview local `http://127.0.0.1:8799/?dev=1` aberto e inspecionado visualmente em 23/10/2026. A captura não foi arquivada. Playwright indisponível no ambiente. Reversão: reverter o commit desta branch.

## 21/10/2026 — Paper Doll: preparação de camadas agrupadas, zero novas gerações

Continuação do PR45. Auditor de atlas por célula, exportação atômica, detecção de sequência estática e oclusão corporal apenas quando explicitamente permitida por máscara para cabelo/roupa.11 testes de camada e5 de lote passaram, além do build e da revisão da espada no Chromium. Entradas nativas, máscaras e contexto preparados a partir de assets existentes, sem novos pixels de personagem. Três chamadas de geração propostas com teto18 continuam aguardando aprovação; nenhuma foi executada. Runtime, catálogo e saves intactos.

## 21/10/2026 — Paper Doll: camadas nativas de espada e contato preservado

Continuação do PR45. Quatro camadas de arma64×64 isoladas pelo MCP Pro Flash, com máscara própria por frame e corpo totalmente congelado. Todos os contatos passaram e houve zero mudança na anatomia; a lâmina ainda varia visualmente e continua sem aprovação final. Um job falhou por sobrecarga; apenas o retry especificamente autorizado foi executado.20 gerações com cobrança confirmada, cobrança do job falho não exposta, sem presumir reembolso.

Auditor reutilizável de saída nativa isolada,10 testes Python, montagem que recusa frames faltantes, comparativo antigo/novo em Canvas2D e GIF com RGBA verificado. Rig de inspeção corpo/arma separado do `human-v1`, sem mudança no catálogo do jogo/save. [Relatório e limites](PAPER-DOLL-ESPADA.md). Sem merge automático.

## 21/10/2026 — Idle frontal Paper Doll: cobertura parcial e inspeção reprovada

Branch `feature/paper-doll-idle-sul`, base `05e935e`. Publicação anterior PR44 concluída e conferida no Pages. Com aprovação de até27 gerações adicionais, foram cobradas11 em duas chamadas MCP: corpo Idle/sul e transferência de peças;5+5 PNGs originais preservados. Encaixe reprovado: braços/roupa e contato mão/espada não acompanham a base. Nenhuma arte nova ativada, retry ou pintura corretiva. Prévia comparativa animada e pacote local de quatro camadas, todos explicitamente não aprovados.

Compositor aceita linhas de direções parciais e mantém fallback atômico nas ausentes; bancada informa cobertura parcial. Testes Node, build, Chromium desktop/mobile, pacotes reais/geométricos,28 perfis, sete classes/Haki/Zoan e saves. O lote não conclui a validação artística modular. [Relatório, custos e pendências](PAPER-DOLL-IDLE-SUL.md). Sem merge automático.

## 21/10/2026 — Publicação da prévia estática Paper Doll

Publicação autorizada pelo proprietário. `tools/build_pages.py` inclui por allowlist a prévia de uma pose frontal e os recursos que ela usa; README e relatório apontam para a página. Não ativa peças no runtime, não altera saves e não publica a pasta de gerações inteira. Validação: build Pages, teste Node Paper Doll, teste Playwright da prévia no pacote estático e cache/saves.

## 20–21/10/2026 — Piloto estático Paper Doll e limites do Pixen

Branch `feature/paper-doll-primeiras-pecas`, base `dc59e4d`. PR43 publicado e conferido no Pages. Executadas5 chamadas Pixen de84×84, cobradas5 gerações pelos getters, após aprovação adicional da correção de rosto. Todos os jobs terminaram. Nenhuma peça modular final foi aprovada: cabelo/roupa/espada mudaram pixels fora da peça, cabelo encobriu o rosto e roupa também alterou o shorts.

Originais, fontes, inspeções, auditorias, manifesto/blueprint e página de revisão preservados em `pixellab-pip-generations/paper-doll-human-pilot-20261020/`. Prévia facial local copia75 pixels gerados e conserva o corpo original fora da cabeça; é rascunho, não arte final. Extrações locais autorizadas produziram rascunhos separados de cabelo/roupa/espada, com zero alterações fora de cada máscara; a montagem estática permite alternar peças, sem simular animação. Auditoria tem modo estrito e modo explicitamente rotulado de inspeção. Sete testes Python, build Pages e página de revisão em navegador passaram; runtime e saves intactos. Revisão artística pendente antes de planejar animações reais; inpaint mascarado é alternativa não autorizada, sem consumo adicional. Ver `docs/PAPER-DOLL-PILOTO.md`.

## 20/10/2026 — Personagem único: base compartilhada

Branch `feature/personagem-unico-base`, base `origin/main a1d68d4`. Evolui a infraestrutura Paper Doll para um corpo/cabelo comum às sete classes e quatro facções. Classe seleciona uma das seis categorias de ataque e arma; facção seleciona roupa padrão. Equipamentos conhecidos têm bindings próprios, sem renumerar itens ou escrever campos no save. Armas incompatíveis, poses ausentes e Zoan preservam o legado.

A bancada recebeu seleção de classe/facção, armas por categoria e aviso explícito quando só existe referência original em repouso. Pacotes locais `swordsman-v1` continuam aceitos; novo manifesto `human-v1` contém apenas definições ausentes, sem PNG. Não houve geração PixelLab nem editor de aparência; o conjunto modular real continua pendente.

Verificação: suites Node, build Pages, bancada desktop/mobile,28 perfis×3 ações e28 carregamentos de save isolados, regressão de composição/equipamentos/Haki/Zoan e combate das sete classes. Capturas novas em `docs/evidence-paper-doll/`, fora do Git. Rollback por revert do commit desta branch; não há migração de saves a desfazer. Publicação/merge somente após aprovação.

# Histórico de desenvolvimento

## 20/10/2026 — Pés do Dachshund na forma Zoan

- Branch `fix/inu-zoan-grounding`, sobre o `main` remoto `8625aa6`. Corrigida a altura de cada quadro e direção do Cão Salsicha de Âmbar em `zoan-art.js`: margens transparentes diferentes entre idle, caminhada e ataque faziam a forma flutuar. Os PNGs, as outras Zoans, os atributos e os saves não mudam.
- Cobertura em `tests/zoan-grounding.test.cjs`; 29 suítes Node e `python tools/build_pages.py` aprovados. Inspeção visual na transformação e caminhada lateral do laboratório DEV. Detalhes em [ZOAN-RANK-E.md](ZOAN-RANK-E.md).

## 20/10/2026 — Paper Doll 1.0, Fase1: infraestrutura com fallback

- Branch `feature/paper-doll-fase-1`, base `5047eea`; checkpoint anterior de animações incorporado sem modificar main. Novo `paper-doll.js` sincroniza pose/frame e compõe camadas RGBA, valida rig/folhas/células, resolve profundidade por direção/pose e mantém LRU de4MiB/96 composições. Falhas não desenham camadas parciais.
- `paper-doll-assets.js` prepara bindings puros de equipamento e o rig de Espadachim; placeholders ausentes não carregam URLs fictícias. Mundo, retrato e prévias consultam a mesma configuração. Zoan tem prioridade; físicas, saves e eventos de impacto mantidos. Carregador de imagens compartilhado usa a raiz do script para funcionar também na bancada em subpasta/Pages.
- Bancada estática em `tools/paper-doll-inspector/`: quatro direções, ações, frames, zoom, pivôs, visibilidade, comparação e importação local de manifestos/PNGs em rascunho, sem upload ou alteração de save. Contrato e manifesto-template em `docs/PAPER-DOLL.md`/`assets/paper-doll/`.
- Auditados80 frames anteriores. O job hurt/leste antes incerto foi confirmado como falho por travamento; não reenviado. Zero gerações novas. Faltam320 frames/12 folhas de quatro peças reais; a entrega é infraestrutura/prévia com fallback, **não validação artística de Espadachim modular**.
- Validação:31 suítes Node, sintaxe/build; Chromium no projeto e no dist,80 poses por viewport desktop/mobile idênticas ao fallback; conformance geométrica em80 poses, pacote local, LRU, troca/retirada de itens, reload, Haki e Zoan passaram. Medição local do fallback:10.000 resoluções em7–11ms nas execuções locais; amostra de combate1,8s com109 frames, intervalo mediano de16,7ms e p95 de16,7–16,8ms, zero composições modulares. Esses números não avaliam arte modular real ou multidão de personagens.
- Capturas e JSON em `docs/evidence-paper-doll/`, fora do Git. Sem merge ou publicação automática. [Contrato e relatório detalhado](PAPER-DOLL.md).

## 20/10/2026 — Checkpoint de animações 2.0 e pausa para estudo Paper Doll

- Branch `feature/class-combat-animations-v2`, base remota `5047eea`. Preservado o trabalho iniciado: registro de conjuntos por metadados, carregamento sob demanda, estados especializados e efeitos de habilidade agendados uma única vez. Nenhum conjunto novo ativado como produção; Bento Espadachim e artes anteriores preservados byte a byte.
- O proprietário pausou novas gerações antes de autorizar as correções do piloto. As chamadas aceitas informaram13 gerações; seus recibos, frames originais e jobs pendentes foram preservados em `pixellab-pip-generations/class-combat-v2-20261020/pirate-brawler/`. Guarda/soco/combo sul não foram aprovados artisticamente. Sem retries novos, cancelamentos ou exclusões.
- 30 suítes Node, sintaxe, build e amostras reais de combate das sete classes no Chromium passaram. Capturas locais em `docs/evidence-class-combat-v2/`, fora do Git; esses testes são regressão da infraestrutura, **não aceite das seis classes com arte completa**.
- [Viabilidade, impactos técnicos, estimativas e proposta de migração](PAPER-DOLL-VIABILIDADE.md). Não houve implementação modular, alteração de saves, merge ou publicação. Aguarda nova especificação do proprietário.

## 20/10/2026 — Escala visual do Cocox

- Branch `fix/cocox-sprite-scale`, integrada ao `main` remoto `8625aa6`. O Cocox parecia pequeno porque os frames PixelLab têm margens transparentes amplas. A renderização agora usa escala uniforme de 2,25×, nearest-neighbor e âncora dos pés por animação/direção; a barra de vida foi elevada para não cobrir a cabeça. Os PNGs, dados de combate e saves permanecem iguais.
- Validação: `node --check` nos dois scripts, 28 suítes Node após integração com o `main`, `python tools/build_pages.py` e inspeção visual no navegador local durante a caçada na ilha.

## 20/10/2026 — Ilha dos Animais Raros e Cocox

- Branch `feature/rare-animals-cocox`, baseada no `main` remoto `ffe6f05`. Mapa 32×32 com células nativas 64×64, quatro clareiras conectadas, floresta densa, retorno ao porto e caçada Cocox Nv.35.
- Reutilizados água, árvores e recortes 64×64 da Ilha Dawn; sprites idle/corrida/ataque recuperados do personagem Cocox já salvo no PixelLab, sem nova geração. Definição persistida em SQLite pelo backend Python e exposta em `/api/monsters/catalog`; perfil do cliente confere com o catálogo.
- 27 suítes Node, teste Python, endpoint HTTP e build Pages validados. Consulta técnica, balanceamento e origem dos assets em [ILHA-ANIMAIS-RAROS.md](ILHA-ANIMAIS-RAROS.md).

## 20/10/2026 — Ilha Dawn manual do proprietário

- Branch `feature/dawn-mapa-manual`, base `bb2c87d`, preservando os tooltips do colaborador. Importado o ZIP PixelLab:56×40 tiles64, PNG e42 objetos originais preservados. Cais, floresta, praias e vila substituem o visual vulcânico no destino inicial.
- Máscara lógica de chão, footprints originais, chegada/retorno, sete setores e oclusão de atores integrados. Navegação16px com verificação exata opcional apenas para Dawn. IDs `beach`/setores, progressão1–10, chefe, economia e saves mantidos; zero gerações novas.
- 26 suítes Node, build/cache51 recursos e navegador em cinco resoluções aprovados.81 rotas, combate/recompensa/rollback/reload, oclusão e pixels originais verificados; sem costuras/cobertura ausente. [Fonte, arquitetura e resumo para o colaborador](DAWN-MAPA-MANUAL.md). Revisão por PR, sem merge/publicação automática.

## 20/10/2026 — Tooltips dinâmicos de itens e habilidades

- Branch `feature/dynamic-tooltips`, base `93ca616`, atualizada para `4425a67` do `main` remoto. A mochila e os slots equipados mostram caixa escura ao passar o mouse ou focar pelo teclado; itens do mesmo slot são comparados em duas colunas com diferenças de atributos e Poder. Valores numéricos zero não geram linhas.
- Atalhos de classe, Zoan, Akuma no Mi e Haki, transformação e nós de talento exibem nome, efeito e recarga/custo pertinentes. Metadados de habilidade das frutas são publicados pelo catálogo Python. As cores usam os tokens náuticos da HUD e as raridades existentes. Sem migração de save ou mudança de combate.
- Validação: 25 suítes Node, 6 testes Python de Akuma no Mi, `python tools/build_pages.py`, inspeção no navegador local de item, comparativo e habilidade antes e depois da integração com `main`. Capturas recentes foram vistas na sessão, sem inclusão no Git. Para desfazer, reverta o commit desta branch.

## 20/10/2026 — Cidade das Conchas reconstruída

- Branch `fix/cidade-conchas-rework`, base `93ca616`, preservando Zoans Rank E do colaborador. Ilha própria32×32/células64 no lugar do cenário legado: cais, mercados azuis, praça de vigília, bairro antigo e bastião. Sete fachadas com acesso, circuito de ruas, navios na água, carga nas docas e arco atravessável.
- Reutilizados o compositor compartilhado e PNGs existentes, sem gerações pagas. Água animada, variantes determinísticas e cache512/20. IDs `swamp`/setores/contratos, níveis11–20, chefe, drops e saves preservados; diário prioriza os contratos da região. Corrigida a inclusão de `zoan-art.js` no build, sem alterar a mecânica do colaborador.
- 24 suítes Node, sintaxe, build/cache46 recursos e navegador real em cinco resoluções; caminhada, chefe, recompensa/rollback/reload e isolamento DEV. Sem lacunas/costuras observadas nas capturas; revisão visual em `docs/evidence-conchas/`, fora do Git. Entrega por PR, publicação mediante aprovação. [Arquitetura e resumo](CIDADE-DAS-CONCHAS.md).

## 20/10/2026 — Orange Town terreno V2 (candidato para aprovação visual)

- Branch `fix/orange-town-terrain-v2`, base main/PR29 `9529a4d`. Removidos contornos aleatórios, recortes evenodd e espelhamentos; sprites Wang completos, grade dual, núcleo reutilizável com suporte validado a47 estados blob quando houver47 sprites próprios.
- Mundo/física/spawns/rotas/props/saves preservados por comparação exata. Cache512/20 mantido;23 suítes Node, build/cache43 recursos e capturas reais de antes/depois passaram tecnicamente, sem costuras entre chunks.
- Lote autorizado até19, consumo observado10 gerações. Harmonização local explicitamente autorizada e aplicada sem custo: dois verdes de transição compatibilizados com a base; bordas originais4px restauradas nas variantes grama/areia. Variante de pedra rejeitada por alterar juntas; originais preservados. Capturas recapturadas e inspecionadas,23 suítes Node e build/cache43 aprovados. **Não publicar/mesclar antes da aprovação visual do proprietário.** Limites artísticos e diagnóstico em `docs/ORANGE-TERRAIN.md`, revisão pelo PR30.

## 20/10/2026 — Orange Town 21–30

- Branch `feature/orange-town-21-30`, base `1d8157a`. Implementados mapa 32×32, cinco setores, oito fachadas conectadas, navegação/câmera, entrada Nv.21, região 21–30, contratos e primeira vitória. Preservadas as alterações do colaborador e mapas anteriores.
- Arte própria integrada: quatro construções, piso64, quatro monstros48 e caminhadas cardeais com nove quadros (referência +8), mantendo os pixels/canvases transparentes originais. Consumo35 de teto40. Retrato do Capitão Fagulha no Arquipélago; manifesto `ready:true`; diário mostra os contratos da ilha.
- 22 suítes Node, sintaxe, build/cache41 recursos, cinco resoluções, carregamento da arte em dist, combate real do chefe em DEV, resgate/rollback/reload e amostras30s das sete classes passaram. Regras, fontes e limites em `docs/ORANGE-TOWN.md`. Capturas e originais completos preservados localmente; sem evidências em massa no Git. Revisão via PR28, sem merge automático.


## 20/10/2026 — Mochila limitada a sete fileiras

- Branch `fix/inventario-grade-sete`, base `e674d6c`. Grade desktop 7×7 (49 por página), tablet 6×7 (42) e móvel 5×7 (35). Removida a rolagem interna da bandeja; demais itens ficam nas páginas. Capacidade de 120 e fundos anteriores preservados.
- Mudança de breakpoint com inventário aberto recalcula a página pelo índice anterior, sem alterar itens, filtros, economia ou saves. Evidências em `docs/evidence-inventario-sete/`; rollback por reversão do commit.
- Teste Node de inventário, sintaxe, build e cache aprovados. Chromium nas sete resoluções e 1181×768: sete fileiras, grade sem rolagem própria, paginação dos 112 itens sem perda/duplicação, busca e fechamento móvel. Redimensionamento com janela aberta confirmado; sem erros JavaScript observados.


## 20/10/2026 — Inventário: fundo único e mochila mais densa

- Branch `fix/inventario-slots-espacamento`, base `4b902b9`, preservando as alterações de Akuma do colaborador. Removido o fundo azul herdado de `.op-slot-frame`; moldura interna e ícone transparentes deixam um único fundo nos equipamentos.
- Mochila de 35 para 64 posições por página; capacidade total de 120 preservada. Até oito colunas desktop sem esticar slots, altura da bandeja flexível, rolagem interna e paginação acessível. Tablet/móvel mantêm seis/cinco colunas.
- Sem mudanças de itens, economia, equipamentos ou estrutura dos saves. Evidências locais em `docs/evidence-inventario-slots/`; rollback por reversão do commit.
- Validação: Node de inventário compacto e Forja, sintaxe de game.js, build e cache aprovados. Chromium nas sete resoluções e 1181×768: 64 slots, páginas sem repetição/perda de 112 itens de teste, busca, fundos internos transparentes, fechamento móvel e ausência de overflow horizontal; sem erros JavaScript observados.


## 20/10/2026 — PNGs do menu Personagem

- Branch `feature/icones-menu-personagem`, base `b6e392a`, incluindo a atualização de Akuma Rank E do colaborador. Talentos, Conquistas e Akuma no Mi receberam PNGs nativos transparentes 24×24; Personagem e Haki preservados.
- PixelLab Pixen: três chamadas aprovadas, 3 gerações cobradas, sem retries ou processamento dos originais. Proveniência e prompts em `docs/MENU-PERSONAGEM-ICONES.md`. Sem mudanças em gameplay/saves/layout.
- Testes Node de menu/UI e build aprovados; PNGs idênticos no build. Menu e navegação conferidos nas sete resoluções em Chromium, sem erros JS observados ou mudança de progresso. API de catálogo de Akuma pendente no preview estático: disponibilidade do backend fora do escopo desta checagem.


## 20/10/2026 — Restaurar o tema de navio

- Branch `fix/tema-nautico-madeira`, base `fe1fc66`. O proprietário rejeitou a troca visual da UI 2.0; restaurados madeira escura, bronze, cordas, verde-marinho e pergaminho, preservando layout, foco e responsividade.
- Tokens de materiais reutilizáveis e estilos existentes ajustados diretamente. Inventário com três colunas de pergaminho, bandeja/slots de madeira escura, pesquisa legível e destaque de raridades; menus, barra de ações, Forja, personagem e demais janelas harmonizados.
- Sem mudanças em gameplay, assets, saves ou regras. Evidências locais separadas em `docs/evidence-tema-nautico/`; rollback por reversão do commit visual.
- Validação: 20 suítes Node, matriz Chromium nas sete resoluções (13 janelas + criação/HUD, toque/horizontal/movimento reduzido), operações reais da Forja e build/cache aprovados. Verificação adicional de contraste em pergaminho e cartões de monstros; cabeçalho/fechar do inventário acessíveis após rolagem nas três larguras móveis. Sem erros JavaScript observados.


## 20/10/2026 — UI/UX 2.0

- Fundação com tokens, componentes e factories DOM, camadas isoladas para o legado e uma única prioridade global de visibilidade. Os 1112 usos textuais anteriores de `!important` foram migrados sem excluir as regras de funcionalidades.
- HUD nas bordas: Haki junto às ações, perfil menor, menus diretos, áudio em área própria, filtros locais do chat, expedição recolhível e rota junto ao progresso. Superfícies fixas compartilham o mesmo contexto de empilhamento.
- Janelas de inventário/forja/personagem/talentos/conquistas/Haki/frutas/viagem/prisão/contratos/mercador/ajuda e criação usam a base comum; contraste dos atributos e notificações em fluxo revisados. Foco, Escape, backdrop, confirmação e abertura no início do conteúdo padronizados.
- `docs/UI-DESIGN-SYSTEM.md` e `AGENT.md` orientam futuras janelas. QA em Chromium nas sete resoluções, toque/horizontal/movimento reduzido, regressões de Forja/Haki/ícones, build e cache. Nenhuma geração de arte ou alteração de regras de gameplay/saves.

## 20/10/2026 — Ícones de itens PixelLab

- 64 PNGs transparentes32×32, espada45 selecionada pelo proprietário; 35 reduções nearest-neighbor aprovadas e29 fontes nativas32.
- Caminhos atualizados no inventário, forja, drops, criação das classes, Livro da Vontade e recompensas da prisão. SVGs antigos preservados; catálogos, stats e saves sem mudança.
- Consumo54 na produção e10,1 na amostra; duas correções Pixen adicionais aprovadas. Documentação e teste visual em `docs/ICONES-ITENS-PIXELLAB.md` e `tests/item_icons_browser.py`.

## 19/10/2026 — Caçadas regionais 1–20

- Níveis fixos por setor: Dawn 1–10 e Conchas 11–20; entrada de Conchas passa para Nv.11.
- Chefes Nv.10/Nv.20 com arena final, 12 abates locais e espera de 90s persistida após derrota.
- Avisos no chão, mira travada, interrupção por controle e tentativa de desvio automático.
- Rota por caminhada, quatro contratos locais e arma rara/épica de primeira vitória, com resgate transacional protegido contra mochila cheia.
- Módulo `hunt-system.js`; sem mudanças de terreno/dimensões ou gerações pagas. Integração e resumo para o colaborador em `docs/CACADAS-1-20.md`.
## 19/10/2026 — Integração de Akuma no Mi com trilhas sonoras

- Branch `feature/akuma-no-mi-release` atualizada por merge de `origin/main` (`508733f`), preservando o compêndio, slot, bônus e VFX das frutas e o novo módulo de áudio com as duas trilhas.
- Conflito em `tools/build_pages.py` resolvido incluindo `akuma-system.js`, `audio-system.js` e `audio-system.css`. `index.html` carrega ambos os módulos; o build copia as músicas em caminhos relativos.
- Validação: 15 suítes Node passaram; sintaxe de `game.js`, `akuma-system.js` e `audio-system.js` passou; `python tools/build_pages.py` gerou os três módulos com hash de cache e copiou as duas músicas. No navegador local, controle de música, abas e slots de Akuma no Mi foram conferidos.
- Saves permanecem isolados: Akuma no Mi usa o save do personagem existente; preferências de áudio usam `mare-partida-audio-v1`. Para desfazer, reverter o merge na branch, sem alterar `main`.

## 19/10/2026 — Constelações, conquistas e finais passivos

- Árvore conectada com tronco, ponte, finais, arraste/zoom e foco; removido o grid independente.
- Nova aba Conquistas com 31 metas e até 72 PT extras quando todos os sistemas forem liberados; histórico observado, resgate único, orçamento derivado e hooks futuros.
- 21 finais das sete classes integrados aos eventos reais de combate. Recursos na HUD, clone, campos, rebotes, escudos, CC e reviver com recargas persistidas.
- Dois ramos, um intermediário e um final por build; finais custam 3 PT e exigem 50 comuns mais ponta avançada. Migração v2 mantém ranks antigos e saves.
- Senhor do Submundo autoriza caixas Nv.1 nas caçadas, sem liberar gemas/pérolas diretas globalmente.
- Sem novas gerações pagas. Grupos reais e sistemas de frutas/Haki/Bounty continuam futuros; estado e testes documentados em docs/TALENTOS.md.

## 19/10/2026 — Árvores de Talentos das sete classes

- Personagem passa a apresentar seleção entre status e Talentos, com árvore responsiva e inspeção dos efeitos.
- 1 PT por nível, builds independentes, dois ramos simultâneos, cinco tiers e escolha única entre três exclusivos por classe.
- Integração passiva com dano, precisão, crítico, veneno, controle, quebra de defesa, abates, energia, escudo letal, contra-ataque e drops; efeitos secundários sem recursão.
- Prévia e confirmação atômica, recarga persistida, migração idempotente com backup e reset no porto. Inventário, equipamentos, atributos e exclusividade dos drops preservados.
- Suporte usa somente destinatários reais; a versão permanece solo, sem grupo fictício. Contratos de cura em corrente e controle preparados para a integração futura.
- Arquitetura, parâmetros iniciais e limitações em docs/TALENTOS.md. Nenhuma geração paga.

## 19/10/2026 — Modos de jogo e rework da seleção de fases

- M/HUD, NPC e comandos de viagem abrem lista de modos com ícone + texto. Arquipélago e Impel Down independentes; removida a aba da prisão do mapa.
- UI da prisão com navegação por andares liberados, entrada bloqueada, nível/ondas, monstros previstos com imagem/nome/quantidade/vida/ataque, primeira conquista e Marcos no painel inferior direito.
- Retirados os fatores, fórmula e tabela de escala da interface. Matemática preservada no módulo lógico, sem backend remoto novo.
- Composição prevista reutiliza os monstros existentes, três ondas e nível por andar, com chefes a cada dez. Nenhuma partida/onda real habilitada.
- Opções de avanço automático e pausa antes de chefes persistidas. A base de conclusão fornece a próxima ação quando disponível; em produção permanece indisponível.
- Regras de caixas, drops e saves preservadas. SVG original da prisão, sem consumo pago. Detalhes e testes em docs/IMPEL-DOWN.md.

## 19/10/2026 — Impel Down e rework de drops

- Aba em Mapa com 100 andares, detalhes de dificuldade e marcos, todos bloqueados para entrada. HUD continua com seis ícones.
- Base pura de progressão por vitória sequencial e escala HP/ATQ/DEF de 0,5×, 2×, 3×…10× por blocos. Encontros e mapas da prisão não habilitados.
- Removida a rolagem global de Pérolas de monstros, inclusive chefes. Gemas/Pérolas/Caixas reservadas à origem Impel Down; gemas ainda sem item ou regras.
- Dez marcos, nos andares 5 a 50, de uma Caixa de Pérolas Nível 1. Livro de concessões e prêmio pendente com mochila cheia; APIs bloqueadas em produção.
- Caixas Nível 1/2/3 preparadas como consumíveis; abertura confirmada, pérola do mesmo nível, cinco atributos equiprováveis e persistência transacional. Níveis superiores sem marcos habilitados.
- Estoque de pérolas, itens, sockets e progresso preservados. Migração idempotente com backup local; caixas excluídas de equipamento/forja. Build Pages com módulo e hashes de cache.
- Documentação: docs/IMPEL-DOWN.md. Sem consumo pago.

## 19/10/2026 — Regiões e detalhes do Arquipélago

- Abas abaixo do título: East Blue padrão, Alabasta bloqueada. Oito ilhas com faixas sequenciais de dez níveis.
- Ilha Dawn e Cidade das Conchas renomeiam as áreas existentes; IDs beach/swamp, entrada Nv. 1/Nv. 8, terrenos, combate e saves preservados.
- Clique inspeciona; botão separado realiza a viagem. Seis destinos futuros inspecionáveis com viagem bloqueada.
- Preview dos chefes existentes e fallback Indisponível para ausência de configuração ou erro de imagem. Drops reais nas duas áreas; sem porcentagens fictícias.
- Catálogo archipelago.js incluído no preview ao vivo e no build Pages com hash de cache. HUD por ícones e água animada preservadas.
- Regras e verificação: docs/ARQUIPELAGO-REGIOES.md. Sem consumo de gerações pagas.

## 19/10/2026 — Metas de nível nos navios

- Ruínas de Brasas exibe Meta 1–10; Fenda da Névoa, Meta 10–20. São faixas recomendadas, com requisitos reais Nv. 1/Nv. 8 preservados.
- Destinos futuros mostram Meta a definir e continuam bloqueados. Sem alteração de progressão, mapas, saves ou consumo pago.


## 19/10/2026 — Mapa de viagens por navios e menu de ícones

- Unificação Mapa/Caçadas em janela de água animada, seis navios em círculo e bússola central; sem novo mapa de jogo.
- Navios 1 e 2 usam os mapas existentes, com os requisitos Nv. 1/Nv. 8 preservados. Navios 3–6 bloqueados como Em breve.
- Seis ícones no menu, rótulos por hover/foco, nomes acessíveis; sem hambúrguer e sem expansão que voltava a exibir textos. Preferências antigas preservadas no save, sem aplicação ao novo menu.
- NPC/atalho M/botão de expedição convergem para Mapa; escolha faz a viagem real. Removida a duplicação com a lista antiga e o mapa local no mesmo menu.
- Testes de integração adaptados para escolher o navio, com navegação, requisitos, destinos futuros, foco/teclado/toque, animação real/reduzida e persistência. Artes/saves/mapas preservados; nenhum consumo pago.
- Validação: todos os testes Node/sintaxe, oito grupos de viagens (cinco resoluções + bloqueios + água em relógio real + ausência de exceções), oito da área, doze de ilha/HUD, três de inventário/atributos e pacote Pages mobile passaram.
- Base e4e405b, branch feature/mapa-navios-menu-icones; rollback por reversão, sem migração de save.


## 19/10/2026 — Ruínas compactas e padrão de mapas

- Redução de 64×64 para 32×32 tiles de 64px: mundo 2048×2048, metade da largura/altura, um quarto da área anterior.
- Composição refeita: três níveis, dois paredões com colisão, cinco escadas, oito casas com acessos à rua e uma única ponte diagonal sobre lava, necessária para chegar à fortaleza.
- Cais/estaleiro com carga e mastros, ruínas altas com colunas, fachadas orientadas às ruas e naufrágios na água; 37 elementos de cenário. Sem novas gerações pagas.
- Renderizador e mapa de navegação usam dimensões do modelo, sem limites 64/4096 fixos. Spawn e proximidade do chefe ajustados à escala compacta; economia, combate, saves e artes preservados.
- AGENT.md seção 5.3 fixa 32×32 tiles/64px para mapas futuros e critérios de pontes, elevações e fachadas. Mapas legados exigem tarefa explícita para redimensionar.
- Oito grupos Node específicos e regressões existentes; aceitação desktop/mobile, ponte/escadas, vinte derrotas, retorno/persistência e pacote Pages versionado. Evidências locais fora do Git.
- Checkpoint: branch feature/ruinas-compactas-32, base 86b85c1; rollback por reversão do commit, sem migração de save.


## 19/10/2026 — Atualização de cache no GitHub Pages

- O build agora adiciona hash de conteúdo aos endereços dos 13 scripts e duas folhas de estilo. Um HTML novo não reutiliza o endereço dos scripts de uma publicação antiga.
- Não limpa localStorage, não migra saves e não altera o jogo ou o mapa.
- `tests/pages_cache_browser.py`: pacote estático validado em Chromium mobile 393×852, script antigo disponível no endereço sem versão, mapa embers 4096×4096, quatro monstros carregados, save preservado após recarga e nenhuma exceção.
- Build Pages e seis grupos Node da área passaram. Captura local em docs/evidence-pages-cache/mobile-new-map.png.
- Uma página que já estava aberta precisa ser reaberta; o link com query nova força a busca do documento atualizado no mesmo domínio, preservando o save.


## 19/10/2026 — Ruínas de Brasas 64×64

- Reconstrução em mundo 4096×4096, sete setores, rotas navegáveis, ruínas e quatro monstros com frames 48×48.
- Terrenos Pixen nativos 64px, atlas Pro, fogueiras em quatro quadros e fluxo de água/lava; fontes preservadas.
- Spawn alcançável por distrito, chegada protegida, chefe na fortaleza e retorno pelo cais. Corrigida continuação do tick de caça após retorno ao lobby.
- Cache de terreno limitado a 20 chunks; painel Mapa traça trajetos reais. Save `beach`, economia e mapa da Fenda preservados.
- Todos os testes Node, sete grupos de navegador específicos e doze de regressão da ilha/HUD passaram. Três resoluções, vinte derrotas, retorno e recarga. Build Pages validado.
- Referências, custo informado de 39 gerações e limitações em RUINAS-BRASAS.md e ART_BIBLE.md. Caminhada/ataque dos monstros adiados por orçamento; oito poses estáticas por monstro.
- Branch/checkpoint: feature/ruinas-brasas-64x64; rollback por reversão do commit, sem migração de save.


## 18/10/2026 — Slots de fusão e inventário de pérolas

- Cinco slots reais em ambas as modalidades, com clique, drag, remoção individual e limpeza; seleção sem consumo.
- Pérolas agrupadas somente pelo estoque atual, com filtros, quantidade livre e unidades bloqueadas identificadas.
- Fusão de pérolas valida exatamente cinco IDs selecionados; incompatibilidade, repetição e itens ausentes são recusados antes do pagamento.
- Estoque aberto atualiza após loot/consumo; custos e probabilidades preservados.
- Confirmações listam materiais e consequências. Testes/capturas em evidence-fusion-slots; regras em FUSAO-SLOTS.md.

## 18/10/2026 — Refatoração da Forja

- Seleção visual de equipamentos e pérolas, busca/filtros/paginação/lista e painéis com rolagem independente.
- Refino até +20, garantia até +5, custos por nível e histórico, mantendo fórmula de status e sem destruição/rebaixamento.
- Fusão de cinco equipamentos por raridade, nível mínimo, tipo escolhido e arma da classe; Supremo desabilitado.
- Reforja por linha ou total, contador de custo +30%, confirmação sem RNG antecipado.
- Confirmação para imbuimento, remoção, fusões e aprimoramento; revisão transacional e trava contra clique repetido.
- Migração v3 com backup original; ícones, mapas, câmera, personagens e combate preservados.
- Regras em FORJA-REFATORACAO.md; testes e capturas em evidence-forge-refactor.

## 18/10/2026 — Forja 2.0 e preservação do polimento em andamento

Implementados modelo transacional independente e quatro abas reais. Aprimoramento mantém preço/chance/+5 e usa área reservada de resultados.25 pérolas têm catálogo/ícones, instalação, remoção com custo e fusão. Seis raridades aplicam multiplicador na base, extras escaláveis sem repetição e sockets. Reforja troca apenas extras após confirmação. Extras e percentuais passam pelo cálculo central do personagem e são exibidos no inventário; equipamentos antigos têm migração determinística com backup do JSON original.

Mantidos os ajustes já implementados no pedido anterior: menu compacto/expandido com preferência, HUD com nome/nível separados, grade7×5, comparação/feedback de equipamento, resultado de atributos e notificações compactas. As seções removidas do menu Personagem continuam ausentes. Nenhuma nova alteração de mapa/câmera/sprite ou geração paga.

Arquivos: novos `forge-system.js`, `forge-ui.js`, `assets/ui/pearls/`, `tools/forge_economy.cjs`, `tests/forge-system.test.cjs`, `tests/forge_browser.py`, relatório/catálogo/evidências. Alterados `game.js`, `character-system.js`, `index.html`, `ui-nautical.css`, `tools/dev_server.py`, README e regressões. A sprint anterior em andamento também adicionou auxiliares de captura/feedback e `tools/simulate_initial_balance.cjs`; seu diagnóstico está em `BALANCEAMENTO-INICIAL.md`, sem aplicar a curva de inimigos candidata.

Testes:11 grupos Node da forja;25 combinações de pérolas,1.000 resultados de raridade,6 raridades e7 classes. Cinco grupos da forja no Chromium, operações reais nos três tamanhos, persistência e migração. Mais12 grupos de personagens,12 de ilha/HUD,7 de UI náutica e3 de feedback/menu, além das regressões Node existentes. Simulação econômica:2.000 jornadas até Nv.5; custo exato esperado4.800.000dobrões, média simulada4.884.105.

QA encontrou e corrigiu: resultado antigo fora da dobra, movido para região própria no início da operação; menu móvel sobre a HUD, separado verticalmente; teste de cancelamento que comparava relógio/regen, ajustado para conferir dados persistentes de progresso/recursos; alvo da forja atualizado ao equipar item pela mochila. Nenhuma fórmula de nascimento ou proposta de curva de monstros foi aplicada.

Checkpoint da Forja: `C:/Users/Marcos/Desktop/MARE/backups/mare-partida-v12-before-forge2-20261018-202127`. Checkpoint anterior ao polimento: `C:/Users/Marcos/Desktop/MARE/backups/mare-partida-v12-before-polish-20261018-183306`. Restauração deve respeitar edições posteriores; os backups de código não são cópias do LocalStorage. A cópia anterior à migração fica no próprio navegador, chave `-before-forge-v2`.

Limite econômico registrado: chances prescritas tornam Nv.5 um objetivo extremamente longo; não se inventou pity, Supremo ou comércio. O protótipo continua local, sem servidor.

## 18/10/2026 — Interface náutica, atributos e ícones

Base: pasta corrente V12 sem Git. Auditoria e checkpoint realizados antes das edições. Não foram importados arquivos de versões antigas.

Antes: nascimento 5×5, distribuição unitária, símbolos como itens/menu, inventário com imagem antiga e janelas com estilos divergentes. Depois: tabela de nascimento total50 por classe, transações de pontos por quantidade, menu com assets fornecidos, renderer atual na prévia, 35 ícones próprios e sistema visual comum nas janelas.

Arquivos alterados: `character-system.js`, `game.js`, `index.html`, `README.md`, `tools/dev_server.py`, `tests/character-system.test.cjs`. Arquivos adicionados: `ui-nautical.css`, `assets/ui/items/` (35 SVGs e manifesto), `tools/create_item_icons.py`, `tests/ui_nautical_browser.py`, `docs/UI-ATRIBUTOS-AUDITORIA.md`, `docs/UI-HUD-ATRIBUTOS.md`, esta entrada e evidências. O servidor observa também o CSS compartilhado para recarregar a prévia ao salvar.

Verificação executada:

- `node --check game.js` e `node tests/character-system.test.cjs`: sintaxe e 12 cenários de atributos/migração.
- `node tests/world-system.test.cjs`: 39 verificações; `node tests/island-world.test.cjs`: 8 rotas e serviços.
- `node tests/combat-animation.test.cjs`, `node tests/combat-sprites.test.cjs`, `node tests/bento_directions.test.cjs`: estados, impacto, direção, pivô e playback passaram.
- `C:/Python313/python.exe tests/ui_nautical_browser.py`: 7 grupos; criação das sete classes, todos os incrementos, cancelamento, insuficiência, confirmação, saves v1→v2, troca de classe, 35 artes, onze slots e todas as janelas nos três tamanhos pedidos.
- `tests/characters_browser.py` com `MARE_CHARACTER_EVIDENCE_DIR=evidence-ui-character-regression`: 12 grupos passaram; combate/progressão das sete classes, migração antiga, inventário/forja e cura reais.
- `tests/island_browser.py` com `MARE_EVIDENCE_DIR=evidence-ui-island-regression`: 12 grupos passaram; HUD sem sobreposição, NPC após mover câmera, mais de 20 derrotas, contrato, retorno/recarga e caminho ao cais. Também verificou 768×740 e 390×844.
- SHA256 de 132 arquivos protegidos contra o checkpoint: nenhuma diferença. Resultado em `evidence-ui-nautical/protected-files.json`.

Correções durante QA: a primeira versão usava `data-panel` no contêiner e capturava cliques destinados a fechar/equipar; substituído por `data-view`, validado pelas ações reais. Compactados painel de atributos e seleção de classes após inspeção das capturas. O teste de confirmação compara dados de progresso, sem exigir que o relógio de tempo jogado pare durante a captura. Testes finais concluídos sem erros JavaScript nos contextos isolados.

Capturas reais desta entrega em `evidence-ui-nautical/`, com galeria `index.html`; as evidências de regressão têm pastas próprias e não substituem o histórico artístico anterior.

Compatibilidade: investimentos permanecem separados da base e do orçamento. A migração é idempotente e preserva cópia anterior no navegador. Checkpoint de arquivos em `C:/Users/Marcos/Desktop/MARE/backups/mare-partida-v12-before-ui-attributes-20261018`; restauração deve respeitar trabalho posterior. Nenhum save do usuário foi acessado pelos testes.

Limites: sem paperdoll por peça de equipamento, sem mercado/cofre funcional; os botões existentes permanecem indisponíveis. Não foi feito balanceamento final do novo ritmo inicial. Próxima avaliação recomendada: playtest dos 50 pontos por classe e do tamanho dos textos, antes de expandir recursos.


## 19/10/2026 — Despertar (Haki), branch feature/haki-despertar

Base e2abfcb (PR #10). Adicionadas regras, estado persistente/efêmero, aba bloqueada com requisitos, livro consumível no fim do catálogo, drops de chefes Nv.30+, barra de Vontade, toggles manual/auto exclusivos e Rei/R com stun/debuff. Integração real em combate, conquistas e save transacional; preserva estoque e builds. Correção de foco da árvore ao redimensionar e da automação que não deve sobrescrever escolha manual. Três VFX do Workbench PixelLab preservados em RGBA, com export, metadados e blueprint; ícones 32×32 pagos ainda aguardam aprovação.

Validação: 13 suítes Node, Haki end-to-end em cinco resoluções e 20+ abates, sete classes de talentos, UI/transações da constelação, build e Pages/cache (25 recursos). Capturas em `%TEMP%/mare-haki-qa/`, excluídas do Git. Regras, compatibilidade e rollback em `docs/HAKI.md`. Estado: desenvolvimento concluído para lógica/HUD/VFX; sprint artística parcial pelos ícones pendentes. Nenhuma nova geração paga ou liberação da prisão/chefes diários.


### 19/10/2026 — Conclusão dos ícones Haki nativos32

Primeira chamada Pro aprovada: 10 gerações; retornou 16 ícones individuais64 em vez da grade solicitada. O proprietário recusou a redução e aprovou uma nova chamada32 (10 gerações). As 64 alternativas nativas32 foram inspecionadas; seleção delegada 33/16/23/61, copiada sem alteração para Armamento, Observação, Rei e Livro. Ícones no painel, mochila e botão Rei/R; `iconsReady:true`. Originais preservados, nenhum asset64 reduzido entrou no jogo. Custo total confirmado desta etapa: 20 gerações. Manifestos/blueprints registram ambos os resultados. Suíte de navegador Haki verifica imagens realmente carregadas e dimensões nativas32, cinco resoluções, transações e combate; build/cache mantêm 25 recursos versionados. PR #11 deixa de depender de arte pendente e fica pronto para revisão/merge após validação.

## 25/10/2026 — Hoya e aura Beta

Branch feature/hoya-genie-beta-aura sobre f6d1232. Gênio existente de 96px, buff 144px, controle por clique, proteção do invocador, atributos e duas habilidades Rank B. Nova aura Beta de 37 frames na passiva e prisão. Implementação, origem e testes em [HOYA-RANK-B.md](HOYA-RANK-B.md). Saves e índices anteriores preservados; sem novas gerações PixelLab.

Validação: 77 arquivos Node, 91 testes Python; Hoya em três resoluções com 20 abates, Beta/Hana e Supa no navegador, build Pages e diff check aprovados. Capturas fora do repositório; nenhuma geração paga.

## 25/10/2026 — Cancelamento Hoya e aura de energia Beta

Branch fix/hoya-controls-beta-orb sobre becbb85 (merge PR114). Botão/tecla 1 alterna para Cancelar Gênio durante a invocação. Cancelamento encerra todas as mecânicas temporárias e restaura o personagem, preservando energia e os prazos originais de recarga; botão Reconjurar inicia outra invocação somente após a recarga. Rota hoya-cancel valida a instância e invalida o ataque antigo. Skill 2 do Gênio subiu 16px vezes a escala, alinhando a base da folha aos pés. Beta passa a usar energy-orb-take-3 original (25×83ms), em primeiro plano, com a base cobrindo os pés, na passiva e prisão; tether preservado. Fontes anteriores de gosma removidas por não serem mais usadas. Nenhuma geração paga; saves e passivos preservados. Para reverter, reverter o commit desta branch.

Validação desta correção: 77 arquivos Node e 92 testes Python aprovados. Hoya no navegador em 1920×1080, 1366×768 e 1280×720; cancelamento real pelo botão, sem energia, preservação exata dos cooldowns, remoção da proteção, bloqueio da Skill 2 e reconjuração após recarga no relógio de teste. Beta/Hana na API local com nova aura e prisão, tether, mitigação, multihit e stun aprovados. Build Pages, preview estático e diff check aprovados; capturas locais de 25/10/2026 fora do Git.

## 26/10/2026 — Transição comum Zoan

Branch feature/zoan-transform-transition sobre 9d227ad. explosion-take-2 original em toda mudança de forma Zoan; 17×71ms, overlay frontal seguindo o personagem e revelação gradual da nova forma. Observador comum por identidade atende novas frutas sem lista de IDs e permite envelope visual maior por metadados. Reload/mapa/morte limpam a transição. Formas, combate, saves e recargas preservados. Origem, reprodução e reversão em [ZOAN-TRANSICAO.md](ZOAN-TRANSICAO.md). Nenhuma geração paga.

Validação: 81 arquivos Node, 92 testes Python; navegador nas sete Zoans em ambos os sentidos, três resoluções, API e Pages, morte/mapa/reload e recusa da API aprovados. Build Pages e diff check sem erros. Capturas recentes fora do Git.

## 26/10/2026 — Jiki Jiki Rank B

Branch feature/jiki-rank-b sobre 89ecb2d. Catálogo/lore/ícones/passivos, Grande Devorador com carga 6s e reconjuração gratuita, barra e partículas seguindo o jogador, dano 200–450%, raio de 2 tiles e explosão original; Punho Foguete homing com loop estrito 1–12 e despedaçamento 13–17, 250% no alvo. Backend valida tempo de carga/voo, energia/recargas, alcance, dono/instância e tokens únicos. Nove arquivos originais importados sem geração paga. Limpeza de carga, projéteis e VFX em transições/morte/retirada, recargas preservadas. Descrição dos itens de fruta conectada ao tooltip da mochila. Documentação e reversão em [JIKI-RANK-B.md](JIKI-RANK-B.md).

Validação: 82 arquivos Node e 99 testes Python; navegador em três resoluções, API local (inclusive 6s reais até lançamento automático), 20 abates e limpeza de estados. Build Pages, preview estático e diff check aprovados. Evidências e banco de QA fora do Git.

## 26/10/2026 — Árvores de talentos: Canvas e ícones HD

Base: 2f034b2; branch feature/talent-node-icons-dependencies.

Refatoração interna das sete árvores, preservando os 147 talentos, investimentos e regras. Canvas para conexões/ícones; configuração por classe, estados bloqueado/disponível/máximo, clique para investir na prévia e confirmação transacional existente. Nove ícones PixelLab 512×512 substituem os glifos da árvore; conquistas e HUD externo preservados. Requisitos comuns declarados nos dados e compartilhados por validação/normalização.

Arquivos: talent-system.js, talent-ui.js, game.js, ui-screens.css, assets/manifest e testes/documentação específicos. Nenhum save, credencial ou evidência em massa incluído. Evidências locais de 26/10 na pasta temporária de QA, fora do Git. Sem migração nova ou mudança de balanceamento; rollback por revert do commit.

Validação desta entrega: 83 suítes Node, 99 testes Python de backend/artes e 4 de hierarquia aprovados. Novo teste de navegador aprovado nas sete classes e sete resoluções, incluindo toque, falha de storage, saves v1, confirmação/reload, máximo, dependências e fontes HD. Mesmo fluxo principal aprovado no preview estático. Build Pages aprovado; 100 hashes JS/CSS e cópia dos assets conferidos. O teste legado pages_cache_browser.py falhou na asserção MareEmberRenderer.stats().monsters == 4 ao visitar Dawn; o renderizador do mapa não foi alterado nesta tarefa. Nenhum merge automático.

## 26/10/2026 — Revisão dos talentos aprovada pelo proprietário

Branch fix/talent-tree-96px-special-icons, a partir de main e302c09 (PR #120 já incorporado). Preservadas as alterações recentes do pacote Paper Doll do outro colaborador.

Ícones em 96px reais no zoom inicial, nove recortes transparentes, fundo oceânico enviado, janela responsiva com cabeçalho compacto e inspector sob seleção. Criados e integrados 42 ícones PixelLab específicos (21 intermediários + 21 finais), com transparência e manifestos de proveniência. Junção visual dos requisitos dos finais reduz cruzamentos. Sem mudança de save ou balanceamento.

Validação inicial: 83 suítes Node; navegador nas sete classes e sete resoluções; mesmo fluxo no pacote Pages; build aprovado. Revalidação sobre main atual registrada no PR. Capturas e auditoria de alpha ficam somente na pasta temporária local de revisão, fora do Git. O proprietário confirmou o visual e autorizou o envio. Rollback por revert do commit, preservando armazenamento local.

Validação final sobre e302c09: 84 suítes Node aprovadas; teste específico de assets repetido após conferir unicidade dos 42 PNGs e hash do fundo. Navegador aprovado nas sete classes e sete resoluções, também no pacote Pages atualizado, sem erros de página.

## 27/10/2026 — Impel Down jogável

- Branch feature/impel-down-map-progression, base58988dc. Solicitação explícita substitui a prévia bloqueada: um monstro por andar, HP/ATQ/DEF ×1,30 composto e chefes a cada5.
- Importado o mapa original PixelLab (34×21 células64), sem gerações ou mudanças na arte. Celas/perímetro sólidos, terreno/lava separado de colisão de tiros; mapa inteiro atrás dos atores. Procedência e SHA em assets/impel-down/provenance.json.
- Controlador independente em prison-system.js/game.js, navegação e combate existentes, spawns opostos, avanço automático, cura entre andares e recargas preservadas. Derrota reinicia o mesmo duelo. Andar100 encerra no porto.
- Gravação antes do avanço, retry visível em falha, ledger de marcos preservado, prêmio pendente com mochila cheia. Sem novo loot/XP/ouro regional. Savev1 e índices de itens mantidos. Preferências antigas preservadas no JSON, substituídas na execução pela subida automática pedida.
- Registro do mapa em world-system.js/HTML/Pages; auditoria aceita --map. Documentação consolidada em IMPEL-DOWN.md. Testes antigos Node ajustados apenas nas expectativas das regras substituídas.
- Validação:127 testes Node passaram; navegador real no código-fonte e pacote Pages, combate e subida, chefe5, hits duplicados, morte/respawn, reload, falha de storage, mochila cheia, resgate único e andar100. Quatro tamanhos:1920×1080,1366×768,1280×720,393×851; painel sem overflow horizontal.
- Regressão combat_vfx_browser.cjs: sete classes,20 abates cada, impactos e HP sincronizados. Auditoria completa:12 mapas,134/134 rotas válidas; no Impel624 células abertas,um componente e2/2 rotas,zero colisores inválidos/duplicados. As29 duplicações dos demais mapas são normalizadas pelo auditor existente, sem editar as fontes.
- Build Pages executado; sintaxe e git diff --check sem erros. Capturas locais temporárias impel-map-*.png e impel-panel-*.png, fora do repositório.
- Limites:chefes específicos e prêmios acima do50 ainda indefinidos; progressão estática/offline, sem servidor autoritativo. Reverter o commit restaura a prévia mantendo backup do save e ledger.

## 28/10/2026 — Deserto de Alabasta

- Branch feature/alabasta-desert,base c9ccaaa. Região Alabasta liberada:Deserto de Alabasta,Nv.40–50,entrada40. Mapa original81×72 tiles64 e111 objetos preservados; muros terreno2 e transições/cantos sólidos, água/exterior com colisão contínua, máscaras alpha no Y-sorting.
- Bananawani45:4244HP,212ATQ,89DEF,25DEF mágica; caminhada e ataque originais,56 frames alinhados sem reamostragem. Ampliação final de50% solicitada, constante em idle/walk/attack; pegada física preservada. Catálogo Python/JS e regras de região integrados. Sem gerações pagas.
-131 testes Node e2 testes Python passaram. Navegador:gate39/40,atributos reais,20 abates com XP/ouro,retorno/reload,24 verificações de muros com ambos atores e80 máscaras com429844 pixels transparentes sem vazamento de chão. Quatro viewports desktop/móvel. Auditoria:12/12 rotas,um componente,zero colisores inválidos/duplicados. Build Pages e diff check passaram. Falhas transitórias do servidor HTTP local padrão foram reproduzidas como scripts não carregados; a execução final passou em HTTP1.1 com backlog128,sem relaxar asserções.
- Procedência e hashes:assets/alabasta/provenance.json; regras,arquivos e reversão:docs/ALABASTA.md. Capturas temporárias fora do Git; saves e índices preservados. Push/PR não significam merge/deploy.

## 28/10/2026 — Respawns fixos e monstros reativos em todos os mapas

- Branch feature/fixed-neutral-monsters,base368cfea.82 pontos comuns fixos nas nove regiões,dois por setor;chefe de Dawn com ponto separado e requisitos preservados. Impel Down mantém um inimigo por andar e passa a reagir apenas a dano.
- Proximidade não provoca ataques;dano alerta somente o alvo atingido. Leash260px,retorno por navegação,proteção durante retorno,vida restaurada na origem e desengajamento após morte do jogador. Inimigos não são removidos ao mudar de setor.
- Respawn após pelo menos30s,no mesmo ponto,com prazo salvo por região para impedir reset por viagem/reload. Migração idempotente preserva progressão e ignora prazos inválidos. Catálogos Python/JS usam reactive_homebound;XP,ouro,drops e arte não mudam.
- Verificação:135 testes Node e2 Python passaram;83 pontos navegáveis e setores corretos;navegador nas nove regiões confirmou neutralidade,retaliação isolada,leash,morte,respawn,persistência/viagem/reload. Impel Down passou progressão/chefes/marcos/storage;Alabasta passou20 abates com o relógio de teste avançando o novo prazo. Build Pages e diff check passaram. Sem gerações pagas.
- Arquivos/reversão em docs/MONSTER-SPAWNS.md. Saves mantêm as mesmas chaves e índices de itens;campo adicional de prazos. Sem merge/deploy automático.

## 29/10/2026 — HUD náutica com materiais raster e molduras em 9-slice

- Branch `feature/nautical-hud-assets-v2`, base `ce262cf` da main; checkout original e dois commits locais de Paper Doll preservados separadamente.
- Auditoria de HUD, inventário, personagem/progressão, forja, mapa/prisão, NPCs, Central, criação e componentes compartilhados em `docs/HUD-NAUTICAL-ASSETS-V2.md`.
- 19 WebPs originais (284.488 bytes), uma geração ImageGen embutida, zero chamadas PixelLab. Madeira, cordame, bronze, petróleo e pergaminho em imagens; seis estados de botão, slots neutros e preenchimentos vivos separados das molduras. PNGs de raridade e artes aprovadas preservados.
- Nova folha final `ui-nautical-assets.css` nas duas entradas e no build; sem alterações em JavaScript de jogo, dados, handlers, fórmulas ou saves. Comparativo representativo único versionado; evidências completas ignoradas.
- 145 testes Node passaram; seis suítes focadas, sintaxe raiz, build/URLs/bytes e diff check passaram. Navegador: 14 janelas em seis viewports, criação móvel, scroll, foco/tooltip, NPC, equipamento/trava/reload, aprimoramento, fusão/imbuir, 59 abates/2 chefes com barras reais e retorno. Moldura de vida estável entre 20,2% e 100%.
- Limites: arraste automatizado inconclusivo também na base; seleção por clique/automática funcional. `supa-browser.test.cjs` sem módulo Node Playwright; não declarado aprovado. Aparelhos físicos/Safari/Firefox e benchmark formal não executados. Rollback e demais limites no relatório. Sem merge/deploy automático.


## 30/10/2026 — Ope/Mero Rank A e HUD de três habilidades

Base c4b7cf6, branch feature/rank-a-ope-mero. Seis habilidades e Shambles dinâmico integrados ao catálogo, combate, HUD e API opcional; assets originais preservados. Relatório de regras, parâmetros iniciais, regressões, fonte dos 158 quadros e rollback: [RANK-A-OPE-MERO.md](RANK-A-OPE-MERO.md). As prévias não reaproveitam o texto de ativação ROOM em outros golpes.


## 31/10/2026 — Bari, Doku e Ito Rank A

Base ab77811, branch feature/rank-a-bari-doku-ito. Nove habilidades integradas à HUD Rank A e ao serviço opcional, 294 quadros originais importados, barreiras com física, venenos cumulativos e controle estrito de Parasite. Regras, decisões iniciais, origem e validação: [RANK-A-BARI-DOKU-ITO.md](RANK-A-BARI-DOKU-ITO.md).

## 31/10/2026 — Inventário pirata HD (revisão visual)

Branch feature/inventory-pirate-hd, base 93368fd. Base .ui-hd opt-in sobre os tokens/componentes existentes, quatro peças PixelLab Pro (25 gerações), molduras por bordas, três painéis compactos e dados reais. Slots/abas/ações preservados; detalhes ativos/passivos estruturados; seleção incremental sem reconstruir a mochila; prévia native96 pronta após carregamento e sem aura de combate sobre os equipamentos. HUD principal preservada.

Testes, custos/origem, arquivos, comparativos, limitações e sequência de telas em [INVENTORY-PIRATE-HD.md](INVENTORY-PIRATE-HD.md). Oito regressões Node pertinentes; inventário fonte/dist em nove viewports, feminino, reload, toque, atalhos, Equipar Melhores e poção; HUD em oito viewports e quatro facções/níveis 49–51; build/diff aprovados. Suite ampla 240/242 inicialmente, Supa browser passou isoladamente após resolver dependência/servidor. Falha sprite-south-hurt reproduzida na base anterior e registrada. Capturas/saves isolados fora do Git. Sem migração, exclusão de assets antigos ou mudança de balanceamento. Rollback pelos commits da branch. Arte aguarda avaliação do proprietário; sem merge automático.


### 31/10/2026 — Refinamento final dos componentes do inventário

Branch feature/inventory-final-components, base 7e24c47 (PR172 ainda em rascunho). Componentes PixelLab isolados, 16 ícones gráficos, quatro placas, moeda Berry oficial reutilizada; 50 gerações confirmadas. Cabeçalho compacto sem cenário, faixas de atributos, letras com sombras curtas e quatro ações 2×2. Comparação canônica em cópia do mesmo slot: maior verde, menor/igual vermelho; estados especiais explícitos, sem alterações do save na seleção. Zeros de atributos/+0 ocultos, penalidades mantidas; Forja com item/contexto preservado sem consumo ao abrir. 18 testes Node aprovados; inventário fonte/dist em nove tamanhos, layout em sete, comparação/Forja e persistência no Chrome; build/diff passaram. [Relatório](INVENTORY-FINAL-COMPONENTS.md). Capturas reais e saves controlados fora do Git. Sem novas artes de itens/personagens, migração ou merge automático.


### 31/10/2026 — Talentos: artes descobertas, seleção alinhada e zoom mínimo 58%

Branch fix/talent-icons-selection-zoom, base main 4788ca4. Intermediários/finais deixaram de receber moldura genérica com preenchimento; alvos comuns tiveram margem legada removida. Anel único alinhado no DOM para seleção/máximo/hover/foco, sem duplicação no Canvas. Limite 58%–180% compartilhado por botões, visão geral, roda, teclado e pinça; arraste sem seleção de texto. Sem alteração de passivos, investimentos ou saves e sem gerar arte nova. Dez resultados Node aprovados; Canvas nas sete classes/sete resoluções e roteiro visual na fonte/dist com toque e persistência passaram. Build e diff aprovados. Roteiro legado talents_browser.py não iniciou por Chromium ausente; não contado como aprovado. Detalhes e rollback em [TALENTOS.md](TALENTOS.md). Workflow específico adicionado; capturas/saves isolados fora do Git.


### 31/10/2026 — Quadro de Contratos HD

Branch feature/contracts-board-hd, base c03d607. Moldura única, duas colunas, arte aprovada da Nami à direita, 12 ícones PixelLab (35 gerações), Berry e materiais oficiais reutilizados. Por orientação expressa, os dez contratos atuais aparecem em Diários, mantendo progresso/resgate único; Semanal e Mensal estão vazias, sem calendário inventado. Progresso agregado conta contratos, e recompensa final permanece A DEFINIR, sem entrega. Apresentação incremental no painel compartilhado, sem novo motor de missões ou migração. Quinze resultados Node e contratos fonte/dist em nove resoluções passaram; regressão de inventário/HUD também aprovada. [Diagnóstico, recursos, testes, pendências e rollback](QUADRO-CONTRATOS-HD.md). Evidências e saves controlados fora do Git; merge depende do proprietário.


## 31/10/2026 — Talentos HD

Branch feature/talents-hd; base 003a90cf (PR #178). Três colunas, árvore compacta, bônus totais reais, cabeçalho de madeira e centralização óptica dos medalhões. Sistemas de talentos/combate e saves preservados. Uma arte de fundo PixelLab Pro, 25 gerações; ícones originais intactos. Testes Node, Chromium nas sete classes e sete resoluções, build Pages. Detalhes e rollback: [TALENTOS-HD.md](TALENTOS-HD.md).


## 01/11/2026 — Compêndio HD de Akuma no Mi

Branch feature/compendium-hd; base 022004b (PR #179). Cabeçalho em toda a largura, abas de tipos, ranks separados, galeria e detalhes com dados canônicos. Silhuetas individuais dos ícones HD, inclusive Zoan; classificação S Supremo, A/B Lendário, C/D Épico e E Raro compartilhada com inventário/tooltips. Registro permanente com proteção contra duplicação e falha local de salvamento; fórmula de bônus preservada e reutilizada. Uma decoração e três símbolos PixelLab, 31 gerações; nenhum ícone de fruta refeito. Acentuação de Rank A corrigida e descrições genéricas de três Rank S completadas sem alterar números. Testes Node, serviço Python, Chromium em oito resoluções e build Pages. Documentação, compatibilidade e rollback: [COMPENDIO-HD.md](COMPENDIO-HD.md).

Regressão extra: Supa, Doru, Neko, Ushi e Lobo aprovados; Ryu mantém diferença preexistente de 1 px entre idle/walk frontal, reproduzida com a base e o teste originais. Nenhum sprite ou limite da asserção foi alterado.


## 01/11/2026 — Conquistas e Hierarquia dos Mares HD

Branch feature/achievements-hierarchy-hd, base 0897d9f. Duas janelas HD, resumo/resgates permanentes, consulta das quatro facções e dos 32 títulos, novas insígnias PixelLab e ranking filtrado no serviço antes do Top 10. Regras, save e emblemas preservados. [Relatório, arte, testes e rollback](CONQUISTAS-HIERARQUIA-HD.md).

## 01/11/2026 — Haki: domínio próprio, fragmentos e arte negra/carmesim

Branch `feature/haki-mastery-hd`, base `68ea929`; checkout isolado para preservar o trabalho local. Nova rota, 16 nós configuráveis, gate Armamento + Observação, três materiais empilháveis e investimento atômico. Motor Haki/Vontade único, H/J/K e interação Logia preservados. 19 ícones PixelLab Pro e 3 animações Workbench exportadas, com alfa e pivôs. Superfície compartilhada de madeira/metal escuro.

Antigos despertados recebem estrutura nova e referência recuperável; compensação/Rei pendentes do proprietário, sem ranks gratuitos ou materiais distribuídos. Não há fontes de fragmentos na jornada normal. Pendência obrigatória HAKI-QUEST-DROPS em `docs/haki/PENDENCIAS_HAKI.md`; ponteiro curto no AGENT.

Arquivos centrais: haki-progression/system/ui/art, haki-mastery.css, game, inventário/arte de itens, forge/dev, index/ui-preview, build, assets/haki/mastery, testes e workflow Haki. Testes e medidas reais em [haki/VALIDACAO.md](haki/VALIDACAO.md); arquitetura e rollback em [haki/DOMINIO.md](haki/DOMINIO.md). Capturas recentes ficam fora do repositório/como artefatos de CI. Nenhum asset antigo foi excluído.
