# Sabaody — manguezais e parque vivos

As quatro instâncias de Sabaody usam uma apresentação modular própria na branch do PR #422. O cenário combina mangues altos, raízes com resina, caminhos de terra, pontes de madeira, comércio e porto de revestimento. A navegação e os encontros continuam definidos pelos módulos autoritativos existentes.

## Arte original e procedência

O conjunto `assets/sabaody/living-groves/` contém **cinco PNGs de 1536 × 1024**, com **19 tipos de sprites e seis materiais**, descritos em 25 recortes de `atlas.json`.

| Folha | Conteúdo |
| --- | --- |
| `mangroves.png` | Três mangues independentes, com raízes largas e copas separadas para animação |
| `architecture.png` | Bar, loja de bolhas, oficina de revestimento e barco |
| `park.png` | Rotor da roda-gigante, apoio, cabine, bonchari, poste de bolha e placa com bandeirola |
| `nature.png` | Raízes com resina, jardineira, samambaias, margem com raízes pendentes, suprimentos de revestimento e flores |
| `materials.png` | Seis painéis de 512 × 512: grama, terra, madeira, água, água rasa e pavimento |

Os 25 recortes descrevem as peças disponíveis no atlas. A placa `sign`, com bandeirola, não recebeu instâncias na distribuição final: seus candidatos foram descartados para manter as passagens livres.

As imagens foram geradas para esta implementação. Nenhum objeto, planta, textura ou pixel de referência externa foi importado de outro mapa. O código de ambiente vivo é compartilhado; o avatar Luffy já existente serve somente de referência de escala e caminhada na prévia.

Os cinco arquivos preservam os bytes dos resultados finais do imagegen. A folha de arquitetura recebeu uma edição de transparência no próprio imagegen antes da importação: o fundo residual foi removido, inclusive no vão da oficina. A versão rejeitada não integra a entrega. `provenance.json`, `asset-register.csv` e `generation-prompts.md` registram origem, edição, referências, prompts e hashes.

