# Recuperação — casacos e composição SOUTH 119/120

Este lote reconstrói a parte restante de `0e530470`, cujo objeto Git não foi
recuperado. Parte da base publicada e usa os painéis originais dos casacos,
sem gerar ou modificar PNG/ZIP de origem.

## Correção

- As tecnologias 119/120 recebem a inscrição correta das mangas nos sete
  casacos 130/137/144/158/165/172/179. As fases 1–6 usam as articulações
  medidas do próprio DRAWN8; as quatro poses intermediárias mantêm os
  respectivos guias nativos. Repouso e retorno final conservam as placas.
- O tecido inferior próprio fecha a sobreposição do cotovelo. A costura
  pendente do casaco 130 fica no núcleo fixo, em vez de acompanhar o punho.
- A máscara nativa das mãos protege dedos e palmas, inclusive alpha 253
  das poses intermediárias. A mesma propriedade permite preencher os
  vazios das dez luvas sem tomar pixels do torso.
- O posicionador continua recebendo a imagem, o recorte e a identificação
  originais; somente o callback de pintura recebe o material reconstruído.
  Relógios, pivôs e registros de posição não são modificados por este lote.

## Evidência e verificação

A regressão independente dos cotovelos usa pontos de pele light/ebony no
interior do braço nativo. As 84 amostras de sete casacos × doze poses têm
3.934 testemunhas: **424 pixels expostos antes, zero depois**.
Os hashes dos targets completos, os IDs e os relógios das sete montagens
coincidem com a captura anterior ao reparo.

A integração real das luvas foi reproduzida nas duas tecnologias: em F4,
o dedo em (311,240), com luva145, antes mudava de cor conforme a pele.
Após integrar o material próprio, o pixel fica idêntico nas duas paletas.
O teste anterior falhou e o novo passou.

A comparação adicional de 54 quadros confere fontes metálicas RGBA,
1.956 pixels efetivamente opacos dos componentes originais, clocks,
targets e saves M/F. Seis quadros de controle fora deste reparo permanecem
inteiramente idênticos. Os componentes metálicos têm predominantemente
alpha253: esses pixels continuam sendo compostos sobre o tecido, portanto
não são contados como pixels intrinsecamente opacos.

Os helpers de mãos/luvas têm ainda as 24 máscaras e 240 amostras de
preservação descritas em [recovered-technology-south-gloves.md](recovered-technology-south-gloves.md).

Uma revisão independente dos 21 quadros disponíveis confirmou que as
mudanças ficam nos braços e na costura tratada, sem alterar pernas ou
cauda inferior dos casacos. Não foi executada nova auditoria global.

```sh
node --expose-gc --test tests/rework-cyborg119120-south-coats.test.cjs
node --expose-gc --test tests/rework-cyborg119120-preservation.test.cjs
node --expose-gc --test tests/rework-technology-south-gloves.test.cjs
```

![Antes e depois real](evidence/recovered-technology-south-coats.png)
