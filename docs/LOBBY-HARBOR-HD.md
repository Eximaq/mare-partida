# Lobby — porto modular HD

Rebranding visual do mapa `lobby` no estilo da Vila Dawn modular, reunido na branch `feature/atualizacao-mapas-modulares`, do [PR #422](https://github.com/Eximaq/mare-partida/pull/422). **Manter sem merge enquanto o proprietário reúne os mapas.**

O porto usa terreno composto por materiais, objetos independentes e animação ambiente. São **158 objetos**: 91 substituições visuais dos objetos existentes e 67 plantas adicionais. As novas artes têm **18 tipos em três atlas PNG nativos de 1536 × 1024**, com transparência; seis arquivos compartilhados conservam exatamente os materiais e objetos da Dawn aprovada.

A composição inclui Forja das Correntes, mercado, taverna, capitania, armazéns, farol, quadro de contratos, âncoras, guincho e embarcações. Construções, personagens e vegetação entram na mesma ordenação por base. O mar, as plantas, as bandeiras, os navios, a areia, as chamas e a fumaça seguem o [padrão de ambiente vivo](MAPAS-AMBIENTE-VIVO.md).

## Uso no jogo e prévia

`index.html` e `ui-preview.html` carregam os novos módulos. `game.js` usa o renderer do porto para preparação, chão, objetos e ambiente quando o mapa ativo é `lobby`. O cenário é desenhado pelos sprites separados; a imagem antiga permanece no repositório.

O mapa continua com **3840 × 2624 unidades**, e os dados originais de navegação, colisão, chegada, NPCs e portal permanecem intactos. O renderer ajusta somente a cobertura visual da câmera no cliente para mostrar o oceano completo. O `rulesHash` completo foi conferido e permanece idêntico; saves, serviços e recompensas não mudam.

A [prévia navegável](../prototypes/maps/lobby/index.html) usa esse mesmo renderer e a navegação do lobby. Seu personagem de referência é Luffy a 105 unidades de altura. Ela não abre uma sessão multiplayer nem executa a economia dos serviços. Veja [como abrir e os controles](../prototypes/maps/lobby/README.md).

![Visão geral do porto](review/lobby-hd/Lobby_Visao_Geral.jpg)

[Detalhe em escala de jogo](review/lobby-hd/Lobby_Detalhe.png). As duas imagens foram produzidas pelo renderer real em Canvas/Skia; o [registro de renderização](review/lobby-hd/render-verification.json) informa câmera e dimensões.

Também acompanham o PR a [câmera mobile de 393 × 852](review/lobby-hd/Lobby_Canvas_Mobile.png) e o [vídeo de movimento de 10 segundos](review/lobby-hd/Lobby_Canvas_Movimento.mp4). O [registro dessas capturas](review/lobby-hd/canvas-verification.json) distingue renderização de cenário de playtest do HUD. Foram inspecionados o enquadramento estreito e dois frames do vídeo; fogo, folhagem, bandeira e água mudam sem deslocar as bases.

## Arquivos principais

| Arquivo | Responsabilidade |
| --- | --- |
| `lobby-harbor-data.js` | Associa cada objeto existente à nova arte e distribui as plantas. |
| `lobby-harbor-terrain.js` | Compõe materiais, caminhos, praia e cais a partir do piso existente. |
| `lobby-harbor.js` | Carrega os atlas, prepara o cenário e desenha objetos e efeitos. |
| `world-ambient-motion.js` | Movimento compartilhado, com pausa e preferência de movimento reduzido. |
| `assets/lobby-harbor-hd/atlas.json` | Recortes, pivôs e posições das chamas, fumaça e tecidos. |
| `assets/lobby-harbor-hd/assets.manifest.json` | Origem das imagens e prompts de geração. |
| `tools/build_pages.py` | Inclui os quatro módulos na exportação pública. |

## Verificação deste lote

Passaram **27 testes do lobby e ambiente** — 21 novos e seis já existentes em `lobby-map.test.cjs` —, além de **34 testes da prévia Dawn**. Os comandos são:

```bash
node --test tests/world-ambient-motion.test.cjs tests/lobby-harbor.test.cjs tests/lobby-harbor-integration.test.cjs tests/lobby-map.test.cjs
npm --prefix prototypes/maps/dawn test
node tools/render-lobby-harbor.cjs
```

Os testes conferem correspondência dos objetos, passagem junto aos serviços, preservação dos dados, contornos, atlas, desenho e animações. A cópia e o versionamento dos quatro módulos, bem como a inclusão dos assets no catálogo de carregamento, passaram em validação focada usando as rotinas reais de empacotamento.

**O build completo permanece bloqueado pelo checkout incompleto. O playtest em navegador ainda não está aprovado.** A tentativa registrada encontrou o executável Chromium ausente. O estado mais recente fica em [browser-verification.json](review/lobby-hd/browser-verification.json); renderização Node não substitui essa verificação. Não houve merge ou deploy deste lote.

## Relação com a Vila Dawn

A Dawn em `prototypes/maps/dawn/` continua como prévia independente. Ela recebe o relógio de pausa, o balanço dos navios e as rajadas de areia do padrão compartilhado, mantendo sua composição e navegação. Isso não substitui o mapa Dawn ativo do jogo.
