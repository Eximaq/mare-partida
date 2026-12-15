# Central da equipe do Kaizoku Idle

A central usa o botão de equipe já existente na versão online. O modo local de teste do jogo continua separado. O módulo de equipe do servidor online é distribuído fora da árvore de fontes da main. Para evitar substituir rotinas da VPS por código de outra versão, `assemble.py` confere o SHA-256 do módulo de origem, injeta apenas as leituras de `reports.mjs` e verifica que as operações de escrita ficaram intactas. Se o arquivo de origem mudar, revise o adaptador antes de gerar uma entrega.

A API é retrocompatível com o filtro `onlineOnly`. As listas usam a sessão e o cargo consultado no servidor em cada pedido. Os relatórios requerem DEV e a permissão já existente em `economy_developers`. Os itens respeitam a ficha, a proteção da mochila e a lista de itens que a equipe pode enviar. Atualize a API antes de publicar o JS e o CSS versionados no HTML online.

## Leitura dos dados

- Jogadores conta personagens. Uma conta com dois personagens contribui duas vezes nessa tela.
- Convites conta contas cadastradas com uma indicação gravada em `account_referrals`, mesmo antes de criar personagem. Os filtros de data usam o cadastro e a coluna de compras considera todo o histórico da conta. Não há contagem de cliques.
- Pagamentos mostra pedidos do pacote de apoiador e recargas de Kairoseki. O total bruto usa o valor salvo no pedido, contando pacote com pagamento registrado fora de revisão e recarga creditada. O filtro usa a confirmação quando disponível e a criação nos demais casos. Pagadores conta contas distintas. As datas seguem o horário de São Paulo. A tela não faz conciliação bancária, estornos ou chamadas ao provedor.
- A busca aceita nick e UUID. Os relatórios não enviam e-mail, documento, dados do pagador, QR nem credenciais ao navegador.

## Testes locais

Instale em uma pasta descartável da execução `@electric-sql/pglite@0.6.3`, `zod@4` e Playwright com Chromium. Aponte `NODE_PATH` para as dependências, `QA` e os diretórios temporários para a pasta da execução. Defina `BENCH_CHROME` se o binário estiver em outro local.

```powershell
python -B tools/staff-hub/assemble.py "$env:QA/api-staff-panel.js" "$env:QA/new-staff.mjs"
node --check "$env:QA/new-staff.mjs"
node --check staff-panel.js
node tools/staff-hub/test.cjs "$env:QA/new-staff.mjs"
node tools/staff-hub/browser.cjs
```

O teste SQL usa PostgreSQL em memória. Sem argumento executa apenas os testes dos auxiliares. Com o módulo montado testa também o diretório, perfis e guardas da API. A navegação usa registros fictícios e intercepta todas as ações administrativas.
