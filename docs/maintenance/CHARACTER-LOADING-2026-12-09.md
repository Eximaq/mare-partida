# Carregamento do personagem — 09/12/2026

## Causas corrigidas

O personagem, os retratos e os jogadores remotos abriam e interpretavam novamente os mesmos índices nativos. A criação do compositor também aguardava seus scripts terminarem antes de iniciar os manifestos. Na aparência, cada máscara de cabelo montava e ordenava uma lista de luminâncias que não era usada no resultado final; o recorte por pixel ainda alocava um array temporário em cada consulta.

Os índices agora compartilham a mesma promessa e o mesmo objeto interpretado, com limite de 64 entradas, identificação pela revisão e remoção de falhas para permitir nova tentativa. Scripts e manifestos independentes iniciam em paralelo. O cálculo das máscaras conserva os mesmos pixels, sem a ordenação e as alocações desnecessárias.

O compartilhamento foi verificado com os providers reais, dois renderizadores simultâneos, 20 índices (59.703.577 bytes), 12 configurações masculinas/femininas, três ações e quatro direções. Os hashes dos objetos permaneceram iguais e a primeira seleção de um renderizador permaneceu intacta depois das seleções do outro. A repetição com congelamento recursivo dos índices também terminou sem exceções ou extensões degradadas.

Os PNGs extraídos e verificados também compartilham a decodificação entre renderizadores padrão. A chave inclui URL, SHA256 e tamanho do ZIP e do PNG; a memória de imagens desse cache tem limite de 24 MiB e 128 entradas. Falhas permitem nova tentativa, revisões distintas permanecem separadas e a expulsão do cache não invalida uma imagem ainda usada por um personagem. Loaders e decodificadores customizados permanecem isolados.

## Reutilização dos quadros prontos

O cache de rede não evitava a recomposição do personagem ao recarregar a página. O personagem local agora pode persistir suas poses completas em IndexedDB, em PNG sem perdas, e reutilizá-las na próxima preparação. A gravação ocorre depois da composição, sem bloquear a disponibilidade do personagem. Retratos, jogadores remotos e a bancada continuam com seus próprios fluxos.

A chave combina o endereço da instalação, a revisão do runtime publicado, os índices versionados, o catálogo de arte, a fonte visual, a aparência, os equipamentos, os ajustes aprovados e a direção. O runtime é identificado pelo conteúdo publicado, independentemente do momento em que os scripts dinâmicos carregam. Uma mudança nesses dados invalida os quadros anteriores. A seleção da fonte e o relógio da animação continuam sendo obtidos do renderizador atual.

O limite persistente é de 24 poses e 12 MiB por origem. A leitura confere SHA256 do PNG e da geometria, dimensões, cobertura dos frames e orçamento de memória; cada consumidor recebe seus próprios canvases. Cache ausente, corrompido, sem espaço ou bloqueado retorna à composição normal. A abertura e a leitura têm prazo de 500 ms e a gravação tem prazo de 1,5 s. IDs de jogador e saves não entram nesse cache.

## Pacote de publicação

`npm run build:client` executa `tools/build_pages.py --optimize`. O workflow do Pages instala as dependências de build e exige essa opção. A transformação ocorre somente em `dist`; os arquivos de desenvolvimento continuam legíveis.

- Scripts adjacentes compostos apenas por IIFEs podem compartilhar uma requisição, respeitando ordem, diretório, modo de carregamento e um limite de 512 KiB por grupo.
- Scripts que usam `document.currentScript` conservam seu arquivo e endereço. Os helpers da minificação ficam em um escopo privado, inclusive quando o arquivo é publicado sozinho, para não colidirem com os helpers de outros scripts. Scripts bloqueantes permanecem na posição original. Não há renomeação de globais ou propriedades, nem execução tardia introduzida pelo empacotamento.
- `game.js` conserva seus bytes e permanece isolado, pois os diagnósticos existentes de movimento e mapas instrumentam seu escopo por âncoras estáveis. O ganho de minificá-lo seria de apenas 30.951 bytes com gzip; seu versionamento e a compressão HTTP continuam ativos. Os demais scripts seguem as regras de minificação e agrupamento.
- CSS conserva a ordem da cascata, o diretório das URLs e as regras de mídia. Folhas com `@import`, `@charset` ou `@namespace` não são agrupadas.
- Os 25 índices nativos e do compositor recebem cópias gzip com hash do conteúdo no nome. O JSON original permanece byte a byte igual. O navegador usa `DecompressionStream` quando disponível; uma falha de transporte retorna ao JSON original.
- Os hashes e o catálogo de instalação são gerados depois da otimização. O catálogo do personagem foi regenerado e validado como `native96-c9c9f878869684c4`, com os mesmos 2.122 recursos de arte.
- O pacote compacto mantém o limite existente de 950.000.000 bytes. Os retratos dos chefes usam o transporte externo já existente, preso ao commit e ao SHA de cada arquivo; nenhuma imagem foi reduzida ou redesenhada para caber no pacote.

| Entrada da página principal, mesma versão | Sem transformação | Pacote publicado |
|---|---:|---:|
| Requisições de scripts no HTML | 347 | 149 |
| Requisições de CSS no HTML | 64 | 15 |
| JavaScript, bytes sem compressão HTTP | 12.481.756 | 11.022.161 |
| CSS, bytes sem compressão HTTP | 2.169.243 | 1.932.371 |
| 25 índices: JSON original / cópia gzip | 61.500.191 | 9.541.241 |

