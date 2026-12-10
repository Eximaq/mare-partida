# Sistema de mascotes — PR #518

Implementação integrada à branch de arte `art/pets-hd-catalogo-animado`. A entrega
permanece em rascunho; não inclui merge, execução de migração em produção nem
publicação do jogo. A aba se chama **Mascote** e está em **Personagem > Mascote**.

## Regras finais

Os parâmetros de desbloqueio são exatamente os informados pelo proprietário.
O nível é um mínimo de elegibilidade, não uma promessa de resgate nesse nível.
O relatório de balanceamento é informativo e não altera estes valores.

| Mascote gratuito | Nível mínimo | Poder permanente mínimo | Atributo principal | Cartaz em Berry | Nível da tripulação |
| --- | ---: | ---: | ---: | ---: | ---: |
| Den Den Mushi | 35 | 10.000 | 150 | 900.000 | 2 |
| Hattori | 70 | 30.000 | 275 | 1.750.000 | 4 |
| Suu | 100 | 15.000 | 400 | 3.500.000 | 6 |

Nível e poder são obrigatórios. Dos outros três objetivos, é preciso cumprir
**pelo menos dois**. O resgate é gratuito, permanente, independente dos outros
mascotes e recalculado no servidor. Cartaz não é saldo de Berry; nenhum desses
valores é consumido. Sair da tripulação ou trocar equipamentos depois do
desbloqueio não remove o mascote.

O atributo principal usa o catálogo de classes: a melhor alternativa entre
Força/Destreza para as três classes físicas que permitem ambas, Destreza para
Assassino, Vitalidade para Ciborgue, Inteligência para Mago e a soma de
Inteligência e Espírito para Curandeiro. A derivação dos objetivos exclui mascotes, estado
temporário de combate e prévias do cliente.

### Catálogo e passivas

| ID | Nome | Rank | Passiva do equipado | Aquisição |
| --- | --- | :---: | --- | --- |
| `den_den_mushi` | Den Den Mushi | D | +5% de Berry base individual de monstros da caçada normal | Objetivos |
| `chouchou` | Chouchou | D | +5% de XP base individual de monstros da caçada normal | Compra confirmada de VIP na conta |
| `gonbe` | Gonbe | C | +5% de velocidade de deslocamento | 20 fragmentos de Gonbe |
| `hattori` | Hattori | C | +3 pontos percentuais de crítico | Objetivos |
| `suu` | Suu | B | +8% de Força e Inteligência | Objetivos |
| `karoo` | Karoo | B | +3 pontos percentuais de esquiva | 20 fragmentos de Karoo |
| `kung_fu_dugong` | Dugongo Kung-Fu | A | +10% de defesa | 20 fragmentos de Dugongo Kung-Fu |
| `salome` | Salome | A | +0,10 no multiplicador de dano crítico; 1,65 passa a 1,75 | 20 fragmentos de Salome |
| `komachiyo` | Komachiyo | S | +16% de vida máxima | 20 fragmentos de Komachiyo |
| `onimaru` | Onimaru, somente raposa | S | −15% de dano de inimigos PvE; −10% no PvP | 20 fragmentos de Onimaru |

**Onimaru é a exceção de PvP expressamente confirmada pelo proprietário.** Os
demais efeitos ficam desativados em contextos PvP autoritativos, inclusive
duelo, Coliseu, God Valley e Guerra dos Reinos. A aparência continua visível.
Gonbe também atua na exploração; não altera ataque, recarga ou relógio da
simulação. Os tetos existentes de crítico e esquiva não foram elevados.

Só o mascote equipado concede efeito. Rank e quantidade de desbloqueios não
somam atributos. A coleção não usa slots de equipamento nem vagas da mochila.
Não existem nível de pet, vínculo, alimentação, desgaste, reprodução,
equipamentos próprios ou bônus de coleção.

### VIP e histórico

