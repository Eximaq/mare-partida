# Correções de equipamentos aprovadas — PR 407

## Autorização e forma de entrega

Em 29/11/2026, o proprietário aprovou as cinco propostas visuais da auditoria
baseada no commit `0c0bec1ac719498ceb2063bb7d484697642a28db` e pediu que cada
defeito fosse verificado em toda a categoria, corrigindo juntos os itens com a
mesma causa. Cada lote deve ser salvo e entregue assim que estiver pronto,
sem repetir a auditoria ampla nem testes desnecessários. Cada entrega deve
mostrar o antes/depois, conforme pedido do proprietário.

Equipamentos e animações pertencem ao corpo compartilhado masculino/feminino;
rostos e cabelos continuam separados. Cabeças 18/19 ficam fora das correções.
Armas são contextos de animação, sem alteração de arte.

## Lote 1 concluído — botas e calças

### Caminhada

Normalização cirúrgica de `hd-position-approved.json`, revisão 30890:

- SOUTH: botas 8, 9, 134, 141, 148, 162, 169, 176 e 183 acompanham novamente
  seus pés pela ligação nativa. A bota 155 já estava correta e foi preservada.
- NORTH: a mesma causa foi corrigida nas botas 148, 176 e 183.
- Foram selecionados 73 registros em 12 contextos; 59 precisavam de alteração
  e 14 já eram neutros. Permanecem os 1.404 registros, identidades, testemunhos
  e assinaturas. Outros equipamentos e direções mantêm seus ajustes.
- As calças não foram alongadas ou redesenhadas para esconder pele.

Conferência: dez pares SOUTH e três NORTH nos dois personagens, com amostras
0/2/8/15; 26 configurações reais e paridade da região inferior. Regressão
observada falhando antes e passando depois:

`node --expose-gc --test tests/hd-position-native-walk-boots.test.cjs`

### Terceira tira/perna em espada e adagas SOUTH

`tools/register_south_blade_legs.py` limita a amostragem à perna de origem,
preservando a cintura. O pacote `south-blade-legs.zip` foi regenerado para
as dez botas e dez calças das duas famílias afetadas.

- Espada: 178 placas corrigidas, 155.037 pixels duplicados removidos.
- Adagas: 82 placas corrigidas, 2.388 pixels duplicados removidos.
- Todos os 480 recortes mantêm dimensões, offsets, máscaras e identidade de
  calibração. Nenhum pixel retido mudou de cor ou posição.
- Placas reparadas usam `[hashPNG, x, y, identidadeOriginal]`; o compositor
  carrega os novos pixels e preserva a identidade usada pelos ajustes aprovados.
- Os nove quadros do par 8/21 coincidem com a prévia aprovada nos dois sexos,
  com os mesmos `source`/`receiver` e nenhum erro de posicionamento.
- Revisão visual do quadro crítico dos dez pares em espada e adagas,
  incluindo a peça 168; tecido legítimo preservado.

Verificações focadas concluídas:

- `python tests/test_south_blade_foot_ownership.py` — falhou antes, passou depois.
- `node --test tests/hd-position-registered-leg-art.test.cjs` — falhou antes,
  passou depois; novos pixels continuam recebendo o ajuste anterior.
- `python tools/register_south_blade_legs.py --verify` — pacote reproduzível.
- Sintaxe dos arquivos alterados e `git diff --check` — sem erros.

O lote não executou suíte geral, build completo ou novo playtest no navegador.
A exportação dirigida e as comparações usaram o compositor real.

## Lote 2 concluído — mangas e luvas (propostas 01/02)

- WEST, idle/walk sem arma: a manga dos peitorais 130, 137, 144, 158, 165,
  172 e 179 fica acima do antebraço e abaixo da luva. A ordem também foi
  corrigida no 158; a pele residual nos quadros 0/15 é uma pendência distinta.
- NORTH, peitoral 137 em idle/walk: o reparo de mão nua deixa de cobrir as
  dez luvas. O filtro só atua quando a luva foi aceita e realmente montada;
  mãos sem luva e casos de falha de montagem preservam sua restauração.
- JSON aprovado e assets foram preservados; a correção é de composição.

Verificação focada: testes verdes; 32 quadros do peitoral 130 coincidem com
a proposta aprovada, com paridade masculino/feminino. Controles com armas
0/121/117 em EAST/WEST permanecem idênticos. Também permanecem idênticas
108 capturas dos outros nove peitorais e 62 capturas sem luvas; esses grupos
se sobrepõem. Não foi repetida a auditoria ampla.

## Lote 3 concluído — cabelo do diadema 157 (proposta 05)

- `headgear-visibility.js` passa o item 157 de `none` para `full`. A arte do
  diadema já contém o penteado branco; o cabelo base deixa de aparecer por
  baixo dele. A política compartilhada atende masculino e feminino.
- O penteado e a cor salvos não são alterados. Ocultar ou retirar o diadema
  restaura o cabelo escolhido, inclusive após usar o mesmo renderizador.
- Categoria conferida: 129, 136, 143, 150, 157, 164, 171 e 178, nas quatro
  direções. Os 32 PNGs isolados e 64 seleções de metadados mostram que apenas
  157 tem essa causa. Nos outros itens, penas/tecido não são cabelo incorporado,
  e as tiaras abertas precisam do cabelo base. Políticas restantes preservadas.
- JSON, posições, escala, sprites e regras de 18/19 não foram modificados.

Verificação focada: `tests/rework-diadema157-hair-ownership.cjs` falhou antes
e passou depois, com 43 quadros reais nos dois personagens, retorno exato ao
ocultar/retirar, cabelo feminino bob/rosa e aparência salva imutável. A
comparação de cabelo em SOUTH preserva as amostras de íris do rosto, que têm
comportamento de paleta preexistente independente desta correção.

`tests/headgear-visibility.test.cjs` também passou; seu fixture histórico
ausente no checkout foi recuperado do blob local de HEAD, sem alterá-lo.
Sintaxe e diff conferidos. As 84 comparações antes/depois de repouso/caminhada
mantêm todos os pixels em y >= 200; as mudanças ficam na cabeça. Entrega em
prancha frente/costas dos dois personagens e GIF com 16 quadros.

