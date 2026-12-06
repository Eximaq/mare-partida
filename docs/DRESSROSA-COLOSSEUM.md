# Coliseu de Dressrosa

Mapa modular preparado para o futuro módulo do Coliseu. A implementação segue o
formato dos mapas vivos atuais: terreno composto por materiais, arquitetura em
recortes, objetos com profundidade, animação ambiental e navegação compartilhada.
A referência visual aprovada está preservada em
`assets/dressrosa-colosseum/source/approved-reference.png`; ela não é desenhada
como fundo do mapa.

## Estado e escopo

O mapa está implementado e pode ser carregado explicitamente. O módulo de jogo
ainda não existe. `productionEnabled: false` registra esse estado nos dados;
importar os arquivos não cria destino, encontro, botão, regra de entrada,
recompensa, áudio, estado de jogador nem migração. Os catálogos atuais e `game.js`
não são alterados.

`index.html` e `ui-preview.html` recebem somente o pequeno carregador
`dressrosa-colosseum.js`. Seus módulos e os três PNGs só são solicitados por um
consumidor. O catálogo de instalação inicial exclui
`assets/dressrosa-colosseum/`, inclusive entradas recebidas por `extra_files`.
Os arquivos continuam disponíveis por URL no pacote publicado; o worker existente
encaminha arquivos ausentes do manifesto para a rede.

## Contrato do mapa

| Item | Valor |
|---|---|
| ID reservado | `dressrosa-colosseum` |
| Mundo | 3072 × 2304 unidades |
| Malha de navegação | 16 unidades; raio de referência do ator: 14 |
| Plataforma | Centro `(1536, 1180)`, raios `(1088, 480)` |
| Entrada e retorno padrão | Sul, `(1536, 2208)` |
| Entradas auxiliares | Norte `(1536, 496)`, oeste `(96, 1184)`, leste `(2976, 1184)` |
| Circulação | Plataforma, quatro pontes e quatro acessos conectados |
| Limites | Fosso e arquibancadas não caminháveis; projeção da parede vertical é decoração |

`dressrosa-colosseum-map-data.js` é a fonte da geometria. Exporta
`containsWalkable`, `terrainWalkable` e `toNavigationMap()`, além de `source`,
pontes, entradas e polígonos. O adaptador retorna uma instância de dados
independente, com os mesmos limites usados pelo movimento e pela checagem de
projéteis. Não há registro automático em `MareWorld` ou `MareMapExportData`.

## Uso pelo futuro módulo

```js
const arena = await MareDressrosaColosseum.load();
const renderer = arena.createRenderer();
await renderer.prepare();

const map = arena.layout.toNavigationMap();
const navigation = new MareWorld.Navigation(
  map, arena.layout.step, arena.layout.actorRadius
);
```

O módulo consumidor controla sua própria entrada, câmera e loop. O renderizador
trabalha em coordenadas de mundo; a transformação de câmera pertence ao contexto
Canvas do consumidor, como nos renderizadores existentes.

1. Chamar `renderer.ground(ctx, camera, width, height, seconds, paused)`.
2. Intercalar `renderer.props()` com os atores, ordenando pela profundidade
   `base` dos objetos e pelos pés dos atores, e desenhar cada objeto com
   `renderer.prop(ctx, object, seconds, paused)`.
3. Chamar `renderer.foreground(ctx, camera, width, height, seconds, paused)`.
4. Ao sair, chamar `renderer.dispose()` e descartar a instância. Uma nova entrada
   cria outra instância; o carregador reaproveita os módulos já carregados.

`camera` informa `x`, `y`, `width` e `height` em unidades de mundo. Usar o mesmo
tempo monotônico, em segundos, em todas as chamadas de um quadro. `prepare()`
compartilha carregamentos simultâneos e permite nova tentativa após falha. Seu
estado passa por `idle`, `loading`, `ready`, `failed` ou `disposed`;
`snapshot()` expõe diagnóstico de caches e desenho. Falhas de arte rejeitam a
preparação, sem expor um terreno parcialmente carregado.

