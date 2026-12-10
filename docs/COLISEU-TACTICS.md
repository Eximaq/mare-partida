# Posicionamento da Liga do Coliseu

A Liga continua automática para os dois personagens, com o resultado e os
quadros calculados no servidor. O duelo por convite é uma atividade separada.

## Causa e alteração

Na revisão `fcb3973a`, a navegação considerava o terreno, mas não o corpo do
outro jogador. Dois Assassinos sem equipamentos chegaram a **22,760 px** de
distância entre os pés; os círculos de navegação somavam 28 px. A perseguição
até a posição do adversário também deixava os dois parados após o contato.

`coliseu-ai.cjs` acrescenta separação física de **36 px**, abaixo do menor
alcance básico atual (44 px). A correção é simétrica, respeita o terreno e
trata cruzamentos rápidos. A posição corrigida participa dos próximos passos
da simulação e é gravada no replay; não existe deslocamento visual fictício.

Um personagem enraizado ou congelado permanece ancorado: a correção de contato
desloca somente o adversário livre, desde que o terreno permita. Se uma habilidade
já colocou **ambos imobilizados** a menos de 36 px, suas posições autoritativas são
preservadas até um deles recuperar o movimento. Nesse intervalo, não se aplica a
separação mínima para evitar um empurrão artificial durante o controle.

O módulo adiciona movimentos curtos durante a recuperação de um ataque já
confirmado. A aproximação, o recuo normal, a seleção de habilidades e os
atributos continuam no motor compartilhado. Uma janela de manobra esgotada
devolve o controle ao posicionamento normal, sem impedir o recuo da classe.

| Classe | Comportamento adicional |
|---|---|
| Espadachim | Pequeno ajuste lateral para continuar próximo do adversário. |
| Lutador | Pressão direta e manutenção do contato corpo a corpo. |
| Assassino | Flanco mais frequente e amplo após acertar o golpe. |
| Ciborgue | Mantém a posição de combate, com pequenos ajustes laterais. |
| Atirador | Recuo curto ao ser pressionado e mudança lateral entre disparos. |
| Mago | Reposicionamento lateral maior e recuo curto sob pressão. |
| Curandeiro | Recuo defensivo, com até oito pixels adicionais abaixo de metade da vida. |

Os recuos adicionais têm orçamento de distância, janela de 650 ms e intervalo
próprio; não fazem o personagem fugir indefinidamente. Stun, congelamento,
raízes, ações de fruta e preparação de golpe continuam impedindo manobras.
Uma Zoan transformada usa aproximação corpo a corpo e conserva seus especiais.

## Escopo e compatibilidade

- O hook opcional de posicionamento só é fornecido por `coliseu-combat.cjs`.
  PvE, Guerra dos Reinos e God Valley mantêm seus caminhos existentes.
- A Liga também preserva `doruRootUntil`, `betaRootUntil` e `isRooted` entre os
  alvos temporários do motor e os personagens. Essas raízes reais antes se
  perdiam no passo seguinte. O acréscimo é optativo no adaptador compartilhado,
  termina no prazo da habilidade e permite atacar enquanto o personagem está
  enraizado. Horu2 limpa as mesmas três propriedades, sem restabelecer valores
  antigos no próximo passo; não muda os controles dos demais modos.
- Alcance, dano, escala PvP, recargas, habilidades, itens, elo e cota não mudam.
- Poções continuam desabilitadas; dados de entrada não são modificados.
- Replays já gravados continuam reproduzindo suas posições e resultados originais.
- O predecessor de runtime
  `018214cd6b065b8c5f1a03111b3ed7ee18821c441ea8a53e6734d7affc1795aa`
  é reconhecido sem reiniciar encontros, recursos, alvos ou recargas.
- O pacote Docker inclui `coliseu-ai.cjs`. É necessário atualizar o runtime do
  servidor para que partidas novas usem a alteração. Publicar só o cliente
  estático não altera a simulação.

## Verificação reproduzível

Os testes de sobreposição e de comportamento por classe falharam antes da
correção. Também houve reprodução e regressão específica para a janela de
manobra que indevidamente bloqueava o recuo normal.

```sh
node --test tests/coliseu-tactics.test.cjs tests/coliseu-combat.test.cjs tests/pvp-damage-scale.test.cjs tests/class-balance-runtime.test.cjs
COLISEU_SEEDS=914700,104729,30971,87139,51749,22961,1009,786433 node tools/coliseu-tactics-benchmark.cjs /tmp/coliseu-tactics.json
```

**37 testes focados passaram**, incluindo determinismo, carga original,
consumíveis bloqueados, limites de navegação, cruzamento rápido, separação
próxima à parede, contato com ator ancorado, dois atores imobilizados, raízes,
lançamentos reais de Doru e Beta pelos dois lados e pelo replay automático,
liberação real por Horu2,
congelamento, alcance, escala de dano e continuidade
do encontro anterior. Sintaxe dos módulos e `git diff --check` passaram.

Foi executada uma comparação com **784 lutas antes e 784 depois**: sete
classes, níveis 40 e 80, oito sementes, as duas ordens de desafiante/defensor
e equipamentos legais do fixture existente de balanceamento. O script usa o
simulador real, sem copiar fórmulas de dano ou gerar resultados artificiais.

| Medida | Antes | Depois |
|---|---:|---:|
| Menor separação entre personagens vivos | 24,296 px | 36,00001 px |
| Lutas encerradas por limite de tempo | 0 / 784 | 0 / 784 |
| Mediana de duração | 24,3 s | 23,9 s |

Taxa de vitória nos confrontos entre classes diferentes: **96 partidas por
classe em cada nível**. Espelhos entram nas medidas de duração e separação,
mas não nesta taxa.

| Classe | Nível 40 antes → depois | Nível 80 antes → depois |
|---|---:|---:|
| Espadachim | 57,29% → 64,58% | 48,96% → 55,21% |
| Lutador | 54,17% → 55,21% | 56,25% → 57,29% |
| Atirador | 60,42% → 52,08% | 34,38% → 35,42% |
| Assassino | 36,46% → 26,04% | 59,38% → 53,13% |
| Ciborgue | 50,00% → 54,17% | 57,29% → 70,83% |
| Mago | 38,54% → 46,88% | 42,71% → 33,33% |
| Curandeiro | 50,00% → 47,92% | 47,92% → 41,67% |

A movimentação muda oportunidades reais de ataque, portanto resultados podem
mudar sem alteração de atributos. A amostra não representa todas as builds:
Assassino no nível 40 e Ciborgue no nível 80 permanecem pontos de atenção.
Não foi feito ajuste de atributos para igualar taxas. A matriz usa talentos
vazios, sem fruta ou Haki; colisão rápida e estados de controle têm regressões
separadas, mas isso não equivale a uma matriz completa de todas as frutas.

No checkout parcial usado nesta verificação, `npm test` foi executado, mas
parou antes de carregar os sete arquivos foundation presentes porque `tsx`
não estava instalado. A suíte integral e a sessão online com o servidor
atualizado devem ser verificadas no pacote integrado; não são declaradas
aprovadas por estes testes focados.