## Lote 4 concluído — caminhada lateral e auditoria ampliada

### Botas 8/9 concluídas

- EAST/WEST: os dois pés das botas 8 e 9 receberam ajustes por quadro para
  reduzir o calcanhar e a ponta que escapavam durante a passada. A arte do
  corpo e dos equipamentos permanece original.
- `hd-position-approved.json`, revisão 30891: oito registros modificados,
  mantendo os 1.404 registros, identidades, fontes, testemunhos e receptores.
  Os demais registros e os ajustes NORTH/SOUTH do lote 1 foram preservados.
- Conferência dos ciclos completos de 16 quadros, nos dois personagens:
  128 pares antes/depois, zero erros de posicionamento e paridade exata da
  região inferior masculino/feminino. A região acima das botas não mudou.
- O controle adicional de 20 contextos, sem arma e com armas 4/13/17/121,
  confirmou que os mesmos ajustes chegam às rotas compartilhadas. Foram
  conferidos os quadros 2/7; não se trata de uma mudança presa à arma que
  aparece como testemunho no registro.
- `tests/rework-lateral-boot-fit.test.cjs` falhou na base e passou com os
  ajustes. Verifica a cobertura do pé e a preservação do corpo acima do cano.
- As dez botas foram examinadas na caminhada. As demais peças com escapes
  laterais precisam do seu próprio ajuste; não receberam os números de 8/9
  por aproximação. Aberturas intencionais não foram fechadas automaticamente.

### Casaco 172 no soco lateral concluído

- EAST/WEST, ataque sem arma: o montador recupera os painéis próprios de
  tronco/manga do 172, antes descartados pelo filtro de nomes. No WEST,
  somente os painéis registrados da roupa são refletidos; a anatomia já
  voltada a WEST mantém sua orientação.
- O cotovelo e o punho do quadro 5 acompanham a posição desenhada do braço,
  reduzindo a faixa de pele sob a manga. Fontes, materiais e PNGs preservados.
- Ciclo completo de oito quadros, EAST/WEST e dois personagens: 64 capturas
  antes/depois, zero erros de posicionamento. Paridade corporal abaixo da gola
  nos 16 pares masculino/feminino; cabeça/cabelo mantêm sua sobreposição.
- 170 comparações de planos: mudaram apenas os quatro contextos esperados
  do 172 lateral. A caminhada dos dez peitorais, os demais itens, NORTH/SOUTH
  e os controles armados mantiveram seus planos.
- `tests/rework-punch-coat172-sleeves.test.cjs` falhou antes e passou depois.
- A pequena fresta no cotovelo do quadro 2 e a montagem NORTH ainda são
  pendências. Os ensaios que pioravam esses pontos ou o casaco 158 não entraram.

### Oito calças na caminhada lateral concluídas

- Itens 133, 140, 147, 154, 161, 168, 175 e 182: o tecido passa a acompanhar
  cada perna nos 16 quadros EAST/WEST. O doador anterior tinha a mesma duração,
  mas desenhava outra passada; o joelho/coxa atravessava a roupa no quadro 12.
- Um registro de coordenadas usa os pixels originais de cada peça, preserva
  a cintura do quadro corrente e os painéis pendentes independentes. A barra
  curta permanece curta; não foi alongada para encobrir a canela intencional.
- O 168 recebe margem própria no tecido da perna distante, com transição
  abaixo da cintura e antes da barra. Isso retira da coxa os recortes laterais
  do material original; o painel azul, a perna próxima e as outras sete peças
  são preservados. A fresta foi localizada por propriedade de camada, sem
  confundi-la com mão, cor de pele ou abertura intencional.
- O contrato exige o corpo, fontes, densidade e relógio conhecidos. Mantém as
  identidades de calibração e o JSON aprovado. As peças 21/22, repouso,
  NORTH/SOUTH e ataques ficam fora da mudança. O bitmap é calculado uma vez
  por peça/fase e reutilizado no desenho.
- 32 configurações finais: as oito calças nos dois lados e personagens,
  quadros 8/12; ciclos completos adicionais de 133/168. São 176 pares
  antes/depois, zero erros de posição e paridade inferior nos 88 pares
  masculino/feminino de cada estado. A região acima da cintura não mudou.
- Revisão independente dos ciclos 133/168 e das oito peças nos quadros 8/12
  EAST/WEST: sem regressão visual impeditiva; costuras e painéis preservados.
- `tests/rework-walk-trousers-registration.test.cjs` verifica a cobertura da
  coxa levantada, cintura original, canelas intencionais, painel próprio do
  168 e controles não afetados. Falhou na base, com 458 pixels de coxa expostos
  na janela observada, e passou no resultado final em 11 configurações.
  O gerador reproduz o registro com
  `python tools/register_walk_trousers.py --verify`.

O lote entrega mudanças em 11 itens, distribuídos entre botas, calças e casaco,
com imagens antes/depois e animações. O inventário,
critérios, cobertura e pendências por categoria estão em
[EQUIPMENT-FIT-AUDIT.md](EQUIPMENT-FIT-AUDIT.md).

## Lote 5 concluído — cinco botas e manga 158 na caminhada

### Casaco 158 WEST concluído

- A manga congelada seguia outra posição do braço e deixava uma faixa de
  antebraço descoberta. Os painéis originais do quadro 8 agora acompanham
  as juntas do braço durante os 16 quadros da caminhada sem arma.
- A fonte da manga também contém parte do cinto/tronco. Esse tecido próprio
  permanece como apoio, limitado à superfície original do tronco, enquanto
  a manga acompanha o braço. O núcleo opaco, o cinto, a barra e a capa são
  preservados; a união superior não fica atrás do antebraço.
- A correção compartilhada atende masculino e feminino e mantém os IDs e
  fontes usados pela calibração. O bitmap de cada fase é reutilizado, inclusive
  quando o registro das calças do lote 4 está ativo na mesma configuração.
