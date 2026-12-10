# Mascotes: apresentação, multiplayer e desempenho

## Escopo e estado da evidência

Integração visual do sistema de mascotes ao trabalho de arte do PR #518. Este
relatório distingue os testes executados, a inspeção visual e o cenário de carga
sintético. Não houve publicação, uso de contas de produção ou alteração dos
atlases aprovados em `prototypes/pets-hd/sprites/`.

As dez espécies usam as poses e animações aprovadas: repouso, deslocamento e
gesto, nas quatro direções. A referência original contém 30 atlases, 120 clipes
direcionais e 4.468 frames. O adaptador relaciona `den-den-mushi` a
`den_den_mushi` e `dugongo-kung-fu` a `kung_fu_dugong`; os outros oito IDs são
iguais. Onimaru permanece na forma de raposa. Os nomes da interface são os do
catálogo funcional, incluindo “Den Den Mushi” e “Gonbe”.

## Contrato de apresentação

`pet-renderer.js` fornece `MarePetRenderer`, um cache compartilhado e cenas
independentes para o mundo, a Guerra dos Reinos e os replays do Coliseu.

| Operação | Contrato |
| --- | --- |
| `prepare(id, {world:true, move:true})` | Prepara os atlases compactos de repouso e deslocamento da espécie. |
| `prepare(id, {gesture:true})` | Prepara a prévia nativa e seu gesto, sob demanda. |
| `metadata(id)` | Retorna a associação da arte, ícone, escala uniforme e duração do gesto após o manifest carregar. |
| `drawPreview(ctx, id, options)` | Desenha uma prévia; `x` é o centro e `y` é a âncora no chão. |
| `createScene().actors(owners, seconds, view)` | Deriva acompanhantes dos donos visíveis e retorna entradas `{kind:'pet', y, obj}` para a ordenação por profundidade. |
| `scene.draw(ctx, obj)` | Desenha uma entrada na mesma transformação de câmera dos personagens. |
| `scene.interact(ownerId, seconds)` | Executa um gesto local, quando o acompanhante estiver parado. |
| `scene.clear()` | Remove todas as representações ao encerrar a cena. |
| `snapshot()` / `scene.snapshot()` | Expõem contadores de cache, memória estimada e acompanhantes para diagnóstico. |

Cada dono fornece `id`, `equippedPetId`, posição, direção e os estados já
disponíveis de visibilidade/vida. A posição também pode estar em `hero`, como
nas arenas. `petHidden:true`, `visible:false`, `hidden:true`, morte, retirada ou
desconexão impedem a criação da representação. O campo `hideItems` do traje
não esconde o mascote. A câmera e suas dimensões são coordenadas do mundo.

O acompanhante segue a posição do dono por interpolação local. Troca de mapa,
instância, espécie, teleporte ou retomada após uma interrupção reiniciam sua
posição junto ao dono. A ausência do dono no próximo conjunto remove o
acompanhante imediatamente. O servidor não cria uma entidade de combate ou
transmite posições de mascotes por frame. Não há vida, colisão, alvo ou
interceptação de cliques associados a essa representação.

O desenho participa da ordem por posição dos pés. As mesmas regras valem em
PvP; a desativação de uma passiva não esconde o acompanhante. O cálculo dos
efeitos é separado desse contrato, inclusive a exceção de Onimaru confirmada
pelo usuário.

### Projeções públicas

`publicOutfit` inclui somente o ID equipado validado pelo catálogo quando o
produtor fornece esse argumento. Chamadas antigas mantêm o formato anterior.
O getter autoritativo `readEquippedPets` valida a propriedade e o direito de
Chouchou e faz leitura em lote. Lobby e projeções resumidas de movimento usam
esse lote; os produtores que já carregam `CombatInputs` aproveitam o campo
`input.equippedPetId`.

As projeções de party, chefe semanal, Crônicas, God Valley, Guerra dos Reinos e
Coliseu transportam a aparência e sinalizam `petHidden` quando a mecânica
autoritativa de ocultação do dono estiver ativa. O cliente não deduz a espécie
por traje, rank ou lista de desbloqueios. Os replays usam a aparência congelada
do combate, sem alterar o resultado gravado.

