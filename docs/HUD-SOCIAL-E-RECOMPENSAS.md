# HUD social e recompensas

Base `cfd0a1d2`. A atualização reaproveita o anúncio BETA do PR #404, o chat Geral do PR #408 e as regras de canais de 24 pessoas do PR #271. Os canais usam as reservas ligadas à sessão do personagem. A janela em vidro preto tem linhas de ocupação, botão de entrada e identificação do canal atual. O menu social usa os mesmos comandos de Amigos, Tripulação e Party, com o ID do personagem clicado.

## Chat e títulos

- O Geral mantém a política por conexão. A fonte das mensagens no desktop passa de 13 para 11 px, com horário em 9 px e recuos menores. O canal Tripulação usa as associações vigentes no servidor, com histórico desde a entrada na tripulação atual.
- Os títulos da hierarquia até o patamar atual ficam disponíveis no perfil, junto aos títulos especiais concedidos. A escolha grava apenas a apresentação. O servidor expõe um título por personagem nos retratos públicos e no mapa.
- O título especial `beta-golden-age` é apresentado como **Membro da Era de Ouro**, inclusive quando uma concessão desse ID ainda contém o rótulo antigo. A transferência do Luffy conserva a instância e seus dados. A titularidade do título fica com quem recebeu a concessão original.

## Doação e imagens

- `apps/account-client/art/beta-thanks.png` é a arte original enviada pelo proprietário no chat de 30/11/2026. SHA-256 `d36cc3d453e4e7f37866c7b2f9d277253f18a74161f0c7148cf27c7008226033`.
- `assets/ui/pirate-cursor.png` deriva do PNG transparente fornecido no mesmo chat. O recorte mede 32 × 34 pixels, acondicionado em PNG RGBA de 36 × 36 com ponto de clique (2, 2).
- A arte de agradecimento usa a resposta autenticada do fluxo Pix existente. Só é exibida para um pedido com estado `delivered` do personagem selecionado. A exibição consulta o estado; a emissão do Pix permanece no botão do fluxo original.
- A migração 0088 remove o vínculo exclusivamente de cópias do Luffy com origem explícita de doação ou identificadas em um recibo oficial `beta-donation`. Preserva a instância, a propriedade, os bloqueios e os recibos. Próximas entregas pelo Correio com esse identificador já emitem o visual negociável.
- O código publicado do cliente beta expõe a rota `/v1/beta-supporter`, mas o serviço Pix dessa rota e suas tabelas de produção não fazem parte da árvore Git usada. Para concessões feitas fora do Correio, a publicação precisa adicionar o ID `beta-golden-age` a `character_special_titles` usando as confirmações administrativas existentes. A simples posse do visual não concede o título. Confirme a origem das instâncias antigas antes de migrar cópias que usem outro rótulo de origem.

## Economia

| Regra | Antes | Depois |
| --- | --- | --- |
| Jornada em Orange Town | 1.600 XP | 500 XP |
| Jornada na Ilha dos Animais Raros | 2.200 XP | 500 XP |
| Fusão de equipamento | 5 peças | 6 peças |
| Fusão de pérolas | 5 | 5 |
| Equipamento no mapa | 12% | 6% |
| Fragmentos de Akuma no Mi no mapa, D e C | 0,60% e 0,30% | 0,30% e 0,15% |
| Livro da Vontade aleatório | 5% | 2,5% |
| Poções de caçada, 8%, 12%, 14%, 16% e 100% | 8–100% | 4%, 6%, 7%, 8% e 50% |
| Fragmentos dos almirantes, por rolagem | 1% | 0,5% |
| Fragmentos de espada E, D, C, B, A e S | 100%, 85%, 30%, 10%, 2%, 0,5% | 50%, 42,5%, 15%, 5%, 1%, 0,25% |
| Atributos próprios de equipamentos | 100% | 35% |

