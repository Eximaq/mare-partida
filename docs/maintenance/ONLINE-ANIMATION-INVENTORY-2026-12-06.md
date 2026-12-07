# Inventário e validação de animações online — 6 de dezembro de 2026

A reexecução após as correções passou as **42 armas, 1.008 configurações e 4.032 amostras RGBA**, sem falhas. As 3.988 amostras que já desenhavam na primeira rodada permaneceram idênticas; os 11 casos antes recusados acrescentaram 44 amostras. O primeiro sweep dos 92 itens, com seus erros e sua versão de código, permanece preservado.

## Proveniência e significado da evidência

A referência Git usada para preparar o trabalho foi `f7e658a434e8982234a55cfc2d76000df7bd9a32`. O inventário, a matriz de seleção e o primeiro sweep dos 92 itens foram produzidos na árvore de trabalho com alterações locais; não são resultados desse commit limpo. A reexecução final das 42 armas foi feita no commit limpo `4c7d062db4961dae66d83d08c6960d4bd3bdcae5`. Os relatórios principais em JSON registram `executedState`, o estado do Git e os hashes dos arquivos inspecionados; os resultados de cada item conservam o fingerprint da execução. As verificações de regressão na árvore de referência são identificadas separadamente.

O catálogo, o seletor e o desenho respondem a perguntas diferentes. Uma entrada de catálogo demonstra que há metadados. Uma rota selecionada demonstra que o runtime declara uma composição possível. Um desenho com pixels demonstra execução naquele receptor, direção e fase. Nenhuma dessas verificações, isoladamente, demonstra aprovação artística, fluidez de uma sessão autenticada ou todas as combinações possíveis de equipamentos.

Esta documentação cobre os auditores de inventário, seleção e raster de equipamentos, além das correções de botas e luvas sem arma. As comparações de clientes Chromium, sincronização e desempenho do servidor têm relatórios próprios e não são inferidas dos números abaixo.

## Escopo reproduzível

| Camada | Cobertura |
|---|---|
| Catálogo | 255 entradas; 42 armas, 50 peças de roupa e 3 skins completas entre os 95 itens de aparência |
| Recursos | Índices nativos, atlas de skins, registro de atores após instalação do runtime, referências de providers, metadados de frutas e efeitos |
| Seleção de equipamentos | 1.270 conjuntos; ambos os corpos; quatro direções; idle, idle sem arma, walk, attack e ataque sem arma |
| Seleção de skins e Zoans | 3 skins, 9 transformações, armas de classe compatível e personagem sem arma; resolução real de ação, direção e frame |
| Raster de equipamentos | Cada uma das 42 armas e 50 roupas isolada; ambos os corpos; quatro direções; idle/walk/attack; quatro amostras por configuração |
| Reexecução após correções | Todas as 42 armas; as mesmas 1.008 configurações e quatro amostras; comparação com os rasters concluídos da primeira rodada |
| Controle de roupas | Mesmo receptor sem equipamento, comparado em RGBA com a peça equipada |
| Regressão das correções | Cache frio e aquecido, ordem das consultas, preservação do equipamento salvo e desenhos PNG/Canvas reais |

### Conjuntos da matriz de seleção

Os 1.270 conjuntos são: 42 armas nas classes correspondentes, 7 classes sem arma, 350 casos de uma peça com uma arma representativa de classe, 847 conjuntos de roupas que cobrem todos os pares entre os cinco slots e 24 conjuntos de risco de rifle. Para cada classe, a matriz de pares tem 121 linhas: dez escolhas de cada peça mais a opção vazia. Isso cobre todas as escolhas de dois slots; não equivale ao produto cartesiano de cinco slots.

Os casos de risco de rifle incluem as seis armas de gunner, calças 21/22, casaco 151 e botas 9, com e sem luvas/cabeça. As 352 consultas de Mosquete 4 ao norte mencionadas na investigação inicial são especificamente de ataque normal. Elas não significam 352 quadros renderizados.

O verificador usa `headgear-visibility.hidden()`. Os itens de cabeça 18 e 19 no corpo masculino são ocultos pela política existente. O equipamento continua no personagem salvo; a ausência visual esperada não é contabilizada como peça perdida. O corpo feminino conserva a política própria. Armas ocultas durante gestos sem arma recebem o mesmo tratamento explícito.

