# Tripulação: profissões, missões e navio

## Interface e fonte de dados

`crew-ui.js` mantém o controlador existente da tripulação e exporta `contracts` e
`bindContracts` para o Quadro de Contratos. As duas entradas consomem o mesmo DTO
profissional do servidor. Navegar entre objetivos, escolher uma prévia ou trocar
de painel não concede XP nem cria uma profissão paralela.

`crew-workspace.css` organiza Visão geral, Missões, Profissão e Navio dentro da HUD
existente. No desktop, detalhes e resumos dividem o espaço. No celular, subpainéis
e paginação dão acesso ao mesmo conteúdo sem empilhar toda a tela. As abas
principais continuam horizontais. Os estilos são limitados aos modos de
tripulação e contratos profissionais.

A escolha de profissão mostra as cinco artes existentes, o benefício máximo e
uma confirmação separada. A profissão é permanente e acompanha o personagem ao
sair da tripulação. O benefício coletivo utiliza o maior nível profissional entre
os membros atuais, limitado pelo nível da instalação correspondente. A interface
identifica o membro, o nível pessoal e o limite aplicado; não elege um profissional
novo nem altera a regra de cálculo.

As descrições de caçadas e chefes informam entre parênteses o nível, mapa ou tipo
de encontro realmente aceito pela regra do servidor. Evitar a palavra isolada
“elegível”, que não explica o objetivo ao jogador.

## Tarefa diária da profissão

**Personagem → Minha Profissão** reutiliza a escolha permanente e o progresso
profissional, acrescentando um minigame diário específico de cada ofício. A
conclusão dá 50 XP profissional além dos contratos semanais, respeita o teto do
nível 10 e renova às 00h de Brasília. O servidor confirma o recibo antes de
remover a pendência. Consulte [as regras e a integração dos cinco minigames](PROFESSION-DAILY-MINIGAMES.md).

## Nome e bandeira

O capitão encontra **Mudar nome** e **Mudar bandeira** no cabeçalho da tripulação.
Cada alteração custa **5 Kairoseki do saldo pessoal do capitão**, informados no
editor e na confirmação. A sigla permanece fixa. O editor usa os custos enviados
em `crew.identityCosts`; o callback `premiumBalance()` fornece a carteira atual
sem alterar ou antecipar o débito no cliente.

O novo nome tem prévia antes da confirmação. O desenho começa com a bandeira
atual, mantém desfazer/refazer e mostra a bandeira no próprio navio. Em telas
estreitas, **Desenho** e **No navio** alternam o conteúdo sem empilhar os painéis.
Cancelar devolve o jogador à aba anterior e ao controle que abriu a edição.

Rascunhos permanecem durante consultas periódicas e erros. Nome sem mudança,
bandeira vazia ou igual à atual, saldo conhecido insuficiente e perda de
permissão bloqueiam a confirmação. O envio desabilita os controles e uma
confirmação antiga não pode aplicar uma edição em outra tripulação. A interface
consulta novamente o servidor após sucesso; não modifica a carteira localmente.

Os comandos `crew.rename { name }` e `crew.flag { flag }` exigem capitão e
descontam 5 Kairoseki dentro da mesma transação da alteração e do recibo
idempotente. Editar não exige VIP. Nome é normalizado em NFC e espaços, mantém
limite de 3–32 caracteres e unicidade sem distinguir maiúsculas/minúsculas.
Edições sem mudança, nomes em uso, falta de saldo ou qualquer falha posterior
não geram cobrança. IDs, sigla, membros, missões, XP, elo e tesouraria permanecem.

`tests/crew-identity-browser.cjs` exercita os componentes reais com respostas de
API demonstrativas, incluindo cancelamento, confirmação, duplo clique, erro,
permissão e desktop/celular em retrato e paisagem.

## Navio

`crew-vessel.js` compõe os cinco cascos existentes com seis instalações visuais
independentes, cada uma com cinco estágios. Os 30 módulos WebP ficam em
`assets/ui/crew/ship/`; o manifesto documenta dimensões, posição e origem.
A cena usa a bandeira real da tripulação e compara a situação atual com o próximo
nível da instalação selecionada. A prévia não faz obras nem consome Berry.

