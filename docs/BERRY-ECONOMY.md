# Economia progressiva de Berry

[Resultados, custos acumulados e projeção de 30 dias](BERRY-SIMULATION.md)

A comparação usa a main `ada5b32` e a proposta anterior do PR 539, `9bfefda`.
Na main, atributos e talentos não tinham esta cobrança em Berry e cada poção custava 35 BR.
O PR já centralizava preços, emissão e recibos, mas cobrava 1.000 por ponto inicial,
10.000 pelo primeiro talento e 100 por poção. As colunas “anterior” usam esse PR.

## Evidência e calibração

- **Código.** `character-system.js` e `characters/progression.ts` dão 50 pontos
  fixos de nascimento e 5 livres por nível a partir do segundo. A progressão
  original é aberta. Nos níveis 2, 5, 8, 18, 40, 63, 95, 110, 146 e 180 há,
  respectivamente, 5, 20, 35, 85, 195, 310, 470, 545, 725 e 895 pontos livres
  se nada tiver sido distribuído. O fluxo antigo de 20 níveis é separado.
- **Medição local.** `tools/berry-hunt.cjs` usa o motor `world-battle.cjs`, navegação
  e itens do catálogo. São 16 perfis × 3 sementes × 300 segundos, com passos
  de 250 ms, combate automático, espadachim pirata, sem participação de veteranos.
  O nível 2 começa sem pontos aplicados e com uma arma. Os demais usam
  60% em Força, 20% em Vitalidade e 20% em Destreza, equipamento gerado
  por perfil e estoque suficiente para medir toda a demanda de poções.
  Mantemos fase, atributos e mapa fixos durante cada ensaio. Contamos mortes,
  abates e poções e cotamos o desgaste ao fim de cada janela. Os valores por
  hora extrapolam 15 minutos. São medições do motor local, sem telemetria da VPS.
- **Hipótese de uso.** A sessão inicial de referência reserva 40% do relógio
  à luta e os outros 60% a menus, exploração e aprendizado. Usamos emissão
  de 50% (referência de estoque), 0 BR iniciais e reposição integral de vida,
  mana e desgaste. Ignorar as poções iniciais e encontradas é conservador.
  Os serviços opcionais não entram na renda líquida. Os tempos partem da
  disponibilidade dos pontos e isolam o custo em dinheiro, sem somar a espera
  pelo desbloqueio. A tabela também traz combate contínuo e os quatro fatores.
- **Decisão.** Em Dawn no nível 2, foram 376 abates/h de combate. A renda
  líquida por hora de sessão de referência é 2.171 BR. Os 10 BR propostos
  para o primeiro ponto levariam 17 segundos. Com 35 BR, são 0,97 min.
  Cinco pontos custam 192 BR (5,31 min), T1 R1 custa 500 BR (13,82 min).
  Juntos, 692 BR ou 19,12 min, contra 15.000 BR e fluxo operacional negativo
  com as tarifas do PR anterior. Ao alcançar o nível 5 na mesma praia,
  a mesma combinação leva 11,53 min. No fator 1 é mais rápida.
- **Escassez extrema.** 0,1 é o limite assintótico. Na praia no nível 5,
  a 10% e em combate contínuo, o primeiro ponto leva 1,36 min, cinco levam
  7,45 min e o talento leva 19,39 min. Juntos levam 26,84 min, ou 67,09
  com as pausas. No nível 2 com pausas, a combinação chega a 130 min.
  Não há garantia das metas em todos os ritmos. Em 0,5 as despesas básicas
  ficam abaixo de 12% nos perfis compatíveis. Em 0,1 atingem 31% no nível 2
  e 59% no pântano, com 46 mortes para 36 abates. O pântano é um caso ruim
  de sobrevivência. A praia rende mais para essa configuração. O preço
  unitário da poção já é o menor inteiro positivo. Não há subsídio negociável.
