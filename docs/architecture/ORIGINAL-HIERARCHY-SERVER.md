# Hierarquia e ranking autoritativos

> Estado consolidado posterior: [aceite integrado do servidor atual](FINAL-SERVER-ACCEPTANCE.md). As pendências e contagens abaixo registram o momento de cada incremento, não o estado atual agregado.

O modo online usa os títulos e requisitos de `hierarchy-system.js` no servidor e
mantém o painel original, com consulta das quatro facções e32 títulos. O modo de
demonstração e seus saves não são importados nem modificados.

`hierarchy.promote` aceita somente `expectedTier`. A sessão determina o dono;
controlador, versão, CSRF, rate limit e recibo são verificados pelo protocolo
comum. O backend consulta o nível persistido, avança exatamente um patamar e
registra título, versão e recibo na mesma transação. Promoções 2–5 exigem níveis
20/50/75/100. A promoção para o patamar 6 exige nível 135 e 15 Moedas do Comandante. A promoção para o patamar 7 exige nível 170 e 30 moedas. O patamar 8 aguarda um item futuro.

## Custos e estimativa de progressão

| Promoção | Nível do personagem | Custo anterior | Custo atual | Edições elegíveis partindo do saldo zero |
| --- | ---: | ---: | ---: | ---: |
| Patamar 5 → 6 | 135 | 3 | 15 | 15 |
| Patamar 6 → 7 | 170 | 6 | 30 | 30 |
| Total das duas | | 9 | 45 | 45 |

A Guerra dos Reinos começa aos sábados às 14h de Brasília e entrega uma moeda
pelo Correio por edição e personagem que participe efetivamente. A estimativa
considera presença nas atividades que dão direito à recompensa, resgate de todas
as cartas, nenhuma moeda em estoque e nenhuma troca. Assim, são 45 oportunidades
semanais consecutivas para as duas promoções. A 45ª edição ocorre 44 semanas
depois da primeira edição elegível. A data exata da promoção também depende do
nível exigido, da próxima edição em que o jogador puder participar e do resgate.
Como a moeda é negociável, comprar ou receber moedas de outros jogadores pode
reduzir o número de edições necessárias. A atualização altera somente a promoção
futura. Patamares conquistados, títulos, bônus e saldos existentes são preservados.

## Painel de Hierarquia

O painel usa as insígnias e placas existentes. A patente e o bônus permanente
aparecem no resumo, com o título selecionado para exibição em uma linha própria.
A promoção mostra o patamar seguinte, os requisitos de nível e o saldo disponível
sobre o custo. Moedas bloqueadas ou reservadas são informadas abaixo do saldo.
A trilha distingue por texto as patentes desbloqueadas, atual, próxima e bloqueadas.
O ranking por facção, o global e o das tripulações continuam no mesmo painel.

As capturas no Chromium usam o cliente real e respostas controladas do servidor.
O cenário tem 4 moedas disponíveis de um total de 15. As outras 11 estão
bloqueadas e não habilitam a promoção.

- [Desktop, 1366 × 900](../evidencias-hierarquia/desktop.webp)
- [Celular, 393 × 852](../evidencias-hierarquia/celular.webp)

## Contrato de servidor

O servidor consome somente moedas desbloqueadas da mochila e livres de reserva de troca. O saldo, o patamar, a versão e o recibo são transacionais. O replay utiliza o recibo original.

O multiplicador do maior patamar é aplicado na etapa final dos atributos, com controle dos tetos e cálculo de poder a partir do resultado. Os patamares de 1 a 8 concedem, na ordem, 1%, 2%, 4%, 8%, 10%, 15%, 20% e 30%. A seleção do título exibido é independente da progressão. A migração 0097 preserva os patamares existentes e continua impedindo a promoção para 8.


A `commander-coin` é um material empilhável e negociável, anexado ao fim do catálogo. Sua arte foi fornecida pelo proprietário como PNG RGBA de 1254 × 1254. O WebP integrado é sem perdas, com verificação de igualdade de todos os pixels RGBA. SHA-256 da fonte: 569316cc359440231ac4ea4527dde8b4360b762742b83f43a841d49e99324758.

`GET /v1/hierarchy/ranking` exige sessão de jogo e aceita apenas uma facção válida
opcional. Retorna até 10 personagens, por patente, poder e nível decrescentes,
com ID como desempate estável. A resposta tem somente ID público do personagem,
nome, facção, classe, nível, poder e patamar. O cliente online usa a mesma projeção visual pública e o mesmo recorte HD de Amigos. A consulta respeita a ocultação de equipamentos e capacete e é renovada enquanto o ranking estiver aberto. O retrato antigo continua sendo o fallback do serviço legado.
oficial da facção. Não recebe PNG/base64 nem expõe conta, e-mail, sessão, saldo,
atributos ou inventário. O endpoint legado de sincronização não é usado online.

`GET /v1/hierarchy/ranking?view=self` retorna a posição geral do personagem da
sessão, inclusive fora do Top 10. Meu Perfil consulta essa posição ao abrir a
Visão geral e oferece acesso à Hierarquia pelo próprio cartão. A ordenação é
compartilhada com o ranking público. A consulta retorna apenas a posição e usa
a conta autenticada para localizar o personagem.

O poder do ranking é uma projeção dos atributos/equipamentos/talentos permanentes
calculados pelo backend, atualizada na mesma transação das mutações e ao ler o
próprio personagem. Buffs temporários não alteram a classificação. O nível vem
diretamente da progressão. Personagens que ainda não inicializaram seu kit têm
poder0; a instalação existente recebe backfill calculado pelo backend. As
conquistas conservam seu limite de100000, separado do teto de1e9 do ranking.

Migração0027 cria estado e ledger de promoções, sem alterar as tabelas anteriores.
A role pode atualizar apenas patamar/poder e inserir eventos; não pode apagar
estado, alterar propriedade ou modificar/apagar o ledger. Não existem rotas de
concessão administrativa.

Testes: PostgreSQL descartável para promoção, nível, gates, concorrência, replay,
conta alheia, campos extras, CSRF, sessão revogada, limite/filtro/ordenação do
ranking, atualização do poder, rollback, privilégios e migração idempotente.
Navegador real usa fixture BFF para verificar o painel original, consulta,
promoção, persistência, desktop/mobile e save intacto. Essa fixture não substitui
os testes reais do banco nem representa novos testes no Supabase hospedado.

Instalação contínua atualizada após backup, com API/gateway parados. As44 tabelas
anteriores mantiveram hashes idênticos; permanecem quatro contas e três
personagens. O backfill só criou a projeção de poder/título inicial. HTTPS,
recursos públicos e recusa401 sem sessão foram verificados após reinício.
