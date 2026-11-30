# Auditoria de encaixe de equipamentos e animações — PR 407

Atualização: 29/11/2026. Referência inicial desta rodada: `66b14e42`, após os
lotes 1–3. As correções aplicadas estão em [EQUIPMENT-FIT-BATCHES.md](EQUIPMENT-FIT-BATCHES.md).

## Escopo e critérios

O catálogo tem 40 peças corporais examinadas nesta rodada e oito peças de
cabeça examinadas no lote anterior. Masculino e feminino compartilham o corpo,
as peças e a animação; diferenças de rosto/cabelo não autorizam duas correções
independentes do mesmo equipamento. Cabeças 18/19 permanecem excluídas.

São defeitos: uma parte do corpo atravessar material que deveria cobri-la,
uma peça desaparecer, uma manga seguir outro braço ou direção, a calça seguir
uma passada diferente da perna e o calcanhar/ponta sair de uma bota fechada.
Uma abertura do desenho, uma calça curta ou uma sandália não constitui defeito
apenas por mostrar pele. As armas fornecem contextos de animação; sua arte não
foi redesenhada.

## Cobertura efetiva

### Seleção e compartilhamento

Foram resolvidas 1.920 seleções: dez conjuntos × oito contextos de combate ×
repouso/caminhada/ataque canônico × quatro direções × dois personagens.

| Contexto | Arma representativa | Ataque selecionado |
| --- | --- | --- |
| Sem arma | nenhuma | `attack-unarmed` |
| Espada | 0 | `attack-sword` |
| Adagas | 12 | `attack-daggers` |
| Arma de fogo | 4 | `attack-firearm` |
| Tecnológico | 118 | `attack-unarmed` |
| Soco equipado | 2 | `attack-unarmed` |
| Estrategista | 17 | `attack-focus` |
| Curandeiro | 31 | `attack-focus` |

Nos 960 pares de seleções, não houve fonte ausente, omissão declarada de slot,
diferença de relógio ou divergência de rota entre os personagens. Todo corpo
feminino usou a base compartilhada. Isso verifica disponibilidade e contrato,
não encaixe visual: o casaco 172, por exemplo, tinha um slot aceito, mas perdia
painéis importantes ao montar o soco.

A ação explícita `attack-tech` foi examinada separadamente em 80 seleções:
40 masculinas existem, mas omitem as roupas; 40 femininas não encontram fonte.
É uma lacuna desse identificador explícito. Não equivale a dizer que os ataques
canônicos da arma 118 falham: eles usam `attack-unarmed` nos contextos acima.

### Imagem e movimento

- Calças/botas: dez conjuntos × quatro direções × quadros 0/4/8/12/15. As
  200 imagens masculinas foram revistas; os 200 pares masculino/feminino têm
  igualdade exata da região inferior. Ciclos completos são conferidos nas
  correções propostas, sem atribuir essa cobertura às peças apenas amostradas.
- Mangas: os dez peitorais foram comparados em caminhada e soco, com foco
  nas laterais, no 158 e na montagem do 172. Protótipos que abriam o tronco ou
  desviavam o braço foram descartados.
- Luvas no foco SOUTH: dez opções e controle sem luvas, nos dois personagens,
  quadros 0/4; 44 capturas. A deformação interna aparece em todos os modelos.
- Cabeças no lote 3: oito itens, quatro direções; 32 artes isoladas e 64
  seleções. O diadema 157 recebeu a correção de cabelo incorporado à própria arte.
- Espada/adagas SOUTH no lote 1: dez botas e dez calças tiveram as placas
  revistas para remover a amostragem duplicada da outra perna.
- Lote 6: 32 imagens antes/depois do soco NORTH do casaco 172 e 28 controles;
  132 quadros por estado para o preenchimento das botas laterais em 38 contextos;
  diadema 157 com 128 quadros por estado no plano 512 e 58 no plano 768.
  Na cabeça, a categoria teve 128 seleções e 32 fontes conferidas; os ciclos
  completos de todos os itens não foram implicitamente certificados por isso.