- Foram exportados os 16 quadros antes/depois dos dois personagens: 64 PNGs.
  As máscaras de alteração são iguais entre os corpos e ficam na manga/tronco.
  Os 28 controles de outras peças, direções, repouso, armas e soco do 172
  permanecem idênticos.
- `tests/rework-walk-coat158-registration.test.cjs` reproduziu 234 pixels
  expostos dos 326 amostrados no antebraço do quadro 0 anterior e passou
  após a correção nas 16 fases dos dois corpos. Conferiu também a preservação
  dos painéis e a combinação com a calça 133. A regressão das sete mangas
  longas continuou verde; não houve suíte geral ou build.

### Botas 134/148/162/176/183 EAST/WEST

- Os dois pés de cada modelo receberam calibração própria durante a passada,
  combinada com as calças já registradas no lote 4. A correção reduz o
  calcanhar e a ponta que saíam da bota; as canelas intencionais permanecem.
- `hd-position-approved.json`, revisão 30892: 20 registros existentes alterados,
  preservando os 1.404 registros, identidades, fontes, testemunhos e receptores.
  Os outros 1.384 registros permanecem iguais, incluindo NORTH/SOUTH.
- 20 contextos, com 16 quadros antes/depois: 320 imagens em cada estado.
  Os 160 pares masculino/feminino de cada estado coincidem abaixo da cintura,
  e o corpo acima das botas permanece igual. Não houve erro de calibração.
- Na janela do pé do quadro 7, a pele exposta EAST/WEST caiu de 66/58 para
  0/0 pixels na 134; 163/270 para 2/2 na 148; 53/69 para 0/0 na 162;
  69/125 para 0/1 na 176; e 54/73 para 0/0 na 183. Essa janela exclui a
  canela intencional e não representa certificação de todos os quadros.
- A regressão `tests/rework-lateral-boot-fit.test.cjs` inclui os cinco modelos
  nas duas direções, os controles anteriores de 8/9 e um controle feminino
  adicional. Falhou na base e passou no candidato conservador, mantendo a
  mesma janela e tolerância. Não foi repetida a suíte geral.

Algumas fases mantêm integralmente o encaixe anterior: 134/162 WEST F11,
176 WEST F2/F11/F13 e 183 WEST F11/F13. Os ensaios abriam outra fresta ou
destacavam fragmentos de sola; os valores anteriores foram conservados nos
dois pés, nos dois personagens. As comparações desses quadros mostram o
resultado original, sem apresentar o ensaio descartado como correção.

Foi isolada uma causa adicional: a camada de preenchimento da sola contém
pixels fora do contorno frontal/traseiro em algumas fases. Essa família existe
nas botas 8, 9, 134, 148, 162, 176 e 183. Ela acompanha o mesmo grupo do pé;
o defeito não é uma camada que deixou de receber o deslocamento. Cortar esse
apoio apenas pela arte frontal abre o tornozelo, portanto nenhum dos protótipos
de recorte entrou. A limpeza do preenchimento útil e dos resíduos externos
permanece separada, sem agravar as fases identificadas neste lote.

Os seis itens do lote estão acompanhados de pranchas e animações antes/depois.

## Lote 6 concluído — continuidade dos encaixes e ataques

### Casaco 172 no soco NORTH concluído

- O filtro da montagem independente descartava os painéis `coat-front-*` e
  deixava apenas um fragmento da cauda. O passe agora seleciona o conjunto
  próprio completo do 172, preservando a anatomia atual e a arte da peça.
- As quatro partes de manga acompanham ambas as juntas da trilha medida
  `cloth:*`. A manga acompanha o encurtamento do antebraço pela perspectiva
  durante o soco, em vez de manter o comprimento do repouso.
- A junção interna esquerda usa uma pequena sobreposição de tecido da
  própria manga, sob o painel e a gola. O tronco, a capa e seus ornamentos
  permanecem originais. O bitmap auxiliar é calculado uma vez por entrada.
- Foram comparados os oito quadros nos dois corpos: 32 PNGs antes/depois,
  sem erros de posicionamento. Os 28 controles de outros peitorais NORTH,
  direções do 172 e caminhada do 158 mantêm seus planos exatamente iguais.
- `tests/rework-punch-coat172-north.test.cjs` falhou na base pela ausência
  do núcleo da roupa e passou no candidato e na integração. Confere cobertura
  do tronco/junção, alcance das mangas e paridade corporal nas oito fases.
- A arte de luva direita ausente em parte deste ataque é uma causa distinta,
  confirmada nas dez fontes NORTH. Não foi substituída por tecido da manga.

### Preenchimento das botas na caminhada EAST/WEST

- A mesma causa foi examinada nas sete botas com `local-backing`: 8, 9, 134,
  148, 162, 176 e 183. O excesso da camada de apoio criava resíduos externos
  à sola, mesmo recebendo corretamente a transformação do pé.
- O preenchimento agora fica apoiado no contorno frontal/traseiro da própria
  bota ou na anatomia já desenhada. Preserva o tornozelo, os vazios internos,
  uma borda de um pixel, a arte frontal/traseira e todos os ajustes aprovados.
  A rotina é compartilhada pela composição com e sem arma; fora do contrato
  registrado de caminhada lateral, mantém-se o caminho anterior.
- Foram comparados 38 contextos, 132 quadros em cada estado: checkpoints
  11/13 da categoria, ciclos WEST completos de 176/183 nos dois personagens
  e controles. Não houve nova pele exposta, pixels opacos novos, mudança
  acima dos pés, alteração de alvos ou de relógios. Os 60 pares inferiores
  masculino/feminino coincidem. As botas 141/155/169 ficaram idênticas.
- Em 9/148 não houve mudança nos checkpoints examinados; em 8, a limpeza
  removeu apenas 2/3 pixels. Os resíduos mais visíveis eram de 134/162/176/183.
  As pranchas distinguem a categoria conferida das alterações visíveis.
- Os controles de cabelo 157/143 e de slots de bota ocultos permanecem
  preservados. `tests/rework-lateral-boot-backing.test.cjs` falhou na base,
  passou no candidato e passou na integração final em cerca de 13 segundos,
  protegendo resíduo, tornozelo, sola, identidade e paridade dos corpos.