## Cache e preparação dos assets

Todos os donos da mesma espécie compartilham o mesmo atlas. Deslocamento e
repouso do mascote equipado são preparados quando seu acompanhante entra na
área visível; os gestos de mundo carregam somente quando solicitados. Donos
fora da câmera não iniciam decodificação desnecessária e não são desenhados.
Essa otimização não suprime mascotes alheios dentro da área visível.

As prévias usam os atlases originais. O cache nativo retém no máximo duas
imagens prontas — o repouso e o gesto selecionados. Os cards usam os dez PNGs
de 96×96 extraídos da primeira pose sul, sem carregar um atlas nativo por card.
A HUD controla sua única prévia animada e suspende o ciclo quando não estiver
visível. As duas árvores de animação ficam fora dos packs de instalação, para
que requisitar um ícone não transfira frames de outra espécie ou de gestos.
Os arquivos recebem a revisão estável do script, derivada também dos manifests
e da arte no build; nenhuma URL é alterada a cada frame.

### Redução de memória sem alteração das poses

`tools/pack_pet_world.py` cria os derivados de mundo em `assets/pets/world/`.
O processo:

1. Amostra os pixels na escala mundial aprovada de 0,5 com vizinho mais próximo.
2. Remove a margem completamente transparente de cada frame.
3. Compartilha somente recortes com dimensões e bytes idênticos no mesmo atlas.
4. Grava, para cada direção e frame, o índice do recorte e seu deslocamento
   original. A âncora continua sendo a original `[104, 150]` na escala nativa.
5. Salva WebP lossless. A verificação reconstrói cada frame no canvas original
   de 104×88 e compara os canais de cor e alfa.

Os **4.468 frames passaram na comparação pixel a pixel**. A compactação não
inventa poses, altera a ordem dos frames ou estica direções. O ajuste de tamanho
no mundo é uniforme por espécie, com altura nominal limitada a 48 unidades;
Komachiyo e Onimaru mantêm suas proporções. Os 30 originais continuam intactos
para a prévia de alta resolução e como fonte do derivado reproduzível.

| Cache de mundo | Antes: atlases com margem, escala 0,5 | Depois: atlases compactos | Redução |
| --- | ---: | ---: | ---: |
| Gonbe + Komachiyo, repouso/deslocamento | 22.257.664 bytes | 4.791.744 bytes | 78,47% |
| Dez espécies, repouso/deslocamento | 110.116.864 bytes (105,02 MiB) | 15.181.536 bytes (14,48 MiB) | **86,21%** |

Esses números representam largura × altura × 4 dos bitmaps prontos, não o
heap completo do navegador ou a memória da GPU. Os gestos e a prévia nativa
não integram o total de repouso/deslocamento; entram sob demanda. Um teste
impõe orçamento inferior a 20 MiB para os vinte atlases de mundo dessa tabela.

## Demonstração de dois observadores

### Entry point completo do jogo

`tools/capture_pet_multiplayer.cjs` reproduziu os snapshots completos do teste
autenticado em dois contextos independentes de Chromium, carregando o
`index.html` real. O servidor de leitura da ferramenta reproduz o alias
`/online` e o boot de `tools/dev-gateway.mts`, incluindo `game.css`. Essa folha
de estilo é necessária para dimensionar os botões existentes Beta/Coby; sua
omissão na primeira tentativa de captura foi corrigida na ferramenta e no
teste `tests/pets-online-browser.cjs`, sem ocultar elementos ou alterar o jogo.
Os dois PNGs que faltavam foram hidratados da referência exata do PR e tiveram
o Git blob SHA verificado; não são alterações da entrega.

Cada contexto desenhou seu mascote e o do outro jogador no Porto das
Correntes: `owners:2`, `visible:2`, `drawn:2`, quatro atlases compartilhados,
zero atlas com falha, zero erros JavaScript e zero imagens DOM quebradas
visíveis. A inspeção das duas capturas confirmou personagens, cenário e
acompanhantes legíveis; o centro da tela expõe o canvas do mundo. O teste do
fluxo completo também passou após alinhar o boot: consulta antes do
desbloqueio, resgate, equipamento, desequipamento, recarga, seguidor e viewport
móvel, preservando o save local de demonstração.

