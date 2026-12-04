# Mercado, Social, Grupo e Tripulação — rebranding V4

> Revisão posterior: [complementos da comparação com o jogo online](rebranding-v4-complementos.md). Tripulação com abas horizontais, Mercado com busca lateral e estados complementados no mesmo PR.

As janelas usam os mesmos atalhos do jogo. Permissões, preços, entregas e saldos continuam vindo da sessão online. Os testes abriram o cliente do jogo no Chromium com respostas de servidor controladas. Nenhuma compra, conversa, transferência ou fundação ocorreu em produção.

![Comparativo de propostas e telas do cliente](rebranding-v4-social.webp)

## Verificação por estado

| Referência | Tela | Estado e ação verificados | Limite |
|---|---|---|---|
| HUD-020 | Mercado, consulta | Carteira, modalidades, filtros, seleção e ficha no desktop e celular. Preço e ação aparecem antes dos atributos. | Quantidade de ofertas e fichas varia com o catálogo. |
| HUD-021 | Anunciar | Seleção de item, ficha recolhível, edição de preço e revisão. | A mochila continha itens de teste. |
| HUD-022 | Minha Proposta | Estado vazio com retorno ao mercado, proposta pendente, alteração e retirada. | Reserva recebida do servidor de teste. |
| HUD-023 | Minhas Vendas | Anúncio ativo, proposta recebida, avisos e recebimento do líquido após aceite. | Datas e compradores do cenário controlado. |
| HUD-024 | Minhas Compras | Histórico vazio, compra recebida e abertura da carta correspondente. | Não foi testada reconexão em outro dispositivo. |
| HUD-025 | Comprar e propor | Compra direta por 19.000 Berry, proposta de 2.800 e cancelamento da revisão acima do preço imediato. | Sem movimentação real de moeda. |
| HUD-026 | Leilão e lote | Quantidade de duas unidades, valor mínimo, revisão e publicação em leilão. O comando enviado manteve a modalidade e o tamanho do lote. | Estoque de teste. |
| HUD-027 | Propostas, vendas e entregas | Alteração de proposta, aceite, taxas apresentadas, recebimento de Berry e abertura do Correio. | A entrega foi conferida na sessão controlada. |
| HUD-028 | Filtros, ajuda e estados | Filtros combinados de raridade e rank, limpar, ajuda e retorno. A primeira resposta de compra foi perdida e o cliente repetiu o mesmo comando com a mesma chave. | Falha de transporte injetada no navegador. |
| HUD-029 | Nove confirmações | Publicar, comprar, propor, editar proposta, retirar, aceitar, recusar, cancelar anúncio e receber Berry. | Recusa e cancelamento foram abertos e fechados sem concluir, para preservar o mesmo anúncio. |
| HUD-030 | Amigos, busca e lista | Lista preenchida, busca por nome, solicitação de amizade e abertura do perfil a partir das ações de contato. | Sem amizade em contas de produção. |
| HUD-031 | Correio vazio | Pendentes sem cartas, gaivota com envelope e resgate indisponível. | Estado com cartas em HUD-042. |
| HUD-032 | Trocas | Janela inicial, convites e histórico acessíveis. | Negociação concluída em HUD-043. |
| HUD-033 | Recrutamento | Busca, diretório, convite e navegação para criar uma tripulação e ver a profissão. | Candidaturas dependem da política de entrada. |
| HUD-034 | Amigos, primeiro acesso | Estado sem contatos, caracol e campo de busca. O caracol aparece apenas se a lista inteira estiver vazia. | A cena do mapa ao fundo varia. |
| HUD-035 | Grupo, equipe | Leme, quatro lugares, criação de grupo e membro exibido após a operação. | HUD permanente preservada. |
| HUD-036 | Grupo, convites | Vazio, convite recebido, aceitar e recusar. | O destinatário foi representado pela resposta controlada. |
| HUD-037 | Grupo, aventura | Destinos, seleção da masmorra de Alvida e preparação. | Não se repetiu a operação em todas as ilhas e masmorras. |
| HUD-038 | Requisitos de criação | VIP inativo, saldo de Kairoseki, retorno ao recrutamento e formulário liberado quando os requisitos são satisfeitos. | Sem pagamento. |
| HUD-039 | Minha profissão | Abertura independente sem tripulação e navegação pela aba Profissão quando há vínculo. | O servidor informa a profissão. |
| HUD-040 | Loja de Kairoseki | Seis produtos em três categorias, carteira, VIP e estados com e sem saldo, no desktop e no celular. | O cliente tem Pix para o pacote Doador do Beta. Não se identificou uma rota de recarga avulsa de Kairoseki. O fluxo do Beta foi preservado. |
| HUD-041 | Perfil e comunicação | Abertura de perfil e envio de mensagem privada pelo Canal do Porto ao alvo esperado. | Sem nova caixa de mensagens. |
| HUD-042 | Correio, resgate e histórico | Marcar como lida, resgatar uma entrega, arquivar, paginar, resgatar tudo, consultar resgatadas e arquivar em lote. | Os itens foram de teste. |
| HUD-043 | Troca, oferta e comprovante | Aceitar convite, adicionar item, aplicar, travar, aguardar o outro, confirmar, concluir e abrir comprovante. | Segundo participante controlado. |
| HUD-044 | Preparação em grupo | Criar equipe, escolher masmorra, preparar, marcar pronto e iniciar. | A HUD compacta permanente não foi redesenhada. |
| HUD-045 | Fundação | Requisitos, aviso de bandeira ausente, edição de nome e sigla, desenho/edição da bandeira, revisão e confirmação. | Sem fundação em conta real. |
| HUD-046 | Visão geral e membros | Ambas as abas com tripulação formada no desktop e celular. | Bandeira, elo e elenco dependem da tripulação. |
| HUD-047 | Profissão e missões | Acesso às duas abas, objetivos da profissão e andamento da missão coletiva. | Não se completou um ciclo semanal ao vivo. |
| HUD-048 | Navio e tesouraria | Entrada nas duas abas, instalação, próximo benefício, saldo e formulário da tesouraria. | Sem obra em produção. |
| HUD-049 | Loja e recrutamento da tripulação | Saldo de contribuição, oferta e controles de recrutamento no desktop e celular. | Estoque e candidatos dependem do servidor. |
| HUD-050 | Confirmações de grupo e tripulação | Saída de grupo, cancelamento, fundação e requisitos. | O detalhamento abaixo distingue confirmação aberta e comando efetivado. |
| HUD-051 | Ajuda e compra da loja | Ajuda do boost, confirmar/cancelar, compra controlada, saldo de 50 para 45 e compra bloqueada a zero. | Sem provedor de pagamento. |

