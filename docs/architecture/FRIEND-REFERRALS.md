# Indicações de amigos

A HUD online abre **INDICAR** junto a BETA e COBY. O servidor usa a origem configurada do jogo para montar o link `/online/?ref=<código>`. O cadastro mantém o código na aba durante a navegação. A comprovação da indicação é selada pelo servidor e vinculada ao e-mail verificado da conta criada no provedor. Contas já existentes mantêm seu vínculo original.

A migração `0107_friend_referrals.sql` gera um código público aleatório por conta. O vínculo é registrado na primeira sessão verificada, antes mesmo da criação do personagem. O inventário entrega o Boost de Drop no fluxo de inicialização da mochila, com a entrega registrada na mesma transação. O consumível tem vínculo de conta e usa o efeito normal de Drop. Cada unidade ativada acrescenta uma hora conforme a regra existente.

A progressão autoritativa registra a primeira chegada ao nível 20 por conta convidada. A HUD consulta `GET /v1/referrals`, separa inscritos de qualificados e envia `referral.claim` pelo protocolo normal de comandos. Os marcos são cumulativos.

| Qualificados | Entrega |
| --- | --- |
| 5 | Sete dias de VIP adicionados ao período vigente |
| 10 | 20 fragmentos de arma épica, com o vínculo já exigido por esse item |
| 20 | 20 fragmentos de Akuma no Mi Rank C |

Os recibos de resgate pertencem à conta e são gravados na mesma transação da concessão. Com mochila cheia, o resgate de fragmentos pode ser repetido após liberar um espaço. A montagem dos itens completos continua na Forja.

Para disponibilizar a funcionalidade em um ambiente online, aplique a migração antes de subir o servidor atualizado e publique o cliente online da mesma revisão. O preview estático pode ser gerado com `python tools/build_pages.py`.

A regressão em `tests/integration/server-referrals.test.mts` usa PostgreSQL isolado e o provedor sintético do projeto. Execute `npm run build` e então `node --env-file-if-exists=.env.test.local --import tsx --test tests/integration/server-referrals.test.mts`.

## Relatório em Operação de eventos

A seção **Indicações e compras** usa o cadastro de `account_referrals` e a data de qualificação da regra vigente de nível 20. A consulta financeira exige cadastro em `mare_game.economy_developers`, administrado pelo proprietário do banco. Operadores de eventos comuns e contas criadoras continuam sem acesso ao relatório financeiro completo. A rota `GET /v1/events/referral-report` verifica a sessão de jogo e a permissão em cada consulta, inclusive nas páginas e nos detalhes. A resposta é privada e tem `Cache-Control: no-store`.

Uma conta indicada aparece uma vez. Os cartões contam compradores distintos e pedidos distintos com `paid_at` confirmado. Cada pedido contribui com o valor bruto original e o estorno fica separado. As somas usam inteiros de unidade monetária mínima, agrupados por código ISO da moeda. O período tem limites inclusivos em dias de Brasília e filtra a confirmação ou, se ainda não houver pagamento, a data do pedido para exibição. A coorte de cadastros e qualificações permanece inteira nas linhas de indicadores e indicados.

### Fonte financeira

O cliente já chama `/v1/beta-supporter` para Pix. Esse endpoint consulta o pedido da conta autenticada. O serviço que confirma os pagamentos e suas tabelas de produção ficam fora deste repositório. A posse de VIP, de visuais e de itens disponibilizados no Correio não é usada para reconstruir compras.

A instalação financeira deve expor a visão de leitura `mare_game.referral_payment_orders` e conceder apenas `SELECT` ao runtime do jogo. Ela deve reunir **todos os pedidos reais das recargas e demais produtos online**, usando os identificadores internos de conta e pedido. Campos exigidos:

| Campo | Contrato |
|---|---|
| `order_id` | texto, identificador global estável de um pedido |
| `buyer_account_id` | UUID da conta, obtido pela relação oficial. Nulo quando o histórico não resolve a conta |
| `product` | nome do produto |
| `ordered_at`, `paid_at`, `revision_at` | data do pedido, confirmação efetiva do pagamento e revisão do registro, em `timestamptz`. Um estorno conserva a confirmação original |
| `paid_minor`, `refunded_minor` | `bigint`, valor bruto efetivo e estorno em unidades mínimas. Use zero somente quando confirmado. Use nulo quando o valor não for conhecido |
| `currency` | código ISO 4217 em maiúsculas |
| `payment_status`, `delivery_status` | estados reais de pagamento e entrega |

Uma atualização repetida do mesmo pedido mantém o mesmo `order_id`. O relatório usa o estado de maior `revision_at` por identificador. Se a visão não estiver disponível para o runtime, o painel mostra o histórico financeiro indisponível, com totais sem valor, e segue mostrando os cadastros e qualificações reais. Um pagamento sem valor ou sem vínculo oficial sinaliza histórico incompleto. O código não cria uma segunda tabela de pagamentos.

A integração PostgreSQL em `tests/integration/server-referral-report.test.mts` usa uma visão de teste e valida acesso direto, revogação, pendentes, estornos, moedas diferentes, valores por pedido, filtros e deduplicação. Ela não consulta pagamentos reais.

## Primeiras compras e comissão

A aba **Indicar → Indicações e Compras** usa `GET /v1/referrals/purchases` com a conta da sessão. Ela recebe somente nomes de personagens, primeira compra confirmada em centavos BRL, condição de criador, percentual e saldo disponível.

A fonte oficial é a mesma visão financeira do relatório. O maior `revision_at` identifica a revisão vigente do pedido. O primeiro pagamento confirmado é escolhido por `paid_at`, com `order_id` como desempate. A comissão persiste uma vez por conta indicada. Estornos revêem a base com o percentual registrado. Uma reversão integral retira a linha da consulta comum e uma compra posterior não ocupa seu lugar. O recibo de quitação anterior fica preservado para conciliação.

Em **Operação de eventos → Indicações e compras**, a seção **Comissões e cadastro do indicador** gerencia a autorização de criador e registra a quitação de cada comissão após a conferência administrativa. A requisição identifica a obrigação e o valor visto pelo administrador. Alterações concorrentes ou reenvios retornam conflito. O registro não dispara pagamento em reais.

Na instalação, aplique `0107_friend_referrals.sql` e `0108_referral_commissions.sql`. A revisão `0107` conserva os bytes da migração já usada como `0096_friend_referrals.sql` na branch de indicação. O migrador reconhece o recibo legado apenas com o checksum idêntico. Cadastre as contas dev autorizadas na tabela `economy_developers` com o papel proprietário do banco e preserve as permissões de operação exigidas para abrir a janela de eventos.