- [Observador A no jogo](pets/evidence/game-observer-a.png): Gonbe próprio e
  Komachiyo do observador B.
- [Observador B no jogo](pets/evidence/game-observer-b.png): Komachiyo próprio e
  Gonbe do observador A.
- [Verificação resumida](pets/evidence/game-two-observers-verification.json):
  contadores, método e limites, sem snapshots de personagens ou sessões.

Os navegadores reproduzem dados gravados; não se afirma conexão simultânea
ao servidor de produção. A fixture usa a skin oficial de Coby, catálogo 251,
para ambos os donos, pois um índice volumoso do renderer nativo modular não
estava hidratado. Isso não muda mascotes, posições, propriedade ou atributos.
A legenda é uma sobreposição de QA. Os contadores de FPS/latência da HUD não
integram o benchmark abaixo. As capturas não validam outros mapas, os assets
opcionais pré-carregados ausentes ou o renderer nativo substituído pela skin.

### Renderer isolado

O teste `tests/integration/server-pets.test.mts` criou duas sessões autenticadas
em PostgreSQL local. Um personagem equipou Gonbe e o outro Komachiyo. O segundo
se deslocou por um comando real `world.move`, permitindo distinguir as posições.
As respostas públicas recebidas pelos dois observadores foram exportadas sem
credenciais para um arquivo temporário de QA. O resumo promovido ao PR está
na seção `state` de
[renderer-isolated-benchmark.json](pets/evidence/renderer-isolated-benchmark.json);
contém espécies, contadores e resultados da verificação, sem salvar personagens
ou sessões.

O teste confirmou visibilidade recíproca, atualização após troca para Onimaru,
remoção ao viajar/sair, e preservação após reconectar. A página de evidência
`tests/fixtures/pet-world-demo.html` reproduz essas respostas em duas cenas do
renderer real: o observador A vê seu Gonbe e o Komachiyo de B; B vê o seu
Komachiyo e o Gonbe de A. Ambas as cenas produziram `owners:2`, `visible:2`,
`drawn:2`, sem erro de carregamento.

As capturas usam marcadores A/B para os donos e as sprites reais dos mascotes.
O rodapé da página explicita essa escolha. São uma reprodução dos dados do
teste autenticado local, não capturas de contas de produção ou da cena completa
do jogo. O botão de caminhada acrescenta apenas movimento visual sintético
para inspeção das poses; não altera o estado exportado pelo servidor.

Capturas inspecionadas em Chromium:

- [Renderer isolado — dois observadores, desktop](pets/evidence/renderer-two-observers-desktop.png):
  duas visões em viewport 1280×850.
- [Renderer isolado — dois observadores, celular](pets/evidence/renderer-two-observers-mobile.png):
  layout empilhado em 390×844,
  sem transbordamento horizontal.

## Medição executada

Ambiente: Chromium headless **158.0.8127.0**, Playwright, Canvas 1280×720 em
processo local. Cada cenário aquece 120 frames e mede 600 frames. A medição
inclui atualização dos seguidores, ordenação de profundidade, desenho e leitura
síncrona de um pixel para concluir o trabalho do Canvas. Os 20 e 40 donos
sintéticos distribuem as dez espécies e permanecem visíveis; não se usa ocultação
de outros jogadores para reduzir o custo.

| Donos visíveis | Média antes | p95 antes | Média depois | p95 depois | p99 depois | Novas requisições de atlas durante os 600 frames |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 0,0437 ms | 0,10 ms | 0,0425 ms | 0,10 ms | 0,20 ms | 0 |
| 20 | 0,1975 ms | 0,30 ms | 0,1638 ms | 0,30 ms | 0,40 ms | 0 |
| 40 | 0,3887 ms | 0,60 ms | 0,2745 ms | 0,40 ms | 0,50 ms | 0 |

No cenário com 40 donos, as 40 representações foram desenhadas usando vinte
atlases compartilhados. Houve zero `pageerror` e zero atlas com falha. A redução
de memória é verificável pelas dimensões dos assets. A diferença de tempo é a
medição deste ambiente e desta execução; não é uma promessa de FPS ou ganho
percentual para outros dispositivos.

