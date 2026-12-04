# Rebranding V4 das janelas internas

> Revisão posterior: [complementos da comparação com o jogo online](rebranding-v4-complementos.md). Tripulação com abas horizontais, Mercado com busca lateral e estados complementados no mesmo PR.

Base de integração `5eae66a089dfa7f0383f20db1e03fa6ee1958333`. O mapa vigente da raiz do ZIP determina as 78 entradas. As quatro pranchas avulsas têm destinos próprios. As imagens das janelas documentam estados, enquanto os controles no jogo usam o catálogo, a sessão e as permissões reais.

## Evidências e reprodução

- [Aventuras, inventário e forja](rebranding-v4-adventure.md)
- [Mercado, Social e confirmações por estado](rebranding-v4-social.md)
- [God Valley, Guerra dos Reinos e Jornal](rebranding-v4-wars.md)
- [Amostra das quatro telas de guerra](rebranding-v4-evidencias/guerras.webp)
- [Personagem e configurações, referência / jogo / sobreposição](rebranding-v4-evidencias/personagem.webp)

Para reproduzir o lote de personagem em um checkout com Playwright e Chromium:

```sh
python tests/run_honors_hd_browser.py tests/rebrand-character-browser.cjs --offline
python tools/compare_rebrand_character.py CAMINHO_DO_ZIP tmp/honors-hd tmp/comparativos-personagem
```

O roteiro abre o cliente real com respostas online locais e produz capturas e coordenadas dos painéis. A comparação preserva as proporções. Os outros roteiros e as resoluções estão nos relatórios vinculados. As ilhas, os preços, os personagens e as recompensas de teste não são conteúdo publicado.

## Matriz

A conferência visual indica que a tela foi aberta e comparada. Renderização de fonte, quebras de linha, dimensões de controles e margens podem diferir da arte rasterizada. A matriz não é uma aprovação de igualdade pixel a pixel nem uma validação de transações em produção.