## Dois defeitos de provider corrigidos

### Botas durante ataque sem arma

O compositor já havia escolhido a pose desarmada aprovada e projetado apenas a bota solicitada. Contudo, repassava `weaponless: true` aos providers de botas ajustadas, cujas guardas recusavam essa opção. A primeira consulta podia armazenar a ausência no cache de passagens independentes. Consultar uma pose armada antes mascarava o defeito, inclusive em brawler e cyborg.

A correção restringe a normalização à consulta interna da bota: ação `attack-unarmed`, sem a indicação de uma arma oculta nesse receptor já desarmado. Ela mantém as verificações de material, rig, fonte e peça; não altera o equipamento salvo, o balanço de combate ou os PNGs. Os casos afetados incluíam botas 8, 134, 141, 155, 162, 169, 176 e 183 nas quatro direções, e 148 nas laterais.

O teste contém 560 condições de classe/corpo/bota/direção, com a consulta desarmada antes da consulta de referência e depois com cache aquecido. Também verifica a ordem inversa em brawler/cyborg e mantém guardas para peças desconhecidas e variantes não aprovadas. A validação de pixels executa 256 desenhos, ou 128 pares RGBA exatos: corpos masculino/feminino, botas 8/155, calças 21/22, casaco 151, quatro direções e oito fases. O gesto sem arma de gunner com Mosquete 4 equipado deve corresponder ao receptor desarmado aprovado.

### Luvas no idle sem arma planejado pelo jogo

`primeWorldVisual` também planeja `idle` com `weaponless: true` quando existe uma ação que exige mãos livres. Com casaco 151, calça 21, luva 25 e botas 8/148/155, o seletor masculino omitia a luva ao norte/sul; o feminino podia ficar sem uma rota completa. As laterais passavam.

A correção normaliza somente a consulta independente de luva em idle, quando a projeção já não contém arma. O provider continua exigindo o mesmo corpo, material, rig e operação pertencente à luva. O teste acrescenta 160 condições de seleção, guardas de itens inválidos e 96 desenhos reais, equivalentes a 48 comparações RGBA exatas, com as luvas 25/26 e botas 8/148/155 nos dois corpos e nas quatro direções.

`tests/online-weaponless-boots.test.cjs` passou 7/7 testes após as duas correções. As duas provas de pixels somam **352 desenhos reais e 176 comparações RGBA exatas**. O RED inicial de cada defeito foi preservado antes da alteração de runtime.

### Consumidor de botas/luvas

O teste antigo `rework-exact-boots-gloves.test.cjs` também falhava na referência Git. Sua fixture misturava o seletor histórico de conjuntos com o seletor feminino atual, sem registrar todos os providers atuais. A correção da fixture preserva primeiro as verificações históricas; em seguida registra os módulos atuais e cria uma instância nova para verificar as peças independentes. Não houve alteração de runtime para acomodar a fixture.

O conjunto serial de consumidores publicados passou 27/27 verificações, sem skips: female-shared-base, a versão então existente dos cinco testes de botas e o consumidor de botas/luvas. Depois, o arquivo de botas ampliado com os dois casos de idle passou os sete testes. Esse resultado não declara toda a suíte histórica do projeto aprovada.

## Integridade, skins e transformações

Os arquivos de arte não foram regenerados ou substituídos. `verify_native_hd_archives.py` verificou 445 ZIPs e 22.258 PNGs originais internos por SHA, tamanho, CRC, cabeçalho e dimensões, além de 179 PNGs de cabeça. O inventário verifica externamente SHA256 e tamanho de 483 ZIPs; os 38 adicionais não devem ser confundidos com os 445 que receberam verificação interna completa.

As verificações de assets de Zoro, Luffy e Coby passaram 17/17 testes. Elas cobrem 503 fontes PNG dos atlas e 4.072 frames/células declarados: Zoro 7 fontes/104 frames, Luffy 340/2.720, Coby 156/1.248. O teste dos sprites atuais verificou 8.615 frames RGBA nativos de 39 personagens. Essa contagem não corresponde ao registro inteiro de monstros.

