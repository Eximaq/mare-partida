# Economia de Berry: escassez e progressão

Implementação da proposta de 12/12/2026 para 2.000 jogadores de referência.
Berry (BR) é a moeda interna do jogo. Os números abaixo não representam euros,
reais nem uma cotação de dinheiro real.

## Emissão global

Todo Berry novo passa pelo controlador do servidor. O multiplicador é:

```text
K = jogadores_de_referencia × 250.000
f(M) = 0,1 + 0,9 / (1 + 1,25 × (M / K)²)
Berry do monstro = min(300, recompensa_com_todos_os_bonus) × f(M)
```

O teto de **300 é por monstro abatido**, antes do fator global. Roubo, bônus e
destinatário da party compartilham a mesma identificação do abate; não recebem
tetos independentes. O fator também alcança outras fontes de dinheiro novo,
mas o teto de 300 é específico do monstro, não de caixas ou recompensas maiores.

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

O snapshot soma, em uma leitura consistente do banco:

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
política passam a valer no próximo snapshot; nunca alteram recibos anteriores.

### Fontes e transferências

O controlador cobre caçada no mundo, roubo, primeira vitória, venda automática,
venda a NPC, caixas de Berry, contratos, recompensas das rotas antigas de
caçada/combate, masmorras, Coliseu, Crônicas e produção territorial em Berry.
Diárias e correio que entregam caixas emitem Berry quando a caixa é aberta.

Compras entre jogadores, trocas, reserva/liberação de propostas, reembolsos e
doações para tripulação preservam os valores transferidos. A política não
reaplica o fator a dinheiro já existente. As taxas atuais do mercado continuam
sendo destruição de moeda; a alíquota deste mercado não é alterada pelo PR.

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
prévias do cliente e as transações do servidor. O cliente envia intenções;
saldo, elegibilidade e valor do débito são determinados novamente no servidor.

### Talentos

```text
custo(T, r) = arredondar_para_cima_em_100(10.000 × 2^(T−1) × 1,15^(r−1))
T = profundidade 1 a 5; r = novo rank comprado naquele talento
```

O primeiro rank da primeira camada custa 10.000 BR. Especial intermediário:
50.000 BR. Ultimate: 300.000 BR. Os pontos de talento continuam necessários;
Berry não concede pontos adicionais. A prévia soma somente os novos ranks e
debita o lote uma vez, após confirmação válida.

### Atributos

```text
custo_do_ponto_n = arredondar_para_cima_em_10(
  1.000 × 1,15^floor((n−1)/50)
)
```

`n` conta todos os pontos aplicados na build, somando os atributos. Trocar de
Força para Vitalidade não reinicia a faixa. Os primeiros 50 pontos custam
1.000 BR cada; a faixa seguinte custa 1.150 BR por ponto. A confirmação calcula
corretamente lotes que atravessam faixas.

A distribuição automática tem um **orçamento por distribuição**, limitado ao
saldo disponível. Ela aplica apenas a quantidade de pontos que pode pagar,
mantendo os demais livres. Builds antigas sem orçamento explícito recebem
orçamento zero; o jogador pode configurá-lo antes de autorizar novos débitos
automáticos. Os pontos por nível continuam existindo.

### Tabela de serviços

| Operação | Novo custo em BR |
| --- | --- |
| Poção de vida ou mana | 100 por unidade |
| Aprimoramento na Forja | Maior entre 5.000 e duas vezes o custo anterior |
| Reparação | Duas vezes o custo anterior |
| Reforja | Maior entre 10.000 e duas vezes o custo anterior |
| Fusão de equipamentos | Maior entre 25.000 e duas vezes o custo anterior |
| Fusão de pérolas de nível 1 / 2 / 3 / 4 | 5.000 / 15.000 / 50.000 / 150.000 |
| Remoção de pérola | Maior entre 5.000 e duas vezes o custo anterior |
| Medalha de Transferência | 150.000 |
| Serviço de transferência | Duas vezes o custo original, além da medalha |
| Redefinir talentos | 100.000, além do consumível existente |
| Redefinir atributos | 50.000, além do consumível existente |
| Instalação de tripulação | Maior entre 50.000 e duas vezes o custo anterior |

Transferência usa como base a soma **original** dos aprimoramentos: não dobra
novamente os preços já multiplicados. Os materiais, consumíveis, probabilidades
de sucesso e restrições dos serviços continuam sendo verificados.