Os resultados numéricos completos estão em
[renderer-isolated-benchmark.json](pets/evidence/renderer-isolated-benchmark.json)
e [renderer-isolated-benchmark-before-packing.json](pets/evidence/renderer-isolated-benchmark-before-packing.json).

**Limites:** este benchmark mede o componente de mascotes isolado. Não mede o
custo total do mapa, efeitos de combate, personagens, rede, banco, dispositivos
físicos móveis ou GPU de produção. A validação móvel executada foi de viewport
e interação no Chromium. O teste de servidor é autenticado e real em banco
local; a carga de 20/40 donos é sintética. Não houve medição de uma partida de
produção com 40 contas humanas.

## Verificações executadas e reprodução

Verificação de arte:

```sh
python3 prototypes/pets-hd/verify.py prototypes/pets-hd
python3 tools/pack_pet_world.py --verify
```

Resultado: contrato original íntegro e **4.468/4.468** frames do derivado
reconstruídos sem diferença. Para gerar novamente os derivados, execute o
segundo comando sem `--verify`.

Testes de apresentação:

```sh
node --test tests/pet-renderer.test.cjs tests/pet-arena-rendering.test.cjs \
  tests/kingdom-war-presentation.test.cjs tests/coliseu-arena.test.cjs
node --import tsx --test tests/foundation/pet-public-appearance.test.mts
```

Resultado: **41/41** testes de renderer/arenas/regressões e **2/2** testes da
projeção pública. Cobertura: cache compartilhado, todas as direções, limite de
memória, culling, ocultação legítima, morte, saída, troca de mapa, teleporte,
reequipamento, gesto finito, presença em PvP, composição nas arenas e
preservação dos dados dos replays.

Distribuição e carregamento:

```sh
node --import tsx --test tests/foundation/docker-context.test.mts
node --test tests/pet-loading-catalog.test.cjs \
  tests/dressrosa-colosseum-loading-catalog.test.cjs
```

Resultado: **2/2** testes do contexto Docker e **3/3** testes do catálogo de
instalação. O teste do container copia somente os arquivos declarados no
Dockerfile para um diretório isolado e carrega o catálogo, as regras de mascotes
e o combate real; isso detectou e corrigiu a omissão inicial de `pet-rules.js`
e `pet-rules.cjs`. Não foi executado um build de imagem Docker. O teste do
catálogo garante que os arquivos permanecem disponíveis nas URLs diretas,
enquanto os bytes de animações não entram em packs compartilhados com ícones.

Depois de executar o teste autenticado com `PET_MULTIPLAYER_EVIDENCE_PATH` apontando
para o arquivo de snapshots, a evidência de navegador pode ser refeita com:

```sh
PET_QA_OUT=/caminho/para/qa PET_QA_BROWSER=/caminho/para/chromium \
  node tools/verify_pet_visuals.cjs
```

`PET_QA_OUT` deve conter `pet-multiplayer-snapshots.json`. O script inicia apenas
um servidor HTTP local de leitura, captura as duas resoluções e grava
`pet-visual-performance.json`. Os dois relatórios desta execução foram copiados
para os arquivos de evidência vinculados acima, preservando os valores medidos.
As capturas e os resultados selecionados estão no repositório, junto do
[índice de evidências](pets/evidence/README.md) e de seus hashes. Os snapshots
temporários de personagens/sessões e os logs brutos não foram promovidos.

Para reproduzir as duas capturas do entrypoint completo, o teste autenticado
também exporta os snapshots com `PET_ONLINE_EVIDENCE_PATH`. Esse arquivo deve
ficar no diretório temporário de QA, fora do PR:

```sh
CHROME_PATH=/caminho/para/chromium NODE_PATH=/caminho/das/dependencias \
  node tools/capture_pet_multiplayer.cjs /caminho/para/online-snapshots.json \
  /caminho/para/capturas
CHROME_PATH=/caminho/para/chromium NODE_PATH=/caminho/das/dependencias \
  node tests/pets-online-browser.cjs
```

O build estático inclui os quatro módulos públicos do sistema, os dois
manifests, os ícones e os atlases necessários. A página de QA e este script de
verificação não são publicados pelo whitelist do jogo.
