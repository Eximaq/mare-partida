# Feminino com a geometria dos equipamentos masculinos

O pedido aprovado mantém rosto, olhos e cabelos femininos sobre a geometria do
corpo que já recebe os equipamentos masculinos. O corpo, o pivô, a escala física,
os quadros e o instante de contato pertencem ao registro masculino selecionado.
A aparência salva e os objetos equipados nunca são modificados pelo renderizador.

A seleção monta primeiro o plano completo de peças masculinas, incluindo os
passes independentes de roupa e arma; só então aplica a identidade feminina.
Mundo, retrato, inventário e preparação de família usam essa mesma montagem.

Os encaixes de equipamento usam `hd-position-approved.json` do receptor
masculino. Na montagem compartilhada, um ajuste masculino compatível tem
prioridade; ajustes femininos só completam peças sem equivalente compatível.
Fonte, receptor, direção, fases e limites de recorte continuam sendo validados.
Os alvos de edição conservam a identidade feminina, sem duplicar os registros
do JSON e sem aplicar offsets de roupa ao rosto ou ao cabelo.

Nas montagens com arma em repouso ou caminhada, o espelho final pode pertencer
ao corpo dentro do receptor `carry`/`outfit-carry`. A substituição da cabeça
considera esse espelho antes de posicionar rosto e partes do cabelo.

O capacete permanece como peça do receptor masculino, com sua assinatura e
ajuste no canvas final. A receita feminina mantém a política do cabelo, sem
desenhar outro capacete no recorte da cabeça. Quando há cabelo frontal visível,
a silhueta do capacete já ajustado é preservada durante a composição desse
cabelo. A preferência de ocultar capacete continua pertencendo ao personagem.
Registros históricos de capacete que já embutiam a margem do receptor são
convertidos para a origem atual por identidade exata durante a herança. Essa
compatibilidade não modifica o JSON aprovado nem os ajustes novos.

## Composição

- `player-rework-female-shared-base-hd.js` coordena o receptor equipado e a
  substituição da cabeça, depois das validações de fonte e materiais existentes.
- `player-rework-female-shared-appearance-hd.js` usa os registros femininos
  originais de rosto/cabelo e a política registrada dos capacetes. Uma escolha
  de cabelo continua salva mesmo quando um capacete a oculta.
- `player-rework-female-head-materials.js` e seus dados separam pele, franja e
  íris por propriedade de fonte. A junção inferior do pescoço usa os pixels
  registrados do corpo receptor, sem alargar o rosto nem redimensionar a cabeça.
- `player-rework-female-hair-parts-hd.js` recupera as partes posteriores dos
  cabelos do próprio catálogo, incluindo as pontas laterais. As partes de trás
  mantêm sua ordem atrás do corpo/braços; as partes da frente preservam a
  ordem autoral sobre a roupa. Com acessórios, todas as partes recebem o ajuste
  específico aprovado do capacete e a política original de ocultação. O capacete
  é composto depois da correção da pele/pescoço, sem recolorir seus pixels.
- `player-rework-female-base-garment-hd.js` mantém a regata da base aprovada.
  A roupa base não pode desaparecer durante carregamento, recuo ou ataque.
  A cobertura é medida no pack completo do corpo mesmo quando o compositor
  desenha uma camada por chamada; uma regata transparente interrompe a preparação.
- `player-rework-female-body-skin-hd.js` só recolore fontes anatômicas
  registradas ou pixels com máscara explícita de pele. Nomes de camadas, por si
  só, não autorizam a recoloração de uma nova roupa.
- `player-rework-female-atomic-north-hd.js` substitui a cabeça nas fontes de
  ataque de costas que já trazem corpo, cabeça e arma fundidos. A recuperação
  identifica a fonte, o pivô e cada estado antes de aplicar o resultado; a arma
  e os pixels fora da cabeça/regata continuam pertencendo à fonte nativa.
- `player-rework-female-atomic-weapon-hd.js` aplica o mesmo contrato às fontes
  fundidas de frente e de perfil, com máscaras explícitas para conservar mãos,
  luvas e armas na frente da cabeça/roupa em cada estado do ataque.
