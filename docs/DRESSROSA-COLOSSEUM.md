# Coliseu de Dressrosa

Mapa modular da Liga do Coliseu. A implementação segue o
formato dos mapas vivos atuais: terreno composto por materiais, arquitetura em
recortes, objetos com profundidade, animação ambiental e navegação compartilhada.
A referência visual aprovada está preservada em
`assets/dressrosa-colosseum/source/approved-reference.png`; ela não é desenhada
como fundo do mapa.

## Estado e escopo

O mapa é consumido por `coliseu-combat.cjs` no servidor e por
`coliseu-arena.js` na reprodução visual. A ativação da atividade foi autorizada
após a aprovação da referência e das HUDs. `productionEnabled: true` registra
esse estado; importar os dados não adiciona um destino ao catálogo de viagens.
Regras, desafios, resultados e recompensas pertencem ao módulo do Coliseu.

`index.html` e `ui-preview.html` recebem o pequeno carregador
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

## Contrato do renderizador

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
node --test tests/coliseu-arena.test.cjs
node --import tsx tests/coliseu-arena-browser.cjs
python tools/build_pages.py
node tests/coliseu-pages.cjs
```

Os testes focados verificam a mesma geometria nas navegações cliente/servidor,
as quatro entradas, as exclusões do fosso, a profundidade, o descarte de recursos,
a animação ambiental, o carregamento sob demanda e o versionamento de publicação.

Os testes de desenho e o exportador precisam de `@napi-rs/canvas`; o vídeo usa
`ffmpeg`. O teste de navegador precisa de Playwright e Chromium instalados.
`tests/fixtures/dressrosa-colosseum.html` é uma bancada isolada: carrega o
renderizador real, usa a navegação atual, permite caminhar por clique/WASD/setas
e apresenta o Luffy de referência com 105 unidades de altura. Não registra um
modo no jogo. Pode ser aberta após servir a raiz local por HTTP.

`tests/dressrosa-colosseum-browser.cjs` executa o mapa real em Chromium nos
viewports 1366 × 900 e 390 × 844. Verifica toque, teclado, acesso às quatro
entradas, pausa e movimento reduzido. `CHROME_PATH` seleciona um Chromium local;
`MARE_QA_DIR` define a pasta de evidências fora do repositório. Sem a variável,
as capturas e o relatório ficam na pasta temporária do sistema.

`tests/coliseu-arena-browser.cjs` verifica separadamente a reprodução visual do
combate produzido pelo motor e pelo projetor autoritativos, com personagens
de teste isolados, o mapa e os sprites existentes. `COLISEU_DIST=1` serve os
arquivos realmente publicados no build, com cabeçalho `nosniff`. Pausa,
velocidade, câmera e rever
alteram somente a reprodução; não enviam comandos de combate nem usam poções.
Após gerar o build, `COLISEU_DIST=1 COLISEU_NATIVE=1` seleciona a verificação
desktop da aparência normal NativeHD, sem visual completo: espada 0, casaco 6 e
botas 8. Carrega os módulos de aparência do `index.html`, verifica caminhada e
ataque com as fontes aprovadas, pixels efetivamente desenhados e ausência de
equipamentos omitidos. O teste normal continua cobrindo desktop e celular com
os visuais completos existentes. O visualizador prepara as poses gravadas no
replay antes de habilitar a reprodução, inclusive para pausar e buscar um ataque.
Os testes de API e persistência da Liga do Coliseu são os responsáveis pelas
regras de pareamento, resultado, desafio diário e recompensas.
