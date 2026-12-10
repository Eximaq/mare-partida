# Akuma, fragmentos, Coliseu e Impel Down — 10/12/2026

## Escopo e base

Correções solicitadas pelo proprietário: uso de habilidades antes do cooldown, fragmentos do mesmo rank de origens diferentes, efeitos das frutas, demora na entrada do Coliseu e caçada automática pausando em Impel Down.

Base remota conferida: `2b64069a86d46f2535c0bbb08efa83d9d88b6177`. Os ranks do catálogo são E, D, C, B, A e S. A confirmação do proprietário foi empilhar por rank, independentemente da origem; ranks e vínculos diferentes continuam distintos.

## Causas e correções

| Área | Causa reproduzida | Comportamento corrigido |
| --- | --- | --- |
| Jiki/Hoya | Soltar a carga ou dispensar o gênio podia ficar na fila enquanto o efeito expirava. A execução posterior tratava essa intenção como uma nova ativação, sem novo custo ou cooldown. | A continuação fica vinculada à instância original pelo início do efeito; se ela já terminou, a intenção não cria outro poder. |
| Cooldown na HUD | O vencimento vinha do servidor, mas a contagem das frutas usava o relógio civil do computador. | A contagem usa o timestamp do servidor e o tempo monotônico decorrido, assim como a poção. Reduções legítimas da build e custos permanecem iguais. |
| Fragmentos | O empilhamento genérico não incluía Akuma e alguns drops exigiam a mesma origem. Capacidade era verificada antes de juntar as pilhas. | Fragmentos compatíveis juntam por rank na mochila/armazém; origem deixa de separar a pilha. Operações validam capacidade depois da consolidação. |
| Animações | Uma falha de imagem ficava retida no cache; efeitos curtos terminavam entre snapshots; a apresentação do gelo misturava relógios; os acertos Neko não projetavam as garras online. | Cache compartilhado recupera falhas com espera crescente; histórico confirmado preserva efeitos curtos; Hie respeita a duração confirmada; Neko projeta as garras aprovadas a partir do dano confirmado. Ver levantamento visual separado para os quadros e estilos. |
| Coliseu | Atualização do snapshot/lista bloqueava o uso do recibo já confirmado; poses eram preparadas em série; candidatos eram consultados em grupos pequenos. A preparação concorrente ainda expôs uma evicção de pose pendente. | Recibo inicia a leitura do replay imediatamente; novas escritas aguardam reconciliação. Até quatro poses preparam em paralelo, sem expulsar poses pendentes. Perfis de candidatos usam grupos de até 32. |
| Impel Down | A recuperação de um atraso do worker superior a dois segundos preservava auto apenas nas caçadas do arquipélago. | Preserva auto em um andar válido de Impel com o mesmo controle autorizado. O intervalo perdido não gera golpes ou recompensas retroativos. |

Não há evidência nesta investigação que identifique um jogador específico como trapaceiro. A corrida de Jiki/Hoya e a divergência de relógio são defeitos demonstrados pelo código/testes; reduções previstas pela build continuam válidas.

## Invariantes de inventário e combate

- Mantidos IDs do catálogo, índices de itens, chaves de save, custos, fórmulas de dano e cooldowns base.
- Fragmentos mantêm o campo legado `quantity` e o limite de 9.999 unidades por pilha; o excedente permanece em outra pilha.
- Reservas de troca, bloqueios, vínculo ao personagem e divisões explícitas são respeitados. Fragmentos continuam sendo negociados como lote inteiro, usando dividir pilha antes da oferta quando necessário.
- Pilhas persistidas antigas consolidam na próxima escrita normal do inventário ou ação de juntar. Não é necessária uma migração em massa.
- O histórico informativo de origens continua limitado ao schema existente. Recibos autoritativos de recompensa e deduplicação não são removidos.
- Pausa explícita e controle substituído continuam desligando a caçada. Não foi ampliada a autorização de combate offline nem o prazo de sessão.
- O runtime reconhece exatamente o hash da batalha da base verificada (`53803e0f…6511f4`) para preservar o encontro ao atualizar. Hashes desconhecidos não são aceitos silenciosamente.

## Evidência de validação

- Build TypeScript do servidor/shared e typecheck passaram.
- Foundation passou 500/500 na rodada geral. A mudança visual final é coberta novamente pelos testes dirigidos de arte e compatibilidade; não se afirma uma segunda rodada completa depois dela.
- Integrações com PostgreSQL isolado: fragmentos e consumidores 42/42; frutas 7/7; Impel 14/14; seleção de adversários 7/7; combate Coliseu 8/8; recuperação HTTP de recibo 1/1.
- O caso com 33 adversários preservou os mesmos cinco candidatos autorizados e reduziu as consultas pesadas de perfis de dez para no máximo três. Isso mede consultas, não promete uma latência de produção específica.
- Chromium real: renderer Dressrosa/Luffy/Coby em 1366×900 e 390×844; fluxo da HUD em 1440×1000 e 390×844; combate Phoenix/Mera em computador/celular. Entrada, pausa, velocidade, replay, histórico, encerramento e ausência de nova cobrança foram verificados. Sem erros de página ou respostas HTTP malsucedidas nessas rodadas finais.
- O levantamento visual executa casts reais das 30 frutas/65 habilidades e verifica imagens, limites dos recortes e recuperação de uma falha HTTP intencional. A fixture é local e isolada; não é uma sessão autenticada no servidor público.

### Limitações observadas

O checkout local foi recomposto a partir de fontes e arquivos exatos da base, sem baixar todos os recursos HD do repositório. O build integral de Pages parou na ausência do checkpoint `docs/native-hd/editable-female-equipment/checkpoint-2026-11-18/manifest.json` e seus arquivos associados. Não foram removidas validações para contornar essa ausência.

A rodada geral legacy terminou com 93 de 119 arquivos aprovados. Dois outros arquivos de arte passaram depois da restauração dos JSONs correspondentes. As falhas restantes incluem recursos/ferramentas ausentes do checkout parcial e oito conjuntos de fixtures/comportamento já reproduzidos na base. Essa rodada não representa aprovação integral da suíte legacy; as regressões dirigidas desta entrega foram executadas separadamente.

Fixtures antigas de nível/reserva, schema de migração de frutas, pausa por controle e cadeia de hashes foram corrigidas somente depois de reproduzir a divergência na base e confirmar a regra atual. Asserções de preservação e idempotência foram mantidas. O mock de recompensas foi atualizado para reconhecer a consulta real de reservas.

## Aplicação da atualização

As correções de cooldown, pausa e concessão de fragmentos exigem o servidor atualizado. Carregar somente o frontend não corrige essas regras autoritativas. Publicar servidor e frontend da mesma revisão, mantendo as migrações normais já existentes no projeto. Esta entrega não adiciona SQL de migração nem executa alteração no banco de produção.

Depois da publicação autorizada, conferir em conta de teste: juntar fragmentos de duas origens; lançar/soltar Jiki no limite da carga; dispensar Hoya; trocar de mapa sem reiniciar cooldown; caçar em Impel; entrar no Coliseu e rever pelo histórico. Não repetir um desafio para tentar recuperar um recibo já confirmado.

O estado de PR, checks, merge e publicação deve ser consultado no GitHub. Testes locais e criação de PR não significam deploy do servidor público.
