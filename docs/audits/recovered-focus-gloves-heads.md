# Recuperação — luvas de foco e cabeças

Base de reconstrução: `51b91a4995d3bb1f70dd2181a341cc43eb554489`.

Este registro documenta as correções reconstruídas dos lotes anteriormente descritos como `c57451d8`, `fafc5839` e a parte de cabeças de `5bea032f`. Os objetos Git desses commits não estavam disponíveis; os ajustes abaixo foram reproduzidos contra a base publicada. Não são apresentados como cópias exatas dos commits perdidos.

## Correções

- Luvas 25/26/131/138/145/152/159/166/173/180: fechamento de lacunas com alpha 0 dentro da mão nativa dos focos laterais, focos NORTH 16/17/31/32/121/122 e staffs NORTH 123–128. As variantes normal, palma aberta, dedos atrás do braço e grip independente usam os recortes próprios da fonte.
- O preenchimento usa somente material da própria luva. Os pixels existentes, inclusive contornos semitransparentes, ficam intactos; nenhum pixel fora da propriedade nativa da mão é acrescentado. Canvas e crop mantêm suas dimensões. `registerMaterialImage` preserva a geometria usada pelas posições aprovadas.
- As 132 entradas de mão correspondem a 105 máscaras distintas, incluindo 54 receptores NORTH staff. O gerador verifica os SHA256 dos PNGs nativos e reproduz as equações dos registradores existentes; não estima novos desenhos de mãos. `northStaffHandMask(poseSha)` disponibiliza a mesma propriedade para proteger os dedos durante a composição das mangas.
- Tricorne 129/171: a região superior do cabelo original é contida na copa, usando a anatomia do crânio para preservar franja, rosto e cabelo abaixo da aba. As medidas da aba são relativas ao pescoço nativo. Cabeças 18/19 não foram alteradas.
- Cabeças femininas compartilhadas dos staffs 121/123–128, EAST/WEST: os caminhos ordenados e fundidos expõem ao compositor a passagem real de cabeça, com as âncoras NECK/NOSE existentes. O contexto do torso permite a roupa-base feminina já registrada sem repintar o corpo nativo sobre braços ou arma.

## Reprodução e verificação

Antes da correção, a troca de pele light/ebony alterava o dedo visível mesmo com luva 145:

| Receptor / F4 | Pixel | Light antes | Ebony antes |
| --- | --- | --- | --- |
| Foco 16 EAST |438,253|230,138,86,255|65,49,46,255|
| Foco 16 NORTH |259,338|237,177,125,255|93,70,59,255|
| Staff 124 NORTH |428,223|135,90,64,255|37,32,34,255|

Os três testes falharam antes e passaram após a correção. O teste de preservação conferiu 190 amostras, distribuídas entre os dez materiais, tipos de mão e seis staffs: dimensões, pixels existentes e região externa à mão permaneceram iguais. Os pixels opacos acrescentados pertencem à paleta original da própria luva.

As sete famílias femininas falhavam antes com `Female shared rig has no verified head render pass`. A correção também resolveu a ausência de contexto para a roupa-base. Os testes passaram em EAST/WEST nas fases 0/4/7. O controle com casaco 130, luva 145 e tricorne 129 nos staffs 121/124/128 conferiu que M/F mantém corpo, roupa, mãos e arma pixel a pixel iguais fora da região da cabeça.

Os dois testes dos tricorne falharam antes por cabelo saliente e passaram nos quatro sentidos. A inspeção visual confirmou a preservação da franja e do cabelo inferior.

Comandos de verificação usados, com `HD_ASSET_ROOT` apontando para a base materializada:

```sh
node --test tests/rework-focus-glove-coverage.test.cjs
node --test tests/rework-female-staff-head.test.cjs
node --test tests/rework-tricorne-crown.test.cjs
python tools/register_focus_hand_coverage.py --check
```

Resultados: **4/4**, **8/8** e **2/2** testes; reconstrução das máscaras igual aos dados incorporados. Os quatro arquivos JavaScript alterados passaram em `node --check`; `git diff --check` sem erros. Não houve nova auditoria global, alteração de PNG/ZIP de origem, JSON de posição, relógios ou pivôs.

## Evidências

![Antes e depois dos tricorne e luvas](evidence/recovered-focus-gloves-heads.png)

![Staffs femininos após corrigir a passagem de cabeça](evidence/recovered-female-staff-heads.png)
