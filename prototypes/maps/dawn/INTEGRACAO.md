# Integração futura — Vila Dawn modular V4

## Estado da entrega

Este pacote é um **protótipo independente para avaliação**. Não substitui o mapa publicado, não se conecta ao servidor e não registra compras, recompensas ou progresso. A entrega inicial foi local. O pacote V4 agora está versionado em PR de trabalho, sem merge e sem ativação no jogo online.

A base V3, aprovada pelo usuário, monta o chão a partir de materiais e geometria, usa vento nas copas e aproximação/recuo das ondas e inicia com acompanhamento em 100%. Essa base tinha 71 objetos, 31 árvores e 69 bases físicas no mundo de 3072 × 2304. A revisão V4 incorpora as plantas adicionais solicitadas. Os dados registram `approvedBaseVersion:'modular-preview-3'`; a revisão atual mantém `approved:false` e `productionEnabled:false`.

## Adições V4 a preservar

O atlas `assets/dawn-plants-v4.png` fornece seis variedades visuais para **53 plantas**, elevando a composição a **124 objetos**. Continuam **69 bases físicas, 31 árvores e 10 interações**. As plantas usam `vegetation:true`, `feet:[]` e posicionamento filtrado fora de estradas, entradas e alcances de interação; sua inclusão não cria obstáculos de navegação.

O campo opcional `p.wind` controla o movimento leve: `amplitude` entre 1,5 e 3,2, com limite final de 6% da altura; `speed` entre 0,85 e 1,2; base inferior de 15% fixa. Árvores sem esse campo mantêm exatamente a animação da base aprovada. Na futura conversão ao contrato do jogo, preservar esses parâmetros e as bases vazias das plantas, além de incluí-las no controle **Ambiente** e no tratamento de movimento reduzido.

A comparação com a base confirmou os **71 objetos e as 69 bases físicas anteriores exatamente preservados**. O renderer contabiliza 89 elementos animados na composição V4, incluindo as novas plantas.

A aprovação da V3 e o pedido de adições da V4 não representam uma integração online. A revisão continua sendo uma entrega independente de arte e interação.

O projeto foi examinado em `Eximaq/mare-partida`, main **`cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec`**, confirmado novamente durante a auditoria da câmera. Antes de integrar, conferir o HEAD e os contratos então vigentes.

## Contratos de mapa

| Dado | Valor |
|---|---|
| ID do mapa | `dawn` |
| Área persistida | `beach` |
| Dimensões | 3072 × 2304 |
| Célula de navegação | 16 |
| Chegada | `(1536,1808)` |
| Retorno | `(1536,2112)`, raio 48 |
| Raio físico da prévia | 10 |
| Setores | `cais`, `corsarios`, `estaleiro`, `mercado`, `ancoras`, `farol`, `caldeira` |

Preservar os IDs não torna a geometria nova intercambiável com a do servidor existente. O jogo possui 14 encontros `beach-{setor}-0` e `beach-{setor}-1`, além de `beach-boss`. O protótipo não cria esses monstros. A integração deverá reancorar encontros pelo ID e preservar níveis, HP, mortes, respawns, loot, recompensas e progresso.

## Terreno, objetos e animação

Na base examinada, `dawn-village-world.js` desenha uma pintura completa e reutiliza regiões dela na oclusão. A V3 monta o terreno em Canvas a partir de seis materiais e do desenho editável dos caminhos e da costa. O resultado é guardado em camadas de cache; não exige reconstruir todos os materiais em cada frame.

`dawn-materials-v3.png` organiza seis materiais em células de 512 × 512. O renderer usa repetição de 192 unidades de mundo, ou 256 para água; as duas gramas usam recortes limpos dentro das células, não sua área inteira. As transições incluem manchas irregulares, bordas de vegetação, areia, rocha e água rasa. `dawn-ground-details-v3.png` fornece detalhes transparentes locais. A pintura única anterior foi abandonada como entrada do terreno.