- **Escala.** Em 0,5 e combate contínuo, o ponto 195 leva cerca de 4,6 min,
  o 310 leva 6,3 min e o 895 leva 40,8 min. O T2 R3 leva 0,19 h no nível
  40 e o T5 R8 leva 25,04 h no nível 180. A amostra varia por mapa e
  sobrevivência. Nível alto não garante mais renda em todos os mapas.

### Como reproduzir

Na raiz, com Node 24 e dependências instaladas, execute

```sh
node tools/berry-hunt.cjs 300 | node tools/berry-simulation.cjs
```

O primeiro processo fixa os IDs aleatórios e o gerador apenas dentro do ensaio.
O segundo imprime as tabelas em Markdown e confere os saldos a cada hora.
Os parâmetros da economia ficam em `berry-costs.js` e `berry-economy.js`.
O gerador não acessa banco, credenciais ou contas reais.

## Emissão global

Todo Berry novo passa pelo controlador do servidor. O servidor calcula o multiplicador e o crédito da seguinte forma.

```text
K = jogadores_de_referencia × 250.000
f(M) = 0,1 + 0,9 / (1 + 1,25 × (M / K)²)
elegível = min(pedido, max(0, teto_do_monstro − elegível_anterior))
crédito = piso(elegível × f(M) + fração_anterior)
```

### Do sorteio ao saldo

Em `hunt-system.js`, o catálogo principal sorteia entre os extremos
arredondados de 45 e 70 vezes 1,055 elevado a (nível do alvo − 18).
Exemplos são 22–35 no nível 5, 45–70 no 18, 146–227 no 40,
501–779 no 63 e 212.374–330.359 no 176. Perfis antigos têm faixas próprias.
O motor ainda sorteia esse valor. A política antes do crédito funciona assim.

1. `monsterBase` mantém a faixa até o nível 34 para um personagem compatível.
   A partir daí, comprime o sorteio proporcionalmente ao máximo nominal.
   O limite superior da base cresce de aproximadamente 165 para 213 no
   nível 50, 248 no 100 e 280 no 180. A variação entre sorteios permanece.
2. Até dez níveis acima do alvo não há penalidade. Acima disso multiplicamos
   por `max(0,05, 1/(1+(excesso/38)²))` antes do arredondamento. Usamos o maior
   nível entre autor do abate e recebedor do saque. Isso reduz o incentivo
   a redirecionar o saque para uma conta de nível baixo. Em Alubarna, o
   espadachim 180 fez 1.020 abates/h, contra 212 em Marineford. Sem controle,
   o primeiro mapa pagava 306.000 BR/h no PR. Agora paga 22.504 BR/h,
   contra 52.912 em Marineford, antes dos custos.
3. A facção e o Navegador multiplicam a base ajustada, com arredondamento
   ao inteiro mais próximo. Esse pedido é o `raw` do recibo. Roubo e saque
   usam a mesma chave de aparição, inclusive em grupo. O servidor serializa
   por chave e desconta o elegível anterior. Até uma morte com sorteio baixo
   fica encerrada para outro pedido de saque.
4. O teto depende exclusivamente do nível do monstro. Para 1–29, 30–69,
   70–119 e 120+ usamos 150, 250, 275 e 300 BR. Foi a menor grade avaliada
   sem cortes nos 655 abates compatíveis com bônus pirata. A grade menor
   cortou 112, enquanto 350 e 500 só elevaram a receita com bônus adicional
   no ensaio. O teto não aumenta a base de entrada.
5. A emissão incide sobre o elegível. Um sorteio de 30 em Dawn, pirata sem
   tripulação, vira 32 antes do teto de 150 e credita 16 com fator 0,5 e
   resto zero. A interface e os recibos de combate usam o crédito final.

Os máximos abaixo consideram o último patamar de monstros.

| Estoque suavizado | Multiplicador | Máximo esperado por monstro |
| --- | ---: | ---: |
| 0 BR | 100% | 300 BR |
| 500.000.000 BR | 50% | 150 BR |
| 1.000.000.000 BR | 25% | 75 BR |
| Estoque muito elevado | Aproxima-se de 10% | Aproxima-se de 30 BR |

