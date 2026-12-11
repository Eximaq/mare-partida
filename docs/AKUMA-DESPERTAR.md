# Despertar das Akuma no Mi

Especificação implementada a partir do modelo aprovado em 11/12/2026.

## Experiência do jogador

Em **Personagem → Akuma no Mi → Coleção**, a ação **Despertar** substitui
**Ranks e Disponibilidade**, ao lado dos filtros de tipo. O contador informa
quantos modelos de fruta possuem todos os materiais para a próxima etapa real.
Ele desaparece quando não há fruta pronta, mas a ação continua acessível.

Frutas prontas sobem na lista, preservando a seleção e os filtros. O contador
continua global mesmo quando o filtro esconde uma fruta pronta. Ganhar ou gastar
Berry, mover materiais, reservar uma cópia em troca ou concluir uma evolução
atualiza requisitos, ordem e contador.

O painel mostra apenas as frutas possuídas, a etapa atual, os ganhos por
habilidade/passiva, os materiais necessários e as quantidades exatas em falta.
Valores fixos ficam recolhidos. As cores distinguem cópias (azul), Berry (dourado),
essência (violeta), ganhos/disponibilidade (verde) e falta de recursos (vermelho).
O texto e os ícones acompanham a cor.

O jogador pode consultar etapas futuras. Só a próxima etapa é executável;
consultar Tier 5 não permite pular etapas. A confirmação enumera o consumo e
preserva uma fruta base. Uma mudança de saldo revalida a operação. Ganhos
passivos que mantêm os requisitos válidos não fecham a confirmação.

## Progressão

Frutas dos ranks E, D, C e B usam Tier 1 a 5. A progressão pertence ao par
**personagem + ID exato da fruta**. Trocar, guardar ou vender uma cópia não
transfere o progresso para outro personagem. Apenas a fruta equipada aplica
seus bônus em combate.

As frutas A e S exibem exatamente:

> Em breve: despertar das Akuma no Mi de Rank A e S.

Elas não exibem custos nem antecipam poderes. O despertar de habilidades
especiais desses ranks permanece em standby.

| Etapa | Cópias extras | Essências | Berry E | Berry D | Berry C | Berry B |
|---|---:|---:|---:|---:|---:|---:|
| Tier 1 → 2 | 2 | 1 | 10.000 | 25.000 | 50.000 | 100.000 |
| Tier 2 → 3 | 3 | 2 | 20.000 | 50.000 | 100.000 | 200.000 |
| Tier 3 → 4 | 4 | 3 | 40.000 | 100.000 | 200.000 | 400.000 |
| Tier 4 → 5 | 5 | 4 | 80.000 | 200.000 | 400.000 | 800.000 |

O caminho completo consome 14 cópias extras e 10 essências. A base é preservada;
portanto são necessárias 15 cópias no total, incluindo a base. A taxa de sucesso
da evolução com requisitos válidos é 100%.

Cópias precisam ser do mesmo modelo, inclusive em frutas com modelos Zoan.
Cópias equipadas, bloqueadas, reservadas, anunciadas, pertencentes a outro
personagem ou no armazém não são consumidas. Uma base corretamente vinculada
ao personagem e suas cópias igualmente vinculadas podem evoluir. A identidade
dos itens é validada em todo o inventário para impedir consumo de duplicatas
com o mesmo ID.

## Bônus

| Tier | Dano de habilidades elegíveis | Utilidade e passivas elegíveis |
|---|---:|---:|
| 1 | Base | Base |
| 2 | +10% | +5% |
| 3 | +20% | +10% |
| 4 | +30% | +15% |
| 5 | +40% | +20% |

Todos os multiplicadores usam o Tier 1 como referência; não há crescimento
composto. O catálogo possui 30 frutas, 20 elegíveis e 148 parâmetros de
comparação. `awakening-catalog.js` é a fonte dos comparativos;
`awakening-system.js` contém custos, elegibilidade e multiplicadores.

Cooldowns, energia, durações de controle, alcance, quantidade de acertos,
invulnerabilidade e multiplicadores básicos das formas Zoan ficam fixos.
Mitigação de 30% da Beta continua fixa. Beri evolui a resistência passiva e
preserva a separação de 1,5 s, sem receber dano inventado.

Hoya aplica o fator adicional uma única vez no dano do Gênio, incluindo Majin
Saidan; a herança de 150% e o efeito original de 2× permanecem. Outros ataques
aplicam a evolução no orçamento ofensivo antes da armadura. Cura, proteção,
passivas e debuffs aplicam seu fator uma vez e guardam a intensidade quando
precisam sobreviver a um snapshot.

