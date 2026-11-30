# Recuperação — pistola 114

A reconstrução cobre os lotes descritos como `9776c1cc`, `ebfa9ebc`,
`f6ee611a`, `2fd930e0` e `1eb547cc`. Os objetos originais não foram
recuperados; os defeitos foram reproduzidos na base publicada e corrigidos
com os materiais originais da própria peça.

## Alterações

- NORTH: os punhos alcançam a mão nativa. A continuidade da manga considera
  a transformação aprovada, inclusive o tamanho 110% do casaco 130.
- EAST/WEST: os punhos das peças afetadas acompanham o recuo e o retorno.
- SOUTH F5–7: os núcleos dos dez casacos voltam à cintura original.
- SOUTH F1–4: o braço interno recebe o tecido próprio que faltava; o forro
  do casaco 137 continua escuro.

A pintura adicional fica sob a arte original e acompanha a mesma matriz.
As mãos, arma, relógios, pivôs, identificações e posições salvas permanecem
no contrato anterior.

## Verificação

- 78 casos de mangas/punhos; 3.353 testemunhas opacas sem pele exposta.
- 30 casos de núcleo: dez casacos × F5/F6/F7.
- 47 quadros comparados: metadados iguais; 27.927 pixels de mãos e
  123.764 pixels nativos não pele preservados.
- Quatro controles femininos recebem os mesmos pixels novos de tecido.
- Cinco controles fora do reparo permanecem integralmente idênticos.

```sh
node --expose-gc --test tests/rework-pistol114-sleeve-fit.test.cjs tests/rework-pistol114-south-core.test.cjs
```

Provas completas: [mangas/punhos](evidence/recovered-pistol-fit-proof.json)
e [núcleos](evidence/recovered-pistol-core-proof.json).

![Mangas e punhos: antes e depois](evidence/recovered-pistol-fits.png)

![Núcleo do casaco: antes e depois](evidence/recovered-pistol-cores.png)
