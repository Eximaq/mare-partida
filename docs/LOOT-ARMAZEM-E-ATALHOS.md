# Caçada automática, armazém e atalhos

## Regras de saque no Mapa do Arquipélago

A engrenagem ao lado de **Viajar para…** abre as regras de desmontagem e venda
automáticas. A preferência vale para todas as ilhas e começa **desligada**.
O jogador escolhe uma única ação, as raridades e o **potencial mínimo para guardar**.

Os dois filtros são combinados. Por exemplo, desmontar Comum/Incomum com mínimo
80 processa somente equipamentos dessas raridades com potencial de 0 a 79.
Potencial 80 ou superior e raridades desmarcadas seguem para a mochila,
respeitando sua capacidade. Nenhuma raridade marcada ou mínimo zero não processa
equipamento algum.

Somente o equipamento recém-gerado por um drop normal `map:*` passa pelo filtro.
O sistema não percorre o inventário nem o armazém e não processa equipamentos de
baús, primeira vitória, frutas, livros ou fragmentos. Itens bloqueados, reservados,
equipados, vinculados, aprimorados, empilhados ou com pérolas são preservados.
Desmontagem e venda reutilizam os retornos e os preços existentes.

`loot-automation.js` concentra a validação e a decisão pura, compartilhadas pelo
cliente e pelo servidor. `loot-automation-ui.js` edita a preferência; a interface
não executa a economia online. `preferences.huntLoot` é opcional e tem o formato:

```js
{
  action: 'off', // off, dismantle ou sell
  minPotential: 80,
  rarities: ['common', 'uncommon']
}
```

Online, `profile.preferences` confirma a preferência do personagem autenticado.
`awardWorldLoot` aplica o filtro na mesma transação da recompensa e registra
instâncias, ação e valores no evento `battle.reward`. Desmontagens avançam os
contratos existentes. Vendas respeitam o teto da carteira, os Berry normais de
todo o lote e os valores reservados no câmbio.

Com automação ativa, um drop elegível pode ser transformado mesmo com a mochila
cheia. Equipamentos fora do filtro ou cuja conversão exceda o limite de recursos
continuam precisando de espaço; esta mudança não acrescenta envio ao Correio.
Com a automação desligada, a condição de geração de equipamento e a sequência
de sorteios permanecem as anteriores.

Localmente, o resultado da conversão é salvo antes de substituir o estado em
memória. Uma falha de gravação não concede o recurso e tenta guardar a peça se
houver espaço. Falha ao salvar a configuração mantém a preferência anterior.

## Depósito de vários itens

No Armazém, cada clique marca ou desmarca um equipamento ou pilha. A seleção
permanece ao buscar e trocar de página; há **Selecionar página**, **Limpar seleção**,
contagem e **Guardar selecionados**. A capacidade precisa comportar o lote inteiro.

`items.store` aceita `{ itemIds: [...] }` de até 250 IDs únicos, preservando o
formato legado `{ itemId }`. Validação, movimentação e recibo são atômicos.
Falhas de capacidade, propriedade, reserva ou persistência não deixam um depósito
parcial. Instâncias, pilhas e seus atributos permanecem intactos. A retirada
continua individual. Consulte também [Utilidades](UTILIDADES.md).

## Poções e atalhos

O Mercado dos Mares aceita de **1 a 9.999** poções de vida ou mana por compra,
limitadas ao saldo disponível. Preços, estoque máximo e recargas não mudam.
O limite é compartilhado pelo catálogo da HUD, validação do cliente e schema do
servidor; 10.000 e quantidades não inteiras são recusados.

As teclas atuais também fecham seus destinos quando já abertos: I (Inventário),
C (Contratos), F (Utilidades), M (Modos), P (Personagem), L (Chat), O (Expedição)
e F8 (DEV, quando disponível). P também fecha a página do personagem aberta.
Digitação, composição, teclas seguradas, modificadores e confirmações abertas
não acionam esses atalhos.

## Atualização e verificação

Não há nova migração de banco. O backend e o pacote compartilhado precisam ser
atualizados juntos. O procedimento de atualização deve reaplicar
`infra/postgres/grant-auth.sql`: ele concede ao runtime as leituras de carteira
e reservas necessárias à venda automática, inclusive em instalações novas.
O script continua sem conceder acesso aos helpers de movimentação monetária.
Publicação do frontend não atualiza o processo do servidor online.

Testes focados:

- `tests/loot-automation.test.cjs` e `tests/hunt-loot-client.test.cjs`.
- `tests/loot-automation-browser.cjs`: controles reais de viagem, persistência
  da preferência, falha, teclado e três viewports.
- `tests/foundation/loot-automation-contract.test.mts` e
  `tests/integration/server-loot-automation.test.mts`.
- `tests/warehouse-client.test.cjs`, `tests/warehouse-batch-browser.cjs`,
  `tests/utilities-browser.cjs` e integrações de inventário/troca.
- `tests/foundation/potion-purchase-limit.test.mts` e integrações de compra.
- `tests/ui-shortcut-toggle.test.cjs` para o dispatcher real de atalhos.

Para interromper a automação, selecione **Desligado** e salve. Isso só altera
ações futuras; uma venda ou desmontagem já confirmada não é desfeita.