A identidade ocupa todo o tecido das velas nos cinco cascos. O desenho mantém
sua proporção nas velas principais; a cor predominante da borda da bandeira
completa o tecido e as transparências. Se a borda for transparente, a cor vem
do próprio desenho. Mastros, cordas, casco e sombreado continuam usando a arte
original. As máscaras `ship/sails-1.svg` a `sails-5.svg` derivam somente dos pixels
de tecido e registram o SHA-256 do PNG de origem. Após alterar um casco, regenere
com `node tools/build-crew-sail-masks.cjs` e confira novamente a composição.

As aparências Clássico, Corsário e Naval são cosméticas. `crew.appearance` recebe
`{ appearance: 'classic' | 'corsair' | 'naval' }` e exige capitão. A coluna
`ship_appearance`, criada pela migração 0103, começa em `classic` para tripulações
existentes. A ação não altera atributos, capacidade ou progresso.

## Loja

O Fragmento de Akuma Rank C exige **Armazém Comercial nível 3** e continua custando
**100 Moedas de Contribuição**. O DTO expõe `group.shop.rankC` com nível atual,
requisito e desbloqueio. O servidor verifica novamente a instalação dentro da
transação de compra e devolve `crew_shop_level_required` antes de qualquer débito
quando o requisito não foi atingido. Resgatar moedas já ganhas continua permitido.

## Guerra dos Reinos

Eventos em andamento consultam nome e bandeira atuais na apresentação, inclusive
das tripulações adversárias. A consulta não reescreve territórios, participantes
ou o estado persistido da batalha. Edições encerradas mantêm a identidade
registrada no evento.

- Missão coletiva: uma edição com participação efetiva, 200 XP de tripulação e
  10 Moedas de Contribuição para cada participante efetivo.
- Contrato profissional `war`: uma participação, opcional, até 200 XP dentro do
  teto semanal existente de 1.000 XP. Não aumenta o teto.
- Valem os registros de dano, apoio efetivo, defesa ou disputa de território que
  o evento já usa para a Moeda do Comandante. Apenas entrar não completa a missão.
- O crédito coletivo usa a tripulação registrada no evento. Sair ou mudar de
  tripulação não transfere a recompensa para outra.
- O settlement tenta o advisory lock de personagem antes de bloquear linhas,
  pula atores ocupados e limita cada lote a 12 destinatários. Recibos por edição
  e personagem impedem duplicação, com um avanço por edição e tripulação.

A migração 0104 amplia os tipos de missão e os respectivos ledgers. Edições já
encerradas recebem apenas a marca de processamento, sem novos prêmios
retroativos. O objetivo opcional é acrescentado ao ciclo profissional atual
preservando os objetivos sorteados, seus contadores e o XP já recebido.

## Verificação e implantação

Testes específicos:

```sh
node --test tests/crew-vessel.test.cjs tests/crew-elo-ui.test.cjs
node tests/crew-workspace-browser.cjs
node tests/crew-identity-browser.cjs
node tests/crew-sails-browser.cjs
node tests/rebrand-social-layout-browser.cjs
npm run typecheck
npm run build
python tools/build_pages.py
```

`tests/integration/server-crew-shop-appearance.test.mts` verifica bloqueio e compra,
permissões, migração e ausência de débito em falhas. `server-crew-war-missions`
verifica participação, repetição, troca de tripulação, XP máximo e lotes com
14 participantes e personagem ocupado. Executar esses testes com PostgreSQL
descartável, conforme a infraestrutura de integração do repositório.

`tests/integration/server-crew-identity.test.mts` cobre custo, capitão, repetição,
concorrência de nomes, consultas atualizadas, rollback após falha e compatibilidade
com banco antigo. `tests/foundation/crew-identity-command.test.mts` rejeita campos
extras de preço, sigla e autoridade nos novos comandos.
`tests/integration/server-crew-identity-presentation.test.mts` verifica a
identidade atual nos eventos em andamento e a preservação das edições encerradas.

O teste do navegador usa os componentes reais e DTOs demonstrativos, sem conta
nem transações de produção. Suas capturas não comprovam implantação do servidor.
O workflow `crew-elo.yml` inclui o compositor e a interface compartilhada.

Aplicar as migrações pendentes, incluindo **0103/0104** e
**0123_crew_identity_changes.sql**, antes de iniciar o novo backend. A 0123 mantém
a sigla imutável, libera somente nome e bandeira no papel do serviço e preserva
os registros existentes; reaplicá-la não reinicia identidades ou progresso.
Publicar Pages entrega os recursos estáticos; isso não comprova por si só que
banco e processo do servidor online foram atualizados.