## Como ler as evidências

O comparativo resume exemplos do jogo e das propostas fornecidas. Nas pranchas de fluxo, cada painel da arte corresponde a um estado diferente da interface. A sobreposição foi normalizada ao espaço do comparativo e serve à inspeção de composição. Fontes, espaçamentos, ilustrações de itens e volumes de dados apresentam diferenças em relação às pranchas. Os seis produtos usam os ícones reais do catálogo e os preços enviados pela sessão.

Os testes Node de grupo e tripulação passaram, **14 de 14**. Os cenários de navegador reutilizaram os dados e módulos dos roteiros existentes de Mercado, Social, Grupo e Tripulação. Esses cenários direcionados podem ser repetidos abrindo as respectivas abas do menu Social num ambiente de teste com personagem, convites e saldo. Os estados administrativos exigem o cargo e os recursos correspondentes. Nenhum teste requer uma compra em produção.

Os quatro roteiros integrais de Mercado, Social, Grupo e Tripulação passaram no Chromium. No Social foram exercitados as sete entradas, perfil e equipamentos públicos, mensagens e leitura, resgate, oferta e confirmação de troca em duas etapas. A atualização dos testes acompanha a nova navegação de profissão, o tamanho necessário para quatro integrantes e a recuperação automática de compras. Os serviços de produção não foram acionados.

## Confirmações de Grupo e Tripulação

| Estado de HUD-050 | O que foi conferido |
|---|---|
| Sair do grupo | Revisão aberta e cancelada. Em outro cenário, uma saída confirmada chegou ao servidor de teste. |
| Remover membro do grupo | Escolha do membro e revisão de remoção. Fechar a confirmação preserva o integrante. |
| Fundar tripulação | Revisão de nome, sigla, bandeira e custo, seguida da criação no ambiente controlado. |
| Doar Berry | Revisão de 500 Berry. O diálogo foi cancelado. |
| Comprar fragmento | Oferta da loja de contribuição com confirmação. Não foi efetuada compra real. |
| Confirmar obra | Revisão aberta com nível e tesouraria suficientes. A obra não foi efetivada. |
| Escolher profissão | Revisão de profissão permanente com personagem de teste sem profissão. Escolha cancelada. |
| Transferir liderança e expulsar | Ambas abertas pelo diálogo de ações do membro e canceladas. |
| Sair da tripulação | Aberta como membro, com aviso de bloqueio de vínculo. Cancelada. |
| Dissolver tripulação | Aberta como capitão, com aviso de tesouraria e bloqueio. Cancelada. |
| Indisponibilidade temporária | A Tripulação exibiu carregamento e falha simulada do serviço, e voltou a carregar após nova tentativa. O estado sem controle depende da sessão e não foi incluído na comparação visual. |

O cliente repetiu automaticamente a compra de mercado após perda de resposta. As duas tentativas tinham o mesmo identificador e a mesma carga. A compra normal, os recebimentos e todos os cancelamentos usados como exemplo foram executados sem acesso a serviços de pagamento.