- A calibração das botas e as fases conservadas do lote 5 não foram
  modificadas. A limpeza da sola não certifica um novo encaixe dessas fases.

### Diadema 157 — repouso e caminhada

- O tamanho já aprovado para o repouso não alcançava a caminhada. Com a
  espada 0, a margem adicional de composição também mudava a assinatura
  do receptor e deixava o tamanho aprovado fora do ajuste de repouso.
  A geometria física da cabeça continuava sendo a mesma.
- Foram adicionados 12 registros do item 157: quatro de caminhada no plano
  512 e oito de repouso/caminhada no plano 768, nas quatro direções.
  Aplicam o tamanho e a posição já aprovados: NORTH 120%, demais vistas 110%.
  O contorno feminino acima do cabelo e a abertura de nuca foram corrigidos.
- `hd-position-approved.json` passa à revisão 30893, com 1.416 registros.
  Os 1.404 registros anteriores estão integralmente preservados. A validação
  do manifesto passou; os registros usam alvos reais e a base compartilhada.
- Comparação real: 128 quadros antes/depois no plano 512, ciclo completo nas
  quatro direções e nos dois corpos; 58 em cada estado no plano 768, incluindo
  repouso, ciclo NORTH completo e checkpoints 0/8/15 nas outras direções.
  Sem erros de posicionamento ou mudanças abaixo da cabeça. Os 58 resultados
  de 768 reproduzem exatamente a geometria aprovada de 512 após normalizar
  a margem. As seleções sem arma e com 0/4/13/17/121 delimitaram as duas famílias;
  essa conferência não foi extrapolada para ataques ou outros receptores.
- Um protótipo apenas de deslocamento abria a nuca e foi descartado antes
  da integração. Os antes/depois entregues usam somente o resultado final.
- A categoria teve 128 seleções de oito itens e 32 fontes conferidas. Em
  143/150, confirmou-se cabelo atravessando a copa: é uma pendência de máscara,
  que deve preservar franja e nuca. Não foi aplicada ampliação genérica do chapéu.

As três frentes do lote têm imagens reais antes/depois e animações das botas,
do casaco e do diadema. As cabeças 18/19 continuam excluídas.

## Lote 7 — conclusão das pendências autorizadas

### Dez luvas — soco NORTH e foco SOUTH concluídos

- Itens 25/26/131/138/145/152/159/166/173/180: no soco NORTH,
  a metade direita do material estava vazia quando o punho aparecia nos
  quadros 2–6. O material próprio do quadro 0 agora acompanha o contorno
  anatômico do punho. O quadro 1 foi revisto em detalhe: a mão fica atrás
  do tronco e a ponta redonda aparente é o cotovelo; não recebe uma luva.
- No foco SOUTH, o registro único esticava a faixa do punho sobre a palma
  e transferia o vazio da mão curvada para os dedos abertos. O remapeamento
  separa punho, palma, polegar e quatro dedos, reaproveitando exclusivamente
  pixels da luva equipada. A transição dos quadros 1–6 acompanha o gesto.
- A rota física compartilhada aplica o resultado aos dois personagens.
  Os quadros 0/7, a mão oposta e a arte das armas permanecem preservados.
  Fontes, IDs de ajuste e relógios não mudaram; os limites calculados do
  próprio material acompanham a cobertura corrigida.
- Prova real: 40 contextos, 320 quadros antes e 320 depois. Nenhum pixel
  aparece fora da silhueta já composta, nem desaparece da silhueta anterior.
  A área corrigida é igual nos dois corpos; no foco F4, 18 pixels de borda
  translúcida por modelo misturam com o rosto original de cada personagem.
  O material opaco da luva permanece idêntico.
- Controles: 16 contextos e 68 quadros por estado. Foco SOUTH com armas
  16/17/121 preserva a mão de empunhadura; 20 imagens das outras vistas,
  caminhada e repouso continuam idênticas. Não houve erro de calibração.
- `tests/rework-attack-glove-fit.test.cjs` falhou na base por falta de cobertura
  e passou no candidato e na integração. A regressão do casaco 172 NORTH
  também passou; dois testes em cerca de dez segundos. Protege os dedos/punho reais, os dois corpos e o
  cotovelo que deve continuar visível no início do soco. As capturas são
  do compositor do jogo, acompanhadas de duas pranchas e dois GIFs.

### Botas — sete fases conservadas concluídas

- Os sete quadros que ainda conservavam a calibração anterior receberam
  encaixe por pé: 134/162 WEST F11, 176 WEST F2/F11/F13 e 183 WEST F11/F13.
  As calças mantêm o registro de passada já aplicado no lote 4.
- `hd-position-approved.json`, revisão 30894: sete registros existentes
  alterados; os outros 1.409 e o total de 1.416 foram preservados.
  IDs, fontes, testemunhos e receptores continuam os mesmos.
- 128 quadros por estado, oito contextos e 64 pares masculino/feminino.
  Os 114 quadros fora das sete fases são idênticos; sem pele nova exposta,
  alteração acima das botas, divergência dos corpos ou erro de calibração.
- A abertura natural do cano e a canela da calça curta foram preservadas.
  Nos calcanhares F11 de 134/162/176/183 restam respectivamente 0/1/0/0
  pixels do contorno original. O único pixel opaco da 162, nativo (289,441),
  está explicitado na prova e no teste; não foi chamado de antialias.
- A regressão lateral agora verifica essas sete fases, a ponta da 176 F2
  e as identidades compartilhadas. Reproduziu a falha na base e passou na
  integração: dois testes, cerca de 46 segundos. Prancha e GIF mostram
  o encaixe e os quatro ciclos completos antes/depois.

### Casaco 172 — pequena fresta lateral F2 concluída

- A junção externa do cotovelo do quadro 2 recebe sobreposição da própria
  manga inferior, recortada pela anatomia. A mão interna visível permanece
  preservada; a mesma correção atende EAST/WEST e masculino/feminino.
