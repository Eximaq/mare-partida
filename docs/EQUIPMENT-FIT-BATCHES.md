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

## Próximo lote já autorizado

Proposta 05: remover o cabelo base duplicado sob o diadema 157 e verificar
a mesma causa nos demais itens de cabeça. Itens 18/19 continuam excluídos.

Não solicitar nova aprovação para essas cinco propostas ou sua extensão aos
itens com a mesma causa. A aprovação não justifica aplicar uma transformação
que piorou uma peça de outra direção.

## Pendências distintas preservadas

- Bota 9 EAST: o pé ainda pode escapar. Neutralizar os ajustes dessa direção
  piora o encaixe; seus valores foram mantidos. Requer outra correção de vínculo.
- Casaco 158 WEST, quadros 0/15: pele residual após corrigir a ordem da manga;
  exige tratar sua causa própria, sem considerar o encaixe totalmente resolvido.
- Casaco 172 no soco: experimento de recuperação das camadas foi rejeitado
  internamente por desencaixar mangas. Não integrar aquele protótipo.
- Luvas 26/25/145 no ataque de foco: deformação interna de punho/palma/dedos.
- Diadema 157: continuidade de escala entre repouso e caminhada, distinta
  da duplicação de cabelo aprovada.
- Chapéus 143/150 e cobertura lateral calça133/bota134: suspeitas documentadas,
  sem transformar automaticamente abertura intencional em defeito.

Este registro descreve o lote aplicado e o trabalho restante; não declara
todos os equipamentos perfeitos em todas as combinações de animação.