Não foi feita uma certificação visual de cada combinação de todos os itens,
armas e quadros. Em particular, a cobertura estrutural de arma de fogo e de
foco não substitui a revisão visual completa dessas famílias.

## Inventário e estado por categoria

### Calças

| Itens | Diagnóstico |
| --- | --- |
| 21, 22 | Seguem melhor a passada lateral atual; não pertencem à correção do doador 133. |
| 133, 140, 147, 154, 161, 168, 175, 182 | Compartilham o doador lateral `clothed018`/v18. A passada do tecido tinha fase e amplitude diferentes da anatomia atual: abria demais no quadro 8 e deixava o joelho/coxa escapar no quadro 12. Registro por perna e por quadro aplicado no lote 4, nos dois personagens e laterais, preservando cintura, painéis independentes e as identidades dos ajustes. |

A calça 133 é curta e dobrada. A parte de canela entre sua barra e a bota 134
é intencional; o problema confirmado é o desencontro do tecido com a perna.
Trocar FPS ou deslocar o ciclo inteiro não resolve a diferença de amplitude.

### Botas

| Item | Resultado e pendência |
| --- | --- |
| 8 | Caminhada EAST/WEST corrigida no lote 4, por pé e quadro. |
| 9 | Caminhada EAST/WEST corrigida no lote 4; neutralizar os ajustes antigos piorava o encaixe. |
| 134 | Registro EAST/WEST aplicado no lote 5; WEST F11 concluído no lote 7. Canela da calça curta e boca oval SOUTH preservadas. |
| 141 | Calçado aberto: não aplicar o critério de cobertura de uma bota fechada. |
| 148 | Registro EAST/WEST aplicado no lote 5, reduzindo calcanhar/ponta expostos. Na retomada, máscaras próprias corrigem NORTH em adagas, espada e foco; as duas calibrações antigas das adagas foram normalizadas. SOUTH conserva o lote 1. |
| 155 | Nenhuma nova falha de bota suficientemente isolada nesta amostra. |
| 162 | Registro EAST/WEST aplicado no lote 5; WEST F11 concluído no lote 7, preservando a boca da bota. |
| 169 | Sandália: aberturas e aro pertencem ao desenho. |
| 176 | Registro EAST/WEST aplicado no lote 5; WEST F2/F11/F13 concluídos no lote 7. NORTH/SOUTH conservam o lote 1. Excesso externo do preenchimento da sola corrigido no lote 6, preservando a calibração anterior. |
| 183 | Registro EAST/WEST aplicado no lote 5; WEST F11/F13 concluídos no lote 7. NORTH/SOUTH conservam o lote 1. Excesso externo do preenchimento da sola corrigido no lote 6, preservando a calibração anterior. |

As juntas laterais de joelho/tornozelo ficam constantes nos 16 quadros, embora
o raster anatômico se mova. Igualdade de juntas e FPS, portanto, não comprova
que a bota segue o pé desenhado. Os valores de 8/9 não devem ser copiados
numericamente para calçados de outra forma.

No lote 5, foram isolados fragmentos da camada `local-backing` que ficam fora
do contorno da bota, especialmente em 176/183 WEST F11/F13. Essa camada existe
em 8/9/134/148/162/176/183 e já recebe o grupo e a transformação do pé. O corte
simples pelo contorno frontal expõe o tornozelo que o preenchimento também
cobre; os protótipos foram descartados. No lote 6, o recorte passou a considerar
também a anatomia já composta, as duas faces autorais, seus vazios internos
e uma borda de um pixel. O preenchimento útil e os pivôs foram preservados.