Os 149 scripts já incluem o manifesto de transporte dos índices. O último número compara o tamanho dos arquivos originais com suas cópias comprimidas; **não representa uma redução adicional de 84,5% em um servidor que já entregava os JSONs com gzip**. A vantagem nesse caso inclui a entrega previsível das cópias comprimidas e a eliminação das leituras e interpretações repetidas no navegador.

## Medição com o personagem real

Medição de 09/12/2026, Chromium 158.0.8127.0, viewport 1366 × 900, processador AMD EPYC 9V74 com nove CPUs disponíveis ao processo. O servidor local usou HTTPS/HTTP2, compressão preparada antes do cronômetro e rede loopback sem limitação de banda. O personagem de referência usa espada 0 e peitoral 6; foram preparadas 12 combinações de idle/walk/attack nas quatro direções, com as fontes e arquivos de arte reais, sem sprites substitutos.

| Cenário | Primeira pose exata desenhada | 12 combinações preparadas |
|---|---:|---:|
| Base `fc203f44`, primeira navegação | 6,229 s | 37,830 s |
| Versão final, primeira navegação | 5,256 s | 35,785 s |
| Versão final, recarregar a página com o cache completo | 3,883 s | 10,187 s |
| Versão final, preparar novamente o personagem na mesma página | 0,343 s | 6,302 s |

São observações locais, uma rodada final por cenário; não são percentis nem uma garantia de produção. Na preparação dentro da mesma página, o cronômetro começa ao limpar e preparar novamente o visual, com scripts e índices já disponíveis. Esse resultado de menos de um segundo se refere à **primeira pose exibida**, não às 12 combinações nem à abertura completa da página. O primeiro acesso continua distante de um segundo, especialmente em redes e aparelhos mais lentos.

O recarregamento aquecido aconteceu **depois** de todas as 12 gravações em background terminarem. A duração isolada da gravação não foi medida; não se afirma o mesmo ganho ao recarregar imediatamente antes de ela terminar. Nessa rodada, o tráfego observado da página passou de 85,34 MiB no primeiro acesso para 18,28 MiB no recarregamento. A leitura aquecida teve 12 acertos, zero recomposições por ausência de cache e zero novas gravações.

As quatro variantes — cache vazio, aquecido, revisão alterada e armazenamento bloqueado — concluíram 12/12 combinações, com **96/96 hashes RGBA e fontes iguais** ao controle. Não ocorreram erros JavaScript, falhas de requisição ou arquivos de arte ausentes; os dois endpoints de API não servidos pela fixture offline foram identificados separadamente. Alterar a revisão produziu 12 misses e 12 gravações novas. Bloquear IndexedDB manteve a renderização normal, sem leituras aproveitadas ou gravações.

A rodada final também exercitou a recuperação de abertura lenta: uma espera inicial excedeu 500 ms, mas a conexão posterior foi preservada e as 12 poses foram gravadas. O teste de regressão reproduz esse caso deterministicamente com sucesso de abertura atrasado para 650 ms.

## Validação e limites

Os testes de publicação executam os scripts resultantes e verificam globais, sequência, URLs próprias, invalidação de cache, CSS responsivo e round-trip exato dos índices comprimidos. Os testes de transporte cobrem compartilhamento, falhas, nova tentativa e fallback. Os testes de aparência usam PNGs reais e verificam máscaras, cores, contatos e poses.

O gate de publicação do Coliseu verifica as exportações e a ordem nos scripts realmente carregados, inclusive dentro de bundles. As fixtures isoladas usam o HTML fonte como inventário de dependências e executam os arquivos publicados. Os probes de movimento e mapas continuam instrumentando o `game.js` preservado, sem exigir alterações nos respectivos testes de gameplay.

Primeira pose exata, disponibilidade de idle/walk/attack nas quatro direções e término da instalação completa são medidas diferentes. A avaliação de navegador deve registrar cada uma, cache vazio e aquecido, navegador, rede e hardware. Uma meta de um segundo para a leitura do personagem não é uma garantia de instalação completa em um segundo: o primeiro acesso ainda transfere imagens de cenários, UI e arquivos de sprites, além do código.

Para comparar o pacote sem o agrupamento, use `python tools/build_pages.py --unoptimized` em uma cópia isolada. Para o pacote final, use `npm ci --ignore-scripts --no-audit --no-fund` e `python tools/build_pages.py --optimize`. Não rode os dois builds sobre a mesma pasta durante uma medição.

Comandos focados:

```sh
node --test tests/native-index-transport.test.cjs tests/native-loading-requests.test.cjs tests/optimize-web-assets.test.cjs
node --test tests/rework-zip.test.cjs tests/native-persistent-frames.test.cjs
node --test tests/native-frame-cache.browser.cjs
node --test tests/paper-doll-96-appearance.test.cjs tests/current-player-sprites.test.cjs tests/world-visual-async.test.cjs tests/world-hd-only-routing.test.cjs tests/online-peer-raster-sharing.test.cjs
python tools/player96_release.py --check
```

O servidor autoritativo deve ser atualizado junto com o frontend para aplicar as novas regras de poções e loot online. A otimização do frontend não substitui a atualização do processo do servidor.