Chouchou é um direito permanente da conta, criado na mesma transação da compra
confirmada de `vip-7d` ou `vip-30d` com Kairoseki. Saldo, recarga, cobrança
gerada, VIP promocional, indicação e mera presença de VIP ativo não concedem o
direito. Expiração normal não o remove. Repetição ou renovação não concede
fragmentos nem multiplica a passiva.

A migração reconhece recibos antigos quando o hash persistido comprova o
produto VIP exato e a versão confirmada. Comandos genéricos sem essa prova não
são presumidos como compra. Históricos restantes têm procedimento
administrativo auditável, sem exigir recompra. Cada compra é uma origem
independente: revogar uma delas preserva outra compra válida. O runtime não
pode escrever reconhecimentos administrativos nem apagar o histórico.

Consulte [PET-VIP-HISTORY.md](../PET-VIP-HISTORY.md) para o procedimento, a CLI e
a verificação criptográfica. Não há alteração de provedor de pagamento ou
implementação de cobrança externa. Como não existe um cancelamento de produto
VIP no repositório atual, a anulação comprovada é registrada por essa operação
administrativa específica; estorno genérico de recarga não é tratado como
cancelamento automático do produto.

### Fragmentos

Os seis materiais foram acrescentados nos índices **276–281**, preservando
integralmente os índices anteriores. IDs: `pet_fragment_gonbe`,
`pet_fragment_karoo`, `pet_fragment_kung_fu_dugong`, `pet_fragment_salome`,
`pet_fragment_komachiyo` e `pet_fragment_onimaru`. São empilháveis, vinculados
ao personagem e não negociáveis. Não possuem atributos de equipamento.

**As fontes de obtenção permanecem a definir.** Não foram criados drops,
preços, eventos ou distribuição de demonstração. A receita funciona com uma
concessão autorizada de materiais válidos, exigindo exatamente 20 da espécie.
Itens bloqueados ou reservados não são utilizáveis; a HUD separa o total do
utilizável. As pilhas elegíveis são somadas e o armazém não é consumido.

Consumo, desbloqueio, evento de inventário, versão e recibo pertencem à mesma
transação. Se já estiver desbloqueado, não há novo consumo. O bloqueio do
personagem e a idempotência de comandos protegem pedidos simultâneos, reenvios
e recuperação de resposta perdida.

## Integração e persistência

- [pet-rules.js](../../pet-rules.js): catálogo, requisitos e derivação central de efeitos; adaptador CommonJS em `pet-rules.cjs`.
- [pets.ts](../../apps/game-server/src/characters/pets.ts): propriedade, objetivos, fragmentos, contexto e equipamento autoritativos.
- [pet-rewards.ts](../../apps/game-server/src/characters/pet-rewards.ts): frações de recompensa e adição sobre a base elegível individual.
- [0135_pets.sql](../../apps/game-server/migrations/0135_pets.sql): coleção, equipamento, auditoria, origens de VIP, revogações e frações; migração aditiva.
- [pet-ui.js](../../pet-ui.js) e [pet-hd.css](../../pet-hd.css): coleção, filtros, detalhes, ações e estados do servidor.
- [pet-renderer.js](../../pet-renderer.js): acompanhamento visual, cache, animações e integração com a ordenação por profundidade.

A troca usa o bloqueio de combate existente. Na caçada, a mensagem orienta
pausar e encerrar o combate. Reequipar o mesmo mascote não reaplica efeitos.
Mudanças de máximos preservam HP/energia absolutos e apenas limitam valores
acima do máximo novo. A troca de Gonbe durante deslocamento permitido amostra
a posição anterior e continua o caminho na velocidade nova, sem teleporte ou
extensão do prazo de movimento.

O dano recebido de Onimaru é reduzido uma única vez, antes de escudos, absorção
de mana e decisões de letalidade. Imunidades continuam valendo. Custos
voluntários de habilidades não passam por esse caminho. Os testes cobrem
Immortal, Escudo de Energia, Anjo Guardião e Arquimago.