O caminho compartilhado cobre as sete botas na caminhada EAST/WEST, com e
sem arma. Nos checkpoints examinados, 9/148 ficaram idênticos e a limpeza de
8 foi de apenas 2/3 pixels; 134/162/176/183 tinham resíduos mais visíveis.
Os 132 quadros por estado não apresentam nova pele exposta, pixels opacos novos,
alteração superior ou divergência de alvos/relógios; os 60 pares inferiores
masculino/feminino coincidem. Controles 141/155/169 e ocultação de slots ficam
idênticos. Os ciclos WEST completos de 176/183 foram revistos visualmente.
No lote 7, as sete fases conservadas de 134/162/176/183 receberam novo
encaixe por pé, junto das calças já registradas. 128 quadros por estado,
64 pares dos corpos iguais, 114 imagens fora das fases idênticas e nenhuma
pele nova. Canela e boca intencionais preservadas; um pixel opaco de contorno
externo da 162 F11 permanece explicitamente documentado. Revisão 30894,
sete registros alterados, 1.409 preservados. Regressão focada passou.

### Peitorais e mangas

| Itens | Resultado e pendência |
| --- | --- |
| 6, 7 | Soco lateral concluído no lote 7: manga acompanha o ombro e o antebraço real cruza à frente da camisa. Sem arma/arma 2, E/W e M/F. |
| 130, 137, 144, 165, 179 | Ordem da manga WEST idle/walk corrigida no lote 2; soco lateral concluído no lote 7 com trajetória medida, forro próprio e faixa da capa144 fixa. A retomada também corrigiu as juntas e os recortes dos receptores cardinais assinados, conforme o escopo abaixo. |
| 151 | Revisado; o protótipo genérico de soco eliminava tecido legítimo e foi descartado. |
| 158 | Ordem da manga corrigida no lote 2. No lote 5, a manga WEST da caminhada sem arma foi registrada sobre o braço nos 16 quadros; o tecido original do tronco/cinto foi preservado para não abrir o recorte que existia na fonte. Resultado compartilhado nos dois personagens e controles fora do escopo idênticos. Soco lateral registrado no lote 7; a manga estreita acompanha a extensão. |
| 172 | Soco lateral perdia o núcleo do casaco e painéis com identificador próprio; a reflexão de manga era perdida ao montar o corpo WEST. Restauração EAST/WEST aplicada no lote 4. No lote 6, NORTH recupera os painéis próprios e o comprimento das mangas acompanha a trilha medida do braço. A fresta lateral F2 foi fechada no lote 7 com tecido da própria manga. A montagem com118 foi recuperada E/W/N; o cotovelo no foco NORTH também foi corrigido, assim como130/137. |

Na retomada, o soco NORTH também foi corrigido nas mangas 6/7/130/137/158/165.
As juntas seguem o braço desenhado; o tecido do próprio item cobre a união
do cotovelo em 130/158/165. Fragmentos de barra permanecem no casaco fixo,
e os retornos antigos de 158/165 não acompanham mais a manga articulada.
A aplicação exige os rasters e painéis assinados; fontes diferentes não
recebem o ajuste. Dois testes diretos, incluindo preservação da mão,
passaram na integração.

No soco SOUTH, as mangas longas 130/137/144/158/165/172/179 acompanham o
encurtamento projetado do braço, fecham as duas junções dos cotovelos e
respeitam a silhueta real do punho em F3–5. O filete fixo da130 fica no
casaco. As peças6/151 permanecem idênticas nos controles; a identidade
feminina e os saves são preservados. O teste direto do conjunto passou
com a configuração de posições aprovada, sem novos ajustes JSON.

### Luvas

Todos os dez itens — 25, 26, 131, 138, 145, 152, 159, 166, 173 e 180 —
receberam no lote 2 a correção de sobreposição da mão nua no peitoral 137 NORTH.