| Módulo da prévia | Responsabilidade / contrato |
|---|---|
| `map-data.js` / `DawnMap` | Geometria, materiais, objetos, metas, interações e setores |
| `terrain.js` / `DawnTerrain.build(map,atlas,createCanvas)` | Produzir chão, água, espuma e dados da linha costeira |
| `wind.js` / `DawnWind` | Mover copas e plantas com base fixa e fases determinísticas por ID |
| `shore-motion.js` / `DawnShoreMotion` | Calcular e desenhar aproximação e recuo das ondas |
| `camera-profile.js` / `DawnCameraProfile` | Perfil retangular da câmera da demonstração |
| `world.js` / `DawnWorld` | Navegação, colisão, composição e controle ambiental |
| `../../../world-ambient-motion.js` / `MareAmbientMotion` | Relógio de pausa compartilhado, balanço dos barcos, tecido e rajadas de areia; recebe segundos |

Os objetos continuam no formato:

```js
{
  id, kind,
  x, y, w, h,          // extensão visual
  base, pivotY,       // profundidade no chão
  feet: [{x,y,w,h}],  // bases físicas
  ground              // primeira base, quando existe
}
```

`DawnWorld.isWalkable`, `findPath` e `move` funcionam sem navegador. Inicialização e desenho dependem de Canvas. O terreno recebe uma fábrica de Canvas, utilizada também na verificação em Node/Skia.

Durante o vento, cada árvore é desenhada em duas partes: os 15% inferiores permanecem fixos, e a parte superior recebe uma transformação contínua. A amplitude configurada varia de 4 a 9 unidades, com fase pelo ID. As posições, profundidade e colisões da árvore não são animadas.

As frentes costeiras usam ciclo de 5 segundos, aproximação desde 82 unidades no mar, avanço sobre a margem que varia gradualmente de 2 unidades nos trechos rochosos a 12 na praia, seguido de recuo. O movimento superficial da água já existente permanece. O botão **Ambiente** controla vento, água, embarcações, moinhos e gaivotas; a preferência de movimento reduzido desativa o conjunto no início.

## Personagem e assets

A demonstração usa seis folhas originais da skin Luffy: idle/walk para sul, norte e leste; oeste é espelhado. Cada folha tem 2048 × 1024 pixels, oito frames de 512 × 512 e âncora usual `[256,448]`. O consumidor atual apresenta o corpo com altura **105**, calculada por `105 / bodyHeight` da animação/direção. O valor 96 do atlas é normalização de autoria. Preservar os offsets horizontais por frame da caminhada.

Na integração, ligar a cena ao renderer atual do Kaizoku Idle, mantendo a seleção real de skin, equipamento e forma do personagem. O Luffy da prévia é referência de escala; não define o personagem de todos os jogadores.

A V3 usa os materiais e detalhes novos junto de `dawn-buildings-v2.png`, `dawn-nature-v2.png` e `dawn-props-v2.png`. O atlas `dawn-objects.png` permanece somente nas rochas e no barco pequeno. Os seis PNGs e os metadados de Luffy ficam em `assets/luffy/`. As imagens externas usadas como referências não integram o pacote de assets.

## Câmera e extremidades ainda abertas

A prévia inicia no acompanhamento em 100%, com zoom manual de 90% a 110%, passo de 5%, área visível arredondada a partir do tamanho CSS e interpolação `1−exp(−9·dt)`. Isso aproxima o perfil retangular do jogo; não reproduz o deslocamento adicional que o HUD mobile real aplica. Os cálculos, fontes e diferenças estão em `CAMERA.md`.

**As trilhas norte/oeste ainda não receberam fechamento visual e físico na V3.** Os limites continuam em `x=0` e `y=0`, dentro do retângulo finito. Antes da integração, decidir entre encerrar/curvar essas trilhas com paisagem e colisão coerentes ou expandir realmente a área. Recortar copas na borda não cria uma transição entre mapas.

Essa decisão deve incluir folga para a altura dos personagens junto ao limite norte. Uma rota navegável pode levar os pés a um ponto onde a câmera já parou e a cabeça fica cortada. Validar essa apresentação nos três níveis de zoom e no mobile.

## Inserção no loop real do jogo

