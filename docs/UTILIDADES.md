# Utilidades e armazém pessoal

O botão **Utilidades (F)** ocupa o antigo lugar da Forja na HUD. Reúne a
Forja das Correntes, a Loja de Poções do Donquixote e o Armazém. Atalhos de
itens e materiais continuam abrindo diretamente a operação da Forja.

## Capacidade e transferências

- Inventário: **250 espaços**; armazém: **300 espaços** por personagem.
- Cada instância ou pilha ocupa um espaço. Guardar e retirar movimentam
  a instância inteira, preservando ID, quantidade, aprimoramento, potencial,
  durabilidade, pérolas, origem, vínculo e bloqueio.
- Equipamentos vestidos precisam ser retirados antes de guardar. Itens
  reservados em trocas e itens de outro personagem não podem ser movidos.
- Itens guardados ficam fora de equipagem, vendas, Forja e bônus de conjunto.
  É necessário retirá-los para usá-los nesses sistemas.
- O destino cheio ou uma falha ao salvar preserva o item na origem.
- No inventário do armazém, cliques marcam ou desmarcam vários itens. A seleção
  continua ao buscar ou trocar de página; **Selecionar página** marca os itens
  visíveis e **Limpar seleção** desmarca todos. **Guardar selecionados** deposita
  o lote inteiro em uma operação. Se faltar espaço ou algum item estiver
  indisponível, nenhum item do lote é movido. A retirada continua individual.
- Poções continuam usando seus estoques e preços existentes. A loja é
  acessível diretamente pelo menu, sem exigir proximidade do NPC.

## Código e persistência

`utilities-ui.js` e `utilities.css` reutilizam a janela principal, o vidro
escuro, a tipografia e os ícones do jogo. `game.js` mantém o roteamento e os
callbacks. A preferência global de escala da HUD também se aplica aqui.

No modo local, `warehouse-system.js` movimenta as listas e confirma a
persistência antes de substituir o estado em memória. Saves anteriores
recebem uma lista vazia, preservando o inventário.

Online, `items.store` aceita `{ itemIds }` com até 250 IDs únicos ou o formato
anterior `{ itemId }`; `items.withdraw` mantém `{ itemId }`.
O servidor verifica todos os itens, dono, controle, versão, capacidade e
reservas na transação existente e registra o recibo idempotente. O cliente
projeta `originalInventory.warehouse` somente depois da confirmação.

A migração **0118_utilities_warehouse.sql** cria a coluna e as restrições,
amplia o inventário e autoriza os eventos novos. Deve ser aplicada pelo
procedimento normal de migrações antes de usar o backend atualizado.
Snapshots e recibos históricos sem `warehouse` continuam válidos; nesse
caso, o cliente deixa a movimentação indisponível até receber a capacidade.

O ícone `assets/ui/nav-menu/utilities.png` é um PNG de 96 × 96, criado com
referência à família atual de navegação. Iluminação de hover e seleção é
aplicada por CSS ao ícone quadrado.

## Verificação focada

- `node --test tests/warehouse-client.test.cjs`
- `node --import tsx --test tests/foundation/original-inventory-client.test.mts`
- Integração PostgreSQL em `tests/integration/server-original-inventory.test.mts`
  e `tests/integration/server-social-trade.test.mts`.
- `tests/utilities-browser.cjs`: navegação, compra, depósito, reload,
  retirada e layout desktop/mobile; incluído no workflow de inventário.
- `tests/warehouse-batch-browser.cjs`: seleção, busca e paginação, capacidade,
  depósito único, retirada e layout mobile. `warehouse-batch-schema.test.mts`
  verifica limites, unicidade e rejeição de campos forjados no comando.
- `python tools/build_pages.py`: distribuição dos módulos e do ícone.
