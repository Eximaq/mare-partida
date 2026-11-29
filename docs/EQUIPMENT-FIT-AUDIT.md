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
| 134 | Registro EAST/WEST aplicado no lote 5; WEST F11 conserva o encaixe anterior. Canela da calça curta e boca oval SOUTH preservadas. |
| 141 | Calçado aberto: não aplicar o critério de cobertura de uma bota fechada. |
| 148 | Registro EAST/WEST aplicado no lote 5, reduzindo calcanhar/ponta expostos. NORTH/SOUTH conservam o lote 1. |
| 155 | Nenhuma nova falha de bota suficientemente isolada nesta amostra. |
| 162 | Registro EAST/WEST aplicado no lote 5; WEST F11 conserva o encaixe anterior para não abrir outra fresta na boca da bota. |
| 169 | Sandália: aberturas e aro pertencem ao desenho. |
| 176 | Registro EAST/WEST aplicado no lote 5; WEST F2/F11/F13 conservados. NORTH/SOUTH conservam o lote 1. Excesso externo do preenchimento da sola corrigido no lote 6, preservando a calibração anterior. |
| 183 | Registro EAST/WEST aplicado no lote 5; WEST F11/F13 conservados. NORTH/SOUTH conservam o lote 1. Excesso externo do preenchimento da sola corrigido no lote 6, preservando a calibração anterior. |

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
As fases de calibração conservadas no lote 5 continuam conservadas: limpar
o preenchimento não significa que essas posições receberam novo encaixe.

### Peitorais e mangas

| Itens | Resultado e pendência |
| --- | --- |
| 6, 7 | Revisados; soco lateral ainda exige tratar o percurso da manga em relação ao braço. |
| 130, 137, 144, 165, 179 | Ordem da manga WEST idle/walk corrigida no lote 2; os protótipos de vínculo genérico no soco abriram recortes do tronco e não foram integrados. |
| 151 | Revisado; o protótipo genérico de soco eliminava tecido legítimo e foi descartado. |
| 158 | Ordem da manga corrigida no lote 2. No lote 5, a manga WEST da caminhada sem arma foi registrada sobre o braço nos 16 quadros; o tecido original do tronco/cinto foi preservado para não abrir o recorte que existia na fonte. Resultado compartilhado nos dois personagens e controles fora do escopo idênticos. |
| 172 | Soco lateral perdia o núcleo do casaco e painéis com identificador próprio; a reflexão de manga era perdida ao montar o corpo WEST. Restauração EAST/WEST aplicada no lote 4. No lote 6, NORTH recupera os painéis próprios e o comprimento das mangas acompanha a trilha medida do braço. A pequena fresta lateral F2 permanece separada. |

### Luvas

Todos os dez itens — 25, 26, 131, 138, 145, 152, 159, 166, 173 e 180 —
receberam no lote 2 a correção de sobreposição da mão nua no peitoral 137 NORTH.

Na rodada atual, os dez também apresentam deformação do material no ataque de
foco SOUTH: faixas do punho são esticadas pela palma e os vazios entre dedos
caem em posições inadequadas. A causa está no remapeamento do material entre
silhuetas de mão. Deslocar ou reduzir a luva inteira não corrige isso. Requer
registro próprio de punho, palma e dedos; nenhuma cobertura genérica de pele
foi aplicada para esconder o defeito.

Na continuação do lote 5, foi conferida também a fonte histórica de foco do
item 26 SOUTH, quadro 4, no arquivo editável assinado de 18/11/2026. Essa arte
usa dedos curvados em outra pose, diferente da palma aberta atual. Trocar
diretamente pelo raster histórico também exigiria novo registro anatômico;
não é uma correção pronta que estava apenas fora do caminho de composição.

No soco NORTH, foi confirmada outra falha na categoria inteira: a metade
direita das dez fontes de luva não contém nenhum pixel nos quadros 1–6.
Os quadros 0/7 contêm o material, e a mão anatômica permanece visível durante
o golpe. Foram examinados os 80 PNGs de fonte e comparados os itens 173/25
com o controle sem luva. A correção exige registrar a luva sobre o punho
animado; mudar apenas a ordem de desenho não resolve a ausência do material.

### Cabeças

| Itens | Resultado e pendência |
| --- | --- |
| 129, 136, 164, 171, 178 | Sem a causa de cabelo duplicado do 157; políticas de cabelo preservadas. |
| 143, 150 | Confirmadas pontas do cabelo original atravessando a copa. A rota parcial depende do alpha do chapéu, enquanto penteados nomeados têm máscara de copa. Corrigir essa máscara preservando franja, nuca e rosto; nenhuma ampliação genérica foi aplicada. |
| 157 | Cabelo base ocultado sob o penteado incorporado no lote 3. No lote 6, continuidade idle/walk e contorno feminino NORTH corrigidos com 12 registros próprios dos planos 512/768, usando a geometria já aprovada. A margem de composição da espada 0 alterava a assinatura e fazia o tamanho perder o ajuste. |
| 18, 19 | Excluídos por instrução do proprietário; não reativados nem alterados. |

## Próximas prioridades após as entregas desta rodada

1. Revisar as fases conservadas de 134/162/176/183. A limpeza do preenchimento
   externo das sete botas foi concluída no lote 6; a calibração das fases
   conservadas permanece anterior, junto das calças registradas no lote 4.
2. Registrar os percursos restantes das mangas do soco, incluindo 6/7 e a
   pequena fresta lateral F2 do 172. NORTH do 172 foi concluído no lote 6;
   a manga 158 WEST da caminhada sem arma foi concluída no lote 5.
3. Corrigir o remapeamento das dez luvas no foco SOUTH e restaurar o material
   direito ausente no soco NORTH, preservando a anatomia de cada gesto.
4. Corrigir a máscara de cabelo sob a copa dos chapéus 143/150 e revisar as
   demais famílias de ataque em imagem. O diadema 157 está concluído para
   repouso/caminhada nas duas famílias verificadas; ataques não foram incluídos.

Cada entrega deve mostrar o antes/depois real, salvar a alteração e distinguir
correção aplicada, defeito confirmado pendente e suspeita ainda não isolada.