| Skin | Item | Elegibilidade executada | Flags do atlas preservadas |
|---|---:|---|---|
| Zoro | 187 | sword | `approved`/`productionEnabled` não declarados |
| Luffy | 246 | As sete classes | `approved: false`, `productionEnabled: false` |
| Coby | 251 | As sete classes | `approved: true`, `productionEnabled: true` |

Luffy é elegível no gate existente de skin equipada apesar das flags do atlas. O relatório conserva os dois fatos; uma rota existente não transforma uma flag de arte em aprovação. Os registros nativos de calibração/candidatos e os metadados legados também preservam seu status original.

As nove transformações atuais são Tori albatroz, Phoenix, Uma, Inu dachshund, Neko leopard, Ushi giraffe, Wolf, Ryu e Bison. O registro depois de `sprite-combat-v2.js` instalar seus complementos inclui o hurt sul de Phoenix, quatro frames de `assets/sprites-combat-v2/phoenix/hurt-south.png`. O auditor identifica a origem como `sprite-combat-v2.js#install`; ignorar a instalação deixava exatamente esse clip fora da contagem estática. Uma regressão observou o PNG ausente antes da correção da extração e passou depois dela.

Os 96 registros antigos de frutas/Zoans são mantidos em categoria própria. Parte deles ainda serve a tempo lógico ou VFX; não são apresentados como os sprites de transformação atualmente selecionados. As 6.068 consultas de apresentação executam seletores reais, sem atribuir a esse número decodificação, desenho ou observação remota.

## Resultados das matrizes

### Inventário após instalação do runtime

O inventário final dessa execução contém **5.976 registros**, **41.633 frames/ticks declarados** e **27.880 dependências identificadas**. Todas as 27.880 dependências tinham fonte local disponível; 21.755 tinham arquivo direto ou arquivo ZIP rastreado no Git. A diferença decorre das fontes materializadas pelo build. Os 483 ZIPs passaram SHA256 e tamanho, e não houve inconsistência nos contratos/atlas/timelines inspecionados.

Os registros incluem 810 bases, 791 armas, 1.205 roupas, 882 acessórios de cabeça, 168 carries, 517 clips de skins, 181 clips de Zoans atuais, 96 metadados antigos de frutas/Zoans e os demais atores/efeitos/referências de providers discriminados no JSON. As contagens agregam candidatos e conteúdo com gates próprios; não são uma contagem de aprovação artística ou de atores presentes numa sessão.

### Seleção final das 50.800 rotas

As **50.800 consultas selecionaram uma rota e declararam todos os slots visíveis solicitados**, sem tentar carregar imagens. Foram 25.400 consultas por corpo e 92 IDs de equipamento. A execução levou 62,459 segundos; esse tempo é custo da auditoria, não desempenho do jogo.

| Grupo | Consultas com rota completa |
|---|---:|
| Armas de catálogo | 1.680 |
| Classes sem arma | 280 |
| Uma peça por receptor de classe | 14.000 |
| Matriz de pares de roupas | 33.880 |
| Conjuntos de risco de rifle | 960 |
| **Total** | **50.800** |

A primeira matriz, anterior à correção de botas e ainda sem a variante de idle sem arma, tinha 40.640 consultas: 36.560 rotas selecionadas, 2.040 rotas masculinas parciais e 2.040 consultas femininas sem HD. Após a correção e o uso da política real de cabeça, as 40.640 passaram com todos os slots visíveis declarados. A execução final acrescenta as 10.160 consultas de idle sem arma. Esses resultados do seletor não anulam os erros de desenho encontrados abaixo.

### Varredura completa de pixels e falhas preservadas

O sweep dos 92 itens executou **2.208 configurações**, entre 23:39:16 e 23:58:33 de 6 de dezembro de 2026, horário de São Paulo. Seu fingerprint é `c72dc6ad11507bc618eb459d0d5f6f2d478b862a3d77aa85df3e11ed65d70b66`. A árvore continha as correções de botas/luvas e de skins, mas ainda não continha eventuais correções motivadas pelas falhas femininas que o próprio sweep descobriu. Os resultados originais devem ser preservados mesmo quando houver correção posterior.

| Resultado por configuração | Quantidade |
|---|---:|
| Arma nativa renderizada | 997 |
| Roupa com diferença de pixels em relação ao receptor sem peça | 1.176 |
| Cabeça oculta pela política existente | 24 |
| Erro durante preparação do desenho | 11 |
| **Total** | **2.208** |