LV, XP e maestria não participam dessa progressão e não são apresentados para
Akuma no Mi. O campo genérico `level` de instâncias antigas permanece compatível
com o formato de inventário existente. Níveis de personagem e equipamento
continuam funcionando. Mercado e inspeção pública não mostram o Tier do
personagem consultante como propriedade negociável da fruta.

## Códice: registro das frutas aprimoradas

O Compêndio recebe **80 marcos de despertar**, além dos 30 registros base:
20 frutas dos ranks E–B × quatro tiers adicionais, totalizando **110 marcos**.
Registrar uma fruta aprimorada reconhece o maior Tier já alcançado pelo próprio
personagem e os marcos inferiores. A ação preserva a cópia e não cobra Berry,
essências ou outros materiais. É necessário possuir a fruta na mochila ou
equipada para registrar; guardá-la, vendê-la ou desequipá-la depois não remove
o registro nem seu bônus permanente.

| Marco registrado | Vida base adicional nesta etapa | Vida base acumulada da fruta | Força base acumulada |
|---|---:|---:|---:|
| Registro base / Tier 1 | +0,1% | +0,1% | +0,1% |
| Tier 2 | +0,1% | +0,2% | +0,1% |
| Tier 3 | +0,2% | +0,4% | +0,1% |
| Tier 4 | +0,3% | +0,7% | +0,1% |
| Tier 5 | +0,4% | +1,1% | +0,1% |

Os quatro novos marcos somam até **+1% de vida base por fruta elegível**. No
catálogo atual, todos os registros podem atingir **+23% de vida base e +3% de
força base**: os 3% originais e mais 20% de vida do despertar. A soma entra na
mesma parcela de vida base, sem multiplicar a vida fixa dos equipamentos nem
compor um percentual sobre o outro. Os efeitos próprios da fruta equipada
continuam sendo calculados separadamente.

Despertar não registra automaticamente no Códice: o jogador vê o novo marco
disponível e confirma o registro. Uma fruta já no Tier 5 pode registrar os
quatro marcos de uma vez. Repetir a ação não duplica o benefício e o registro
nunca regride. Frutas A/S conservam seus registros base, com despertar em breve.

O comando existente `fruit.register` mantém o payload `{itemId}`. O servidor
obtém o Tier real do personagem; o cliente não escolhe o Tier a conceder.
A migration `0138_fruit_compendium_tiers.sql` persiste o maior Tier registrado,
vinculado ao registro base e ao recibo transacional. O snapshot publica
`online.fruits.registeredTiers` e `compendiumTiersAvailable`, projetados para
`game.akumaCompendiumTiers` e `akumaCompendiumTiersAvailable`. Sem a migration,
o registro de Tier 1 continua funcionando; registros aprimorados aguardam sua
disponibilidade. Vida extra é aplicada no servidor e no modo local.

## Essência do Despertar

Item `awakening-essence`, definição **276**, anexado ao catálogo sem renumerar
itens existentes. Usa quantidade `qty`, pilha máxima 9.999, raridade Lendário,
ícone aprovado `assets/ui/awakening/essence.svg`. Pode participar de troca e
mercado; a venda ao NPC permanece bloqueada.

Cada participante elegível recebe um sorteio independente de **5%** na vitória
contra o guardião. Não há garantia, pity ou rerrolagem ao reconectar. A quantidade
abaixo só é entregue se o sorteio acertar:

| Guardião | Essências no acerto |
|---|---:|
| Benn Beckman | 1 |
| Bon Clay | 2 |
| Enel | 2 |
| Franky | 3 |
| Brook | 3 |
| Eustass Kid | 4 |
| Marco | 5 |

O sorteio é separado do material exclusivo e do fragmento de arma. Bônus de
drop da caçada não alteram a chance. A vitória e seu resultado, incluindo a
ausência de essência, são persistidos no recibo existente. A bolsa cheia usa
o mecanismo existente de correio.

## Autoridade e persistência

Comando: `fruit.awaken`, payload estrito `{fruitId, expectedTier}`. O cliente
adiciona o envelope existente de controle, `requestId` e versão do personagem.
O servidor deriva preço, materiais, dono e próximo Tier. Berry usa inteiros
exatos, inclusive acima de 2^53.

A migration `0137_fruit_awakening.sql` cria `mare_game.fruit_awakenings` e amplia
a ação permitida no ledger preservando as regras anteriores. Inventário,
Berry, Tier, versão, auditoria e recibo são gravados na mesma transação.
Replay retorna o resultado já confirmado; corrida de versões e falha tardia
desfazem a operação inteira.