Não se aplica piso de 1 BR a cada operação. A fração é guardada por personagem
no banco e carregada para o próximo crédito. Assim, duas recompensas elegíveis
de 1 BR com fator 50% totalizam 1 BR. O arredondamento de cada pagamento pode
variar em uma unidade em relação à expectativa, sem perder a fração.

### O que entra no estoque

O snapshot soma os seguintes valores em uma leitura consistente do banco.

- Carteiras de todos os personagens, inclusive desconectados.
- Berry de propostas pendentes e ofertas de câmbio ativas, já retirado da carteira.
- Valor líquido de vendas em Berry ainda não coletadas pelo vendedor.
- Tesouraria das tripulações ativas.

Estatísticas de Berry ganho, preço estimado dos itens e lançamentos históricos
não são saldos e não entram novamente. Kairoseki, BRL de relatórios de indicação,
moedas de eventos e a poupança de Kairoseki continuam separados.

A migração `0137_berry_economy.sql` cria a política com **2.000 jogadores** e
**250.000 BR por jogador**. Esse número é uma referência de balanceamento, não
a quantidade de conexões simultâneas. Não há contador fictício de 500 milhões:
o estoque inicial é medido no banco existente.

O primeiro uso de cada hora UTC registra um snapshot. O fator usa a média dos
snapshots disponíveis nas últimas 24 horas, incluindo o atual. Na primeira
hora, usa apenas a medição real disponível. Horas sem atividade não produzem
amostras inventadas. As operações da mesma hora reutilizam o snapshot, sem
recontar todas as carteiras a cada monstro. Alterações administrativas da
política passam a valer no próximo snapshot. Nunca alteram recibos anteriores.

### Fontes e transferências

O controlador cobre caçada no mundo, roubo, primeira vitória, venda automática,
venda a NPC, caixas de Berry, contratos, recompensas das rotas antigas de
caçada/combate, masmorras, Coliseu, Crônicas e produção territorial em Berry.
Diárias e correio que entregam caixas emitem Berry quando a caixa é aberta.

Compras entre jogadores, trocas, reserva/liberação de propostas, reembolsos e
doações para tripulação preservam os valores transferidos. A política não
reaplica o fator a dinheiro já existente. As taxas atuais do mercado continuam
sendo destruição de moeda. A alíquota deste mercado não é alterada pelo PR.

## Personagens novos e salvos existentes

Personagens novos começam com **0 BR** e mantêm os consumíveis iniciais. O
equipamento inicial novo é vinculado ao personagem e não pode ser vendido ao
NPC para fabricar moeda através de recriação de personagens.

Os saldos, atributos, talentos, patentes e níveis profissionais já conquistados
são preservados. Não há dívida retroativa, confisco ou cobrança pelo simples
carregamento de um save. Itens históricos não recebem uma vinculação nova em
massa. Novas melhorias e redistribuições usam os preços abaixo.

## Custos de progressão

Os cálculos estão centralizados em `berry-costs.js`, compartilhado entre as
prévias do cliente e as transações do servidor. O cliente envia intenções.
saldo, elegibilidade e valor do débito são determinados novamente no servidor.

### Talentos

A versão 3 preserva o orçamento legado. Novos PT vêm das conquistas resgatadas.
Exemplos em `achievement-system.js` incluem níveis 5/10/20/50/100 (+1/1/2/3/5 PT),
100/500/2.000/10.000 abates (+1/1/2/3), riqueza, poder, prisão e coleção.
Não há nível fixo por tier. T1 exige PT disponível, T2 a T5 exigem cinco
ranks no anterior do mesmo ramo. São até dois ramos e dez ranks por nó.
O especial exige 10 PT comuns e custa 1 PT. É obrigatório para a progressão
em T3 ou superior. O final exige o especial, 50 PT comuns e cinco ranks
em T5 e custa 3 PT. Com uma linha de cinco ranks, os primeiros investimentos
em T1/T2/T3/T4/T5 consomem ao todo 1/6/12/17/22 PT, contando o especial.