- Foram conferidos 32 quadros por estado. As 28 imagens fora de F2 são
  idênticas; nenhum erro de calibração. `tests/rework-punch-coat172-elbow.test.cjs`
  falhou com 171 pixels de cotovelo expostos e passou nos quatro contextos
  na integração, em cerca de oito segundos. Prancha e GIF documentam o resultado.

### Chapéus 143/150 — copa e identidade nos ataques concluídas

- O cabelo original deixa de atravessar a copa fechada nas quatro direções,
  com o mesmo recorte anatômico nos dois corpos. Franja, têmporas, nuca,
  cores salvas e rosto permanecem próprios; a arte e o tamanho do chapéu
  não mudam. Retirar ou ocultar o chapéu restaura o penteado inteiro.
- As rotas fundidas de adagas SOUTH e arma de fogo NORTH recebem o mesmo
  recorte depois de validar suas fontes. Nas adagas femininas, a substituição
  do rosto preserva agora o chapéu nativo e a arma/mão que passam à frente.
- O foco lateral com a arma 17 não entregava a cabeça feminina ao quadro
  final: seis chapéus parciais falhavam e os completos 136/157 mantinham
  resíduos masculinos. A reconstrução usa a cabeça feminina real, no plano
  e nas âncoras já declarados. Os oito itens da categoria foram conferidos.
  Cabeças 18/19 continuam excluídas.
- Prova: 80 contextos; 264 imagens antes e 296 depois. Quatro contextos
  femininos do foco lateral falhavam antes, portanto não há imagem anterior
  inventada para eles. A revisão inclui 240 quadros finais de ciclos completos
  de caminhada SOUTH/NORTH, foco EAST/WEST, adagas SOUTH e arma de fogo NORTH,
  além de 56 pontos das demais rotas. Sem erros de posicionamento.
- `tests/rework-original-crown-occlusion.test.cjs`: 98 quadros reais, falha
  reproduzida na base e verificação aprovada na integração. Confere copa,
  cor da franja/nuca, restauração ao retirar/ocultar, penteados nomeados,
  identidade feminina e preservação do corpo/arma abaixo da cabeça.
  A tolerância de cinco níveis RGB cobre a transparência própria da copa;
  as antigas pontas externas diferiam por dezenas de níveis.
- Entrega visual: duas pranchas antes/depois e GIF de 16 fases da caminhada,
  com os dois chapéus, frente/costas e os dois personagens.

### Oito mangas laterais e dez luvas — percurso do soco concluído

- Peitorais 6/7/130/137/144/158/165/179, EAST/WEST, sem arma e com arma 2:
  a trajetória segue o braço de cada quadro. As mangas longas deixam de
  retornar à pose parada na extensãoF 4. As curtas 6/7 preservam o antebraço
  exposto quando ele cruza a camisa, sem criar uma nova camada de pele.
- Os painéis próprios são separados entre manga e forro do tronco. Cinto,
  botões e a faixa da capa 144 permanecem na roupa fixa. O antebraço estreito
  da 158 e o encontro do ombro/cotovelo 130 usam seu próprio tecido.
- Revisão 30895: dez registros de pose neutralizam somente os deslocamentos
  legados que alcançavam os novos receptores. Os 1.416 registros anteriores,
  incluindo as sete fases de botas recém-aprovadas, são preservados; total 1.426.
- Fonte visual:48 contextos e768 PNGs antes/depois,192 pares M/F iguais
  abaixo da cabeça e68 seleções de controle preservadas. A integração com
  as luvas abaixo foi recapturada em 64 quadros reais das quatro peças
  exibidas nas pranchas/GIFs, sem erros de posicionamento.
- As dez luvas também não tinham material sobre a mão próxima nos quadros
  laterais 0/1/2/6/7. O material do mesmo item agora acompanha o punho real,
  conservando a luva oposta e as fases 3/4/5.40 contextos e320 quadros por
  estado; silhueta/alpha preservados. O material opaco é idêntico em M/F.
  As 4.580 diferenças de cor entre corpos ficam exclusivamente em bordas
  translúcidas sobre a pele; seis pixels de comparação antes/depois diferem
  por arredondamento nessas bordas. Nenhuma divergência de material opaco.
- Testes focados: quatro de mangas, um de luvas e um de foco passaram
  juntos na integração em 58 segundos. A base reproduzia os braços descobertos,
  o antebraço oculto e a mão sem material. Sem build ou suíte geral.

### Foco NORTH — cotovelos de 130/137/172 concluídos

- A separação original da manga supunha um cotovelo esticado e escondia
  tecido quando o antebraço dobrava. A parte superior acompanha o cotovelo
  medido emF 2/F3/F5/F6; o punho inferior conserva seu registro original.
  A junção usa o tecido do próprio núcleo/manga, limitado à anatomia.
- O recorte da mão e a empunhadura são preservados. A guarda exige os
  mesmos rasters assinados de braço/antebraço; outras anatomias não herdam
  esse ajuste. Conferidos focos 16/17/121 e os dois personagens.
- 16 contextos e68 quadros por estado:48 de ciclos completos das três peças
  em M/F e20 controles/checkpoints. Fases 0/1/4/7, peças 6/7/144 e vistas
  SOUTH/EAST/WEST de controle permanecem idênticas. Sem erros de posição.
- Regressão reproduziu 24 amostras de cotovelo descoberto na base e passou
  após a correção. A guarda final também passou isoladamente. Prancha e
  GIF mostram a composição real, incluindo o movimento do objeto na mão.

### Peitoral 172 no ataque de tecnologia 118 — montagem concluída

- Uma guarda ligada à presença da arma impedia selecionar os painéis
  próprios 172. O fallback descartava o núcleo e as mangas de nomes
  especiais, deixando o tronco nu em EAST/WEST/NORTH; o feminino lateral
  ainda podia falhar antes de renderizar. O seletor agora reutiliza o
  mesmo casaco aprovado quando o corpo assinado é compatível.
- A conferência usa 32 imagens anteriores e48 posteriores; nas duas
  situações femininas que falhavam não existe imagem anterior inventada.
  Os 24 pares finais preservam o corpo compartilhado.12 checkpoints de
  tronco M/F nas três direções passaram na integração; o relógio 118 de
 20 ticks/oito poses e a arte de armamento são preservados.

