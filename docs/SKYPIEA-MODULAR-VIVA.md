# Skypiea — cenário modular vivo

## Entrega de 5 de dezembro de 2026

Os quatro destinos de Skypiea usam `MareSkypieaLiving` para apresentar um cenário composto por materiais e objetos independentes, seguindo a direção ilustrada HD dos mapas do PR #422. A geometria de `skypiea-map-data.js` e as regras de `skypiea-world.js` permanecem intactas.

O pacote possui **24 sprites originais, quatro materiais e 146 objetos posicionados**. As cinco folhas foram geradas para esta entrega; não foram incorporados pixels de referências web nem artes ambientais de outros mapas. O relógio, a profundidade e a navegação continuam usando a infraestrutura do jogo.

## Composição e movimento

- Angel Beach: casas com coberturas em concha, mercado, oficina de Dials, luminárias, Wavers e portal alado em três peças.
- Upper Yard: árvores de raízes largas, palmeiras, samambaias, flores e três grandes trepadeiras. Quatro bases físicas existentes recebem novas árvores/palmeiras com os mesmos pontos de profundidade.
- Shandora: santuários, colunas, fragmentos, estelas e campanário. O sino é uma peça independente da estrutura.
- Piso: nuvem firme, mar de nuvens, terra de floresta e pedra antiga. Caminhos ligam as áreas de encontro; canteiros têm transições suaves e a costa é formada por nuvens sobrepostas.
- Movimento: mar de nuvens em camadas, névoa nas bordas, copas ao vento com raízes estáveis, tecidos presos às estruturas, balanço dos Wavers, sino, fogo, vapor dos Dials, luz suave e folhas esparsas junto à floresta.

Chão e bordas de apoio são estáticos. A água/nuvem móvel é desenhada abaixo do terreno, e a névoa posterior exclui a união das áreas sólidas. Pausar o ambiente, preferir movimento reduzido ou ocultar a aba conserva a pose; retomar descarta o tempo parado.

Construções, troncos grandes, Wavers e bancadas adicionais ficam em áreas já não navegáveis. Plantas baixas, bandeirolas e pequenos braseiros são decoração permeável. Nenhum novo colisor foi introduzido.

## Contrato preservado

| Item | Valor |
|---|---|
| Destinos | `skypiea-01` a `skypiea-04` |
| Mundo | 4608 × 3072 |
| Chegada | (534, 2604) |
| Retorno | (1068, 2190) |
| Encontros | Seis por destino, 24 ao todo |
| Objetos físicos de apresentação | 27 `sourceId` e suas bases originais |
| Colisores | 26, sem alteração |
| Catálogo autoritativo | `6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958` na base `61fc30d` |

Não há migração, mudança de índices, saves, níveis, XP, drops, respawns ou combate. As duas áreas caminháveis se sobrepõem no acesso ao portal: a apresentação usa **união**, evitando o buraco produzido por XOR. As imagens antigas ficam preservadas e continuam disponíveis para capas e páginas sem o módulo novo.

## Arquivos e carregamento

`skypiea-living-data.js` descreve a composição sem modificar a fonte física. `skypiea-living.js` carrega `assets/skypiea/living-sky/atlas.json` e as cinco folhas uma única vez. O terreno é composto em cache imutável, com `ImageBitmap` quando disponível, e os recortes dos sprites usam as imagens originais. Objetos fora da câmera são descartados antes do desenho.

`game.js` usa as novas camadas no carregamento, no chão, na fila de profundidade, na silhueta do jogador e na atmosfera. O estado `failed` informa falhas de assets. `index.html`, `ui-preview.html` e `tools/build_pages.py` incluem os módulos; o build já copia o diretório de assets.

No pacote compacto do Pages, os cinco PNGs de `assets/skypiea/living-sky/` usam o mecanismo existente de imagens externas fixadas ao SHA do release. O catálogo conserva seus hashes e URLs originais; o worker verifica os bytes e mantém o cache. O atlas JSON continua local. O build completo conserva também os cinco PNGs locais. Essa separação elimina 12.354.915 bytes do pacote compacto sem recomprimir artes, apagar fontes ou aumentar o orçamento de 950 MB.