No lote 7, foram concluídos os dois registros de mão da categoria. No foco
SOUTH, punho/palma/dedos recebem regiões próprias da luva original; a faixa
não atravessa mais a palma e o vazio da mão curvada não abre os dedos.
No soco NORTH, o material próprio volta aos quadros 2–6 da mão visível.
A inspeção anatômica corrigiu a interpretação anterior do quadro 1: o ponto
redondo exposto é o cotovelo e a mão fica oculta; esse quadro foi preservado.
Os quadros 0/7 e a mão oposta também permanecem iguais.

A conferência usa 40 contextos, 320 quadros por estado, dois corpos e todos
os dez itens. Área de alteração igual, silhuetas preservadas, material opaco
idêntico. Há 18 pixels translúcidos de contorno no foco F4 que se misturam
com os rostos diferentes. Mais 16 contextos/68 quadros por estado cobrem
empunhaduras de foco 16/17/121 e controles de outros gestos/direções.
Regressão específica reproduziu a falha de cobertura e passou na correção.

As dez luvas também receberam no lote 7 material da mão lateral próxima em
F0/1/2/6/7. O registro preserva o próprio item, a silhueta, a outra mão e
F3/4/5.320 quadros por estado, 40 contextos; material opaco igual em M/F,
com mistura de pele somente nas bordas translúcidas.

A retomada isolou outra causa no soco SOUTH F3–5: a luva conservava a
mão aberta estreita sobre o punho frontal ampliado. Os dez modelos
compartilham a causa e foram corrigidos com a projeção própria de punho
do atlas existente. O vão da pose aberta é preenchido somente dentro da
silhueta da mão fechada; suas linhas modulam a luminosidade do material.
A mão em guarda e as demais partes ficam iguais. A regressão passou no
runtime com as mangas integradas: vinte quadros equipados, dez modelos
no impacto e dois modelos representativos nos corpos M/F. Nenhum arquivo
de arte ou registro de posição foi alterado por esse sublote.

### Cabeças

| Itens | Resultado e pendência |
| --- | --- |
| 129, 136, 164, 171, 178 | Sem a causa de cabelo duplicado do 157; políticas de cabelo preservadas. |
| 143, 150 | Copa corrigida no lote 7, com franja, nuca, rosto e cor próprios preservados. Quatro direções, M/F e receptores de ataque conferidos; nenhuma ampliação do chapéu. A identidade feminina do foco lateral17 e a sobreposição do chapéu nas adagas SOUTH também foram corrigidas. |
| 157 | Cabelo base ocultado sob o penteado incorporado no lote 3. No lote 6, continuidade idle/walk e contorno feminino NORTH corrigidos com 12 registros próprios dos planos 512/768, usando a geometria já aprovada. A margem de composição da espada 0 alterava a assinatura e fazia o tamanho perder o ajuste. Na continuação, cinco registros próprios restauram NORTH nos ataques sem arma, foco31, espada0, adagas12 e disparo4; a camada do equipamento coincide com a geometria já aprovada. |
| 18, 19 | Excluídos por instrução do proprietário; não reativados nem alterados. |

## Estado após as entregas desta rodada

1. Botas: as sete fases conservadas de 134/162/176/183 foram concluídas no
   lote 7, preservando o registro das calças e as aberturas intencionais.
2. Oito mangas laterais concluídas sem arma/arma2. A extensão118 está
   concluída nas cinco peças que usam a mesma família;158/165/179 preservam
   seus receptores próprios. A montagem172/118 está concluída. A revisão
   NORTH foi concluída nas seis peças com os painéis assinados. SOUTH
   foi concluída nas sete mangas longas com a mesma causa.
3. Luvas: as pendências do lote7 foram concluídas nos dois corpos e nos
   dez modelos. O punho frontal do soco SOUTH, isolado na retomada,
   também foi concluído nos dez modelos com material próprio.