| Referência | Componente | Implementação e estado | Conferência visual | Pendências ou limites |
|---|---|---|---|---|
| HUD-001 · Talentos — Atirador | talent-ui.js | Atirador, zoom da árvore, seleção com teclado e painel lateral | Chromium, comparação e sobreposição | Árvore e pontos dependem da distribuição real. O desenho dos caminhos e fundos continua sob controle do renderizador existente. |
| HUD-002 · Inventário — comparação de item | game.js, inventoryTopbar | Título e bolsa, personagem, mochila e comparação ativa | Chromium, comparação e sobreposição | Arma de Curandeiro inspecionada com Atirador. O resultado é o calculado pelo jogo. |
| HUD-003 · Forja — Fundir equipamentos | forge-ui.js, fusion | Equipamentos, seis posições em duas fileiras, seleção e resultado separados | Chromium, comparação e sobreposição | Nenhum material foi consumido. |
| HUD-004 · Forja — Fundir pérolas | forge-ui.js, fusion | Troca para pérolas, cinco posições e resultado específico | Chromium, comparação e sobreposição | Mochila da captura não contém pérolas. |
| HUD-005 · Forja — Aprimorar | forge-ui.js, upgrade | Seleção de mosquete, bigorna, prévia dentro da operação e ferreiro à direita | Chromium, comparação e sobreposição | Custo, chance e poder são os calculados. |
| HUD-006 · Forja — Imbuir | forge-ui.js, imbue | Abertura dos encaixes e das pérolas compatíveis | Chromium, comparação e sobreposição | O mosquete comum da captura não tem encaixes. |
| HUD-007 · Forja — Reforja | forge-ui.js, reforge | Abas de reforja e extras da peça com valores reais | Chromium, comparação e sobreposição | O jogo oferece ação por linha de atributo. Não foi acrescentado um sorteio de demonstração. |
| HUD-008 · Forja — Desmontar | forge-ui.js, dismantle | Seleção vazia, contagem, fragmentos e bloqueio da desmontagem | Chromium, comparação e sobreposição | Sem desmontagem confirmada na captura. |
| HUD-009 · Forja — Reparar | forge-ui.js, repair | Reparo individual, durabilidade e reparo em lote | Chromium, comparação e sobreposição | O mosquete apresenta desgaste para comparar a prévia. |
| HUD-010 · Contratos — Diárias | contracts-board.js, daily | Missões, progresso, recompensas e arte lateral | Chromium, comparação e sobreposição | O catálogo real de atividades complementa o período offline durante o teste. |
| HUD-011 · Contratos — Semanais | contracts-board.js, weekly | Mudança do período e do resumo | Chromium, comparação e sobreposição | A lista usa a mesma fonte de atividades da semana durante o teste. |
| HUD-012 · Contratos — Jornada | contracts-board.js, journey | Objetivos de jornada em linhas, rolagem, contagens e recompensas | Chromium, comparação e sobreposição | Estados avançados e resgates dependem do progresso. |
| HUD-013 · Contratos — Mensais | contracts-board.js, monthly | Estado vazio com calendário da referência | Chromium, comparação e sobreposição | A oferta mensal continua dependente da lista real. |
| HUD-014 · Contratos — Profissionais | contracts-board.js, MareCrewUI.contracts | Renderizador profissional com resposta controlada de profissão e duas missões | Chromium, comparação e sobreposição | A navegação online de tripulação não foi autenticada. O teste injeta dados só na página de captura. |
| HUD-015 · Mapa do Arquipélago | voyage-ui.js | Mapa de East Blue, seleção da Ilha Dawn e painel de destino | Chromium, comparação e sobreposição | Viagem não foi confirmada pela captura. |
| HUD-016 · Impel Down | voyage-ui.js, Impel Down | Seleção de andar, inimigo e marcos à direita | Chromium, comparação e sobreposição | O inimigo é escolhido pelas regras de encontro. Não foi forçado um Helmeppo para reproduzir o exemplo. |
| HUD-017 · Masmorra de Chefes | boss-dungeon-ui.js | Lista de chefes e detalhe de Alvida | Chromium, comparação e sobreposição | Nível, disponibilidade e prêmios são do personagem de teste. |
| HUD-018 · Boss Semanal | weekly-boss-ui.js | Encontros, seleção de almirante e regras de entrada | Chromium, comparação e sobreposição | Sessão, relógio e permissões são controlados no teste. |
| HUD-019 · Desafio das Sete Lâminas | weekly-boss-ui.js | Sete chefes, seleção e estado da agenda | Chromium, comparação e sobreposição | A programação do servidor é simulada apenas na captura. |
| HUD-020 · Mercado — consulta | market-online-ui.js | Carteira, modalidades, filtros, seleção e ficha no desktop e celular. Preço e ação aparecem antes dos atributos. | Chromium, comparação e sobreposição | Quantidade de ofertas e fichas varia com o catálogo. |
| HUD-021 · Mercado — Anunciar | market-online-ui.js | Seleção de item, ficha recolhível, edição de preço e revisão. | Chromium, comparação e sobreposição | A mochila continha itens de teste. |
| HUD-022 · Mercado — Minha Proposta | market-online-ui.js | Estado vazio com retorno ao mercado, proposta pendente, alteração e retirada. | Chromium, comparação e sobreposição | Reserva recebida do servidor de teste. |
| HUD-023 · Mercado — Minhas Vendas | market-online-ui.js | Anúncio ativo, proposta recebida, avisos e recebimento do líquido após aceite. | Chromium, comparação e sobreposição | Datas e compradores do cenário controlado. |
| HUD-024 · Mercado — Minhas Compras | market-online-ui.js | Histórico vazio, compra recebida e abertura da carta correspondente. | Chromium, comparação e sobreposição | Não foi testada reconexão em outro dispositivo. |
| HUD-025 · Mercado — comprar e propor | market-online-ui.js | Compra direta por 19.000 Berry, proposta de 2.800 e cancelamento da revisão acima do preço imediato. | Chromium, comparação e sobreposição | Sem movimentação real de moeda. |
| HUD-026 · Mercado — anúncio por leilão e lote | market-online-ui.js | Quantidade de duas unidades, valor mínimo, revisão e publicação em leilão. O comando enviado manteve a modalidade e o tamanho do lote. | Chromium, comparação e sobreposição | Estoque de teste. |
| HUD-027 · Mercado — propostas, vendas e entregas | market-online-ui.js | Alteração de proposta, aceite, taxas apresentadas, recebimento de Berry e abertura do Correio. | Chromium, comparação e sobreposição | A entrega foi conferida na sessão controlada. |
| HUD-028 · Mercado — filtros, ajuda e estados | market-online-ui.js | Filtros combinados de raridade e rank, limpar, ajuda e retorno. A primeira resposta de compra foi perdida e o cliente repetiu o mesmo comando com a mesma chave. | Chromium, comparação e sobreposição | Falha de transporte injetada no navegador. |
| HUD-029 · Mercado — nove confirmações | market-online-ui.js | Publicar, comprar, propor, editar proposta, retirar, aceitar, recusar, cancelar anúncio e receber Berry. | Chromium, comparação e sobreposição | Recusa e cancelamento foram abertos e fechados sem concluir, para preservar o mesmo anúncio. |
| HUD-030 · Amigos — busca e lista | social-ui.js | Lista preenchida, busca por nome, solicitação de amizade e abertura do perfil a partir das ações de contato. | Chromium, comparação e sobreposição | Sem amizade em contas de produção. |
| HUD-031 · Correio — estado vazio | social-ui.js | Pendentes sem cartas, gaivota com envelope e resgate indisponível. | Chromium, comparação e sobreposição | Estado com cartas em HUD-042. |
| HUD-032 · Trocas — convites e histórico | social-ui.js | Janela inicial, convites e histórico acessíveis. | Chromium, comparação e sobreposição | Negociação concluída em HUD-043. |
| HUD-033 · Tripulação — entrada e recrutamento | crew-ui.js | Busca, diretório, convite e navegação para criar uma tripulação e ver a profissão. | Chromium, comparação e sobreposição | Candidaturas dependem da política de entrada. |
| HUD-034 · Amigos — primeiro acesso | social-ui.js | Estado sem contatos, caracol e campo de busca. O caracol aparece apenas se a lista inteira estiver vazia. | Chromium, comparação e sobreposição | A cena do mapa ao fundo varia. |
| HUD-035 · Grupo — Equipe | party-ui.js | Leme, quatro lugares, criação de grupo e membro exibido após a operação. | Chromium, comparação e sobreposição | HUD permanente preservada. |
| HUD-036 · Grupo — Convites | party-ui.js | Vazio, convite recebido, aceitar e recusar. | Chromium, comparação e sobreposição | O destinatário foi representado pela resposta controlada. |
| HUD-037 · Grupo — Aventura | party-ui.js | Destinos, seleção da masmorra de Alvida e preparação. | Chromium, comparação e sobreposição | Não se repetiu a operação em todas as ilhas e masmorras. |
| HUD-038 · Tripulação — requisitos de criação | crew-ui.js | VIP inativo, saldo de Kairoseki, retorno ao recrutamento e formulário liberado quando os requisitos são satisfeitos. | Chromium, comparação e sobreposição | Sem pagamento. |
| HUD-039 · Tripulação — Minha profissão | crew-ui.js | Abertura independente sem tripulação e navegação pela aba Profissão quando há vínculo. | Chromium, comparação e sobreposição | O servidor informa a profissão. |
| HUD-040 · Loja de Kairoseki — catálogo completo | game.js, rebrand-social.css | Seis produtos em três categorias, carteira, VIP e estados com e sem saldo, no desktop e no celular. | Chromium, comparação e sobreposição | O cliente tem Pix para o pacote Doador do Beta. Não se identificou uma rota de recarga avulsa de Kairoseki. O fluxo do Beta foi preservado. |
| HUD-041 · Amigos, perfil e comunicação no Canal do Porto | social-ui.js | Abertura de perfil e envio de mensagem privada pelo Canal do Porto ao alvo esperado. | Chromium, comparação e sobreposição | Sem nova caixa de mensagens. |
| HUD-042 · Correio — entregas, resgate e histórico | social-ui.js | Marcar como lida, resgatar uma entrega, arquivar, paginar, resgatar tudo, consultar resgatadas e arquivar em lote. | Chromium, comparação e sobreposição | Os itens foram de teste. |
| HUD-043 · Trocas — oferta, travas, confirmação e comprovante | social-ui.js | Aceitar convite, adicionar item, aplicar, travar, aguardar o outro, confirmar, concluir e abrir comprovante. | Chromium, comparação e sobreposição | Segundo participante controlado. |
| HUD-044 · Grupo — equipe, preparação e HUD compacta | party-ui.js | Criar equipe, escolher masmorra, preparar, marcar pronto e iniciar. | Chromium, comparação e sobreposição | A HUD compacta permanente não foi redesenhada. |
| HUD-045 · Tripulação — criação, bandeira e entrada | crew-ui.js | Requisitos, aviso de bandeira ausente, edição de nome e sigla, desenho/edição da bandeira, revisão e confirmação. | Chromium, comparação e sobreposição | Sem fundação em conta real. |
| HUD-046 · Tripulação — Visão geral e Membros | crew-ui.js | Ambas as abas com tripulação formada no desktop e celular. | Chromium, comparação e sobreposição | Bandeira, elo e elenco dependem da tripulação. |
| HUD-047 · Tripulação — Profissão e Missões coletivas | crew-ui.js | Acesso às duas abas, objetivos da profissão e andamento da missão coletiva. | Chromium, comparação e sobreposição | Não se completou um ciclo semanal ao vivo. |
| HUD-048 · Tripulação — Navio e Tesouraria | crew-ui.js | Entrada nas duas abas, instalação, próximo benefício, saldo e formulário da tesouraria. | Chromium, comparação e sobreposição | Sem obra em produção. |
| HUD-049 · Tripulação — Loja e Recrutamento | crew-ui.js | Saldo de contribuição, oferta e controles de recrutamento no desktop e celular. | Chromium, comparação e sobreposição | Estoque e candidatos dependem do servidor. |
| HUD-050 · Grupo e Tripulação — confirmações e estados | crew-ui.js, party-ui.js | Saída de grupo, cancelamento, fundação e requisitos. | Chromium, comparação e sobreposição | O detalhamento abaixo distingue confirmação aberta e comando efetivado. |
| HUD-051 · Loja de Kairoseki — ajuda, compra e retorno | game.js, rebrand-social.css | Ajuda do boost, confirmar/cancelar, compra controlada, saldo de 50 para 45 e compra bloqueada a zero. | Chromium, comparação e sobreposição | Sem provedor de pagamento. |
| HUD-052 · Mercador do Porto | game.js / CSS V4 | Quantidades e totais de poções, saldo 4.341 Berry. | Chromium, comparação e sobreposição | Compra não executada nesta captura. |
| HUD-053 · Coby — Visual Completo | game.js / CSS V4 | Oferta e preço de 1.000.000 Berry pelo catálogo. | Chromium, comparação e sobreposição | A revisão visual não executa a compra do Coby. |
| HUD-054 · BETA — pacote de apoio | apps/account-client/game-ui.js / CSS V4 | Benefícios, retrato, valor da oferta e abertura de Doar agora. | Chromium, comparação e sobreposição | Preço controlado de R$ 99,90. Sem pagamento real. |
| HUD-055 · Personagem — status e atributos | character-studio.js / CSS V4 | Estado de Atirador no nível 5, atributos derivados e prévia. | Chromium, comparação e sobreposição | Poder e equipamento calculados pelo jogo. |
| HUD-056 · Aparência — requisito de VIP | game.js / CSS V4 | VIP ausente, aviso e fechamento. | Chromium, comparação e sobreposição | A autorização no servidor não foi alterada. |
| HUD-057 · Inventário — aba Visual | game.js / CSS V4 | Aba Visual selecionada pela navegação da mochila. | Chromium, comparação e sobreposição | Sem cosméticos no cenário. |
| HUD-058 · Conquistas | achievement-ui.js / CSS V4 | Progresso, atividades, pontos resgatados e resgatáveis calculados. | Chromium, comparação e sobreposição | A versão atual tem 26 entradas no cenário, diferente das 29 na proposta. |
| HUD-059 · Haki — requisitos de acesso | game.js / CSS V4 | Dois requisitos e origem do livro. Entendi fecha. | Chromium, comparação e sobreposição | Nível e posse do livro determinam os selos. |
| HUD-060 · Haki — árvore (estudo de laboratório) | haki-ui.js / CSS V4 | Árvore aberta somente no personagem de laboratório habilitado. | Chromium, comparação e sobreposição | Cenário de laboratório. Sem desbloqueio de conta. |
| HUD-061 · Compêndio Akuma no Mi | compendium-ui.js / CSS V4 | Compêndio aberto com catálogo e filtros. | Chromium, comparação e sobreposição | Sprites e catálogo são os da versão atual. |
| HUD-062 · Compêndio de Espadas | sword-compendium-ui.js / CSS V4 | Rank E sem ativação e 40 espadas no catálogo. | Chromium, comparação e sobreposição | Sem gasto de fragmentos. |
| HUD-063 · Hierarquia dos Mares — Marinha | hierarchy-ui.js + game.js / CSS V4 | Três membros de Marinha em ranking simulado. | Chromium, comparação e sobreposição | Nomes e pontuações de teste. |
| HUD-064 · Hierarquia dos Mares — ranking global | hierarchy-ui.js + game.js / CSS V4 | Ranking global ordenado por patamar, nível e poder. | Chromium, comparação e sobreposição | Nomes e pontuações de teste. |
| HUD-065 · Hierarquia dos Mares — ranking de tripulações | hierarchy-ui.js + game.js / CSS V4 | Ranking de tripulações vazio, retorno aos jogadores. | Chromium, comparação e sobreposição | Nenhuma tripulação no estado testado. |
| HUD-066 · Meu Perfil — Visão geral | player-hub.js / CSS V4 | Visão geral de Garp, Recruta, Atirador. | Chromium, comparação e sobreposição | Poder calculado de 952, em função do equipamento usado. |
| HUD-067 · Meu Perfil — Equipamentos | player-hub.js / CSS V4 | Slots de equipamento e espaços vazios. | Chromium, comparação e sobreposição | Itens do cenário diferem da prancha. |
| HUD-068 · Meu Perfil — Mural | player-hub.js / CSS V4 | Mural público em desenvolvimento. | Chromium, comparação e sobreposição | Sem publicação simulada. |
| HUD-069 · Meu Perfil — Personalizar | player-hub.js / CSS V4 | Aba Personalizar aberta. | Chromium, comparação e sobreposição | Mantido o conteúdo realmente disponível para o modo online. |
| HUD-070 · Jornal do Morgan — Bem-vindo | player-hub.js + player-hub.css | Abertura manual pelo menu oficial, detalhes recolhidos e expansíveis, preço consultado no serviço já utilizado pelo BETA, dois links de voto e preferência por personagem. A navegação não adiciona abertura automática no login. Não houve voto ou envio de recompensa. | Chromium, comparação e sobreposição | Abertura manual. Ver relatório das guerras e Jornal. |
| HUD-071 · Jornal do Morgan — Atualizações | player-hub.js + player-hub.css | Troca entre seções, categoria Atualizações selecionada, notícias e categoria vazia. Cabeçalho e rodapé ficam fora da lista rolável. Textos das duas primeiras notícias do estado de referência estão apenas na massa de teste. | Chromium, comparação e sobreposição | Abertura manual. Ver relatório das guerras e Jornal. |
| HUD-072 · Configurações — Geral | player-hub.js / CSS V4 | Geral, conexão autenticada, idioma e conta. | Chromium, comparação e sobreposição | Preferências do cenário de teste, sem modificar contas. |
| HUD-073 · Configurações — Áudio | player-hub.js / CSS V4 | Áudio, volume de música e efeitos. | Chromium, comparação e sobreposição | Preferências do cenário de teste, sem modificar contas. |
| HUD-074 · Configurações — Gráficos | player-hub.js / CSS V4 | Qualidade gráfica. | Chromium, comparação e sobreposição | Preferências do cenário de teste, sem modificar contas. |
| HUD-075 · Configurações — Interface e controles | player-hub.js / CSS V4 | Densidade e lista de atalhos. | Chromium, comparação e sobreposição | Preferências do cenário de teste, sem modificar contas. |
| HUD-076 · Configurações — Acessibilidade | player-hub.js / CSS V4 | Preferências de movimento e texto. | Chromium, comparação e sobreposição | Preferências do cenário de teste, sem modificar contas. |
| HUD-077 · Poções automáticas | index.html + ui-system.js / CSS V4 | Configuração de limiares de Vida e Energia, concluir. | Chromium, comparação e sobreposição | O estado inicial dos dois controles depende das preferências do jogador. |
| HUD-078 · Expedição — painel interno | index.html + ui-system.js / CSS V4 | Janela de expedição aberta pelo mesmo atalho do jogo. | Chromium, comparação e sobreposição | Contadores dependem da sessão e não repetem a amostra da proposta. |
| God_Valley_Guerra_Proposta_V1.png | `god-valley-war-ui.js` e CSS correspondente. Panorama original de God Valley, brasões das facções, ornamentos e placa de inscrição da referência. | Quatro facções, estado das inscrições, sala 2, ocupação 16/20 e seção de recompensas expansível. A inscrição ficou habilitada no cenário. O teste de tela não inscreve uma conta real. | Desktop e celular, sobreposição | Tipografia e margens divergem da pintura. |
| God_Valley_Loja_Proposta_V1.png | Mesmo componente. O saldo usa a moeda da facção. Cada fragmento usa sua arte existente e o preço da oferta retornada pelo servidor. | Dois produtos, compra de Observação com comando correto, saldo simulado de 45 para 15 e nova compra desabilitada. O envio real ao Correio não foi executado nesta captura. | Desktop e celular, sobreposição | Tipografia e margens divergem da pintura. |
| Guerra_Reinos_Mapa_Proposta_V1.png | `kingdom-war-ui.js` e CSS correspondente. A pintura original de East Blue já contém a disposição exata das nove ilhas. As nove máscaras transparentes de seleção foram extraídas da costa da pintura. | Nove alvos selecionáveis. A troca de Loguetown para Ilha Dawn atualiza o painel lateral. O halo envolve a costa. A imagem exibe os membros e uma ordem pendente. Nenhuma ordem de combate real foi enviada. | Desktop e celular, sobreposição | Tipografia e margens divergem da pintura. |
| Guerra_Reinos_Classificacao_Proposta_V1.png | Mesmo componente. O nome, a bandeira, a facção e os territórios vêm do estado da tripulação. A Moeda do Comandante usa o registro de participação, separado do saldo da loja de God Valley. | Três tripulações, nove benefícios e prazo final derivado do horário de Brasília. Relógios sem programação esperam o dado sem derrubar outras telas. | Desktop e celular, sobreposição | Tipografia e margens divergem da pintura. |