`atlas.json`, `prompts.json`, `assets.manifest.json` e `asset-register.csv` documentam recortes, criação e hashes. Não há uma nova página HTML de demonstração: a integração é no cliente existente.

## Referências consultadas

As fontes oficiais orientam os lugares e objetos. Paleta, desenhos e composição modular são interpretações originais para este projeto.

- [ONE PIECE, episódio 154](https://one-piece.com/anime/154/index.html): Angel Beach e chão de nuvens.
- [ONE PIECE, episódio 155](https://one-piece.com/anime/155/index.html): Upper Yard e Waver.
- [ONE PIECE, episódio 174](https://one-piece.com/anime/174/index.html): as ruínas de Shandora sob as nuvens.
- [ONE PIECE, episódio 191](https://one-piece.com/anime/191/index.html): trepadeira gigante, sino dourado e transporte por Dial.
- [Pagaya, ficha oficial](https://one-piece.com/character/Pagaya/index.html): uso dos Dials.

## Verificação reproduzível

```bash
node --test tests/skypiea-living.test.cjs tests/skypiea-living-integration.test.cjs tests/world-ambient-motion.test.cjs tests/enies-living-integration.test.cjs tests/baratie-living-integration.test.cjs tests/sabaody-living-integration.test.cjs tests/lobby-harbor-integration.test.cjs
node tools/render_skypiea_living.cjs --out .maintenance-local/skypiea-living --video
python3 tools/build_pages.py --static-demo
python3 tests/run_honors_hd_browser.py tests/skypiea_browser.cjs --offline --dist
```

Os testes do renderer exercitam Canvas real, 23.385 centros de piso, sobreposição do portal, rotas para os 24 encontros, profundidade, carregamento, recortes, raízes, pausa e culling. O teste de navegador preserva viagens, combate, retorno, reload e viewport estreito; seu bloco visual agora verifica o cenário modular em vez de exigir os pixels da pintura antiga.

### Limites observados no ambiente local

- O ensaio de navegador não iniciou porque o Chromium está ausente. As capturas do exportador são do renderer real em Canvas e não comprovam HUD/DOM ou multiplayer. O workflow de Skypiea instala Chromium e executa o ensaio completo em CI.
- O build local, assim como o builder da base, encontra fontes ausentes no checkout parcial, começando por `prototypes/maps/alabasta/map-data.js`.
- `npm test` foi tentado; os arquivos foundation não iniciaram as asserções por ausência de `tsx`, e `test:legacy` não foi iniciado pelo encadeamento do script.
- O teste histórico `new enemies use shared level progression and complete manual sprite sets` já diverge da base `61fc30d`: espera estatísticas antigas de Shura. A divergência foi reproduzida com 68 blobs exatos da base. Nenhuma asserção ou regra de combate foi alterada para ocultar a falha. O workflow mantém esse teste e sua conclusão; sua posição após a verificação visual permite recolher as evidências da nova apresentação.

O status de PR, checks e publicação deve ser consultado no commit correspondente; estas limitações locais não representam uma declaração de sucesso de CI ou deploy.

### Evidência no GitHub

A execução [47517436836](https://github.com/Eximaq/mare-partida/actions/runs/47517436836), no commit `0d567bb`, aprovou os 59 testes focados, o build completo e o ensaio Chromium em 1366 × 768 e 393 × 852. Os quatro destinos concluíram combate, retorno e reload; o resultado reportou zero erros JavaScript e zero recursos ausentes. A etapa histórica teve 13/14 testes aprovados e a mesma divergência de Shura descrita acima. Após o ajuste de tamanho, o workflow de Skypiea passou a ensaiar diretamente o pacote compacto do Pages e seus assets externos.
