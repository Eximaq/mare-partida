# Carregamento do personagem — 09/12/2026

## Causas corrigidas

O personagem, os retratos e os jogadores remotos abriam e interpretavam novamente os mesmos índices nativos. A criação do compositor também aguardava seus scripts terminarem antes de iniciar os manifestos. Na aparência, cada máscara de cabelo montava e ordenava uma lista de luminâncias que não era usada no resultado final; o recorte por pixel ainda alocava um array temporário em cada consulta.

Os índices agora compartilham a mesma promessa e o mesmo objeto interpretado, com limite de 64 entradas, identificação pela revisão e remoção de falhas para permitir nova tentativa. Scripts e manifestos independentes iniciam em paralelo. O cálculo das máscaras conserva os mesmos pixels, sem a ordenação e as alocações desnecessárias.

O compartilhamento foi verificado com os providers reais, dois renderizadores simultâneos, 20 índices (59.703.577 bytes), 12 configurações masculinas/femininas, três ações e quatro direções. Os hashes dos objetos permaneceram iguais e a primeira seleção de um renderizador permaneceu intacta depois das seleções do outro. A repetição com congelamento recursivo dos índices também terminou sem exceções ou extensões degradadas.

## Pacote de publicação

`npm run build:client` executa `tools/build_pages.py --optimize`. O workflow do Pages instala as dependências de build e exige essa opção. A transformação ocorre somente em `dist`; os arquivos de desenvolvimento continuam legíveis.

- Scripts adjacentes compostos apenas por IIFEs podem compartilhar uma requisição, respeitando ordem, diretório, modo de carregamento e um limite de 512 KiB por grupo.
- Scripts que usam `document.currentScript` conservam seu arquivo e endereço. Os helpers da minificação ficam em um escopo privado, inclusive quando o arquivo é publicado sozinho, para não colidirem com os helpers de outros scripts. Scripts bloqueantes permanecem na posição original. Não há renomeação de globais ou propriedades, nem execução tardia introduzida pelo empacotamento.
- CSS conserva a ordem da cascata, o diretório das URLs e as regras de mídia. Folhas com `@import`, `@charset` ou `@namespace` não são agrupadas.
- Os 25 índices nativos e do compositor recebem cópias gzip com hash do conteúdo no nome. O JSON original permanece byte a byte igual. O navegador usa `DecompressionStream` quando disponível; uma falha de transporte retorna ao JSON original.
- Os hashes e o catálogo de instalação são gerados depois da otimização. O catálogo do personagem foi regenerado e validado como `native96-dd3aa49f58389f7b`, com os mesmos 2.122 recursos de arte.

| Entrada da página principal | Antes | Depois |
|---|---:|---:|
| Requisições de scripts no HTML | 346 | 149 |
| Requisições de CSS no HTML | 64 | 15 |
| JavaScript, bytes sem compressão HTTP | 12.465.113 | 10.814.079 |
| CSS, bytes sem compressão HTTP | 2.169.243 | 1.932.371 |
| 25 índices: JSON original / cópia gzip | 61.500.191 | 9.541.242 |

Os 149 scripts já incluem o manifesto de transporte dos índices. O último número compara o tamanho dos arquivos originais com suas cópias comprimidas; **não representa uma redução adicional de 84,5% em um servidor que já entregava os JSONs com gzip**. A vantagem nesse caso inclui a entrega previsível das cópias comprimidas e a eliminação das leituras e interpretações repetidas no navegador.

## Validação e limites

Os testes de publicação executam os scripts resultantes e verificam globais, sequência, URLs próprias, invalidação de cache, CSS responsivo e round-trip exato dos índices comprimidos. Os testes de transporte cobrem compartilhamento, falhas, nova tentativa e fallback. Os testes de aparência usam PNGs reais e verificam máscaras, cores, contatos e poses.

Primeira pose exata, disponibilidade de idle/walk/attack nas quatro direções e término da instalação completa são medidas diferentes. A avaliação de navegador deve registrar cada uma, cache vazio e aquecido, navegador, rede e hardware. Uma meta de um segundo para a leitura do personagem não é uma garantia de instalação completa em um segundo: o primeiro acesso ainda transfere imagens de cenários, UI e arquivos de sprites, além do código.

Para comparar o pacote sem o agrupamento, use `python tools/build_pages.py --unoptimized` em uma cópia isolada. Para o pacote final, use `npm ci --ignore-scripts --no-audit --no-fund` e `python tools/build_pages.py --optimize`. Não rode os dois builds sobre a mesma pasta durante uma medição.

Comandos focados:

```sh
node --test tests/native-index-transport.test.cjs tests/native-loading-requests.test.cjs tests/optimize-web-assets.test.cjs
node --test tests/paper-doll-96-appearance.test.cjs tests/current-player-sprites.test.cjs tests/world-visual-async.test.cjs tests/world-hd-only-routing.test.cjs tests/online-peer-raster-sharing.test.cjs
python tools/player96_release.py --check
```

O servidor autoritativo deve ser atualizado junto com o frontend para aplicar as novas regras de poções e loot online. A otimização do frontend não substitui a atualização do processo do servidor.