Foram verificadas **8.788 amostras equipadas e 4.800 amostras de controle**, 13.588 quadros de saída no total. As 11 configurações recusadas antes do desenho deixaram 44 amostras planejadas sem raster; elas não entram na contagem executada. Não houve item interrompido, quadro vazio, roupa sem diferença visível inesperada ou slot visível não declarado nos casos concluídos.

As 50 peças de roupa completaram as 1.200 configurações previstas, incluindo os 24 casos de ocultação intencional. As 42 armas completaram a seleção de 1.008 configurações; 997 desenharam e 11 falharam. As 736 configurações de walk produziram quatro rasters distintos nas amostras. Entre os ataques efetivamente desenhados, 677 produziram quatro rasters distintos, 16 produziram três e 32 produziram dois. Os 736 idles produziram uma pose estática. Não houve walk/attack concluído com apenas um raster distinto, mas isso não demonstra o ritmo correto entre todas as fases numa sessão real.

Todos os 11 erros eram de **ataque no corpo feminino**, nas seguintes armas:

| Item | Direção | Guarda ou requisito que recusou a preparação |
|---|---|---|
| 15 e 117 | south | `Authored cyborg SOUTH contact no longer matches` |
| 112 | south | `Authored W112 South contact no longer matches` |
| 32 | east, west | `Relic32 iris no longer matches the author source` |
| 71, 72, 73 e 74 | south | `South dagger body does not match signed anatomy` |
| 119 | east, west | `Female shared rig has no verified head render pass` |

Essas falhas são o motivo de o comando de raster retornar status 1. Elas foram entregues à investigação do compositor feminino, com reprodução de referência e Chromium separada. O sweep não relaxa essas guardas nem promove as 50.800 seleções a aprovação de pixels. Uma reexecução após alteração dos providers precisa conservar seu próprio fingerprint e escopo, sem sobrescrever ou reatribuir esta execução.

O pico observado de um worker foi 1.728.839.680 bytes de RSS; um processo independente foi descartado após cada item. A duração total foi 19 min 17 s. Esses valores descrevem o auditor, sem equivalência com memória/FPS de um cliente do jogo.

### Reexecução das 42 armas após as correções

O sweep final executou as mesmas quatro fases nas duas anatomias, quatro direções e ações idle/walk/attack de **todas as 42 armas**, incluindo as que não tinham apresentado falhas. Foram **1.008 configurações e 4.032 amostras RGBA**, com todas as rotas preparadas e desenhadas, sem flags ou workers interrompidos. A árvore estava limpa no commit `4c7d062db4961dae66d83d08c6960d4bd3bdcae5`; o fingerprint do runtime/auditor foi `5d26f15928332e10e122dcb8276c1cef95a7975548a17d0e28f0222541b9f76c`.

A comparação por item, corpo, ação, direção e fase encontrou **3.988/3.988 amostras comuns idênticas**. Nenhuma amostra concluída da primeira rodada mudou. As 11 configurações anteriormente recusadas produziram os 44 desenhos que faltavam. Essa comparação verifica os pixels efetivamente amostrados, sem estender o resultado às fases intermediárias que não foram desenhadas pelo sweep.

| Ação | Configurações | Rasters distintos nas quatro amostras |
|---|---:|---|
| Idle | 336 | Uma pose em cada configuração |
| Walk | 336 | Quatro em cada configuração |
| Attack | 336 | Quatro em 286 configurações, três em 16 e dois em 34 |
| **Total** | **1.008** | **4.032 amostras verificadas** |

A execução começou às 00:56:34 e terminou às 01:02:27 de 7 de dezembro de 2026, horário de São Paulo: 353,584 segundos no total. O maior RSS de um worker foi 1.836.355.584 bytes. Esses números são custo da auditoria, sem equivalência com a medição de um cliente em sessão.

O relatório está em `animation-raster-post-fixes/report.json`, a matriz em `animation-raster-post-fixes/matrix.csv` e a comparação em `animation-raster-post-fixes-comparison.json`. As 50 roupas conservam sua evidência da primeira rodada; elas não foram redesenhadas nesta reexecução de armas. Portanto, as duas etapas não devem ser apresentadas como um único sweep de 92 itens no commit final.

### Arquivos de evidência