## Limites e verificações

- Build e verificação de tipos concluídos. A geração estática é feita com `python tools/build_pages.py --static-demo`.
- As 25 telas de personagem, incluindo os cinco painéis de configuração, foram abertas no Chromium nas dimensões das propostas. O teste também verifica o espaço dos botões Coby e BETA em 390 × 844. As duas abas do Jornal têm verificação separada. O teste de BETA verifica ainda mouse, toque, foco e isolamento do mapa em quatro resoluções.
- Os nove diálogos do Mercado e os onze de Grupo e Tripulação foram conferidos em fases separadas. Perda de resposta na compra de Mercado foi exercitada com repetição da mesma chave. Os roteiros não processam pagamentos reais.
- A falha de intervalo de ataque de chefe em `tests/boss-dungeons.test.cjs` foi reproduzida na base. O teste do retrato em `tests/captain-hd.test.cjs` exigia o texto de uma chamada removida antes deste trabalho. A nova verificação exercita o adaptador real com aparência salva, direção sul, equipamento visível e privacidade. Passou no Node, junto com a verificação de paridade de scripts entre a prévia e o jogo.
- As imagens demonstram a implementação. Em particular, as margens, a métrica das fontes, as quebras em cartões e o recorte do panorama das guerras ainda divergem da arte. As telas que usam recursos do jogo mantêm a geometria de interação real. Não se verificou paridade visual exata de todos os controles.