XP e Berry dos mascotes usam somente monstros da caçada normal do Mapa do
Arquipélago. Em party, a base é a parcela do personagem. VIP, boost, tripulação
e facção não são multiplicados novamente pelo pet. A fração fica no servidor,
e Berry permanece limitado a 1.000 por abate; crédito barrado pelo teto é
descartado. Não há nova rotina offline nem aplicação a vendas, missões, mercado,
profissões, eventos ou PvP.

O servidor publica o ID equipado no estado do dono. Não cria entidade de
combate ou posição de pet por frame. Acompanhantes não têm colisão, seleção,
recursos ou ações ofensivas. Ocultação legítima do dono, morte, viagem e
desconexão removem ou reposicionam a representação sem deixar objetos órfãos.

## Evidências e limites

- [Balanceamento](BALANCEAMENTO.md): 168 builds intermediárias, sete classes e quatro facções; 252 percursos de Impel com motor real. Mantém todos os parâmetros originais.
- [Visual e desempenho](../MASCOTES-VISUAL-E-DESEMPENHO.md): arte preservada, 4.468 frames comparados, cache e benchmark de 20/40 acompanhantes.
- [Auditoria das falhas legadas](LEGACY-BASELINE-AUDIT.md): comparação reproduzível com o código original do PR.
- [Evidências selecionadas](evidence/README.md): capturas e resultados compactos, com a origem e os limites de cada cenário.

Os testes PostgreSQL usam contas locais descartáveis; as capturas de HUD usam
fixtures de interface. A demonstração visual com dois observadores reproduz
estados exportados de duas sessões autenticadas locais. Não representa
produção nem medição de latência entre computadores. O benchmark mede o
componente de mascotes, não o FPS total do jogo. A validação de celular usa
viewports de navegador, não um aparelho físico.

### Execuções

| Verificação | Resultado observado |
| --- | --- |
| Foundation do projeto | 510/510 testes na execução ampla |
| Integração PostgreSQL de mascotes, VIP, fragmentos e recompensas | 22 testes únicos aprovados; inclui worker real de party e BFF/cliente autenticados |
| Navegador com página completa | Menu, consulta antes do desbloqueio, resgate, equipar/desequipar, reconexão, desenho do próprio pet e celular aprovados |
| HUD isolada com renderer e arte reais | 1440×900, 390×844 e 320×700 aprovados |
| TypeScript e build do servidor | Aprovados |
| Build estático completo | Tentado; bloqueado pelo checkpoint original de equipamentos ausente no checkout parcial |
| Suíte legada ampla | Execução inicial 80/96 arquivos; não apresentada como integralmente verde |

A auditoria das 15 falhas restantes, após adaptar o append do catálogo, fez 30
execuções lado a lado. Quatorze saídas foram idênticas ao baseline. A fixture
Alubarna recebeu as novas dependências de apresentação e passou 7/7 em ambos.
Falhas anteriores e testes bloqueados por arquivos originais ausentes não
foram declarados aprovados.

O bloqueio do build estático é
`docs/native-hd/editable-female-equipment/checkpoint-2026-11-18/manifest.json`.
Esse checkpoint do baseline tem 25 arquivos e 90.155.490 bytes, incluindo
pacotes de arte anteriores, indisponíveis nesta hidratação. Os quatro
exportadores exigidos foram recuperados e conferidos pelo SHA original;
o builder permaneceu intacto e o `dist` parcial não foi apresentado como
pacote validado. A seleção e a inclusão dos assets de mascotes foram verificadas
pelos testes de distribuição e pelo navegador.

Para a futura instalação, executar a migração 0135 com o procedimento normal
do projeto antes de ativar cliente/servidor deste commit. Os grants estão no
arquivo de migração e em `infra/postgres/grant-auth.sql`. O PR não executa essa
operação automaticamente. Revisar os checks do commit exato antes de qualquer
merge ou publicação autorizada posteriormente.