Os prefixos abaixo são relativos ao diretório de evidências indicado nos comandos de reprodução:

| Arquivo/prefixo | Conteúdo |
|---|---|
| `animation-inventory-final.{json,csv,md}` | Registros, dependências, flags, integridade e fingerprints |
| `animation-inventory-final.presentations.csv` | 6.068 consultas de skins/Zoans com ação/direção pedida e resolvida |
| `animation-routes-final.{json,csv}` | 50.800 seleções, equipamento visível, omissões e fonte escolhida |
| `animation-raster/report.json` e `matrix.csv` | 2.208 configurações e evidência RGBA por fase |
| `animation-raster/item-<id>.json` | Resultado completo e falhas preservadas de cada item |
| `animation-raster-post-fixes/{report.json,matrix.csv,item-<id>.json}` | Reexecução das 42 armas no commit limpo: 1.008 configurações/4.032 amostras sem falhas |
| `animation-raster-post-fixes-comparison.json` | Comparação exata das 3.988 amostras comuns e os 11 casos recuperados |
| `weaponless-wardrobe-final.log` | Sete testes e 352 amostras de regressão das duas correções |
| `animation-consumers-published-serial.log` | Consumidores publicados, 27/27 sem skips |
| `animation-auditors-final-tests.log` | 14/14 testes dos três auditores, incluindo Phoenix pós-install |
| `native-archives-verify.log`, `complete-visual-assets.log`, `current-sprite-assets.log` | Integridade de arquivos e metadados de arte |

O build usado nesta execução terminou às 23:16:39 BRT. O hash de `player-rework-native-hd.js` era `ae7cab22dfc2aff74accb40fcecac6bbcac0c3625a2846d8917845ff9ba72587`; o de `paper-doll-96-lobby.js`, `a1b409e986e4c2ace6719cb2fc5873d57d1aadbcedfd02881da8ed5d921b5044`. Os arquivos de source e dist coincidiam. A atualização permitida de `player-pack.json` alterou somente o fingerprint de release para `native96-63785e8e186e5f55`, mantendo os 2.122 recursos do pack.

## Comandos de reprodução

Executar a partir da raiz do repositório, com as dependências instaladas e os binários presentes:

```sh
python tools/player96_release.py --check
python tools/build_pages.py --static-demo
node --test tests/online-animation-inventory.test.cjs tests/online-animation-routes.test.cjs tests/online-animation-raster.test.cjs
HD_PUBLISHED_ROOT=dist HD_ASSET_ROOT=dist node --test --test-concurrency=1 tests/online-weaponless-boots.test.cjs
node tools/audit-online-animation-inventory.cjs --built-root dist --out ../evidence/animation-inventory-final
node tools/audit-online-animation-routes.cjs --built-root dist --out ../evidence/animation-routes-final
node tools/audit-online-animation-raster.cjs --built-root dist --out-dir ../evidence/animation-raster
```

O raster inicia um processo por item, descarta seu cache ao terminar e grava `progress.json` e `item-<id>.json`. Criar `animation-raster/PAUSE` pausa entre itens; remover o arquivo retoma. `--resume` aceita resultados concluídos apenas quando o fingerprint corresponde. `--items 4,8` delimita uma reprodução. Um erro de desenho ou ausência de diferença visual é preservado como flag e faz o comando retornar status diferente de zero; a ferramenta não modifica arte para obter um resultado aprovado.

A reexecução de todas as armas usa um diretório distinto para conservar a primeira rodada:

```sh
node tools/audit-online-animation-raster.cjs --built-root dist --items 0,1,2,3,4,5,12,13,14,15,16,17,31,32,67,68,69,70,71,72,73,74,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128 --out-dir ../evidence/animation-raster-post-fixes
```

`build_pages.py` materializa índices que não são JSONs rastreados no checkout, inclusive combat-wardrobe, female-dagger-wardrobe e sword-catalog. Omitir o build pode produzir falhas de preparação que não existem na distribuição. `materialize_native_indexes.py` isoladamente materializa somente o índice comprimido modular; ele não substitui o build completo.

## Investigação posterior: quantização de W15 no Chromium

