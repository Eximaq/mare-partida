# Party: gestão, viagens e loot

## Comportamento

A party mantém até quatro membros e existe independentemente do mapa. Sair de uma ilha ou voltar ao porto preserva o grupo; **Sair do grupo** continua sendo a ação que remove a associação. Voltar à ilha da atividade reúne o personagem à mesma sala, com os monstros e as recompensas já confirmadas preservados. **Voltar ao grupo** também faz essa reunião.

O capitão escolhe as funções **Tank, Mago, Suporte e DPS**, a política de alvos **variados, mesmo alvo ou menor vida** e o destinatário do loot da caçada. As funções orientam o automático com as habilidades que o personagem possui; não trocam sua classe nem acrescentam atributos. As táticas também se aplicam ao combate em grupo das Crônicas. O controle manual permanece disponível.

Cada membro controla sua opção de acompanhar automaticamente as viagens do capitão. Ela começa desligada, não pode ser alterada por outro jogador e não dispensa nível, conexão ou elegibilidade. Ao viajar pelo Arquipélago, o capitão leva os optantes elegíveis; os demais permanecem no mapa e na party. A gestão permite preparar outra viagem e obter confirmação manual. Desligar a opção revoga uma confirmação automática ainda pendente, preservando uma confirmação que o jogador tenha dado manualmente.

Voltar ao porto é uma ação individual. Quando ninguém permanece na atividade, a sala fica suspensa, sem gerar combate ou recompensas durante a ausência. Ao trocar o destino coletivo, a sala anterior é encerrada na mesma transação; membros que permanecem no mapa recebem entidades de combate solo com novas identidades, evitando reaproveitar o loot da sala antiga.

### Masmorras

Um participante da entrada original pode sair enquanto o chefe estiver vivo e retornar à mesma instância. O servidor reutiliza `runId`, `encounterId` e `spawnId`, preserva HP e recargas e não cria uma nova entrada. Quem estava fora quando o chefe morreu não recebe um baú retroativo. Quem já tem um baú pessoal pendente deve resgatá-lo antes de sair. Uma viagem individual não transporta outros participantes que ainda estejam na masmorra.

### Destino do loot

Os participantes elegíveis para XP dividem os Berry do monstro. Os bônus de facção e de navegador do destinatário original são aplicados uma vez antes da divisão. Unidades indivisíveis seguem um rodízio por abate. Sem participantes elegíveis, o autor recebe o total. Venda automática e roubo por talento continuam pessoais.

O destino escolhido recebe equipamentos, materiais e consumíveis gerados pelos abates da caçada. Ele precisa estar vivo, conectado, na mesma instância e dentro da distância de participação daquele abate. Quando não estiver elegível, o autor do abate recebe o loot. Itens que não cabem na mochila são enviados pelo Correio, respeitando a automação de venda/desmontagem configurada pelo destinatário.

XP, objetivos de abate, talentos pessoais e baús individuais mantêm suas regras e seus titulares. A morte compartilhada, a distribuição de XP, a entrega de itens e os recibos são confirmados juntos. Uma falha de persistência desfaz toda a transação.

### Pérolas

Todas as pérolas de nível 4 e 5, dos cinco atributos e de qualquer origem, são negociáveis. Isso cobre itens existentes, armazém, equipamento, sockets e correio pendente. Pérolas baixas conservam suas regras de vínculo. Liberar a pérola de um socket não remove um vínculo próprio do equipamento.

## Contratos e persistência

- `party.configure`: capitão define `targetPolicy` e/ou `lootMemberId`.
- `party.member`: capitão atribui `role` a um membro.
- `party.preferences`: o próprio membro define `autoFollow`.
- `party.rejoin`: reúne o solicitante à atividade elegível.
- Os snapshots incluem `group.targetPolicy`, `group.lootMemberId`, `members[].role`, `autoFollow` e `inActivity`.

`0133_party_management.sql` acrescenta os campos de gestão e promove apenas a assinatura de combate auditada da base, sem reiniciar HP, recargas, associação ou recibos. Assinaturas desconhecidas continuam bloqueadas. `0134_pearl_level4_trade.sql` normaliza os vínculos das pérolas e dos sockets existentes, preservando IDs, quantidades e recibos já concluídos. Ambas as migrações são reaplicáveis.

## Atualização do servidor

1. Atualizar frontend e backend para a mesma revisão, seguindo a rotina de implantação existente.
2. Instalar as dependências do lockfile e executar `npm run build`.
3. Executar a rotina de migração do ambiente, incluindo `0133_party_management.sql` e `0134_pearl_level4_trade.sql`, com a identidade de migração existente.
4. Reiniciar a API e seus workers para carregar os contratos e as regras de combate atualizados.
5. Conferir em duas sessões: gestão do capitão, opção individual de viagem, saída e retorno à sala, destino do loot e negociação de uma pérola de nível 4.

A publicação do frontend no GitHub Pages não atualiza o backend nem executa suas migrações. A interface depende do servidor atualizado para confirmar os novos comandos. Na implantação, preservar os registros de party, inventário e recibos; não recriar tabelas ou contas.

## Verificação

Com `TEST_DATABASE_URL` apontando para PostgreSQL **local e isolado**, os testes criam e removem seus próprios bancos:

```sh
npm run build
npm run typecheck
node --import tsx --test tests/foundation/party-management.test.mts tests/foundation/pearl-negotiability.test.mts
node --import tsx --test --test-concurrency=1 tests/integration/server-party-management.test.mts tests/integration/server-party.test.mts tests/integration/server-pearl-negotiability.test.mts tests/integration/server-chronicles.test.mts
```

Os cenários cobrem consentimento e permissões, viagens sem desfazer a party, reentrada na sala ferida, suspensão sem farm ausente, preservação da caçada automática, exclusão de modos incompatíveis, loot único com fallback e correio, baús pessoais, migrações repetidas e negociação de pérolas existentes e novas.