### Retomada: máscaras dos pés em espada, adagas, disparo e foco

- O preenchimento externo da máscara trabalhava sobre uma imagem apoiada em
  array somente de leitura; o flood fill não persistia. O gerador agora usa
  uma cópia gravável. A máscara pode ter recorte próprio (`maskRect`), sem
  mudar o recorte, os bytes ou a identidade da arte aprovada da bota.
- Dois pacotes atualizados: 240 máscaras de espada/disparo/foco e 80 de
  adagas. As 320 artes e seus retângulos permanecem intactos. Aberturas
  intencionais, canela e posições aprovadas são preservadas.
- A evidência recuperada cobre 92 contextos e 736 poses, sem pixels opacos
  novos nem alterações acima dos pés; 96 pares inferiores M/F coincidem.
  O teste direto `rework-attack-boot-masks.test.cjs` passou na integração
  em 14,3 s. Reaproveitados os ciclos e as comparações já produzidos.
- Limite explícito: esta correção é dos receptores laterais. A bota 148
  nas adagas NORTH tem calibração e composição próprias, ainda em ajuste.

### Retomada: identidade feminina no foco lateral sem chapéu

- O foco 17 só acionava a passagem de cabeça quando havia equipamento de
  cabeça visível. Sem chapéu ou com ele oculto, a composição feminina podia
  falhar com `Female shared rig has no verified head render pass`.
- O receptor lateral assinado agora declara a cabeça anatômica existente
  como passagem de identidade, independentemente do equipamento. Mantém
  rosto/cabelo femininos, aparência salva, corpo, arma e roupas compartilhados.
- Teste direto aprovado: 32 quadros dos ciclos EAST/WEST; sem chapéu e
  chapéu oculto são idênticos. Retirar o item preserva a aparência; o rosto
  difere do masculino e a região corporal continua igual. Sem suíte geral.

### Retomada: mangas na tecnologia 118

- A arma118 usa o mesmo corpo assinado do soco lateral; a guarda de roupas
  aceitava somente ausência de arma ou arma2. O mesmo registro de manga
  agora atende118 quando fontes, juntas e relógio do corpo coincidem.
- A mudança alcança6/7/130/137/144. As peças158/165/179 continuam em seus
  receptores próprios e foram preservadas. Cinco contextos de posição da
  roupa bloqueiam herança antiga incompatível; os1.426 registros anteriores
  foram mantidos. Revisão30896,1.431 registros.
- Regressão direta aprovada:24 checkpoints de manga longa, E/W e M/F.
  As64 capturas antes/depois da137 cobrem os dois ciclos e os dois corpos;
  os16 pares corporais coincidem. Mantém20 ticks e oito poses do ataque118,
  sem substituir a arma nem confundir metal dourado com pele.

### Retomada: mesma causa de cabeça no Orbe122

- A revisão da categoria encontrou somente dois itens no receptor lateral
  `approvedBareOrbPreview`:17 (Orbe das Correntes) e122 (Orbe do Trovão de
  Skypiea). Os dois têm os mesmos quatro contratos de cabeça rígida por
  direção. O122 reproduzia a falha sem chapéu e não declarava a identidade
  feminina na passagem com chapéu visível.
- Estendidas apenas as duas guardas de identidade para17/122; fontes,
  âncoras e equipamento são preservados. RED observado no122 antes do
  ajuste, GREEN no mesmo renderizador com as duas linhas corrigidas.
-64 quadros E/W confirmam igualdade exata entre sem chapéu e143 oculto.
 143 visível desenha o chapéu e mantém rosto feminino; remover restaura a
  aparência. Controles masculinos e região corporal compartilhada mantidos.

### Retomada: aviso de posição da espada0 NORTH

- O deslocamento antigo de outro receptor (`[-238,-1]`) era herdado pela
  montagem atual e rejeitado como recorte de `attachment` na fase0.
- Um registro de pose neutro para a assinatura atual conserva a espada
  já desenhada pelo fallback de validação e impede a herança incompatível.
  Os16 quadros M/F ficaram byte a byte idênticos, com relógio preservado
  e nenhum aviso. Os1.431 registros anteriores foram mantidos; revisão30897.
- A configuração foi validada pelo `hd-position.js`. Nenhuma arte ou
  orientação da espada foi substituída.

### Retomada: bota148 NORTH em adagas, espada e foco

- A montagem frente/trás ignorava a máscara anatômica e deixava panturrilha
  e calcanhar fora da bota. Recuperada a máscara somente na148 para os
  três receptores NORTH; as duas faces originais são mantidas.
- As240 artes, identidades e retângulos do atlas permanecem idênticos;
 24 máscaras novas cobrem apenas148. As216 linhas dos outros nove modelos
  não mudam. O pacote é reproduzível e mantém os pixels de todas as botas.
- Dois registros históricos de adagas148, identificados exatamente, tiveram
  deslocamento/escala normalizados. Revisão30898,1.432 registros; os1.430
  restantes continuam iguais, incluindo as adições da tecnologia118.
- Comparação preservada:57 quadros por estado,48 alterações restritas à
  região inferior, nove controles idênticos e24 pares M/F iguais. O cano,
  a canela visível e as demais peças permanecem preservados. O aviso
  anterior da espada0 já foi corrigido no sublote de calibração acima.

### Retomada: mangas NORTH no soco compartilhado

- As peças 6/7/130/137/158/165 usavam juntas de outra projeção e painéis
  rígidos. O registro agora acompanha ombro, cotovelo e punho reais nos
  seis quadros móveis, com o mesmo corpo assinado já usado pela172.
- As partes fixas de torso/barra são separadas das mangas. As junções
  internas de130/158/165 recebem somente tecido próprio, limitado pela
  silhueta do braço e preservando gola e núcleo. O punho claro da130
  continua na manga; os retornos legados158/165 não criam saliências na
  cintura quando a fonte móvel já fornece esse material.
- F0/F7 são preservados. A guarda compara fontes, painéis, relógio e
  anatomia; a decisão ocorre na composição interna, inclusive quando uma
  arma usa um invólucro sobre o corpo, sem forçar outras famílias de arte.