Após a varredura original, a reprodução em Chromium identificou uma segunda causa independente no ataque sul de W15: o antialias do polígono de restauração produz valores diferentes entre o Canvas Node e o navegador. Foram encontrados 168 desvios de referência, distribuídos pelos oito estados. Não se tratava de uma diferença uniformemente limitada a um nível: o desvio máximo observado de canal foi 62.

No estado 0, pixel `(255,343)`, o patch assinado é `[65,36,29,255]`; a referência Node coincide com ele, enquanto Chromium calcula `[65,35,28,255]`. A cobertura do clip é 247 no Node e 246 no Chromium. O canal azul autorado 29 já supera os dois operandos opacos azul 28/22, mostrando por que uma combinação ideal sem preservar a quantização intermediária não reproduz os bytes existentes.

Somar indiscriminadamente o resíduo `patch + actual − source` também foi rejeitado por prova numérica: só 35 dos 168 pixels light coincidiram com a saída Node anterior, com erro máximo 17. No pixel vizinho `(256,343)`, a saída colorida Chromium já era igual à Node; somar o resíduo criaria um novo erro verde. Uma composição CPU simples usando cobertura Node e resíduo neutro também deixou divergências. Essas alternativas não foram usadas para afrouxar validação de fonte.

O gerador `tools/generate-w15-south-boundary-witness.cjs` captura a composição Node anterior ao lookup canônico, mantendo as guardas da fonte. Se o runtime já contém o lookup, ele é desativado somente na cópia compilada em memória do processo de diagnóstico. O gerador escreve valores numéricos, sem alterar runtime, PNGs, máscaras ou índices de arte.

A extração final cobriu **214 posições** nas máscaras: todos os pixels geometricamente parciais do polígono, incluindo três que não apareciam como alfa parcial no clip Node. Os 168 desvios Chromium estão nesse conjunto. Cada posição conserva RGBA exato da base neutra, arma, patch autorado, material colorido e resultado Node, vinculados ao estado e aos hashes/fontes/polígono já assinados.

Foram executadas **190 configurações e 1.520 estados**: ambos os corpos, produto das oito peles e dez cores de cabelo com olhos azuis, mais todas as seis cores de olhos em light/porcelain/ebony. As 144 comparações de cores alternativas de cabelo e 30 comparações de olhos não alteraram os operandos nas posições da fronteira. Esses dados não equivalem a desenhar o produto completo de todos os olhos/cabelos/peles; a ferramenta oferece `--all-head-palettes` para esse produto adicional.

Os valores neutros, da arma e do patch permaneceram estáveis em todas as configurações. Houve **1.571 pares distintos de material/resultado**, sem colisão em que o mesmo RGBA de entrada produzisse duas saídas. As 1.509 entradas masculinas anteriores permaneceram idênticas; a identidade feminina acrescentou 62 entradas, nos estados 1, 4 e 6. Os operandos adicionais femininos são invariantes às cores exercitadas; essa observação não substitui a rastreabilidade de cada material no compositor.

A tabela JSON final ocupa 51.212 bytes, ou 14.155 comprimidos. O helper de runtime valida os insumos e usa a saída canônica somente nas 214 posições, conservando a guarda estrita nos demais pixels. Sua execução no navegador é uma verificação posterior distinta da geração desses valores; não é inferida da extração Node.

```sh
node tools/generate-w15-south-boundary-witness.cjs --assets-root dist --out ../evidence/w15-boundary-witness-combined.json
```

As provas numéricas estão em `w15-quantization-analysis.json`; a tabela e a abrangência das cores, em `w15-boundary-witness-combined.json` e `w15-boundary-witness-combined-summary.json`. A primeira captura feminina também permanece em `w15-female-boundary-analysis.json`.

### Carry sul de W15: verificação separada

A primeira rodada Chromium posterior às correções passou as 288 comparações de ataque, mas seu gate de diagnóstico ainda falhou por três erros de aquecimento de idle/walk de W15 sul. O erro `117 carry archive no longer matches` vem de uma função compartilhada que também atende W15; não indica troca da arma equipada por W117. O relatório dessa rodada permanece preservado, sem ser apresentado como gate integral aprovado.

A reconstrução independente da placa F0 de carry, usando seus quatro PNGs originais, confirmou suporte de 307 pixels e 51 pixels de material próprio, sem divergência da fonte no Node. Suas 30 posições de fronteira coincidem exatamente com a tabela do estado 0 de ataque: 240/240 comparações nas oito peles preservaram base neutra, arma, crop autorado, material e saída. A extração também registrou a cobertura alfa de `fill()` usada por `retainOwnership`, separada da cobertura de `clip()`; no Node ambas coincidem nas 30 posições.