Cada novo rank custa `ceil(base × 1,30^(rank−1))`. As bases são 500, 2.200,
9.000, 32.000 e 100.000. O especial custa 12.000 e o final 450.000.
O modelo anterior partia de 10.000, dobrava por tier e crescia 15% por rank.
T1 R10 passa de 35.200 a 5.303 e T5 R10 passa de 562.900 a 1.060.450.
O servidor cobra somente o incremento confirmado sobre a árvore salva.

### Atributos

Interpolação linear por ponto entre os pares (posição, BR) da tabela abaixo.
A posição soma todos os pontos distribuídos, excluindo nascimento e pontos
guardados. Arredondamos cada preço ao inteiro mais próximo. A soma acumulada
permite cotar lotes por diferença e encontrar o máximo acessível por busca
binária. Após o milésimo, a inclinação continua em 28 BR por ponto.

| Posição | 1 | 10 | 25 | 50 | 100 | 250 | 500 | 1.000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| BR | 35 | 50 | 90 | 200 | 600 | 2.000 | 6.000 | 20.000 |

Os pontos 50 a 52 custam 200 + 208 + 216 = 624. Com 623 BR, cabem dois,
sobrando 215 BR. A confirmação manual é integral. MÁX considera também os
pontos na prévia. A distribuição automática é limitada simultaneamente pelo
saldo, pelos pontos novos e pelo orçamento explícito por distribuição.
Builds antigas sem autorização mantêm orçamento zero. Não há preço ligado
ao nível do comprador. Os 895 pontos custam 5.782.955 contra 3.742.650 antes.

### Serviços e redistribuição

| Serviço | PR anterior | Agora em BR |
| --- | --- | --- |
| Poções de vida e energia | 100 | 1 por unidade, sem alterar estoque ou recarga |
| Reparo | 2 × base | base / 80 por peça, arredondada para cima, zero com durabilidade cheia |
| Refinamento | piso 5.000 e dobro da base | mínimo 100, de 20% a 200% conforme nível, raridade e grau |
| Reforja | piso 10.000 | piso 100, dobro da base por nível, raridade, linha e tentativas |
| Fusão de equipamento | piso 25.000 | piso 250, dobro da base por nível e raridade de destino |
| Fusão de pérolas 1 a 4 | 5.000 / 15.000 / 50.000 / 150.000 | 300 / 3.000 / 30.000 / 150.000 |
| Remoção de pérola | piso 5.000 | piso 50, dobro da base conforme peça e pérola |
| Redistribuir atributos | 50.000 | 50 + 5% do custo acumulado arredondado para cima, máximo 50.000 |
| Redistribuir talentos | 100.000 | 200 + 20 × PT gastos², máximo 100.000 |
| Transferência | medalha 150.000 e dobro da soma original dos graus | mantido, exclui tentativas falhas |
| Instalação de tripulação | piso 50.000 e dobro do valor com desconto | mantido |

A base de reparo pondera desgaste, slot, raridade e nível. A de refinamento
cresce com o quadrado do próximo grau. O +1 comum de nível 1 custa 100 BR
e o +10 de nível 70 custa 376.000. A fabricação de armas por fragmentos
conserva os materiais exigidos. Não se criou cobrança de Berry em receitas
que consomem apenas materiais.

Uma correção de cinco pontos custa 60 BR e a de um PT custa 220 BR. Ambas
continuam exigindo o consumível de 7 Kairoseki. Cada operação consome uma
unidade uma vez, devolve somente os pontos ativos e preserva o histórico,
as conquistas e os tempos de recarga. Não devolve Berry nem renova recursos
de começo de jogo. A redistribuição de atributos desliga o automático.

### Haki, frutas, hierarquia e profissão

Para Haki comum, base de 20.000 BR em Armamento/Observação e 40.000 BR no
Conquistador, multiplicada por `1,6^ordem × 1,5^(novoRank−1)`, arredondando para
cima em centenas. A ordem do primeiro nó é zero. Finais custam 100.000,
100.000 e 250.000 BR, respectivamente. Fragmentos e requisitos permanecem.

