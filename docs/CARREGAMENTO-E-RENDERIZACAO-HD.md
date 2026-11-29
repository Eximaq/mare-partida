# Carregamento e renderização HD

## Causas confirmadas

- O retângulo da captura era um inimigo. As cores da figura coincidem com as constantes de `drawMonsterFallback`. Na rota do Cocox, o resultado falso de uma folha V2 pendente chegava ao desenho procedural usado para o chefe genérico.
- A abertura exigia a instalação de todas as unidades do catálogo público. Depois, uma segunda rotina de desenho escondia a interface até que o primeiro quadro do personagem aparecesse. A navegação podia estar pronta enquanto o download, a decodificação ou a escolha de uma pose ainda aguardavam.
- Uma falha em uma peça podia deixar a composição disponível com a peça ausente e sem nova tentativa. Entre preparações concluídas, a mesma textura podia passar pelo carregador de imagens novamente.
- O service worker antigo podia buscar o arquivo pelo nome original quando o cache da aba não continha os bytes esperados. Nomes iguais podem apontar para conteúdo diferente após uma publicação.

## Correções

A interface é liberada depois de inicializar a sessão. O mapa tem indicação própria de carregamento e a falta da arte do personagem afeta apenas a representação visual. A fila prioriza a pose solicitada e reaproveita tarefas já em curso. Composições e tentativas são vinculadas à identidade visual, à pose e à revisão aprovada. Quando a roupa muda, resultados ainda pendentes da identidade anterior são descartados.

Uma composição válida continua desenhando o corpo e as peças prontas se apenas uma peça falhar. O renderizador tenta recuperar as camadas que falharam duas vezes, com intervalos crescentes. Uma tentativa que deixaria outras camadas de fora é descartada. Os inimigos com arte V2 conservam sua rota e sua HUD durante o atraso ou a falha. A próxima tentativa usa a folha da mesma ação e direção.

O service worker carrega as unidades referenciadas sob demanda, com até três transferências simultâneas e uma tarefa compartilhada por hash. Cada aba mantém o manifesto de sua versão. Para arquivos desse manifesto, um nome reaproveitado em outra publicação só é aceito com o tamanho e o SHA-256 esperados. O cache técnico reaproveita os conteúdos previamente verificados. Os arquivos já visitados continuam disponíveis offline. A política do cache opera em CacheStorage e não grava nos saves ou nas preferências.

## Limpeza

- Removido o fallback procedural de inimigos em `game.js`, sem outro consumidor. Os quatro PNGs estáticos vinculados a tipos reais passam a carregar quando o mapa ou uma prévia os pede.
- As 24 variantes do slideshow de instalação saíram da abertura e da publicação padrão. As três folhas antigas de Cocox também saíram da publicação padrão. Os arquivos-fonte permanecem no repositório para revisão e para o importador.
- A assinatura do pacote nativo foi atualizada pelo verificador existente. As artes, os índices da bancada e as regras de montagem permanecem disponíveis. As duas árvores HD de vestuário usadas pelo compositor passaram a constar do catálogo de conteúdo.

## Verificações e medidas

| Medida | Resultado observado |
|---|---|
| Desenho procedural do Cocox | No Chromium, a mesma pose Sul em espera desenhava 1.126 pixels da cor do torso genérico. A correção desenhou zero pixels dessa cor e recuperou o ataque HD na segunda tentativa, depois de um 503. |
| Requisições desnecessárias no caso do Cocox | Sete solicitações evitadas. Eram as três folhas antigas e os quatro PNGs estáticos. Total de 47.153 bytes de arquivos no cenário, antes de cache e HTTP. |
| Arquivos eliminados da publicação padrão | 9.974.333 bytes de arquivos individuais, referentes ao slideshow e às folhas antigas. Os insumos permanecem no repositório. Esse valor mede a remoção bruta e não o tamanho líquido de todos os pacotes gerados. |
| Transferência obrigatória antes de interagir | A instalação antiga exigia 1.119.539.265 bytes no manifesto preservado da publicação do PR #383. No teste do novo worker, nenhuma unidade foi transferida antes de liberar o comando do cenário controlado. No jogo exportado em localhost, a interface abriu em 1.309 ms. O servidor do ensaio contabilizou 405 respostas e 96.711.805 bytes antes desse ponto, com zero arquivos ZIP de animação HD entregues. Esse ensaio mede a transferência local e usa uma publicação diferente do manifesto antigo. |
| Reuso de imagens no compositor | A repetição do disparo Sul com o rifle 115, o peitoral 151 e o capacete 157 foi de 15 para zero chamadas ao carregador de imagem após soltar a composição. Os cinco quadros mantiveram os mesmos pixels RGBA na comparação em Node. |
| Memória técnica | O cache de fontes decodificadas tem teto de 48 MiB e 128 entradas por compositor, com até seis carregamentos de imagem simultâneos. O cache transitório do worker tem teto de 32 MiB quando o armazenamento persistente falha. Esses limites não são uma medição do pico total do navegador. |

No jogo completo, o inventário e a caminhada funcionaram com o ZIP da pose pendente. Ao liberar o arquivo, o compositor HD recuperou o personagem. Depois de recarregar a página, o save isolado preservou as peças e a personalização. No ensaio real de troca rápida, a resposta antiga foi descartada e 12 desenhos da nova pose reutilizaram os recursos já carregados.