- Três registros neutros bloqueiam herança incompatível nas peças6/130/137.
  Revisão30899,1.435 registros; os1.432 anteriores ficam intactos.
- Os dois testes diretos passaram na integração em22,8s: movimento das
  mangas longas e fechamento do cotovelo, com pixels da mão preservados.
  Sintaxe, configuração de posição e diff conferidos.
- Evidência final:192 quadros antes/depois,48 pares M/F iguais abaixo do
  pescoço, sete controles preservados e ciclo completo do casaco158
  conferido. O checkpoint130 confirma o passe interno com armas2/118.

### Retomada: mangas SOUTH no soco compartilhado

- As sete mangas longas 130/137/144/158/165/172/179 mantinham comprimento
  rígido quando o braço se encurta na projeção frontal. O registro por
  junta e quadro agora acompanha o corpo assinado e usa tecido próprio
  na sobreposição entre braço e antebraço.
- O filete pendente da130 é mantido no núcleo fixo do casaco. Os desenhos
  de punho, gola e barra das outras peças são preservados. A silhueta da
  mão nativa protege o punho projetado em F3–5; a manga não o repinta.
- A base reproduziu falhas de cobertura em nove regiões. O candidato
  deixou zero pixels de pele exposta nas quatro regiões de cotovelo
  examinadas em F1/F2 para todas as sete mangas. O teste direto final
  passou na integração em10,0s, incluindo preservação das mãos e relógio.
- Os controles6/151 ficaram idênticos em F0/2/4/7. O par144 M/F coincide
  abaixo da cabeça em F1/2/4;130 feminino com arma2 renderiza F2/F4 sem
  alterar a aparência salva. A configuração aprovada não cria avisos.
- Não foi necessário mudar mais registros de posição: o receptor novo
  da130 não herda os ajustes antigos da117. Revisão30899 preservada.
  A falha distinta das dez luvas no punho frontal foi concluída no sublote
  abaixo, preservando estas mangas.

### Retomada: dez luvas no punho frontal SOUTH

- Nos quadros F3–5, a pose aberta estreita da luva deixava parte do punho
  frontal nativo descoberta. A projeção própria de cada item já existia
  no atlas SOUTH, mas não era usada por este receptor de oito poses.
- As dez luvas 25/26/131/138/145/152/159/166/173/180 agora usam seu próprio
  material sobre a mão fechada assinada. O espaço entre dedos da pose
  aberta é preenchido dentro da silhueta da mão receptora. Sombras e
  linhas do punho modulam somente luminosidade, sem copiar RGB da pele.
- A correção preserva a mão em guarda e os quadros fora de F3–5. Não
  altera JSON, ZIPs ou fontes de arte. O registro30899 permanece intacto.
- O RED reproduziu exposição de pele em20 quadros equipados, cerca de
  35–57% das amostras. A mesma regressão passou no runtime integrado em
  13,8s: todos os dez modelos no impacto, ciclos de contato25/166 em M/F
  e controles fora da mão. Usa as posições aprovadas.
- Quatro comparações com mangas integradas mantêm a outra mão e o resto
  do personagem idênticos, sem expansão de alpha. O runtime aplicado
  corresponde byte a byte ao candidato que passou a regressão final.
  A revisão visual confirmou encaixe, silhueta e leitura das falanges.

### Continuação: diadema157 NORTH nos ataques

- A auditoria partiu das famílias ainda não cobertas; não repetiu idle/walk.
  O receptor640 mantém a imagem157, a anatomia da cabeça e a origem física
  da referência aprovada, acrescentando64 pixels de margem. Os ataques
  estavam sem os registros de tamanho/posição e exibiam pele acima do
  penteado feminino.
- Cinco registros próprios, para ataque sem arma, foco31, espada0, adagas12
  e disparo4, restauram120% e[-5,-8]. Revisão30900,1.440 registros; todos
  os1.435 anteriores preservados. As outras direções não foram alteradas.
-30 quadros por estado em dez contextos M/F: a camada isolada do diadema
  é pixel a pixel igual à geometria já aprovada, após normalizar a margem.
  Zero alterações abaixo de y=240 no plano640. A faixa superior feminina
  passa de26 pixels de contorno quente (14 em duas poses de adagas) para0.
  A nuca e a borda inferior do penteado permanecem cobertas.
- Os registros foram aceitos pelo renderizador real sem avisos. Esta é
  uma correção de calibração, sem novo raster ou mudança da aparência salva.

## Continuidade autorizada

As cinco propostas iniciais estão integradas nos lotes 1–3. Os defeitos
confirmados nesta retomada foram corrigidos nos sublotes acima. Cada novo
defeito isolado deve ter resultado antes/depois e extensão somente aos
itens com a mesma causa.

Não solicitar nova aprovação para essas cinco propostas ou sua extensão aos
itens com a mesma causa. A aprovação não justifica aplicar uma transformação
que piorou uma peça de outra direção.

## Cobertura restante

- A família lateral de oito mangas está concluída sem arma/arma2, e a
  extensão118 foi concluída nos receptores correspondentes. A revisão
  cardinal NORTH foi concluída nas seis peças assinadas, e SOUTH nas sete
  mangas longas. A cobertura das dez luvas no punho frontal também foi
  concluída. Casaco172, demais luvas e fases conservadas das botas estão
  concluídos conforme as seções acima.
- Disparo4: a evidência anterior de40 configurações/270 poses únicas
  confirma mangas, luvas e calças sem nova falha; não recapturar essa matriz.
- Diadema157: NORTH nos cinco ataques descritos acima agora conserva a
  geometria aprovada. Mangas de espada/adagas, pistolas114, luvas laterais
  de foco e chapéus129/171 foram concluídos na recuperação registrada abaixo.

Este registro descreve o lote aplicado e o trabalho restante; não declara
todos os equipamentos perfeitos em todas as combinações de animação.


## Recuperação da continuação — 30/11/2026

