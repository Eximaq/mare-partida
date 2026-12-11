# Cache de arte e controles de itens

## Imagens da versão online

O build do cliente completo (`npm run build:client`) requer Pillow com suporte a WebP.
O argumento `--lossless-images` de `tools/build_pages.py` gera imagens de entrega em
`dist/loading-packs/images/`. Publique essa pasta antes de ativar o catálogo e o
HTML da versão. Preserve os arquivos das versões em uso durante a troca.

O navegador pode receber WebP quando pede uma imagem PNG individual do catálogo.
O build compara os quatro canais de todos os pixels, inclusive o RGB transparente.
Animações, imagens de 16 bits, cores que dependem de perfil e imagens com alfa
parcial usam o original. A última restrição preserva as bordas no Canvas, onde
os decodificadores podem arredondar a cor de maneiras diferentes. Downloads em
bloco, leituras dos bytes por JavaScript e requisições de intervalo usam o arquivo
original. Uma variante ausente ou com hash divergente aciona o retorno ao PNG.

## O que muda

- Na mochila, clique direito, toque prolongado ou Shift + F10 abrem as ações do item. Ctrl ou Cmd alterna a marcação. Shift seleciona um intervalo da página visível. Arraste um equipamento para o espaço compatível ou uma pilha para outra compatível.
- Dividir e juntar são comandos online. O servidor verifica quantidade, reserva, bloqueio, vínculo, capacidade e compatibilidade. O identificador criado no servidor distingue pilhas manuais. A atualização de versão, o registro e a resposta idempotente usam a transação normal. Não há conversão de saves. A migração amplia o conjunto de ações permitido no histórico.
- Na troca, Selecionar cria uma lista local. Revisar permite aplicar a quantidade de cada oferta. Uma seleção não reserva itens. A troca continua exigindo o aceite dos participantes.
- Ver na forja abre a prévia de desmontagem de equipamentos elegíveis. A desmontagem exige confirmação. Arrastar para a área de trabalho escolhe o item.
- A mochila e a forja comparam dados visíveis. Uma revisão sem alteração desses dados preserva o conteúdo do painel. A arte do inventário é carregada sob demanda.
- Alubarna usa uma superfície pronta em computadores com folga de memória. Dispositivos com ponteiro impreciso ou até 4 GiB informados usam blocos de 512 px, com margem e preparação de vizinhos em períodos ociosos. A camada conserva 12 blocos ou os necessários à câmera, caso a área visível seja maior. A saída da região libera os blocos. O piso navegável e as colisões continuam nos módulos originais.

## Publicação incremental

O build completo de Pages gera o catálogo. Em uma publicação parcial, execute o comando abaixo na cópia de preparação antes de ativar a versão. Use a pasta de estáticos da revisão anterior como base e somente os arquivos públicos da atualização como entrada.

```sh
python tools/sync_runtime_cache.py nova/game.html anterior/dist atualizacao/dist nova/dist
```

A ferramenta verifica o hash do catálogo anterior, atualiza imagens em `assets/`, preserva a lista inicial do porto e troca a referência no HTML de preparação. Use a mesma geração de HTML e catálogo. O catálogo anterior permanece disponível para reversão. A instalação privada pode ter outras migrações, portanto confira a sequência já aplicada antes de empacotar.

## Verificação local

As medições usaram Edge com os arquivos estáticos e respostas de API simuladas. Os testes de comandos usaram PostgreSQL temporário com dados sintéticos.

- Em cinco revisões sem mudanças nos itens, houve cinco reconstruções da mochila antes e nenhuma depois.
- O teste do worker usou quatro arquivos, com 6.943.521 bytes em cache frio. Na reabertura em outra aba os downloads de conteúdo passaram de 14.855 bytes para zero. O resultado não inclui HTML, catálogo ou tráfego de API.
- Numa passagem de 90 quadros de Alubarna a preparação local passou de 1.537 ms para 35 ms no caminho de desktop. Nas seis vistas comparadas o piso apresentou pixels idênticos. O p95 de desenho do piso passou de 1,6 ms para 2,3 ms e o pico de 99,1 ms para 49,6 ms. É uma medição local do piso com leitura de pixels, sem medir o FPS total. O caminho em blocos variou até 7 níveis em um canal de cor nas bordas.
- Para reproduzir as interações na bancada local, use `tests/original-inventory-online-browser.cjs` com `MARE_BAG_INTERACTIONS=1`, `MARE_FORGE_ONLY=1` e `MARE_TEST_URL` apontando para a raiz do projeto servida por HTTP local. Use o mesmo teste sem a primeira variável para as confirmações da forja. O teste de trocas é `tests/social-trade-modal-browser.cjs`.