Os testes focados verificam troca rápida de equipamentos, chegada tardia de um resultado anterior, tentativa após falha de camada, máscara e posição da bancada, fonte correta do Cocox, faixa de bytes offline e isolamento de versões entre duas abas. A comparação de quadros mede o trabalho do compositor no cenário exercitado. Não foi medida uma taxa geral de quadros ou de consumo de memória de jogadores em produção.

## 29/11/2026 — Primeiro ataque e pacotes compartilhados

A revisão `60115c2f` ainda esperava todos os repousos, caminhadas e ataques essenciais para exibir o primeiro quadro. Durante uma mudança de direção, a continuidade também descartava a última pose HD em outra direção. A nova fila atende primeiro a pose atualmente pedida e prioriza as demais da direção atual. A primeira pose compatível já pode aparecer, o restante continua em segundo plano, e a versão exata substitui a pose transitória assim que estiver pronta. Um poder que use as mãos livres recebe também um repouso preparado sem arma. O plano continua ligado à identidade visual e à revisão aprovada.

O cache anterior mantinha oito pacotes por índice. A preparação voltava a solicitar ZIPs já verificados quando passava entre as direções. Agora o cliente compartilha as solicitações e os ZIPs entre os carregadores, com identidade por URL, tamanho e SHA-256. A retenção contabiliza os pacotes compactados e os PNGs extraídos que ficam em cache e tem limite de 96 MiB e 96 pacotes. A verificação de integridade continua ativa.

**Comparativo local** com Chromium e conteúdo servido em loopback. Ciborgue com arma #118 e as cinco peças do conjunto de teste do Santuário. Um contexto de navegador novo por revisão e quatro ataques repetidos com o conjunto pronto.

| Medida | Antes | Depois |
|---|---:|---:|
| Primeiro desenho HD desde a inicialização do cenário | 6,93 s | 0,97 s |
| Plano de poses concluído | 6,93 s | 4,40 s |
| Solicitações de pacotes HD, 56 ZIPs distintos | 232 | 56 |
| Tempo acumulado de seleção de poses | 61 ms | 45 ms |
| Tempo acumulado de preparação após a seleção | 6,87 s | 4,40 s |
| Primeiro ataque, disparado com o primeiro repouso pronto | 33 de 33 quadros sem corpo | 0 de 39 quadros sem corpo |
| Quatro ataques com cache quente | 164 quadros exatos | 164 quadros exatos |
| Novos pedidos de ZIP ou recomposições nos quatro ataques repetidos | 0 | 0 |

O primeiro ataque antecipado usou a pose HD de continuidade enquanto o clipe exato era preparado. O tempo de preparação inclui leitura, verificação de integridade, decodificação e composição. As medições comparam esse cenário local e o cache de recursos do renderizador. A primeira pose de um conjunto frio ainda precisa terminar de carregar.

## Preparação do ataque antes da execução

A fila do personagem prepara os ataques direcionais a partir do equipamento atual. O mapa, a caminhada e as janelas continuam disponíveis. O ataque local só inicia o relógio depois que o clipe da direção está pronto. Habilidades verificam a pose antes de consumir recursos. O cliente online aguarda o preparo antes de enviar comandos que iniciam combate, inclusive entradas em instâncias e a confirmação de prontidão do grupo. Uma caçada que já estava em execução no servidor ao reconectar continua seguindo a simulação do servidor. O navegador apresenta os próximos ataques quando as artes estiverem disponíveis.

A fila removeu uma variação genérica de habilidade que já reutilizava o ataque da classe. A decodificação antecipa o próximo quadro distinto. As composições do jogador e dos vizinhos compartilham um orçamento de 5 ms entre operações e cedem tempo ao navegador. Uma operação individual ainda pode exceder esse orçamento.

Validação no Chromium desktop com o mapa e os conjuntos HD, cache vazio a cada comparação e base `0ffdb373`. A tentativa de ataque ocorreu logo depois de aparecer o primeiro repouso, mirando Leste.

| Cenário | Primeiro golpe com clipe exato | Preparo do conjunto | Maior tarefa longa durante o preparo |
| --- | ---: | ---: | ---: |
| Adaga #12, anterior → atualizado | 0 de 32 → 40 de 40 quadros | 5,96 s → 4,58 s | 411 ms → 68 ms |
| Ciborgue #118, anterior → atualizado | 0 de 41 → 40 de 40 quadros | 4,71 s → 3,33 s | 278 ms → 72 ms |

Na tentativa antecipada, o clipe ficou pronto cerca de 139 ms e 247 ms depois da intenção, respectivamente, antes de o golpe começar. Com o conjunto preparado, os ataques nas quatro direções reutilizaram as composições sem baixar ZIPs nem recompor clipes. O percentil 95 do intervalo entre quadros neste ensaio passou de aproximadamente 33 ms para 17 ms. O resultado mede os casos ensaiados no navegador local.

Foram cobertas em regressões focadas a resposta obsoleta após trocar equipamento, a mudança de direção durante o ataque, o retorno ao repouso e a continuidade durante a conjuração sem reapresentar a arma. O teste da adaga masculina cobre 54 quadros e 68 consultas de estilos alternativos. As armas #12 e #13 também foram conferidas no mapa Sul com as Vestes do Santuário, luvas, calça, botas e tiara.
