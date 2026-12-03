# Indicações de amigos

A HUD online abre **INDICAR** junto a BETA e COBY. O servidor usa a origem configurada do jogo para montar o link `/online/?ref=<código>`. O cadastro mantém o código na aba durante a navegação. A comprovação da indicação é selada pelo servidor e vinculada ao e-mail verificado da conta criada no provedor. Contas já existentes mantêm seu vínculo original.

A migração `0096_friend_referrals.sql` gera um código público aleatório por conta. O vínculo é registrado na primeira sessão verificada, antes mesmo da criação do personagem. O inventário entrega o Boost de Drop no fluxo de inicialização da mochila, com a entrega registrada na mesma transação. O consumível tem vínculo de conta e usa o efeito normal de Drop. Cada unidade ativada acrescenta uma hora conforme a regra existente.

A progressão autoritativa registra a primeira chegada ao nível 20 por conta convidada. A HUD consulta `GET /v1/referrals`, separa inscritos de qualificados e envia `referral.claim` pelo protocolo normal de comandos. Os marcos são cumulativos.

| Qualificados | Entrega |
| --- | --- |
| 5 | Sete dias de VIP adicionados ao período vigente |
| 10 | 20 fragmentos de arma épica, com o vínculo já exigido por esse item |
| 20 | 20 fragmentos de Akuma no Mi Rank C |

Os recibos de resgate pertencem à conta e são gravados na mesma transação da concessão. Com mochila cheia, o resgate de fragmentos pode ser repetido após liberar um espaço. A montagem dos itens completos continua na Forja.

Para disponibilizar a funcionalidade em um ambiente online, aplique a migração antes de subir o servidor atualizado e publique o cliente online da mesma revisão. O preview estático pode ser gerado com `python tools/build_pages.py`.

A regressão em `tests/integration/server-referrals.test.mts` usa PostgreSQL isolado e o provedor sintético do projeto. Execute `npm run build` e então `node --env-file-if-exists=.env.test.local --import tsx --test tests/integration/server-referrals.test.mts`.