No primeiro vértice, a cobertura Node foi 247, enquanto o diagnóstico Chromium registrou 255 para o preenchimento e uma composição de referência diferente. A validação do carry precisa preservar também essa cobertura, usada para separar corpo e equipamento, além dos RGB. A tabela independente e os operandos estão em `w15-carry-boundary-witness.json` e `w15-carry-boundary-details.json`; os testes de runtime posteriores a essa extração têm escopo e resultado próprios.

O helper de carry integrado conserva **30 posições e 177 pares distintos de material/saída**. A diferença entre 177 entradas e 240 comparações decorre de materiais repetidos entre paletas. A comparação independente da tabela integrada com a captura original confirmou igualdade numérica completa: a redução retirou campos redundantes, sem recalcular os pixels. Em todas essas posições, shorts é transparente, rawBody coincide com rawSkin e a cobertura Node de fill coincide com a de clip. O helper valida os quatro insumos e a calibração original, restaura a cobertura antes de `owned`/`retainOwnership` e mantém a validação da fonte fora da fronteira.

O gerador separado pode repetir a reconstrução literal e, opcionalmente, verificar a igualdade com o estado 0 do testemunho de ataque:

```sh
node tools/generate-w15-south-carry-witness.cjs --assets-root dist --out ../evidence/w15-carry-boundary-witness.json --attack-witness ../evidence/w15-boundary-witness-combined.json
```

Essa prova independente não substitui o gate dos 272 quadros RGBA de idle/walk nos dois corpos e oito peles, os testes de adulteração de insumos nem o navegador. Seus resultados posteriores são registrados separadamente da primeira rodada que descobriu o erro.

Após o sweep final, o gerador portátil acima foi executado novamente no commit `4c7d062d`. Ele terminou com status 0 e reproduziu integralmente a tabela original, incluindo as 240 comparações com o ataque F0. A saída permanece separada em `w15-carry-witness-reproduced-final.json` e seus arquivos de detalhes/resumo, sem sobrescrever a captura original.

### Verificação Chromium posterior ao carry

O gate posterior ao build com o carry corrigido passou **68 configurações e 544 comparações RGBA estritas entre ator e observador**, sem erro de console ou recurso ausente. São as 36 configurações de ataque anteriores e 32 configurações explícitas de idle/walk sul de W15, nos dois corpos e oito peles. A execução levou 156,06 segundos e terminou às 00:53:48 de 7 de dezembro de 2026, horário de São Paulo.

O relatório é `owned-contacts-browser-post-carry/report.json`, distinto do `owned-contacts-browser-final/report.json` que preserva a falha anterior de aquecimento. O carry publicado tem SHA256 `41f21263e45059db5f40594e85e0eae1b0a73615201fcfd2032d30f5b1f43c30`. O navegador usou dois contextos isolados, compositor e PNGs de produção, com fixtures de ator e transporte. Essa comparação demonstra a igualdade nesses contextos; não representa duas sessões autenticadas.

## Limites da conclusão

As roupas do raster usam um receptor brawler sem arma; a matriz de seleção cobre receptores representativos das sete classes. O raster não executa todas as combinações roupa/arma, os cinco slots cartesianos, todas as cores de pele/cabelo/olhos ou todas as fases autoradas. A aparência exercitada é original, pele clara, cabelo preto e olhos azuis.

Quatro fases por configuração permitem identificar quadros vazios e contribuição visual da peça. Um delta RGBA não certifica qualidade artística, ausência de toda sobreposição ou estabilidade da animação em sessão real. `opaquePixels` significa alfa maior que zero, incluindo pixels translúcidos. Os bounds usam coordenadas máximas exclusivas.

Os tempos e o pico de RSS dos workers descrevem o custo do auditor Node/Canvas, não FPS do jogo ou desempenho de clientes. As comparações de dois contextos de renderer também não equivalem a duas sessões autenticadas. Nenhum limite de participantes, recurso, fórmula de dano, cooldown ou elemento de arte foi alterado por estes auditores e pelas duas correções de provider descritas aqui.
