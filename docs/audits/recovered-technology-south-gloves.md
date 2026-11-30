# Recuperação — luvas tecnológicas SOUTH 119/120

O preenchimento das luvas passa a usar a mão do receptor tecnológico real de doze poses. As oito poses de soco e as quatro de recuperação permanecem no relógio nativo; o ajuste não muda fonte, posição, pivô ou tamanho dos painéis.

## Propriedade da mão

`weaponRegistry.technologySouthHandMasks(reg, frame, entry)` retorna duas máscaras alpha de 640×640, na ordem mão próxima / afastada. O contrato de `reg` contém `slot`, `skinFiles[12]` e `armSheets[12]`; as URLs são conferidas contra as assinaturas das fontes nativas.

As poses 1–6 conservam os limites de punho já registrados em `southPunchSleeveHands`. Repouso e recuperação usam os contornos existentes em `tools/register_south_punch_gloves.py`. Nas poses 7–10, a folha original é projetada pelo mesmo `projectSouthArms` sobre um canvas transparente. Isso recupera o alpha dos braços sem confundir o torso subjacente com a mão. O alpha nativo, inclusive 253, é preservado.

`weaponRegistry.technologySouthGloveTiles(reg, frame, entry, originals)` recebe os dois painéis originais 640×640 de cada luva e acrescenta somente pixels cujo alpha era 0 dentro dessas máscaras. As luvas 25/26/131/138/145/152/159/166/173/180 usam suas próprias texturas. O registro `registerMaterialImage` mantém a geometria original de calibração, mesmo quando uma ponta de dedo passa a ter cobertura.

## Reprodução e controles

O consumidor real anterior foi renderizado com luva 145, F4, armas 119/120, em light e ebony. No pixel 311,240, pertencente à mão e transparente na luva original, o resultado mudava de `[237,177,125,255]` para `[93,70,59,255]`: a pele continuava exposta. Havia 53 e 67 pixels com variação de pele dentro da máscara próxima, respectivamente.

O teste de material conferiu 240 amostras: dez luvas × doze poses × duas mãos. Foram mantidos todos os RGBA originais não transparentes, todos os pixels externos à mão e as dimensões dos painéis. Os pixels acrescentados usam o alpha nativo e a paleta própria da luva.

O teste de máscaras conferiu pontos nos dedos das 24 mãos e pontos independentes no torso. Em particular, `(299,301)` da F8 pertence ao torso ao lado do punho em recuperação e permanece fora da máscara. Esse controle impede transformar uma variação legítima de pele em falso defeito de cobertura da luva.

```sh
HD_ASSET_ROOT=/caminho/da/base/materializada node --test tests/rework-technology-south-gloves.test.cjs
```

Resultado: **2/2 testes**. A extração do preenchimento comum também foi verificada nas três regressões reais das luvas de foco anteriores: **3/3**. `node --check player-rework-weapon-native-hd.js` e `git diff --check` passaram. Nenhum asset de origem, JSON de posição ou compositor central é alterado por este lote; o chamador utiliza os painéis preenchidos sob a mesma operação de posição e a mesma ordem de metal.

## Evidência

A comparação abaixo isola o receptor nativo e o material da luva para tornar visíveis as lacunas que podem ser encobertas pelo metal da arma. Ambos os lados usam a mesma composição e a mesma pose.

![Receptor nativo e luvas, antes e depois](evidence/recovered-technology-south-gloves.png)
