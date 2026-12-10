# Chouchou: reconhecimento de compras anteriores

Chouchou pertence à conta. Cada compra confirmada de `vip-7d` ou `vip-30d` na loja de Kairoseki registra uma origem independente na mesma transação do débito e do recibo. O vencimento do VIP não invalida essa origem.

## Reconhecimento automático de recibos anteriores verificáveis

Antes desta integração, `spend_kairoseki` apenas atualizava saldo e `vip_until`. O comando `kairoseki.buy` não gravava o produto em texto no recibo, mas preservava o hash SHA-256 da intenção e a versão resultante. O formato auditado no código anterior é `JSON.stringify(["kairoseki.buy", expectedVersion, {product}])`; uma compra bem-sucedida incrementa a versão exatamente uma vez. O payload é estrito e contém apenas `product`.

A migração `0137_pets.sql` verifica separadamente os candidatos `vip-7d` e `vip-30d` contra esse hash. Exige identidade do personagem, ID do recibo, versão numérica válida e correspondência criptográfica exata do produto com a versão anterior. Recibos de outros produtos, hashes desconhecidos e versões incompatíveis não qualificam. Não se tenta recuperar arbitrariamente a intenção: compara-se a assinatura de duas mensagens conhecidas com a evidência imutável persistida pelo servidor.

As compras comprovadas recebem uma origem `vip_purchase` identificada pelo recibo exato, com produto, hash, data original e responsável `migration:0137_pets`. A migração invalida as versões dos personagens das contas contempladas. A varredura ocorre uma vez na migração; leituras, frames e ticks não percorrem o histórico de comandos. Reexecutar a migração não duplica origens nem reativa uma compra revogada.

## Casos em que o histórico ainda é insuficiente

A simples presença de um comando genérico da loja, de saldo ou de VIP ativo continua insuficiente. VIP gratuito por indicação também não qualifica. Se o recibo estiver ausente, usar outro formato histórico ou não contiver os campos necessários à verificação exata, a administração pode reconhecer uma compra antiga mediante comprovante confiável que identifique o produto e a conta. Não é necessário comprar novamente.

## Reconhecimento auditável

Use `tools/pet-vip-history.mts` com uma conexão administrativa explícita em `PET_ADMIN_DATABASE_URL`. O papel comum do servidor não tem permissão administrativa para esse procedimento. O script não modifica pagamentos, saldo de Kairoseki nem a duração de VIP.

```bash
node --import tsx tools/pet-vip-history.mts \
  --operation recognize \
  --account UUID_DA_CONTA \
  --source comprovante:IDENTIFICADOR_UNICO \
  --product vip-7d \
  --evidence 'Referência interna do comprovante validado e do produto VIP' \
  --operator IDENTIFICADOR_DO_ADMINISTRADOR
```

O direito, sua origem, o responsável, a evidência e a invalidação das versões de leitura são confirmados na mesma transação. A saída `committed:true` só ocorre depois do commit. Repetir a mesma origem e evidência não duplica o direito. Usar a mesma origem com dados diferentes resulta em conflito. Não inclua CPF, dados bancários, senhas, chaves de pagamento ou o conteúdo integral do comprovante na evidência; registre a referência interna verificável.

## Cancelamento comprovado

```bash
node --import tsx tools/pet-vip-history.mts \
  --operation revoke \
  --account UUID_DA_CONTA \
  --source comprovante:IDENTIFICADOR_UNICO \
  --evidence 'Referência interna da confirmação de cancelamento' \
  --operator IDENTIFICADOR_DO_ADMINISTRADOR
```

A revogação é um novo registro imutável, sem apagar a origem. Somente a origem informada é invalidada; outra compra válida preserva Chouchou. Se não restar nenhuma origem válida, Chouchou é desequipado dos personagens da conta. Repetir o reconhecimento de uma origem revogada não a reativa. Um novo comprovante válido deve ter sua própria origem.

As origens de compras feitas nesta versão usam `kairoseki:<character_id>:<request_id>`. Essas origens também podem ser revogadas pelo mesmo procedimento quando houver cancelamento comprovado. Consultas administrativas devem filtrar `account_pet_entitlement_sources` e `account_pet_entitlement_revocations` pela conta e pela origem exatas; o jogador recebe apenas seu estado de desbloqueio.

O repositório atual não contém uma operação de cancelamento de compra de produto VIP. `credit_confirmed_kairoseki` confirma recargas de moeda; a visão opcional `referral_payment_orders` é usada por relatórios e comissões e não vincula uma recarga à compra interna de um produto VIP. Por isso, um estorno genérico de recarga não revoga automaticamente Chouchou. Quando houver comprovação de anulação da compra VIP, a administração deve revogar a origem correspondente com o procedimento acima. Se um fluxo de cancelamento de VIP for acrescentado futuramente, ele deverá chamar `revokeVerifiedVipPurchase` na mesma transação, informando essa origem precisa.

O jogo atual permite um personagem por conta. O armazenamento do direito e a consulta de equipamento são de conta e já atendem a vários personagens se o produto liberar novos espaços futuramente; esta entrega não altera os limites de criação de personagens.