## Revisão visual de 4 de dezembro de 2026

- [God Valley e Guerra dos Reinos, quatro janelas](rebranding-v4-evidencias/guerras-refinadas.webp)
- [Coby, aviso de Haki, Perfil e Configurações](rebranding-v4-evidencias/personagem-refinado.webp)

Os comparativos mostram a prancha fornecida, a captura anterior do jogo e a captura revisada. A revisão acertou larguras, proporções do panorama e do mapa, fundos e bordas de cartões, tipografia, barra de ocupação e agrupamento dos detalhes. Os quatro pequenos recortes novos nas janelas de Coby e Haki vêm diretamente das pranchas 053 e 059. Textos, botões e informações de sessão continuam renderizados como interface do jogo. O Haki reutiliza o nível, o requisito de desbloqueio e a chance de queda já definidos nas regras do jogo.

Em 1536 × 1024, Coby mede 1360 × 795 pixels, Perfil mede 1492 × 958 e Configurações mede 1428 × 792. O navegador conserva o mapa visível ao redor das janelas. O retrato, as bandeiras, os valores e parte da métrica tipográfica variam conforme estado e fontes do navegador.

Verificados no Chromium os quatro painéis de guerra em 1536 × 1024 e 390 × 844, as 25 janelas do roteiro de personagem, Coby e BETA em tela estreita, Contratos em nove tamanhos, Perfil e Configurações em sete. Também passaram 14 verificações Node direcionadas e a verificação de tipos. As transações foram simuladas. O fluxo de teste de Perfil acompanha o compositor usado em produção. A prova de Contratos mede as posições dos cartões na lista, junto da ilustração. Nenhuma regra de combate, pagamento ou progressão foi modificada.