- `player-rework-female-signed-garment-hd.js` veste os receptores cujo pack
  separado contém somente a cabeça. A roupa usa o estado real do corpo fundido,
  com sua assinatura completa, preservando o alpha e o equipamento na frente.

Nos ataques de costas, `BODY NECK` registra o movimento do corpo segmentado.
Somente sua diferença em relação ao repouso é aplicada à âncora canônica da
cabeça. Sua coordenada absoluta pertence a outro registro de segmentação e não
pode substituir a posição da cabeça. Tecnologia e disparo compartilham a
animação de origem; a correção deve valer para ambos.

## Fontes e formato dos dados

`index.json` registra os vínculos por SHA256. `hair-parts-index.json` conserva os
ajustes de cabelo aprovados e os identificadores de todas as partes do catálogo.
Cada PNG tem o SHA256 dos próprios bytes como nome. Os arquivos são distribuídos
em pacotes ZIP sem compressão em `archives/`, descritos pelo índice padrão
`archives/archive-index.json`. O carregador `MareReworkHDAssets` existente
confere o SHA256 do pacote, o CRC e o SHA256 de cada PNG antes da decodificação.
O empacotamento não altera os pixels nem os caminhos lógicos `assets/<sha>.png`.

As fontes preexistentes vêm de `rework-base-hd`, `rework-modular-outfits-hd` e
`rework-accessories`. Os fundos recuperados usam a decomposição do PNG original
com a cabeça e o corpo doadores registrados; os equipamentos e as camadas de
luvas permanecem independentes. Não são novas pinturas de roupa ou anatomia.

Cada `recoveredLayers` relaciona a fonte fundida ao fundo sem a cabeça masculina.
`skinMask` contém ranks de pele, quando há uma máscara anatômica explícita.
`skinPatches` contém deltas RGBA exatos por paleta: onde o alpha do patch é maior
que zero, **sobrescrever os quatro canais**, sem composição `source-over`.
Essa diferença preserva as bordas com alpha parcial. `bodyMaterialMasks` aponta
as máscaras registradas das outras camadas, inclusive braços e mãos.

Os módulos precisam ser carregados nos três consumidores publicados
(`index.html`, `ui-preview.html` e `bancada-hd.html`). O build copia os índices e
pacotes deste diretório, sem duplicar PNGs avulsos. O catálogo de instalação
inclui seus JSONs e ZIPs, permitindo que os mesmos bytes estejam disponíveis
após a instalação local do jogo.

O recorte compacto usado pelo mundo é medido depois da composição final dos
cabelos. Reaproveitar o retângulo anterior do corpo cortaria as caudas e pontas.
As partes da frente do cabelo conservam a contribuição das mãos e armas que a
fonte registra à frente da cabeça, incluindo bordas com alpha parcial. Essa
proteção segue as camadas e máscaras autorais; não promove toda arma para a
frente do rosto.

## Verificação

Os testes em `tests/female-shared-appearance.test.cjs` verificam carregamento
tardio, capacetes, partes laterais do cabelo, todas as paletas de pele e a
exclusividade da íris, além da conservação dos pixels dos capacetes após o
reparo do pescoço. `tests/female-shared-base.test.cjs` exercita o seletor e a
composição nativa real. `tests/female-default-shared.test.cjs` cobre o consumidor
normal e a preservação da identidade/equipamentos. A criação e a edição de
personagens são cobertas por `character-appearance` e pelo teste de perfil do
servidor. `tests/loading_catalog_test.py` verifica o transporte dos novos assets.

Os testes que exercitam as roupas geradas durante a publicação precisam da
distribuição completa. Execute a montagem e a suíte de integração com:

```sh
python tools/build_pages.py
HD_PUBLISHED_ROOT="$PWD/dist" node --test tests/female-shared-base.test.cjs
node --test tests/female-shared-appearance.test.cjs tests/female-default-shared.test.cjs tests/character-appearance.test.cjs
```
