# Recuperação — mangas NORTH

Reconstrução dos lotes descritos como `9459b666` e `d348fd08`, sobre a base
publicada `51b91a4995d3bb1f70dd2181a341cc43eb554489`. Os objetos perdidos
não foram recuperados integralmente; os defeitos foram reproduzidos e
corrigidos com os painéis originais. A integração inclui o refinamento final
do cotovelo do staff.

## Causa e correção

O registro antigo usava o punho do manequim abaixo do término pintado das mangas. Os casacos longos agora usam os centros reais das aberturas dos punhos no tecido original 512×512, com a mesma margem de 64 px do canvas 640×640. A deformação segue o eixo têxtil, ombro e cotovelo do receptor nativo.

Nas espadas/adagas, o alcance são os três rigs NORTH assinados (`sword`, `restored`, `daggers`), com os casacos 130/137/151/158/165/172. O espelhamento nativo das espadas restauradas continua explícito. As oclusões das adagas e a reserva original das mãos são preservadas. A borda inclusiva dos dedos no retorno F6 é rasterizada pelos mesmos intervalos por linha do polígono original, evitando cobrir 20 pixels dos dedos.

Nos staffs 123–128, os casacos 130/137/172 usam as nove poses reais. As mangas não reaproveitam a manga já cortada do doador de oito poses. As mãos vêm de `northStaffHandMask(poseSha)` do registro de luvas integrado. Tronco, gola, materiais fixos e os overlays originais sobre mãos e hardware continuam preservados. A reserva adicional do antebraço no canal B não é tratada como hardware. O suporte dos cotovelos usa apenas material próximo do próprio casaco, dentro de pele nativa e da área que já pertencia à roupa; não recoloca a antiga bainha no meio do braço.

Nenhum PNG, ZIP, índice de assets, JSON aprovado de posição, pivot, clock, ID ou ordem de render foi alterado. Cabeças 18/19 não fazem parte do lote.

## Verificação

- Baseline executável vermelho: a captura anterior registrada nas métricas, com testemunhas de punho independentes do código da correção. Os pixels distais dos dedos são excluídos explicitamente da área de manga.
- Lâminas: 9 amostras M/F; zero pixels expostos nas regiões de punho medidas. A preservação das mãos foi conferida também nos 16 frames completos de espada/adagas; nenhum pixel opaco de mão mudou. O retorno F6 preserva exatamente os 378 pixels da mão original.
- Staff: 7 amostras M/F; RGBA original de 1.267–1.464 pixels de mão preservado por amostra. A regressão passa com o accessor de produção, e o teste específico do resíduo de fur passa de 88 para zero.
- Contratos: JSON completo de 109 entradas de alvo em 24 configurações comparado antes/depois, incluindo limites de todas as fases e clock. Igualdade exata. Os 11 controles de roupa fora do escopo têm renders RGBA idênticos. Os controles são mangas curtas 6/7 e capas 144/179 em lâminas, além de 6/7/144/151/158/165/179 nos staffs.
- Todas as seis geometrias de staff têm suas nove poses preparadas pelo teste de contratos. Não foi rodada a suíte geral, bancada ou build.
- `node --check` nos dois módulos e `git diff --check` passaram.


## Registros publicados

- [Métricas completas de antes/depois](evidence/recovered-north-sleeve-proof.json).
- [Rechecagem NORTH após o último refinamento: 2/2 testes](evidence/recovered-north-recheck.txt).
- Regressões em `tests/rework-north-original-sleeves.test.cjs`,
  `tests/rework-north-staff-original-sleeves.test.cjs` e
  `tests/rework-north-sleeve-contracts.test.cjs`.

![Antes e depois final das mangas NORTH](evidence/recovered-north-sleeves.png)