Formar uma Akuma aleatória com fragmentos custa, nos ranks E/D/C/B/A/S,
**500 / 5.000 / 30.000 / 100.000 / 250.000 / 600.000 BR**. Não é uma escolha
de fruta específica. Os vínculos dos fragmentos consumidos são preservados no
resultado conforme a regra existente. Fragmentos e Berry são consumidos juntos.

Promoções para patentes 2–7 custam **25.000 / 50.000 / 100.000 / 200.000 /
400.000 / 800.000 BR**, mantendo os requisitos de nível e as Moedas do
Comandante onde já eram exigidas. O patamar 8 continua indisponível.

As profissões conservam XP e o nível adquirido na migração 0139. As promoções
explícitas para os níveis 2–10 custam 500 / 1.500 / 4.000 / 9.000 / 20.000 /
35.000 / 60.000 / 90.000 / 130.000. XP excedente é preservado.

### Fontes complementares e hipóteses de população

A venda ao NPC de uma unidade paga a base `14 + 7 × nível + 18 × grau`.
A venda automática usa a mesma regra, com item normal limitado pela faixa
do mapa. O saque comum tem 6% de chance de equipamento antes dos bônus.
Um item +0 de nível 100 vale 714 BR de base. O contrato inicial de seis
inimigos de Dawn dá 85, o de cinco em Conchas dá 125 e a primeira vitória
de Dawn dá 300 uma vez. As caixas do catálogo sorteiam 1.000–25.000 ou
2.000–35.000 ao abrir. As demais rotas estão listadas na seção de emissão.
As conquistas concedem PT conforme resgate. Itens entregues por eventos
só viram emissão quando convertidos em moeda por uma rota de crédito.

São cenários condicionais e não previsões de atividade. A projeção usa
2.000 carteiras inicialmente zeradas e sem transferências. O estoque alto
acrescenta 1 bilhão de reservas preexistentes, contado uma vez. Horas de
início são escalonadas pelos 24 horários. Usa-se a média das últimas 24
amostras horárias, com o estoque inicial de cada hora. Cada carteira acumula
frações e repete os sorteios medidos no seu perfil. A igualdade entre estoque
inicial mais emissão menos gastos e reservas mais saldos é testada a cada hora.

| Perfil | Pessoas | Horas/dia | Em combate | Nível | Pontos já aplicados | Etapas de talento já pagas |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Iniciante | 600 | 1 | 40% | 2 | 0 | 0 |
| Casual | 700 | 1 | 70% | 40 | 110 | 2 |
| Dedicado | 450 | 4 | 85% | 95 | 330 | 12 |
| Avançado | 250 | 6 | 100% | 180 | 690 | 31 |

Os ritmos de combate são os das fichas fixas do ensaio. Usamos a ficha seguinte
para o iniciante a partir dos dias 2, 5 e 14, nos níveis 5, 18 e 40, somente
após pagar todos os pontos da anterior. São hipóteses de mudança de mapa,
sem simular XP, equipamento disponível ou rendimento de cada build incompleta.
Os demais mantêm o perfil. Primeiro são pagas as operações medidas, depois
uma sequência legal de talentos do espadachim validada por `talent-system.js`
e por fim os atributos acessíveis. Para iniciantes e casuais, contam apenas
os marcos resgatados de nível, abates e riqueza simulada. Os perfis 95 e
180 pressupõem 26 e 54 PT totais já obtidos, incluindo legado. A simulação
para de cobrar após esgotar os pontos. O cenário base também não presume
compra diária de itens opcionais, transferências nem comissões fictícias.

A concentração troca a distribuição para 200/200/200/1.400, com os avançados
no melhor dos sete mapas testados para o nível 180. No cenário de poupança,
metade de cada grupo paga apenas a operação. A sensibilidade a fontes extras
supõe venda de todos os drops normais a 6% e uma caixa pequena por semana
a 13.000 de média. Essa periodicidade é hipótese. Contratos, eventos adicionais,
bônus de grupo e caixas grandes não foram presumidos recorrentes.