O fator de equipamento incide sobre a contribuição das peças depois dos cálculos de raridade, refino e potencial. Um item que fornecia 200 ATQ passa a fornecer 70 ATQ. Os valores das instâncias salvas permanecem como referência do cálculo. Pérolas continuam na etapa própria. O saque aleatório usa o bônus de drop sobre a nova base e mantém os pesos internos de raridade. As entregas garantidas, XP já pago e Berry continuam registrados no sistema existente.

## Validação

Use o build e o typecheck da raiz. Os testes focados abrangem Jornada, forja, equipamento e fronteiras de loot. A integração PostgreSQL verifica sigilo ao sair da tripulação, repetição de envio, persistência e projeção pública de título, reservas de canal e a migração seletiva de vínculo e a transferência do Luffy pelo Mercado e pelo Correio, com equipagem pelo novo dono. Chromium com uma sessão de teste valida o menu no mapa e no chat, a lista de títulos, os canais em 1366 e 390 px e o agradecimento por um recibo entregue de teste. O ensaio de interface não gera um Pix.


## Confirmação automática, Party e paridade visual

O cliente persiste a intenção pendente. Se perde a resposta, recupera a conexão e repete a intenção com o mesmo identificador, payload e versão. A renovação de controle respeita a sessão ativa em outra aba. Um recibo definitivo encerra o pedido mesmo quando a leitura do estado falha em seguida. O servidor consulta o recibo antes dos bloqueios de modo de jogo, sob a autorização de controle existente.

A Party recebe uma janela curta de golpes com horário e direção registrados pelo servidor. O relógio remoto atrasa a apresentação em 850 ms para acompanhar a consulta de 750 ms. Mudar de instância reinicia a apresentação. O cliente usa a direção confirmada também no próprio personagem e prepara as poses dos companheiros em segundo plano. As projeções compacta e completa compartilham o cache após a normalização da aparência. No ataque Sul da espada inicial, a comparação do Canvas rejeitava uma diferença de 1,976 níveis de cor pré-multiplicada com um limite de 1,80. A nova tolerância de dois níveis conserva a verificação exata de alfa e as validações de origem.

O retrato de Amigos e o da Hierarquia compartilham o recorte frontal HD e a projeção pública do equipamento. O ranking atualiza a consulta enquanto está aberto. Meu Perfil dá destaque ao rosto e aos ombros. Os rótulos de facção e os remetentes do chat compartilham a mesma paleta. O chat usa opacidade de 96–97%, branco suave e sombra curta.

### Verificações

- PostgreSQL isolado com a resposta de uma equipagem perdida depois da gravação. O cliente recuperou a confirmação e o ledger teve uma única equipagem. A consulta de ranking e a ficha pública devolveram o mesmo equipamento visível antes e depois de ocultá-lo. O frame da Party incluiu um golpe de 500 ms já encerrado no servidor.
- Chromium com duas contas na masmorra da Alvida. O deslocamento apareceu nas duas telas. O mesmo quadro do Corte de Maré Leste foi capturado no personagem próprio e no remoto, com igualdade de pixels. A reconexão preservou a instância; a saída removeu o companheiro. Para reproduzir, use `MARE_QA_DUNGEON_PARTY=1` com `node --import tsx tests/shared-lobby-browser.mts`, no ambiente de teste HTTPS e PostgreSQL.
- Chromium com respostas HTTP de teste para a HUD. O chat foi verificado sobre o mapa normal e com brilho aumentado e reduzido pelo teste. A captura de referência usa o brilho normal do jogo. Meu Perfil enquadrou rosto e ombros. Amigos e Hierarquia produziram a mesma imagem pixel a pixel.
- Microbenchmark em Node com 120 itens, 10 mil projeções por variante, mesma saída e inventário inalterado no frame compacto. A mediana foi de 0,348 ms antes e 0,011 ms depois. O p95 foi de 0,353 ms para 0,014 ms. Em combate, o desenho passou de quatro amostragens dos companheiros a uma por quadro.
- A medição isola a projeção do cliente. A ocultação da arma foi exercitada no relógio de apresentação; os pixels no mapa foram comparados no recorte do Corte de Maré. Permanecem fora desse recorte a medição de FPS em produção e a validação visual de todos os poderes e equipamentos.