A animação usa `MareAmbientMotion`: água, peixes e público respondem ao mesmo
relógio. Pausa, aba oculta e preferência de movimento reduzido congelam a pose,
sem salto de tempo ao retomar. Piso, pontes e alvenaria permanecem estáveis.
A arquitetura usa descarte por viewport; o buffer dos efeitos de água fica
limitado à área visível. Não há timer ou loop interno.

`createRenderer` aceita `baseUrl`, `assetVersion`, `createCanvas`, `loadImage`,
`document` e `matchMedia`. O carregador deriva a base e a versão de sua própria URL;
o build inclui os módulos dependentes e os PNGs no hash de cache da entrada.
As opções de Canvas/imagem permitem testar o mesmo renderizador em Node.

## Arquivos e arte

| Arquivo | Responsabilidade |
|---|---|
| `dressrosa-colosseum.js` | Entrada com carregamento sob demanda |
| `dressrosa-colosseum-map-data.js` | Geometria e adaptador de navegação |
| `dressrosa-colosseum-data.js` | Atlas, materiais, objetos, profundidade e peixes |
| `dressrosa-colosseum-terrain.js` | Piso, borda elevada, pontes e máscara do fosso |
| `dressrosa-colosseum-world.js` | Preparação, desenho, animação e descarte |
| `assets/dressrosa-colosseum/living-arena/` | Arquitetura com transparência, atlas de materiais e atlas de objetos |
| `assets/dressrosa-colosseum/provenance.json` | Origem, referências, dimensões e hashes das artes |

A paleta e a câmera seguem a imagem aprovada e os mapas HD ilustrados já presentes
no projeto. Elementos de referência: plataforma cercada de água, quatro pontes,
arquibancadas em níveis, três monitores e peixes do Coliseu. Referências visuais
consultadas: [Corrida Colosseum](https://onepiece.fandom.com/wiki/Corrida_Colosseum)
e [episódio 636 no site oficial](https://one-piece.com/anime/o2665/index.html).

## Verificação reproduzível

```bash
node --test tests/dressrosa-colosseum-layout.test.cjs tests/dressrosa-colosseum-loader.test.cjs tests/dressrosa-colosseum-loading-catalog.test.cjs tests/dressrosa-colosseum-world.test.cjs tests/world-ambient-motion.test.cjs
node tools/render-dressrosa-colosseum.cjs --video
node tests/dressrosa-colosseum-browser.cjs
```

A suíte focada passou com 34 testes. Após os ajustes finais de sombra e buffer
de câmera, os sete testes do renderizador foram executados novamente e passaram.
Sintaxe dos 12 arquivos JavaScript, compilação dos dois builders Python, hashes
das quatro artes e `git diff --check` também foram verificados.

Os testes de desenho e o exportador precisam de `@napi-rs/canvas`; o vídeo usa
`ffmpeg`. O teste de navegador precisa de Playwright e Chromium instalados.
`tests/fixtures/dressrosa-colosseum.html` é uma bancada isolada: carrega o
renderizador real, usa a navegação atual, permite caminhar por clique/WASD/setas
e apresenta o Luffy de referência com 105 unidades de altura. Não registra um
modo no jogo. Pode ser aberta após servir a raiz local por HTTP.

As evidências em `docs/review/dressrosa-colosseum/` são capturas do renderizador
Canvas, com navegação real, nas dimensões 1536 × 1152, 1366 × 900 e 390 × 844.
`verification.json` registra as rotas, as amostras de pixels e o backend usado;
o vídeo é uma execução do mesmo código de produção.

### Limites desta validação

O playtest em navegador não foi executado neste ambiente: não há binário
Chromium disponível e seu download retornou HTTP 403. As capturas Canvas não
substituem esse teste. `npm test` parou por ausência da dependência `tsx` antes
da suíte legada; o build completo de Pages parou pela ausência de
`tools/rework-modular-outfits-hd/index.json.gz` neste checkout parcial.
Os testes focados validam o mapa, o carregador, o hash de publicação e a exclusão
das artes do pacote inicial. Combate, multiplayer e regras do futuro módulo
ficam para a implementação desse módulo.
