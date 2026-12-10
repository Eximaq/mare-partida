# Talentos por confirmação e itens de redistribuição

## Comportamento

- O primeiro clique/toque em um talento seleciona e mostra o bônus atual, o próximo bônus e o custo, sem reservar nem gastar PT.
- Uma segunda ativação do mesmo talento, ou o botão do inspetor, adiciona o custo real à prévia. Cada ponto adicional exige uma nova seleção. Nenhum bônus, save ou comando é aplicado durante a montagem.
- A árvore e o inspetor mostram níveis e efeitos na prévia; o saldo desconta os pontos reservados. “Revisar prévia” lista todas as diferenças. “Confirmar prévia” aplica a árvore inteira em um único `talents.commit`.
- É possível remover somente pontos ainda na prévia. Dependências devem ser removidas antes de seus pré-requisitos. “Descartar”, fechar a janela ou sair da aba descartam a distribuição temporária sem alterar pontos aplicados.
- Trocar de nó conserva o rascunho. Trocar de personagem, classe, revisão, orçamento ou árvore aplicada invalida a prévia; atualizações comuns de combate não a alteram.
- Um comando pendente bloqueia novos gastos até a reconciliação. O servidor conserva o recibo por `requestId`.

| Item | ID / índice append-only | Preço | Efeito ao consumir uma unidade |
|---|---|---|---|
| Redefinição de Talentos | `reset-talents` / 253 | 7 Kairoseki | Esvazia a árvore da classe atual e devolve todos os PT investidos nessa árvore. |
| Redistribuição de Atributos | `reset-attributes` / 254 | 7 Kairoseki | Devolve todos os pontos de atributos investidos e desliga a distribuição automática. |

A compra entrega o item na mochila; não redefine pontos. O uso é feito no Lobby, com confirmação do item e dos pontos devolvidos. Nenhuma conta nova ou existente recebe uma redefinição gratuita. Os itens não são negociáveis, não são vendidos ao NPC e não entram no saque de equipamentos.

Itens bloqueados, de outro personagem ou sem pontos para devolver não são consumidos. O reset preserva nível, progresso, equipamentos, atributos inatos e recargas absolutas. O item de talentos preserva as árvores salvas das outras classes; o de atributos preserva todos os talentos.

## Persistência e compatibilidade

`talents.reset` e `attributes.reset` exigem `{itemId}`. O servidor valida personagem, controle, versão, local e instância do consumível. O débito de uma unidade, o reset, a auditoria e o recibo do comando compartilham a transação.

A migração `0112_point_reset_consumables.sql` adiciona marcadores imutáveis de reset de atributos. O ledger original de alocações é preservado. A leitura normal e a leitura agregada de combate consideram somente as alocações posteriores ao último reset. A migração não distribui itens nem modifica as alocações existentes.

`point-reset.js` atende a demonstração offline com persistência única: falhar ao salvar preserva o consumível e os pontos. O consumo e a compactação normalizam pilhas legadas que usam `quantity` para `qty`, evitando unidades reaproveitáveis.

## Artes

Os ícones ativos ficam em `assets/ui/items/reset/talent-reset.png` e `attribute-reset.png`. `prototypes/items/reset/talent-reset-variant.png` e `prototypes/items/reset/attribute-reset-variant.png` guardam a segunda opção de cada item. São quatro imagens originais com transparência; as variantes não são carregadas pela loja.

## Verificação

Regressões de comportamento: `tests/talent-two-clicks.test.cjs`, `tests/point-reset-consumables.test.cjs`, `tests/point-reset-ui.test.cjs` e `tests/foundation/point-reset-intents.test.mts`.

Transações em PostgreSQL: `tests/integration/server-point-resets.test.mts`, além dos consumidores de talentos, atributos, distribuição automática, loja e catálogo.

Navegador: `tests/talents-online-browser.cjs` e `tests/point-reset-browser.cjs`, com versões desktop e estreita. O workflow `talents-visual.yml` executa as regressões e o pacote publicado.
