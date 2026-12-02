# Enies Lobby — cenário modular original e ambiente vivo

Implementação de apresentação para o PR #422, em 02/12/2026. O cliente desta
branch usa `MareEniesLiving` nas cinco instâncias de Enies Lobby. Não houve
merge, deploy, mudança de física, progressão, recompensas ou persistência.

## Direção e referências

Composição vertical em 2D HD: portão principal, avenida administrativa,
portão interno, praça do tribunal, ponte levadiça, Torre da Justiça,
pontes laterais e Portões da Justiça. Fachadas marfim, telhados verde-petróleo,
pormenores em latão e pisos claros conectam os setores. O abismo azul recebe
um anel contínuo de cataratas e névoa, sem invadir as superfícies transitáveis.

Referências consultadas para reconhecer os marcos, sem baixar ou incorporar
suas imagens ao pacote:

- [ONE PIECE.com — episódio 263](https://one-piece.com/anime/263/index.html):
  identifica Enies Lobby como a ilha sem noite; a iluminação permanece diurna.
- [Bandai Namco — The Full Story of Water Seven](https://www.bandainamcoent.com/pt_br/news/one-piece-odyssey-water-seven-full-story):
  distingue tribunal, Torre da Justiça, Portões da Justiça e Ponte da Hesitação.
- [One Piece Wiki — Enies Lobby](https://onepiece.fandom.com/wiki/Enies_Lobby):
  referência complementar da geografia do abismo e do anel de cataratas.

A disposição respeita o mapa existente do projeto. A arquitetura e os materiais
são interpretações originais para este jogo, não reproduções de screenshots.

## Arte própria

`assets/enies-lobby/living-justice/` contém quatro imagens recém-geradas:

| Folha | Conteúdo | Tamanho |
| --- | --- | --- |
| `monuments.png` | Torre, tribunal, Portões da Justiça, dois portões abertos, torre de vigia | 1536 × 1024 RGBA |
| `city.png` | Vila administrativa, arquivo, luminária, árvore, sebe, duas balaustradas, arco de ponte | 1536 × 1024 RGBA |
| `props.png` | Canhão, caixas, barris, comunicação, guincho, placa, rocha, mastro, bandeira, estandarte, jardineira, escada | 1536 × 1024 RGBA |
| `materials.png` | Calçamento, lajes cerimoniais, água e rocha estratificada | 1254 × 1254 RGB |

São **26 recortes de objetos e quatro materiais originais**, totalizando
9.743.311 bytes nos PNGs. O cenário utiliza 25 recortes; a escada permanece
disponível no atlas. Os arquivos originais foram copiados sem alteração de
pixels. Os três atlas de objetos têm transparência real, incluindo os vãos
centrais do tribunal e dos portões.

`atlas.json` registra os recortes; `prompts.json`, `assets.manifest.json` e
`asset-register.csv` registram geração, fontes e integridade. Não há arte
ambiental proveniente dos outros mapas. Infraestrutura de renderização,
navegação e relógio ambiental permanece compartilhada com o jogo.

## Composição e movimento

- **117 objetos visuais:** os 87 objetos de referência existentes têm
  correspondência por `sourceId`; os outros 30 representam grades de ponte,
  tecidos separados, mastro superior, estandartes, jardineiras e arcos de apoio.
- As quatro pontes permanecem chão, com `floor:true` e `tall:false`. Seus
  guarda-corpos são desenhados separadamente. Portões e tribunal conservam
  passagens transparentes; objetos e atores compartilham ordenação por base.
- O terreno usa materiais próprios, avenida central, pátios e medalhão discreto.
  A margem visual de 16 px cobre a grade física existente. A borda é simplificada
  em até 12 px e arredondada, preservando todas as células caminháveis.
- Cataratas com **320 segmentos contíguos**, filetes de água, crista de espuma,
  mar e correntes no abismo. Névoa e gaivotas ficam sobre a água.
- Bandeiras e estandartes ondulam com a fixação imóvel; árvores e sebes têm
  movimento discreto, e os terminais de comunicação recebem um reflexo suave.
- O relógio recebe segundos da simulação. Pausa, aba oculta e movimento reduzido
  conservam a pose; a retomada descarta o intervalo pausado.
- Piso, prédios, mastros, pilares e faces de rocha permanecem fixos. A máscara
  da água exclui chão, pontes e faces verticais de pedra.

O terreno estático é composto uma vez. Terreno e recortes são convertidos para
fontes imutáveis (`ImageBitmap`, ou `Image` quando necessário), liberando os
canvases intermediários e evitando novas cópias por faixa de tecido/quadro.
O renderer desenha somente o recorte da câmera e descarta objetos e efeitos
fora dela. As mesmas imagens e o mesmo cache atendem às cinco instâncias,
sem duplicação por encontro.

## Integração e contratos

`enies-living-data.js` descreve a apresentação; `enies-living.js` carrega os
atlas, compõe o chão e desenha objetos/efeitos. A API oferece `prepare`, `state`,
`props`, `ground`, `prop`, `foreground` e `snapshot`.

`game.js` integra carregamento, estado dos assets, chão, profundidade,
silhueta e primeiro plano. `index.html`, `ui-preview.html` e o builder de Pages
incluem os novos módulos. Quando o módulo está presente, a seleção de Enies
carrega os atlas novos e o adversário CP9, sem solicitar a pintura e as máscaras
visuais antigas. Páginas sem o módulo preservam o caminho anterior.

O renderer exibe seu estado real de carregamento/falha. Nenhum erro de assets
é mascarado anunciando a pintura antiga como uma composição nova pronta.

Mantidos **3072 × 4736**, chegada/retorno **(1533,4590)**, 94 colisores,
13 marcos, três distritos, zonas de spawn, retorno e seis posições de encontro
por instância. Os dados físicos e os scripts de mundo não foram editados.

| Instância | Faixa | Adversário | Nível |
| --- | --- | --- | --- |
| `enies-lobby-01` | 95–100 | Fukurou | 97 |
| `enies-lobby-02` | 101–104 | Kalifa | 101 |
| `enies-lobby-03` | 104–106 | Jabra | 104 |
| `enies-lobby-04` | 107–109 | Blueno | 107 |
| `enies-lobby-05` | 110–114 | Kaku | 110 |

O catálogo autoritativo mantém o `rulesHash`:

```text
3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f
```

## Prévia e evidências

Sirva a raiz e abra `/prototypes/maps/enies-lobby/index.html`. A prévia tem
teclado, clique/toque, direcional, minimapa vertical, 13 destinos, seleção dos
cinco encontros, câmera em 100%, zoom 90–110%, visão geral e pausa ambiental.
O marcador de navegação é próprio; a prévia não carrega combate ou contas.

`docs/review/enies-lobby-hd/` contém seis capturas do renderer real, incluindo
visão geral de **1536 × 2368**, detalhes de **1366 × 900** e câmera móvel de
**390 × 844**. O vídeo H.264 tem **1280 × 720, oito segundos, 20 fps e 160 quadros**.
Esses valores descrevem a codificação, não o desempenho de um navegador.

## Verificação

**73 testes focados passaram**, zero falhas e zero ignorados, após conciliar
a atualização paralela de Alabasta e manter os hooks dos dois mapas:

```sh
NODE_PATH="$CODEX_PRIMARY_RUNTIME_NODE_MODULES" node --test --test-reporter=spec \
  tests/enies-living.test.cjs tests/enies-living-integration.test.cjs \
  tests/enies-lobby.test.cjs tests/world-ambient-motion.test.cjs \
  tests/lobby-harbor-integration.test.cjs tests/baratie-living-integration.test.cjs \
  tests/syrup-modular-integration.test.cjs tests/arlong-park-integration.test.cjs \
  tests/loguetown-living-integration.test.cjs tests/alabasta-living-integration.test.cjs \
  prototypes/maps/enies-lobby/tests/navigation.test.cjs
```

Os testes cobrem todos os objetos físicos, a integridade do atlas, as 18.197
células caminháveis, navegação de ida e volta, encontros e progressão,
estabilidade do piso e da falésia, movimento da água, pausa/retomada,
profundidade, silhueta e os consumidores compartilhados dos outros mapas.
Foram observadas falhas antes da implementação dos hooks e do renderer;
o defeito de água sobre a falésia também teve reprodução vermelha específica.

O perfil local identificou custo nas fontes Canvas mutáveis. Depois de
convertê-las para imagens imutáveis, 30 quadros no mesmo Canvas de 1366 × 768
(22 objetos visíveis, um quadro de aquecimento e leitura de um pixel ao final)
passaram de média **112,17 ms** para **29,82 ms**; o P95 passou de **282,96 ms**
para **37,24 ms**. São execuções de `@napi-rs/canvas` neste ambiente, não medidas
de FPS de navegador. A preparação desse teste levou 5,28 s usando o fallback
PNG; navegadores com `createImageBitmap` usam a conversão direta, não esse PNG.

Capturas e quadros do vídeo foram inspecionados em Canvas. **Playtest real de
navegador e validação de HUD DOM/multiplayer continuam pendentes**, pois o
executável do Chromium não está disponível neste ambiente. A rotina real de
cópia do builder foi executada isoladamente: os oito arquivos de assets
mantiveram hashes idênticos, os módulos estão na lista de publicação e todos
os scripts/CSS da prévia existem. O build completo
`python tools/build_pages.py --static-demo` para no import de `build_portal`,
ausente neste checkout seletivo; a mesma falha foi reproduzida na base anterior.
O resultado de Canvas não é apresentado como teste de navegador ou deploy.

**Estado de entrega: integrado na branch do PR #422 para revisão, sem merge
e sem publicação.**