O estoque base chega a 1,012 bilhão no dia 30, com 2,848 bilhões emitidos e
1,836 bilhão efetivamente consumido. Com metade poupando, chega a 1,283 bilhão.
Mesmo com o fator decrescente, a população pode esgotar compras finitas.
Convém acompanhar emissão por fonte, abates/h, gastos realizados, mortalidade
e saldo por faixa antes de reavaliar o limite. O ensaio de 30 dias não
demonstra estabilidade permanente.

## Integridade, implantação e observabilidade

As novas migrações são `0137` (política, snapshots, frações e recibos), `0138`
(orçamento de atributos) e `0139` (nível profissional treinado). A inicialização
do servidor verifica o histórico completo antes de aceitar HTTP ou iniciar
workers. Aplicar as migrações com o fluxo existente e depois iniciar a nova
versão do servidor. `/health/ready` permanece como verificação adicional.

Ganhos e débitos usam as transações e o controle de versão dos comandos. Os
recibos de emissão incluem origem, valor bruto, valor elegível, fator, frações
antes/depois, snapshot e política. Repetição de comando não concede um segundo
pagamento. Falha de transação desfaz dinheiro, fração, itens e recibo juntos.
Recibos históricos das rotas antigas conservam seu `gold_after`.

O resultado persistido do comando inclui `berryReceipt.minted` e
`berryReceipt.burned` quando há lançamentos econômicos, como inteiros em texto.
Assim, um contrato que emite 1.200 BR e financia os cinco primeiros pontos
automáticos informa 1.200 de entrada e 192 de saída. O saldo sobe 1.008 BR. Repetir o
comando devolve os mesmos valores brutos. Recibos antigos sem esses campos
continuam válidos.

O ledger de Berry registra a emissão controlada e os gastos instrumentados de
inventário, Forja, serviços e progressão. As comissões do mercado continuam
auditadas em `market_commissions`. Para um relatório de destruição total,
agregar as comissões e os demais recibos de domínio, evitando contabilização
duplicada. A medição de estoque usa saldos e reservas reais, independentemente
dessa agregação de eventos.

O payload `online.berryEconomy` informa o fator e a referência ao cliente. A HUD
mostra a taxa de emissão e o teto esperado. As prévias dos serviços mostram
preço e saldo. O resultado de ganho online usa o valor confirmado. O modo
offline mantém os tetos por conteúdo e os mesmos preços, mas não simula um estoque
multijogador fictício.

As confirmações de venda a NPC identificam o valor-base e, quando há snapshot,
uma estimativa com o fator vigente. O crédito final pode incluir uma fração
acumulada ou usar o snapshot seguinte. O recibo do servidor define o pagamento.

## Limites de escopo da proposta

Despertar ainda não existe na `main` usada nesta implementação. A função de
cotação reserva 100.000 / 250.000 / 625.000 / 1.562.500 / 3.906.250 BR para seus
cinco estágios, sem habilitar uma operação incompleta. As opções do estudo para
nova expansão de armazém, viagem paga e categorias futuras de personalização
dependem de seus módulos e regras de aquisição. não alteram compras existentes
em Kairoseki nem habilitam recursos indisponíveis.

O cenário econômico de gasto diário agregado do estudo é uma hipótese de
simulação. Não há débito automático de uma meta global diária. A destruição
acontece quando jogadores realizam operações válidas.

## Verificação

Os testes `berry-*.test.cjs` exercitam fórmulas, arredondamento, limites,
carregamento publicado e confirmações reais. Os testes
`tests/integration/server-berry-*.test.mts` usam PostgreSQL para verificar
estoque, teto compartilhado, persistência de frações, débitos, idempotência,
rollback, migrações e permissões. Os gates existentes de build, typecheck,
foundation, integração e publicação permanecem ativos.