O suporte a animação foi confirmado no [game.js do commit consultado](https://github.com/Eximaq/mare-partida/blob/cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec/game.js).

| Função real | Contrato observado |
|---|---|
| `frame(t)` | Usa `requestAnimationFrame`, calcula `dt` em segundos e agenda o próximo frame |
| `tickOnline(dt)` e `tickSimulation(dt)` | Avançam `world.time` em segundos |
| `drawWorld()` | Aplica a câmera, desenha o fundo e depois entidades/objetos ordenados |
| `drawBackground()` | Encaminha primeiro os mapas importados para `MareMapExports.ground` |
| `MareMapExports.ground` | Na Dawn, chama `MareDawnVillage.ground` |

Na futura integração, desenhar terreno e água antes da fila de objetos; aplicar o vento durante o desenho de cada árvore na própria fila, preservando seu pivô. O ponto adequado para ondas e reflexos é **após `drawBackground()` e antes dos marcadores e de `drawEntityLayer(peers)`**. Reutilizar o loop existente.

Os módulos visuais da prévia recebem tempo em **milissegundos**. O `world.time` do jogo usa **segundos**: converter explicitamente ao portar os efeitos. Usar `ambientReduced()` do jogo, que reúne efeitos reduzidos, `prefers-reduced-motion` e a configuração de movimento do documento.

O complemento de ambiente do lobby mantém essa interface da prévia e converte explicitamente `t/1000` para `MareAmbientMotion`. O relógio congelado controla os efeitos existentes, os barcos e sete faixas de areia. O personagem conserva o tempo original, e a captura do minimapa usa um instante isolado. Os quatro testes desse complemento elevam a suíte Dawn a **34 testes aprovados**, preservando os resultados históricos da V4 abaixo.

A máscara visual da água deve excluir terra e cais. Cada camada deve preservar o estado do Canvas, trabalhar no trecho visível e reutilizar suas máscaras e caches. O fundo atual contém objetos pintados; ele precisa ser substituído pelas camadas modulares ou ter esses objetos protegidos antes de receber ondas. Alterar apenas `MareDawnRenderer.environment` no renderer legado não atinge a rota ativa da Dawn importada, que retorna antes por `MareMapExports`.

**Vento e água animada não foram implantados no jogo online por esta entrega.** São efeitos visuais do protótipo e não devem alterar navegação, saves ou regras autoritativas.

## Adaptação do projeto e migração

| Componente existente | Adaptação necessária |
|---|---|
| `dawn-village-map-data.js` | Converter a geometria ao contrato compartilhado entre cliente e servidor |
| `dawn-village-world.js` | Desenhar materiais, água e objetos independentes |
| `world-depth.js` | Intercalar personagens e objetos pelos pivôs, com vento na camada da árvore |
| `world-map-exports.js` | Exportar colisões, piso, metas, retorno, interações e setores |
| `world-catalog.cjs` | Atualizar a assinatura das fontes de navegação afetadas |
| Build e publicação de assets | Incluir módulos, atlas e caminhos da versão aprovada |
| Compatibilidade do servidor | Reconhecer a geometria anterior e reposicionar somente quando necessário |

A cena anterior teve migração 0072. A nova geometria altera o hash de navegação e exige migração aditiva, idempotente e compatibilidade com saves anteriores. Não editar migrações aplicadas ou apagar saves. Revalidar posições, rotas e encontros contra o novo piso antes da promoção.

As interações demonstrativas também precisam de regras próprias antes de operar sobre inventário, economia ou estado autoritativo. Na base examinada, Dawn expõe retorno ao porto; portas do bar e dos moinhos são metas de navegação, não interiores.

## Validação antes de integrar

A execução da **V4 aprovou 30 testes, com zero falhas**, em 8.833,35 ms: os 25 testes da base, 2 de posicionamento/navegação da vegetação e 3 do vento leve. As cinco renderizações foram geradas e a visão geral e a câmera da vila foram inspecionadas. O vídeo de 6 segundos foi conferido com `ffprobe` e inspeção de dois frames. O HTML incorpora 13 PNGs e 9 blocos de script com sintaxe validada, sem dependências externas. O ensaio de água e a comparação do vento da nova vegetação também passaram. `VERIFICACAO.md` separa esses resultados do histórico V3. Não houve playtest concluído no navegador.

1. Avaliar a composição, a escala dos personagens, os materiais e o movimento ambiental.
2. Resolver os términos norte/oeste e validar navegação, chegada, sete setores, encontros, chefe e retorno com a mesma geometria no cliente e servidor.
3. Exercitar colisão, profundidade, câmera, cliques, controles móveis e movimento reduzido no jogo real.
4. Testar migração, recarga e retorno de jogadores posicionados na Dawn anterior, preservando recompensas.
5. Verificar build, arquivos de publicação e caminhos dos assets.

A pintura anterior, a capa de viagem e os assets anteriores permanecem como referência do projeto. A aprovação visual da prévia não comprova integração, migração ou publicação online.