A cópia local dos 13 commits não publicados ficou indisponível. A reconstrução
parte de `51b91a4995d3bb1f70dd2181a341cc43eb554489`, preservando os lotes já
publicados. O proprietário autorizou procurar, reconstruir o que faltasse e
enviar ao PR #407, sem merge.

Primeiro lote recuperado: o pedido explícito `attack-tech` resolve o ataque
nativo da arma tecnológica equipada. As 48 seleções de seis armas, quatro
direções e dois corpos mantêm a identidade e o relógio da seleção canônica.
Classe incompatível e ID desconhecido continuam recusados.

O compositor de posições aceita pintura de material sob a transformação
aprovada, mantendo a imagem e o recorte originais como identidade. Isso
permite restaurar tecido sem invalidar as calibrações. Duas regressões
reproduziram a falha antes da implementação. As 13 verificações focadas
passaram, incluindo herança masculina no feminino e aplicação fora do modo
de inspeção. Os demais lotes foram concluídos conforme o fechamento abaixo.

### Pistola114 SOUTH: núcleo do casaco durante o recuo

Os dez casacos recuperam seu próprio núcleo original nas fases5–7, mantendo
o encaixe na cintura. Os30 casos masculinos passaram. Os controles com o
corpo feminino compartilhado conservaram identidade, relógio e posições.
Nenhum arquivo de arte foi modificado; a pintura usa os painéis originais.

### Tecnologias119/120: mangas EAST/WEST

As duas tecnologias passam pela mesma inscrição de mangas do receptor
lateral assinado de oito desenhos. A regressão do antebraço interior tinha
599/509/496/429/534/440 pixels de pele exposta nos casacos130/137/144/158/165/179,
em609 testemunhas por peça; após a correção os seis casos ficaram em zero.
A mesma região no feminino compartilhado130 coincide pixel a pixel.
Os dois IDs continuam resolvidos emEAST/WEST com seus relógios originais.

Foi acrescentada somente uma exceção neutra de pose para o casaco158 com
arma120 emEAST: o deslocamento herdado[4,-8] deixava o antebraço descoberto.
Os1.440 registros anteriores continuam idênticos, na mesma ordem.

### Geometria das reparações

O compositor conserva alpha bounds, recorte e assinatura originais enquanto
pinta o material reconstruído, tanto por callback quanto no compositor de
camadas. Dez regressões focadas de material, transformação e herança passaram.
As mangas NORTH, os demais ajustes 114, as luvas/cabeças e o lote SOUTH
119/120 estão integrados, com registros específicos no fechamento abaixo.

## Fechamento da recuperação — 30/11/2026

Os treze lotes descritos na conversa anterior foram reconstruídos sobre a
base publicada `51b91a4`. A busca recuperou os instrumentos de renderização
e referências da auditoria, mas não os treze objetos Git completos. As
correções são novas implementações verificadas; não se apresentam como
cópias exatas dos commits perdidos.

O envio permanece na branch `fix/female-remake-unlock`, PR #407, sem merge.
Os primeiros grupos publicados são `6a895c7` e `e83b72f`; o fechamento
inclui os demais ajustes de pistola, mangas NORTH e tecnologias SOUTH.

| Lote relatado | Escopo reconstruído | Registro / regressão |
| --- | --- | --- |
| `5bea032f` | Chapéus 129/171; cabeças femininas dos staffs | `recovered-focus-gloves-heads.md` |
| `c57451d8` | Luvas de foco lateral | `rework-focus-glove-coverage.test.cjs` |
| `9776c1cc` | Pistola114 NORTH: mangas/punhos | `recovered-pistol114.md` |
| `9459b666` | Lâminas NORTH: mangas e punhos | `rework-north-original-sleeves.test.cjs` |
| `2dff25e9` | Alias explícito `attack-tech` | `rework-tech-action-alias.test.cjs` |
| `b319b719` | Tecnologias119/120: mangas laterais | `rework-cyborg119120-sleeves.test.cjs` |
| `ebfa9ebc` | Pistola114 EAST/WEST: punhos | `recovered-pistol114.md` |
| `fafc5839` | Foco NORTH: lacunas de luvas | `rework-focus-glove-coverage.test.cjs` |
| `f6ee611a` | Pistola114 SOUTH: núcleo F5–7 | `rework-pistol114-south-core.test.cjs` |
| `2fd930e0` | Pistola114 SOUTH: braço interno F2 e forro137 | `rework-pistol114-sleeve-fit.test.cjs` |
| `d348fd08` | Staffs NORTH: mangas | `rework-north-staff-original-sleeves.test.cjs` |
| `1eb547cc` | Pistola114 SOUTH: braços internos F1/F3/F4 | `rework-pistol114-sleeve-fit.test.cjs` |
| `0e530470` | Tecnologias119/120 SOUTH: mangas e dez luvas | `recovered-technology-south-coats.md` e `recovered-technology-south-gloves.md` |

Os registros detalhados ficam em `docs/audits/`; as regressões ficam em
`tests/`. As comparações usam quadros reais, tecidos e mãos assinados.

### Preservação e limite do fechamento

- Nenhum PNG/JPG/ZIP de origem existente na base foi modificado.
- Os 1.440 registros de posição anteriores continuam idênticos e na mesma
  ordem. A única adição é a pose neutra de casaco158/arma120/EAST descrita
  acima: 1.441 registros, revisão30901.
- Cabeças18/19 continuam fora do escopo; IDs, saves, pivôs e relógios foram
  verificados nos receptores afetados.
- A verificação integrada focada passou em 37 testes. O último ajuste
  visual de contorno do staff passou na rechecagem NORTH específica: 2/2.
- A matriz global e os lotes anteriores já encerrados não foram repetidos.
  Este fechamento recupera os treze lotes identificados; não afirma cobrir
  todas as combinações possíveis de equipamento e animação.


![Comparativo real de três correções](audits/evidence/recovered-audit-overview.png)

Saída da verificação integrada: [37 testes focados](audits/evidence/recovered-focused-tests.txt).

Mangas NORTH: [registro e métricas](audits/recovered-north-sleeves.md),
[rechecagem final](audits/evidence/recovered-north-recheck.txt).