O snapshot publica `online.fruits.awakening = {version:1, tiers, available}`.
ID ausente significa Tier 1. Sem a tabela, o estado retorna `available:false`
e o comando é recusado, sem falso sucesso ou débito. `online.reservedItemIds`
permite que a HUD exclua reservas reais; essa consulta não ocorre em cada frame.

No modo local de demonstração, o plano puro só substitui o estado depois da
gravação do save. Falha de armazenamento não consome recursos em memória. Uma
sessão online nunca cai para a operação local quando perde conexão ou controle.

## Integração e atualização

1. Aplicar as migrations aditivas **0137 e 0138** pelo procedimento existente
   do servidor.
2. Publicar backend e frontend do mesmo commit. O Docker inclui os dois módulos
   compartilhados e o build estático inclui regras, cliente, UI e CSS.
3. Verificar o snapshot disponível, evolução de uma fruta E–B, uma fruta A/S,
   falta de materiais e recebimento da essência por mochila/correio.
4. Registrar a fruta aprimorada no Códice e conferir o novo bônus permanente.

O runtime reconhece o hash do predecessor `ada5b32` sem reiniciar encontros,
recargas, HP, projéteis, monstros feridos ou recibos. Não há migração de um
antigo level de fruta para Tier: personagens sem progresso começam no Tier 1.

## Correções incluídas no mesmo PR

**Pilhas de itens.** A origem e os metadados de aquisição não separam itens
com as mesmas características. Isso inclui fragmentos de Akuma por rank,
fragmentos de arma/Haki/espada, pérolas e consumíveis como boosts de XP.
Identidade do catálogo, atributos, raridade, nível, potência, duração e vínculos
continuam sendo comparados. Itens bloqueados e reservados não são compactados;
equipamentos e frutas permanecem instâncias individuais. Os limites de cada
pilha e os formatos `qty`/`quantity` são preservados.

A forja usa quantidades: imbuir consome uma pérola e fundir usa cinco unidades,
inclusive de uma mesma pilha. Mochila, armazém, correio, mercado, trocas e
avisos de ganho reconhecem pilhas existentes. Caixas de pérolas verificam antes
do sorteio que qualquer resultado cabe; uma falha por capacidade não permite
rerrolar seletivamente. Saves locais normalizam os vínculos antigos de Impel
Down antes de juntar pilhas, preservando a negociação das pérolas de nível 4+.

**Novo patch.** O aviso “Novo patch · Ver no Jornal” permanece por 30 segundos.
Atualizações periódicas do mesmo patch não reiniciam o prazo. Um novo patch
recebe seu próprio prazo, e a leitura o dispensa imediatamente. O indicador
de patch não lido no Jornal permanece depois que o aviso temporário desaparece.

## Testes do recurso

- `tests/awakening-*.test.cjs`: plano, custos, identidade, vínculo, reservas,
  projeção, notificações, transporte e conservação de recursos.
- `tests/fruit-awakening-*.test.cjs`: consumidores reais de combate, PvP,
  persistência, offline e migração do encontro anterior.
- `tests/foundation/fruit-awakening-*.test.mts`: contrato do comando e Fighter.
- `tests/integration/server-fruit-awakening.test.mts`: transação PostgreSQL,
  1→5, replay, corrida, rollback, grants e migration ausente.
- `tests/integration/server-chronicles.test.mts`: sete guardiões, fronteira de
  5%, quantidades, correio e replay de acertos e falhas.
- `tests/awakening-ui-browser.cjs` e `tests/fruit-level-display-browser.cjs`:
  interação em Chromium, cores, desktop/celular, mudança de recursos e níveis.
- `tests/compendium-*.test.cjs` e
  `tests/integration/server-fruit-compendium-tiers.test.mts`: marcos, vida base,
  persistência, projeção, concorrência e rollback dos registros aprimorados.
- `tests/inventory-stacking.test.cjs`, `tests/forge-pearl-stacks.test.cjs`,
  `tests/pearl-box-stacks.test.cjs`, `tests/stack-*.test.cjs` e
  `tests/integration/server-cross-origin-stacks.test.mts`: pilhas, consumidores,
  negociação, capacidade e conservação de quantidades.
- `tests/patch-notification-browser.cjs`: prazo exato, polling, novo patch e
  leitura em desktop/celular.
- `tests/compendium-tier-ui-browser.cjs`: registro de Tiers, prévia de ganhos,
  estados indisponíveis, atualização por snapshot e ação visível no celular.

O workflow autoritativo executa os testes do recurso e os testes de navegador;
as integrações novas também entram no conjunto existente de PostgreSQL.