As referências primárias consultadas foram [Sabaody diurna](https://opbr-en.bn-ent.net/stage/detail/0012.html) e [Sabaody ao entardecer](https://opbr-en.bn-ent.net/stage/detail/0006.html), da Bandai Namco; o [episódio 390](https://one-piece.com/anime/390/index.html), que situa a visita aos artesãos de revestimento; e o [episódio 391](https://one-piece.com/anime/391/index.html), sobre a cultura de bolhas de resina. Elas orientam a identidade do local, sem integrar os assets. A criação dessas composições não estabelece exclusividade sobre a propriedade intelectual de ONE PIECE.

## Composição e movimento

A composição atual tem **125 objetos**. Desses, **62 substituem os objetos originais**, preservando suas bases: **47 físicos e 15 decorativos**. O conjunto inclui nove mangues, 69 conjuntos de vegetação, 22 emissores de bolhas e uma roda-gigante com 12 cabines. Emissores e cabines são componentes de apresentação; essas quantidades não representam novos encontros ou colisões.

As copas respondem ao vento sem mover troncos ou raízes. A jardineira mantém a pedra imóvel, com a folhagem animada em separado. Bolhas translúcidas sobem a partir de pontos de resina; o mar apresenta ondulação e espuma restritas à água. A roda gira sobre um apoio fixo e suas cabines permanecem na vertical. O barco tem balanço discreto e película de revestimento; o brilho dos postes acrescenta movimento localizado.

O relógio do ambiente conserva a pose ao pausar, respeita movimento reduzido e não acumula o tempo da aba oculta. Objetos e atores compartilham ordenação pela base. A apresentação anterior permanece disponível durante carregamento, falha ou ausência dos módulos novos.

## Módulos

| Arquivo | Responsabilidade |
| --- | --- |
| `sabaody-living-data.js` | Posições, tamanhos, ilhas visuais, pontes e parâmetros dos objetos |
| `sabaody-living-terrain.js` | Terreno em Canvas, materiais próprios, margens, caminhos e máscara de água |
| `sabaody-living.js` | Carregamento do atlas, recortes, pivôs, roda, bolhas e animação dos objetos |
| `world-ambient-motion.js` | Rotinas compartilhadas de folhagem, barcos e mar |
| `game.js` | Seleção dos quatro destinos, pré-carregamento, profundidade, silhueta e primeiro plano |
| `index.html`, `ui-preview.html`, `tools/build_pages.py` | Inclusão e empacotamento dos três módulos novos |

## Contratos preservados

O mundo permanece com **3072 × 3072 unidades**, grade de **192 × 192 células de 16 unidades**, chegada/retorno em **(2531, 2788)** e os mesmos pisos, bases, colisões e objetivos de navegação. A máscara `coverage` cobre o mundo inteiro; o renderer não a interpreta como terra caminhável. Os efeitos aquáticos excluem os pisos de `rows`, as quatro pontes e o cais.

| Instância | Encontro existente | Faixa de níveis |
| --- | --- | --- |
| `sabaody-01` | Pacifista | 131–135 |
| `sabaody-02` | Urouge | 136–140 |
| `sabaody-03` | Basil Hawkins | 141–145 |
| `sabaody-04` | X Drake | 146–150 |

As instâncias compartilham o arquipélago e conservam os IDs de encontro, progressão, atributos, respawns e caçadas. A reforma não cria uma quinta instância nem altera a geometria de `late-archipelago-map-data.js`. Elementos novos de decoração não acrescentam colisões. Capas, retratos, fontes antigas e os demais mapas permanecem sob seus contratos existentes.

## Prévia e revisão

Sirva a raiz do repositório e abra `/prototypes/maps/sabaody/index.html`. A página usa navegação real, mas não inicia combate, não grava saves e não é uma sessão multiplayer. Os controles implementados estão descritos no [README da prévia](../prototypes/maps/sabaody/README.md):

- **Setor** seleciona uma das quatro instâncias; **Observar** posiciona o avatar na chegada, no bar, no parque, na oficina ou no bosque 41.
- **WASD**, setas, clique/toque no cenário ou no minimapa orientam a caminhada; há direcional para telas estreitas ou paisagem com toque.
- **Visão geral** enquadra o arquipélago e **Acompanhar** retorna ao personagem. **M**, ou **Enter/Espaço** no minimapa, alterna o enquadramento; **Esc** interrompe a rota.
- O zoom da prévia varia entre **90% e 110%**. **Ambiente** pausa ou retoma a animação, respeitando movimento reduzido e aba oculta.

O exportador usa o renderer real `MareSabaodyLiving` com `@napi-rs/canvas`:

```bash
node tools/render-sabaody-living.cjs --out docs/review/sabaody-living --focus park --instance sabaody-01
```

A exportação de vídeo requer `ffmpeg` e `ffprobe`:

```bash
node --expose-gc tools/render-sabaody-living.cjs --out docs/review/sabaody-living --focus park --video
```

### Evidências concluídas

A revisão visual do terreno e do detalhe foi aprovada. Os arquivos em `docs/review/sabaody-living/` usam o renderer real em Canvas:

| Evidência | Resultado |
| --- | --- |
| [overview.jpg](review/sabaody-living/overview.jpg) | Visão geral de 1536 × 1536 |
| [detail.png](review/sabaody-living/detail.png) | Parque em 1366 × 768, com câmera de inspeção a 75% para mostrar a roda inteira |
| [mobile.png](review/sabaody-living/mobile.png) | Enquadramento estreito de 390 × 844, com zoom de 100% |
| [motion.mp4](review/sabaody-living/motion.mp4) | H.264, 1280 × 720, 20 fps, oito segundos e 160 quadros; decodificação completa conferida |
| [verification.json](review/sabaody-living/verification.json) | Estado `ready`, contagens do renderer, câmeras, 11 rotas alcançáveis em cada instância e dados do vídeo |
| [packaging.json](review/sabaody-living/packaging.json) | Cópia e versionamento parciais verificados, com o bloqueio do build integral registrado |

O vídeo registrou **162.034 pixels ambientais alterados fora da área do avatar** na comparação entre o início e três segundos. Essa medição confirma movimento do cenário no arquivo exportado; não é uma medição de desempenho do jogo em navegador. A câmera de inspeção dos arquivos não altera a câmera nem os limites de zoom do jogo.

### Testes focados

Após a reconciliação sobre a base `eac9b21f1e070ae2ffd2b398936dd85eaeea2f25`, passaram **119 testes distintos**: **108 de integração compartilhada**, incluindo os oito de Sabaody e os consumidores de Alabasta, Alubarna, Enies Lobby, Sete Lâminas, Impel Down, Thriller Bark, Marineford, Masmorra dos Chefes e mapas anteriores; **cinco do renderer de Sabaody**; **três de seleção e navegação da prévia**; e **três do arquipélago**. As verificações de sintaxe e de formatação do diff também passaram.

As quatro suítes diretamente relacionadas a Sabaody e aos contratos do arquipélago tiveram estes resultados; os oito testes de integração de Sabaody já estão incluídos nos 108 compartilhados:

| Suíte | Resultado e escopo |
| --- | --- |
| `tests/sabaody-living.test.cjs` | **5/5**: bases visíveis, água fora do piso, pausa, copas e roda com apoio fixo |
| `tests/sabaody-living-integration.test.cjs` | **8/8**: seleção dos quatro IDs, carregamento/fallback, restrição de nível, profundidade, silhueta, primeiro plano e relógio |
| `prototypes/maps/sabaody/tests/selection.test.cjs` | **3/3**: troca de instância, rejeição de seleções inválidas e navegação real da prévia |
| `tests/late-archipelago.test.cjs` | **3/3**: viagens, encontros, rotas e preservação do progresso |

Para repetir essas quatro suítes, que somam 19 testes:

```bash
node --test tests/sabaody-living.test.cjs tests/sabaody-living-integration.test.cjs tests/late-archipelago.test.cjs prototypes/maps/sabaody/tests/selection.test.cjs
```

O comando requer as dependências de teste disponíveis ao Node, inclusive `@napi-rs/canvas`. A primeira execução da suíte do arquipélago encontrou 32 imagens ausentes do checkout seletivo; após materializar os arquivos originais sem alterações, sua nova execução passou **3/3**. A reconciliação final preservou Alabasta e Enies Lobby e concluiu a revalidação dos consumidores compartilhados.

### Empacotamento e limites

As rotinas reais de cópia e versionamento de `tools/build_pages.py` foram verificadas no escopo dos três módulos, dos dois HTMLs de entrada e dos nove arquivos em `assets/sabaody/living-groves/`. O atlas e os cinco PNGs mantiveram seus bytes, os scripts receberam versões por hash e os caminhos relativos permaneceram válidos. Essa verificação parcial não substitui o build integral.

A tentativa de executar `python tools/build_pages.py` parou antes da materialização com `ModuleNotFoundError: No module named 'player96_release'`, ausente deste checkout. O [relatório de empacotamento](review/sabaody-living/packaging.json) registra `completeBuildVerified: false`; não foram simulados módulos nem alteradas funções do build para produzir aprovação.

O ambiente local não dispõe do binário Chromium; a tentativa anterior de instalação retornou HTTP 403. As imagens e o vídeo são renderizações Canvas reais, não capturas de navegador. Elas não comprovam interação por toque, foco, CSS ou disposição dos controles em um navegador. Esta revisão também não comprova persistência em PostgreSQL, entrega HTTP, comportamento de cache ou publicação.