Redistribuir devolve os pontos previstos pelo sistema, mas não devolve Berry já
gasto. Aplicar os pontos novamente exige o custo correspondente à nova build.

### Haki, frutas, hierarquia e profissão

Para Haki comum, base de 20.000 BR em Armamento/Observação e 40.000 BR no
Conquistador, multiplicada por `1,6^ordem × 1,5^(novoRank−1)`, arredondando para
cima em centenas. A ordem do primeiro nó é zero. Finais custam 100.000,
100.000 e 250.000 BR, respectivamente. Fragmentos e requisitos permanecem.

Formar uma Akuma aleatória com fragmentos custa, nos ranks E/D/C/B/A/S,
**5.000 / 15.000 / 40.000 / 100.000 / 250.000 / 600.000 BR**. Não é uma escolha
de fruta específica. Os vínculos dos fragmentos consumidos são preservados no
resultado conforme a regra existente. Fragmentos e Berry são consumidos juntos.

Promoções para patentes 2–7 custam **25.000 / 50.000 / 100.000 / 200.000 /
400.000 / 800.000 BR**, mantendo os requisitos de nível e as Moedas do
Comandante onde já eram exigidas. O patamar 8 continua indisponível.

Profissões mantêm a experiência e passam a exigir promoção explícita. A primeira
promoção custa 5.000 BR, as seguintes crescem por 1,5 com arredondamento para
cima em centenas. A migração `0139` preserva o nível já conquistado. XP pode
continuar acumulando enquanto o jogador reúne o valor da próxima promoção;
os benefícios de níveis futuros exigem a promoção paga.

## Integridade, implantação e observabilidade

As novas migrações são `0137` (política, snapshots, frações e recibos), `0138`
(orçamento de atributos) e `0139` (nível profissional treinado). A inicialização
do servidor verifica o histórico completo antes de aceitar HTTP ou iniciar
workers. Aplicar as migrações com o fluxo existente e depois iniciar a nova
versão do servidor; `/health/ready` permanece como verificação adicional.

Ganhos e débitos usam as transações e o controle de versão dos comandos. Os
recibos de emissão incluem origem, valor bruto, valor elegível, fator, frações
antes/depois, snapshot e política. Repetição de comando não concede um segundo
pagamento; falha de transação desfaz dinheiro, fração, itens e recibo juntos.
Recibos históricos das rotas antigas conservam seu `gold_after`.

O resultado persistido do comando inclui `berryReceipt.minted` e
`berryReceipt.burned` quando há lançamentos econômicos, como inteiros em texto.
Assim, um contrato que emite 1.200 BR e financia 5.000 BR de atributos
automáticos informa ambos os fluxos, mesmo que a carteira diminua. Repetir o
comando devolve os mesmos valores brutos; recibos antigos sem esses campos
continuam válidos.

O ledger de Berry registra a emissão controlada e os gastos instrumentados de
inventário, Forja, serviços e progressão. As comissões do mercado continuam
auditadas em `market_commissions`. Para um relatório de destruição total,
agregar as comissões e os demais recibos de domínio, evitando contabilização
duplicada. A medição de estoque usa saldos e reservas reais, independentemente
dessa agregação de eventos.

O payload `online.berryEconomy` informa o fator e a referência ao cliente. A HUD
mostra a taxa de emissão e o teto esperado. As prévias dos serviços mostram
preço e saldo; o resultado de ganho online usa o valor confirmado. O modo
offline mantém o teto de 300 e os mesmos preços, mas não simula um estoque
multijogador fictício.

As confirmações de venda a NPC identificam o valor-base e, quando há snapshot,
uma estimativa com o fator vigente. O crédito final pode incluir uma fração
acumulada ou usar o snapshot seguinte; o recibo do servidor define o pagamento.

## Limites de escopo da proposta

Despertar ainda não existe na `main` usada nesta implementação. A função de
cotação reserva 100.000 / 250.000 / 625.000 / 1.562.500 / 3.906.250 BR para seus
cinco estágios, sem habilitar uma operação incompleta. As opções do estudo para
nova expansão de armazém, viagem paga e categorias futuras de personalização
dependem de seus módulos e regras de aquisição; não alteram compras existentes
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