A revisão se concentrou nas oito janelas dos novos comparativos. As demais entradas mantêm as evidências e limitações da matriz anterior. A CI do commit anterior ainda apresentava falhas, inclusive a verificação do intervalo de ataques de chefes já reproduzida na base.

## Tipografia e panorama de God Valley

- [Panorama, prancha e capturas do jogo antes e depois](rebranding-v4-evidencias/panorama-god-valley.webp)
- [Panorama no celular, antes e depois](rebranding-v4-evidencias/panorama-celular.webp)
- [Comparativo das quatro janelas de guerra](rebranding-v4-evidencias/guerras-fontes.webp)
- [Comparativo de Coby, Haki, Meu Perfil e Configurações](rebranding-v4-evidencias/personagem-fontes.webp)

A referência de God Valley mostra mais da cena verticalmente que o recorte central anterior. O enquadramento usa o panorama original de 1536 × 512, com área vertical maior, menor escurecimento no rodapé e ajuste de proporção para a faixa da prancha. No celular a arte aparece em toda a largura e a legenda fica abaixo da parte mais detalhada. O sol, o arco e os acampamentos serviram para conferir o enquadramento. A composição do jogo continua usando o panorama original, cujos elementos têm pequenas diferenças em relação à ilustração da prancha.

Foram comparados contornos, largura e altura de títulos da prancha. Source Serif 4 é usada em títulos e legendas serifa das janelas revisadas. Source Sans 3 é usada nos rótulos, contadores e blocos de texto revisados. As fontes WOFF2 são servidas localmente com as licenças originais. Os binários vêm dos commits [80d3f889 do Source Serif](https://github.com/adobe-fonts/source-serif/tree/80d3f8894c09c937bebfa9011247d2e1c79fd6f4) e [87b37a2d do Source Sans](https://github.com/adobe-fonts/source-sans/tree/87b37a2daaed80fcb8e8ccb0085c4d72ddade12e).

Capturas novas em 1536 × 1024 no desktop e 390 × 844 no celular. O teste de guerra conferiu que as duas fontes foram carregadas, os dados e as ações do jogo continuaram ativos e as janelas ficaram sem rolagem horizontal no celular. Passaram também as 25 janelas do roteiro de personagem, incluindo as ofertas em tela estreita, e nove testes Node focados.