4. Chapéus 143/150 concluídos no lote 7. A retomada concluiu as 320 máscaras
   laterais de pés em espada/adagas/disparo/foco, preservando os pixels e
   recortes das botas. A bota148 NORTH também foi concluída em adagas,
   espada e foco, com duas calibrações antigas normalizadas e máscaras
   próprias; os outros nove modelos foram preservados. Mangas NORTH/SOUTH concluídas;
   a montagem172/118 já foi recuperada. O diadema157 tem ainda
   os controles de foco lateral17, além de repouso/caminhada do lote6.
5. Focos17/122 femininos sem chapéu ou com chapéu oculto: passagem real de
   cabeça recuperada nas duas laterais;64 quadros aprovados na categoria.
   Chapéu143 visível, aparência salva, rosto/cabelo próprios e corpo
   compartilhado preservados.

Cada entrega deve mostrar o antes/depois real, salvar a alteração e distinguir
correção aplicada, defeito confirmado pendente e suspeita ainda não isolada.

## Continuação sem repetir os lotes concluídos

- Cobertura anterior recuperada: disparo4 já teve 40 configurações e270 poses
  únicas de mangas, luvas e calças inspecionadas. A revisão havia encontrado
  somente as máscaras de botas já corrigidas. Os27 pares corporais M/F
  daquela revisão coincidem; essa matriz não foi recapturada.
- Diadema157 NORTH nos ataques: a fonte do equipamento e seu encaixe físico
  são os mesmos da referência aprovada, com64 pixels de margem. Os ataques
  perdiam tamanho/deslocamento e deixavam pele no topo feminino. Cinco
  registros assinados recuperam120% e[-5,-8], sem alterar as calibrações
  existentes.30 quadros por estado: arte isolada idêntica à referência,
  zero mudanças abaixo da cabeça e contorno superior feminino26/14→0.
- A revisão de mangas de espada/adagas, pistola114, luvas de foco e
  chapéus129/171 foi concluída nos lotes de recuperação abaixo, junto com
  mangas de staffs NORTH e tecnologias119/120. Os lotes anteriores não
  foram reabertos.

## Estado após a recuperação — 30/11/2026

Concluída a reconstrução das correções dos treze lotes que não tinham sido
publicados. O mapa de escopo e a explicação da recuperação estão em
[EQUIPMENT-FIT-BATCHES.md](EQUIPMENT-FIT-BATCHES.md#fechamento-da-recuperação--30112026).

| Família | Resultado desta continuação |
| --- | --- |
| Chapéus129/171 e identidade feminina dos staffs | Cabelo contido na copa; passagem de cabeça e contexto corporal recompostos em EAST/WEST. Cabeças18/19 excluídas. |
| Dez luvas de foco e staffs NORTH | Vazios dentro da mão preenchidos com material da própria luva, preservando RGBA existente e região externa. |
| Mangas de lâminas NORTH | Punhos inscritos pelos tecidos originais, preservando o contorno inclusivo dos dedos na recuperação das adagas. |
| Mangas de staffs123–128 NORTH | Casacos130/137/172 acompanham a mão nativa; sobreposição de tecido limitada ao braço. |
| Pistola114 | Mangas/punhos NORTH/EAST/WEST, braço interno SOUTH F1–4 e núcleo SOUTH F5–7 corrigidos. |
| Tecnologias119/120 | Alias explícito, mangas laterais, sete casacos e dez luvas SOUTH nas doze poses verificados. |

Registros detalhados e imagens: [pistola114](audits/recovered-pistol114.md),
[luvas/cabeças](audits/recovered-focus-gloves-heads.md),
[mangas NORTH](audits/recovered-north-sleeves.md),
[tecnologias SOUTH](audits/recovered-technology-south-coats.md) e
[luvas SOUTH](audits/recovered-technology-south-gloves.md).

O envio foi autorizado para a mesma branch e PR #407, sem merge. Permanecem
intactos os arquivos de arte originais e os 1.440 registros anteriores de
posição; somente a pose neutra específica158/120/EAST foi acrescentada.
