# Animações e fluidez online — auditoria de 6 de dezembro de 2026

## Escopo e identificação da execução

Esta auditoria parte de `main` em `f7e658a434e8982234a55cfc2d76000df7bd9a32` e integra, com revisão, o trabalho de apresentação e concorrência da PR #467. A implementação desta auditoria está na branch `fix/animacoes-fluidez-online`. Os resultados abaixo pertencem a esta execução; os números do documento `ONLINE-COMBAT-FLUENCY-2026-12-06.md` são históricos da PR #467 e não são reutilizados como novas medições.

Depois das medições de carga e do gate PostgreSQL de 59 testes, a branch incorporou o avanço da main para `7dda39a6e6e2aa513339e68c912ce0bd75c9cbee`, da PR #471, com os commits `1278cb16` e `dc1b500a`. Essa atualização altera três arquivos do Coliseu (`coliseu-presentation.ts`, `coliseu-combat.cjs` e seu teste de fundação), sem mudar os caminhos W4/Boss/Sete usados pelo runner. A baseline de carga permanece congelada em `f7e658a`; os números não são apresentados como nova medição posterior à atualização da main. O gate focado posterior passou em build e typecheck, nas sete assertivas de apresentação executadas contra os exports compilados e nos nove testes PostgreSQL de domínio/HTTP do Coliseu, sem skips. A cópia temporária do teste de apresentação alterou apenas três caminhos de importação, preservando todas as assertivas. `post-main471-coliseu-gate.json` e `.log` registram os comandos, resultados e hashes das fontes e do JavaScript compilado; as fontes relevantes permaneceram estáveis durante o gate. Não houve nova carga ou execução de renderer nessa verificação.

Ambiente: Linux, Node 24.22.3, PostgreSQL 17.12 local e Chromium 158.0.8127.0 sem interface. O workflow usa PostgreSQL 18.6; a equivalência entre as versões depende da execução desse gate. Todas as contas, certificados, bancos e dados de carga são descartáveis. Não houve acesso à VPS nem tráfego de carga contra produção.

Os relatórios de auditoria registram a revisão de base, alterações locais e hashes dos arquivos usados. As medições feitas antes do commit não devem ser interpretadas como medições do código limpo de `f7e658a`.

### Como ler as classificações

- **Validada em execução:** o caminho foi exercitado por teste, processo, Canvas ou navegador. A modalidade aparece junto ao resultado.
- **Verificada estaticamente:** referências, metadados, seleção de fontes ou código foram inspecionados. Selecionar uma fonte não comprova que seus pixels foram desenhados.
- **Não executada:** falta a observação descrita. Um resultado de outra modalidade não substitui essa observação.

## Falha do atirador e correções confirmadas

### Ataques curtos desapareciam para observadores

**Validada em execução — serviço HTTP e PostgreSQL.** A publicação apenas da pose corrente perdia ataques que começavam e terminavam entre consultas. No primeiro controle de um participante, usando a classe Espadachim, o motor original registrou dano agregado de 13, mas nenhuma das 14 consultas continha pose de ataque. Com a publicação do histórico visual recente, 13 das 14 consultas passaram a conter a informação de ataque. O dano agregado permaneceu em 13 nesse ensaio; esse valor não é uma contagem de impactos. Esse controle histórico demonstra a perda no caminho compartilhado; a prova específica do Mosquete aparece abaixo.

O controle final equivalente usa a classe Atirador, Mosquete 4 e alvo ao norte nas duas versões. Em dez segundos, um cliente recebeu um início de ataque distinto na baseline e 13 na integração, em 14 respostas HTTP 200 de cada lado, com dano positivo nas duas. Em 16 clientes, as respostas contendo pose ao norte passaram de 13 para 211 em 214 consultas, e os inícios distintos recebidos passaram de 16 para 162. A seção de carga final apresenta também o custo de tráfego, a continuidade da simulação e os limites desse ensaio.

O Boss Semanal e as arenas passam a publicar ataques e impactos recentes, usando as identidades e os horários autoritativos existentes. A apresentação consome o evento pelo seu relógio, evita reinício por snapshots equivalentes e encerra poses vencidas. Frutas recebem uma projeção explícita de campos visuais; essa projeção não concede ao cliente poder para decidir dano, recarga ou resultado.

**Verificada estaticamente e por execução de seleção.** O Mosquete de Convés, item 4, já tinha fonte própria para o norte, com três estados de desenho distribuídos por uma linha de tempo de 48 ticks. A ordem corpo/braços/arma/mãos e a oclusão parcial da arma fazem parte da fonte aprovada. Não foi usado outro sentido como substituto. As armas 4, 5, 113, 115 e 116 compartilham o caminho investigado.

### Mosquete ao norte com autenticação e observador independente

**Validada em execução — duas sessões HTTP, PostgreSQL, combate autoritativo e dois contextos Chromium.** O teste `weekly-firearm-authenticated-browser.mts` configurou um atirador com Mosquete 4 e peitoral 6, manteve o alvo ao norte e recebeu os ataques reais pela rota `/frame`. O compositor de produção desenhou continuamente nos dois clientes. Foram capturados três ataques com `startedAt` distintos: dois antes do reload do observador e um após reload, retomada explícita do controle por epoch, saída e reentrada no evento.

Na mesma fase normalizada de 42%, os três pares de PNGs local/observador foram exatamente iguais, com 2.225 pixels não transparentes e âncora de comparação `(128, 194)`. O servidor confirmou dano acumulado de seis; os erros de JavaScript, de worker e de recursos ausentes foram zero. O helper de observação não inventa ataques nem altera seus horários. A comparação normalizada comprova o desenho da mesma fase; não afirma que dono e observador exibem essa fase no mesmo instante, pois a apresentação remota conserva o buffer de 850 ms.

O teste usa páginas pequenas com o compositor real e o transporte autenticado. **Não executada com sucesso — interface completa de três sessões.** Na tentativa com o jogo inteiro, o personagem alcançou a preparação exata após 45,94 s, mas a interação com `#closePanel` excedeu o timeout de 30 s. O diagnóstico mostrava o painel já fechado, sem conclusão da chamada de clique. A captura e o log foram preservados. O RSS agregado do Chromium chegou a aproximadamente 1,97 GiB; isso não basta para atribuir a falha a falta de memória.

Uma correção restrita ao harness mantém as assertivas de painel inicialmente visível, clique normal e painel finalmente oculto. Ela só recupera `TimeoutError` quando registra um clique confiável no botão e confirma o mesmo documento, URL, sessão, personagem e painel; o jogador deve continuar autenticado e controlado no porto, com os controles visíveis, habilitados e sem `inert`. O teste do helper passou de RED para **6/6 GREEN** e entrou no gate Node do workflow. Na retentativa Chromium, o primeiro contexto registrou exatamente um `click` com `isTrusted=true` e satisfez todos esses predicados: esse é o último estágio confirmado no log. Entretanto, a execução completa **falhou pelo limite externo de 270 s, exit 124**, sem relatório final de três sessões nem novo `failure.json`. O log não identifica qual espera posterior ficou pendente; a mensagem de encerramento da conexão PostgreSQL foi consequência da parada pelo limite. Não se infere uma causa no produto a partir desse encerramento nem se declara o fluxo completo do HUD aprovado. Comando, hashes do harness e do pacote publicado e evidência da recuperação estão em `evidence/weekly-journal-harness-validation.json`, `evidence/weekly-journal-harness-review.md` e `test-runtime/weekly-browser-firearm-journal-retry.log`.

### Preparação de jogadores remotos

**Validada em execução — regressões do cliente.** O aquecimento de ataques reconhecia a cena de caçada, mas não a cena de batalha. Além disso, preparar uma direção no porto podia marcá-la como aquecida para o combate. O estado de preparo agora distingue a cena de combate; o primeiro ataque remoto pode usar o recurso preparado antecipadamente.

**Validada em execução — teste do agendador e do cache reais, com compositor substituído para isolar o custo.** Identidades e facções diferentes recompunham imagens iguais. Os peers agora reutilizam o raster imutável quando fonte, aparência, ajustes e direção coincidem. No caso de dois personagens visualmente iguais, as composições de repouso/caminhada/ataque caíram de seis para três. Aparências ou armas diferentes continuam separadas. Os testes excedem o orçamento de 32 MiB, mantêm um ataque ainda referenciado e verificam liberação única na saída, inclusive com preparo pendente cancelado.

Esse resultado mede quantidade de composições evitadas; ele não é, sozinho, uma medição de FPS.

### Botas em ações sem arma

**Validada em execução — seleção e Canvas real.** Três provedores de botas rejeitavam a flag de arma oculta mesmo depois de o compositor isolar apenas a roupa sobre a pose desarmada. A primeira consulta podia gravar a omissão em cache, tornando o resultado dependente da ordem de carregamento.

A correção normaliza as flags somente na consulta interna da peça já isolada. A configuração externa continua sem arma, e a arma equipada não é removida do personagem. Foram exercitadas 560 combinações de classe, corpo, bota e direção; as ordens arma oculta primeiro e arma visível primeiro foram verificadas. A comparação de 256 frames reais, com peitoral e calça, exigiu igualdade RGBA com a pose desarmada aprovada e movimento entre fases. Itens e variantes desconhecidos continuam recusados.

O teste de navegador também expôs uma falha de preparo do repouso sem arma, efetivamente solicitado pelo plano de gestos de fruta: as luvas 25/26 eram recusadas ao norte/sul pela flag externa, apesar de a peça já estar isolada. A consulta interna de luvas agora usa o repouso desarmado normal, mantendo os testes de corpo, material, rig e propriedade da fonte. A regressão de seleção cobre 160 casos e preserva a recusa de itens/variantes desconhecidos. Outros 96 desenhos reais de repouso foram comparados com suas referências, totalizando 352 frames de roupa nesse gate. A repetição final em dois navegadores passou nos 24 casos de gesto sem arma e em 144 comparações de fase, sem erros de preparo.

### Luffy e Coby diferiam entre dono e observador

**Validada em execução — reprodução no Chromium e regressões de cache.** A preparação local criava um raster de mundo com metade das dimensões do atlas, mas a consulta de um observador independente usava o atlas original. Mesmo com a mesma ação, fase, âncora e escala, a reamostragem resultava em contornos diferentes. O teste exigia igualdade de pixels e permaneceu falhando até a correção; não foi ampliada sua tolerância.

Os dois consumidores agora obtêm a mesma representação de mundo já usada pelo personagem local. Cada skin conserva sua qualidade de reamostragem existente; os originais completos continuam disponíveis para inventário e retratos. A cache remota possui limites de 12 fontes e 32 MiB, com proteção das referências do plano local e da pose mantida durante transições. Esse limite é da cache remota, não de toda a memória do personagem. Os testes também verificam pedido de inventário durante resize, troca de plano, conclusão atrasada após desequipar e liberação única.

### Encerramento antecipado do histórico Phoenix

**Validada em execução — histórico real de apresentação, persistência JSON, projeção pública e consumidor de desenho.** Quando um job Phoenix era removido antes do seu término, o histórico reduzia `until`, mas conservava `visualUntil`. A leitura pública reconstruía a cauda original, permitindo mais um desenho do efeito já encerrado. A regressão reproduziu isso tanto com o estado anterior fornecido quanto apenas com o histórico persistido.

A projeção agora conserva o encurtamento do prazo visual, limitado ao término da arte aprovada. Remoção antecipada encerra a cauda; conclusão natural conserva o efeito final existente. Os dois casos novos passaram, junto aos testes de três caudas naturais e do motor de frutas: 75 testes nesse grupo. Não se atribui essa falha ao comando completo `E.cancel`, que já apagava o histórico; o defeito demonstrado era o tratamento da remoção antecipada dentro da camada de histórico.

### Referências de material e identidade feminina em nove armas

**Validada em execução — regressões com PNGs reais e inspeção do Chromium.** A primeira varredura de peças revelou onze falhas de ataque em nove armas femininas. Nos canhões/braços 15/117, manopla112 e adagas71–74, o adaptador de identidade feminina também interceptava chamadas internas usadas para reconstruir a referência original de material. A comparação recebia a cabeça ou geometria final feminina onde esperava a fonte original. A guarda recusava o preparo; não faltava um arquivo.

As provas internas agora usam explicitamente a composição original. A identidade feminina continua aplicada à saída final. No relicário32, a íris é verificada e recolorida na fonte antes da composição da cabeça, conservando a exigência exata das âncoras `NECK/NOSE`. Nas adagas e na manopla112, a prova da anatomia/material original é separada da contribuição final feminina, inclusive quando o alpha da identidade difere. Os erros não são capturados e ignorados: fonte, rig ou material sem prova continuam causando rejeição.

O W119 lateral tinha outra causa: seu caminho manual separava as camadas de cabeça antes de chamar o compositor, e o adaptador feminino não encontrava a passagem de cabeça que precisava observar. A correção entrega essa passagem ao receptor feminino e mantém o deslocamento autoral de dois pixels e o metal por cima. O caminho masculino conserva os 16 rasters de referência em leste/oeste.

O teste novo das outras nove configurações de arma/direção passou em 27 casos: preparação feminina de todas as fases, 76 estados masculinos idênticos à baseline e rejeição de fontes ou âncoras adulteradas. O gate publicado, com essas regressões, W119, botas/luvas e W15, passou em **41/41**, sem skips. As cores fixas desse gate não representam todas as personalizações possíveis.

### Arredondamento de borda do canhão15 no Chromium

**Validada em execução — diferença reproduzida entre Canvas Node e Chromium, sem alteração de PNGs.** Além do problema feminino, o recorte poligonal do ataque sul de W15 produzia valores diferentes em versões de Canvas. No vértice `(255,343)`, a referência original era `[65,36,29,255]`, enquanto a reconstrução neutra do Chromium era `[65,35,28,255]`. A guarda exata rejeitava também o corpo masculino. Não foi adotada uma tolerância genérica: ela aceitaria materiais diferentes e não preservaria necessariamente o resultado recolorido.

A correção usa testemunhos finitos para os **214 pixels da máscara que cruzam a borda do polígono**, em oito fases. Antes de aplicar um resultado, verifica a autoridade, as fontes, o polígono, a máscara, a contagem e os valores RGBA do corpo original, arma, recorte e material atual. Todos os demais pixels mantêm a comparação anterior. O gerador lê as fontes reais e desativa somente a consulta a essa tabela em memória, para não gerar uma prova a partir dela mesma; as guardas antigas permanecem ativas durante a captura.

Foram capturadas **190 configurações e 1.520 estados**, com oito peles nos dois corpos, dez cores de cabelo e seis cores de olhos nos controles descritos pelo gerador. A tabela final tem **1.571 materiais inequívocos**, preservando byte a byte as 1.509 entradas masculinas anteriores e acrescentando 62 materiais femininos. Não houve mudança de entrada na borda nas 144 comparações de cabelo nem nas 30 de olhos. Essas contagens representam a captura do material nessa região, não 1.520 sessões de jogo.

A regressão masculina compara **todos os pixels de 64 quadros** com a composição independente das fontes originais, incluindo alpha, íris, relógio e paleta. Também rejeita seis adulterações de corpo, metal, recorte, máscara, polígono e contagem. A primeira repetição no Chromium passou nas **36 configurações e 288 pares de ataque**, mas o processo continuou marcado como falha por três erros adicionais no aquecimento de idle/walk sul de W15. Esse resultado intermediário permanece em `owned-contacts-browser-final/report.json`; ele não é chamado de aprovação integral do navegador.

O caminho de repouso/caminhada usa a mesma placa F0, mas mantém uma separação própria entre corpo e equipamento. A correção adicional conserva os 30 pixels de borda e sua cobertura alfa canônica, com 177 pares distintos de material/resultado. A equivalência com o estado0 do ataque foi provada em 240 comparações das oito peles. **Todos os 272 quadros de idle/walk nos dois corpos permaneceram idênticos à baseline**, incluindo os 16 estados de caminhada. O teste também verifica as duas superfícies de composição e rejeita sete adulterações.

**Validada em execução — repetição Chromium após ambas as correções.** O gate final passou em **68/68 configurações e 544 comparações exatas**, sem erro de JavaScript nem recurso ausente, em 156,06 s. Foram 36 configurações de ataque, 16 de idle e 16 de caminhada, em dois contextos independentes. Idle e caminhada são preparados e desenhados explicitamente, para que a falha de um aquecimento assíncrono não fique escondida atrás de um ataque aprovado. A evidência está em `owned-contacts-browser-post-carry/report.json`.

O gate consolidado do build publicado passou em **81/81**, sem skips, em 52,15 s: 27 regressões de material feminino, sete de botas/luvas, seis de W119, o teste dos64 quadros completos de ataque W15 e 40 regressões de carry. Essas contagens de testes e de quadros são medidas distintas.


### Outros caminhos integrados

| Caminho | Correção | Evidência desta execução |
| --- | --- | --- |
| Projeção online e worker | Autenticação/presença em transação curta; projeção consistente `REPEATABLE READ READ ONLY`; autorização fresca antes da resposta | Testes PostgreSQL de progresso concorrente, revogação, expiração e tomada de controle |
| Leitura de aparências em salas compartilhadas | Lotes de até 32 apenas para projeção de leitura; escrita e simulação conservam lotes de quatro. A leitura maior desliga JIT apenas na transação atual | RED com cinco execuções do SELECT principal para 17 jogadores; GREEN com uma. EXPLAIN e teste real de restauração da configuração após COMMIT |
| Inicialização HTTP | Catálogo canônico preparado antes dos workers e de abrir a porta HTTP | Três testes do entrypoint compilado, incluindo falha de preparo |
| God Valley | Preparo de cena de batalha e reinicialização da apresentação ao morrer/renascer; espera limitada nas transições de abertura/encerramento | Contas e salas reais em PostgreSQL, incluindo contenção e rollback limitado |
| Guerra dos Reinos | Interpolação das posições confirmadas, avanço de caminhada e histórico de ataques/efeitos | Testes de apresentação e concorrência com 24 participantes/observadores |
| Zoans e frutas | Ação/duração visual das habilidades, manutenção da forma durante carga, efeitos e caudas com expiração/cancelamento | Regressões do motor e consumidores; a matriz detalha a modalidade visual |
| Espada inicial W0 ao sul | Correção do arredondamento de alpha do Canvas a partir das camadas originais | Regressões de pixel e preparação das fontes, sem alteração dos PNGs |
| Sete Lâminas | Remoção dos caminhos residuais de teto de 16 e contagem pública correta | Admissão e simulação de 17 contas comuns; configuração antiga também exercitada |
| Bootstrap de banco | Concessões mínimas já previstas na migração de indicação para roles criadas posteriormente | Banco local com permissões reais; histórico de recompensas continua protegido |

## Regras preservadas

As alterações de cadência contidas na PR #467 foram excluídas desta integração. A cadência dos almirantes, o perfil de combate das Sete Lâminas e o modificador PVP `0.25` da versão atual foram preservados. Os testes de compatibilidade aceitam apenas a assinatura conhecida da versão anterior, mantendo HP, relógios, RNG, projéteis, contribuições e recibos.

Nenhum teto novo de participantes foi acrescentado. Sete Lâminas deixa de aplicar o teto residual de 16. O Boss Semanal já possui máximo configurado de 16 e esse valor foi preservado como regra existente. Por isso, os ensaios com 25, 50 e 100 registros de Boss são explicitamente testes sintéticos de projeção, com worker desligado e participantes adicionais inseridos somente no banco descartável. Eles não demonstram admissão oficial de 100 jogadores nem capacidade de combate para esse volume.

## Inventário e matriz

**Verificada estaticamente.** O inventário foi extraído dos catálogos, recursos e registro efetivo após instalar os adaptadores, com 255 itens de catálogo, 95 itens visuais (92 equipamentos e três Visuais Completos), 5.976 registros de animação, 41.633 frames/ticks declarados e 27.880 dependências. As 483 fontes compactadas foram verificadas. Todas as dependências estavam disponíveis após gerar os índices do build; não houve problema de integridade no inventário gerado. O registro inclui o `hurt` sul de Phoenix acrescentado pelo adaptador em execução, que uma leitura isolada do arquivo de dados não identificava.

**Validada em execução de seleção, sem decodificação de imagens.** A matriz final percorreu 50.800 consultas, 1.270 conjuntos e os 92 equipamentos, nos dois corpos e nas quatro direções. Foram 25.400 consultas por corpo, incluindo idle com arma oculta, ataque sem arma, ataque equipado e caminhada. Todas selecionaram uma rota e declararam os slots visíveis esperados. A expectativa de chapéus 18/19 respeita a política real de ocultação aplicável; isso é registrado como ocultação intencional.

**Validada em execução — primeira varredura integral de Canvas.** Os 92 itens produziram 2.208 configurações de peça/corpo/ação/direção. Houve 8.788 desenhos equipados e 4.800 controles sem a peça, totalizando 13.588 desenhos efetivos. Foram 997 configurações de armas renderizadas, 1.176 configurações de roupa com diferença visível de pixels e 24 ocultações previstas pela política. Onze configurações de nove armas femininas falharam durante a preparação, apesar de terem passado na seleção. Os 44 desenhos previstos para essas configurações não foram contados como executados.

As falhas da primeira varredura são preservadas: W15 sul; W32 leste/oeste; W71–74 sul; W112 sul; W117 sul; W119 leste/oeste, todas em ataque feminino. Essa rodada é anterior às correções específicas subsequentes. As 736 caminhadas renderizadas apresentaram quatro rasters distintos; os 725 ataques que chegaram ao Canvas apresentaram dois a quatro, e o repouso permaneceu estático conforme a pose usada. A peça individual foi testada em um receptor de classe compatível; isso não demonstra todas as combinações peça/arma/classe.

O inventário inclui Luffy, Coby, Zoro, formas Zoan, efeitos, auras, monstros e chefes. A existência desses registros não equivale a comprovar toda ação especial em duas sessões online. As evidências de renderização e as lacunas são listadas separadamente nos artefatos.

Os seletores de apresentações especiais executaram 6.068 consultas: três Visuais Completos e nove formas Zoan, todas com rota selecionada. Isso continua sendo seleção sem pixels. O inventário conserva os flags do catálogo: Luffy mantém `approved:false` e `productionEnabled:false`, embora o consumidor existente aceite a skin equipada; esse comportamento foi registrado e seus recursos foram testados sem promover aprovação artística. Coby conserva seus flags atuais. Foram verificados hash, dimensões e limites das 503 imagens e dos 4.072 frames declarados dos três Visuais Completos.

**Validada em execução — Canvas das transformações.** As nove formas Zoan e seus 181 clips efetivamente registrados foram decodificados e desenhados em dois contextos isolados do renderer, em quatro fases: 724 comparações exatas e 1.448 desenhos. Não houve desenho vazio, diferença entre os contextos, recurso recusado nem contato com o limite do Canvas. O auditor registra ação/direção solicitada e resolvida, preservando aliases e reações de dano somente ao sul. Esses contextos VM não são navegadores ou sessões autenticadas; o teste comprova o raster dos pontos amostrados, não o ciclo online completo de transformação.

### Comparações reais de pixels no Chromium

**Validada em execução — dois contextos de navegador, compositor real e transporte de fixture.** Estes casos complementam a prova autenticada e não são apresentados como sessões de servidor:

| Bloco | Configurações | Comparações exatas | Resultado |
| --- | ---: | ---: | --- |
| Cinco rifles ao norte, dois corpos e oito conjuntos por pares | 80 | 480 | Passou |
| Mosquete nas outras três direções, dois corpos | 6 | 36 | Passou |
| Gesto sem arma, botas 8/148/155, dois corpos, quatro direções | 24 | 144 | Passou após corrigir também o idle de preparo |
| Luffy e Coby, Mosquete, dois corpos, quatro direções | 16 | 96 | Passou, incluindo troca com conclusão assíncrona atrasada |
| Zoro, quatro direções solicitadas e sete ações | 28 | 168 | Passou; o `hurt` resolve para o sul conforme o atlas aprovado |
| Mosquete norte em viewport 390 × 844 | 1 | 6 | Passou |
| Armas corrigidas e W15 idle/walk, após correção de carry | 68 | 544 | Passou; zero erros/ausências |

Cada caso compara dois ataques e as fases de 8%, 42% e 80%, ou as fases equivalentes das ações do Zoro. A matriz também verifica repetição, avanço da imagem, duplicação/ordem de snapshots e expiração. As oito roupas de risco exercitam pares entre peitorais 151/6, calças 21/22, botas 9/148 e luvas 25/26; não representam o produto cartesiano de todos os equipamentos. As cinco armas selecionam o mesmo loadout `gunner_rifle` nas skins, e o item 4 foi o representante desse loadout.

## Resultado por modo online

**Validada em execução — HTTP real, sessões independentes e PostgreSQL; sem renderização.** A rodada de transporte dos cinco modos passou em cinco de cinco testes e os mesmos cenários passaram novamente dentro do gate final de 59 testes PostgreSQL. O provedor externo de identidade é uma fixture; as sessões, autorização, cookies, rotas HTTP, estado persistido e workers são os reais do projeto.

| Modo | Participação e fluxo exercitados | Limite desta evidência |
| --- | --- | --- |
| Desafio das Sete Lâminas | Duas sessões HTTP, 29 respostas 200; janela fechada recusa ingresso e janela aberta admite ambos. Os dois clientes veem o mesmo grupo; saída e reentrada são exercitadas. Teste adicional de PostgreSQL admite e simula 17 contas em configuração persistida antiga | O teste HTTP não demonstra o clique no HUD nem fluidez de 17 navegadores |
| God Valley | 40 sessões HTTP, 331 respostas 200, duas salas isoladas de 20. Um segundo cliente da mesma sala observa a habilidade de fruta; o de outra sala permanece isolado. Saída e recompensa entregue uma única vez; testes de abertura/encerramento sob contenção | Inscrição inicial usa o relógio controlado e transação reais da fixture; clique de inscrição e renderização de 40 clientes não foram demonstrados por este teste |
| Guerra dos Reinos | 24 sessões HTTP, 97 leituras 200. Worker avança em três rajadas, incluindo 72 polls; dano e resultado/Elo únicos | Arena inicial persistida pela fixture; entrada pelo HUD e observação simultânea em 24 navegadores não são demonstradas |
| Liga do Coliseu | Duas sessões HTTP; HUD/session, desafio, resposta perdida, reenvio idempotente, replay e ranking confirmado. Replay de outro usuário é recusado | O HUD/session de produção é executado em Node, sem navegador. O adversário é persistido e assíncrono; não foi observado um duelo entre dois jogadores conectados em tempo real |
| Boss Semanal | Três sessões HTTP (dois operadores e um usuário externo), 38 respostas 200; configuração e abertura privada, replay idempotente, entrada dos dois operadores, isolamento, cancelamento e retorno ao porto. Três recusas 404/409 esperadas | Evento privado de teste. Carga oficial local, recompensas e navegador são evidências separadas |

O gate final passou em **59/59 testes**, sem skips, em **72,87 s**, depois da comparação de carga alinhada e antes da atualização posterior da main. Inclui expiração/revogação, controle da sessão, autorização, contenção, agendamento, reinício, morte/resultado e recibos de recompensa; também os três casos de inicialização do serviço compilado e Coliseu por domínio e HTTP. O teste adicional de JIT explica a diferença para a rodada anterior de 58 testes, preservada em `events-final.log`. O log final é `events-pg-final.log`.

Nessa execução final, o caso compartilhado registrou 17 jogadores, 85 frames em cinco rajadas e cinco avanços do worker durante as rajadas, com p95 de 235,17 ms. A Guerra registrou 72 polls em três rajadas, p95 de 116,12 ms e resultado/Elo idempotente. São observações dos testes funcionais, não uma comparação antes/depois. A rodada anterior de cinco modos executou sob outras suítes e suas latências não são usadas para avaliar a otimização.

## Histórico: primeira comparação do Boss com 16 clientes HTTP

**Validada em execução — 16 clientes HTTP reais sem renderização, PostgreSQL local, worker ativo.** Cenário de aproximadamente dez segundos por versão, consultas a cada 750 ms e 214 respostas HTTP 200 em cada lado. Os personagens usam uma configuração de teste com chefe de HP alto e ataque baixo para manter o combate observável; não é medição da dificuldade de produção. Esta comparação antecede a otimização adicional dos lotes de leitura.

| Medida | Base | Após separar projeção e publicar históricos |
| --- | ---: | ---: |
| Latência HTTP p50 | 24,02 ms | 24,12 ms |
| Latência HTTP p95 | 58,73 ms | 57,26 ms |
| Latência HTTP p99 | 70,14 ms | 66,01 ms |
| Idade da simulação p95 | 495 ms | 209 ms |
| Ciclos que avançaram, entre 100 tentativas | 37 | 70 |
| Respostas com pose de ataque | 26/214 | 211/214 |
| Tráfego agregado | 657.233 bytes/s | 906.623 bytes/s |
| Payload p95 | 33.425 bytes | 48.266 bytes |
| CPU do processo do ensaio, equivalente de um núcleo | 33% | 37% |
| Event loop p95 | 11,43 ms | 13,41 ms |
| Event loop p99 | 26,97 ms | 18,56 ms |
| RSS após ensaio | 456,87 MiB | 457,00 MiB |

A melhora principal foi continuidade do combate e presença dos ataques nas respostas; a latência HTTP p95 praticamente não mudou. O histórico visual elevou o tráfego em aproximadamente 38%. O custo de CPU e o p95 do event loop também subiram nessa rodada. Essa troca é explícita e não deve ser apresentada como melhora universal.

Os orçamentos de laboratório foram HTTP p95 até 250 ms e idade da simulação p95 até 1.000 ms. Ambos os lados atenderam a esses dois limites no ensaio de 16 clientes; o critério adicional de ataques observáveis expôs a falha funcional da base.

### Regressão encontrada durante a otimização de lotes

Uma rodada intermediária com lote 32, antes da proteção de JIT, piorou o Boss de 16 participantes: HTTP p95 de 2.167,98 ms, idade da simulação p95 de 2.941 ms e 77 períodos de consulta perdidos. Esse resultado é mantido nas evidências. Uma repetição isolada do mesmo volume voltou a 57,28 ms, mostrando que a piora não era constante.

O EXPLAIN do SELECT real confirmou que estatísticas frias podem ultrapassar o limiar de compilação JIT: com 100 personagens, os lotes de 16/32 acionaram 113/112 funções compiladas; após ANALYZE, os mesmos planos ficaram abaixo do limiar e executaram em 0,50/0,79 ms. Isso comprova um risco de compilação em leituras curtas, mas não atribui sozinho todo o atraso de segundos observado na rodada anterior.

A correção aplica `SET LOCAL jit=off` somente à projeção de leitura maior que quatro registros. COMMIT/ROLLBACK restaura a configuração da conexão. O teste determinístico força o limiar de JIT, inspeciona o plano PostgreSQL real e confirma a restauração; não depende de um limite frágil de milissegundos. As medições posteriores são identificadas separadamente das rodadas anteriores.

## Comparação final equivalente: Mosquete 4 e alvo ao norte

**Validada em execução — HTTP e PostgreSQL locais, sem renderização.** As duas versões usam o mesmo runner, classe `gunner`, arma inicial W4 confirmada pelo serviço, alvo ao norte, janela de dez segundos e consultas a cada 750 ms, com uma requisição em voo por cliente. Cada versão executou um cliente e depois 16; todos foram admitidos normalmente, sem injeção no banco. O HP de teste do chefe foi fixado em um bilhão e seu ataque em um para manter a luta observável. A cadência e as regras autoritativas permanecem as existentes.

Os relógios do evento e dos personagens foram alinhados somente após concluir a entrada, o posicionamento, os comandos de auto e duas leituras de aquecimento. A idade do evento imediatamente antes desse alinhamento foi 63/193 ms na baseline e 60/183 ms na integração, para um/16 clientes. O guard de pausa maior que dois segundos do produto permaneceu intacto. A máquina estava em janela exclusiva, sem build, Chromium, raster ou outras suítes deliberadamente concorrentes.

| Medida | Base: 1 cliente | Integrado: 1 cliente | Base: 16 clientes | Integrado: 16 clientes |
| --- | ---: | ---: | ---: | ---: |
| Respostas HTTP 200 | 14 | 14 | 214 | 214 |
| HTTP p95 | 33,90 ms | 21,85 ms | 71,85 ms | 53,38 ms |
| Idade da simulação p95 | 161 ms | 211 ms | 552 ms | 202 ms |
| Avanços do worker | 70 | 71 | 25 | 71 |
| Personagens com auto ativo ao final | 1 | 1 | 16 | 16 |
| Respostas contendo pose ao norte | 1 | 13 | 13 | 211 |
| Inícios de ataque ao norte distintos recebidos | 1 | 13 | 16 | 162 |
| Dano agregado | 12 | 10 | 165 | 170 |
| Tráfego agregado | 24.473 bytes/s | 24.868 bytes/s | 676.314 bytes/s | 879.906 bytes/s |
| CPU do processo do ensaio | 8% | 7% | 43% | 44% |
| Event loop p95 | 10,40 ms | 10,46 ms | 12,26 ms | 15,70 ms |

Os quatro casos passaram os budgets locais de HTTP p95 até 250 ms e idade p95 até 1.000 ms. Todos mantiveram auto ativo, dano positivo, zero roster malformado, zero falha do worker e zero período de consulta perdido. O critério adicional de combate sustentado exige todos os participantes com auto ativo e ao menos 70% da duração medida acumulada na simulação de cada um; a menor duração entre os 16 da baseline foi 9,454 s e, na integração, 9,927 s.

Em 16 clientes, HTTP p95 reduziu 25,7%, idade p95 reduziu 63,4% e os avanços passaram de 25 para 71. O tráfego aumentou **30,1%**, de 676.314 para 879.906 bytes/s, enquanto CPU passou de 43% para 44%. O custo maior do histórico continua explícito. Essa rodada não substitui a primeira comparação, cujo aumento de tráfego foi de aproximadamente 38%. No caso de um cliente, a idade p95 subiu de 161 para 211 ms, apesar da redução de latência HTTP. São amostras curtas individuais, sem intervalo de confiança ou ensaio prolongado.

**Topologia medida:** geradores HTTP, handler e `tickWeeklyBosses` executam no mesmo processo Node, com pool de 12 conexões ao PostgreSQL. CPU e RSS referem-se a esse processo inteiro, incluindo o gerador; não são consumo exclusivo do servidor e não incluem o processo PostgreSQL. O ensaio não reproduz o pool de workers de produção em threads/processos separados. A comparação relativa mantém essa topologia nas duas versões; os valores não certificam capacidade da VPS nem FPS.

Evidências: `shared-gunner-baseline-final.json`, `shared-gunner-integrated-final.json` e `server-load-final.csv`. Os dois JSONs registram o runner SHA256 `c0f78abd280f3d622b2df37cb28fcca29a20b3211b3d74b06f69cb49b6310344`, HEAD, alterações locais e hashes dos arquivos de runtime. `fruit-visuals.cjs` é `null` na baseline, onde não existe, e SHA256 `059172a03ccd8c47bacb10e4d2f0a0028be8681059d7f501b81e911371427dbb` na integração medida. A primeira tentativa de coletar esse hash no baseline abortou antes de medir; após corrigir apenas a proveniência, o par completo foi repetido. A tentativa integrada anterior permanece em `shared-gunner-integrated-aligned.json`.

## Sete Lâminas: 50 e 100 participantes com relógios alinhados

**Validada em execução — admissão real, HTTP e PostgreSQL locais; falhou em sustentar combate neste ensaio.** Todos os participantes entraram pelo comando normal, com a arma inicial de Espadachim; nenhum foi injetado. O guard de pausa do produto e a mesma topologia de processo único foram preservados. A janela alvo foi de dez segundos; a duração efetiva, incluindo conclusão das requisições e do tick em voo, foi de 10,81/12,02 s.

| Medida | 50 participantes | 100 participantes |
| --- | ---: | ---: |
| Admitidos normalmente | 50/50 | 100/100 |
| Respostas HTTP 200 | 636 | 435 |
| HTTP p95 | 973,00 ms | 3.034,53 ms |
| Idade da simulação p95 | 6.873 ms | 7.778 ms |
| Avanços do worker | 3 | 2 |
| Auto ativo ao final | 0 | 0 |
| Dano agregado | 0 | 0 |
| Períodos de consulta perdidos | 6 | 949 |
| CPU do processo do ensaio | 119% | 116% |
| Tráfego agregado | 3.900.705 bytes/s | 4.210.544 bytes/s |
| Idade antes do alinhamento inicial | 433 ms | 801 ms |

O alinhamento remove o atraso artificial acumulado durante a montagem; a falha de continuidade persiste nessa rodada. HTTP 200 e zero roster malformado não bastam para classificá-la como combate saudável. Os budgets e o critério de combate sustentado falharam; o runner terminou com código 2. CPU acima de 100% significa mais de um núcleo equivalente usado pelo processo do ensaio. A saturação observada não demonstra, por si, o limite dos workers separados da produção.

O resultado está em `shared-swords-aligned.json`. Seu runner SHA256 é `7c0a80c8dfdc5d34884472636ba07fdb658cc7cf6d7df15735b80ced976c4384`; a única mudança posterior para o runner do par Boss foi registrar `null` para arquivo ausente na proveniência. A montagem e o critério de combate sustentado são os mesmos.

### Rodadas anteriores preservadas

- `shared-weekly-baseline.json` e `shared-weekly-integrated.json`: primeira comparação, anterior ao batching; o caso decisivo de 16 clientes foi executado sem a transferência de assets que coincidiu com volumes menores. A proveniência complementar está em `weekly-comparison-provenance.json`.
- `shared-weekly-baseline-clean.json` e `shared-weekly-final.json`: rodada com lote 32 antes da proteção JIT, incluindo a regressão de 2.167,98 ms em 16 clientes. O Boss recusou as tentativas de 25/50/100 ao atingir seu teto existente de 16.
- `shared-weekly-jit.json`: repetição de 16 clientes após proteção JIT, antes do alinhamento final, com p95 HTTP de 50,34 ms, idade p95 de 214 ms e todos os 16 em auto. Não é o par equivalente final de gunner.
- `shared-swords-final.json` e `shared-swords-jit.json`: rodadas anteriores à correção da montagem do ensaio. A de 25 participantes sustentou a atividade; 50/100 apresentaram atrasos e auto desligado. A saída 0 do runner antigo em parte dessas rodadas não representa aprovação do combate; o critério foi corrigido e a repetição alinhada acima permanece vermelha.
- `shared-projection-integrated.json`, `shared-projection-final.json` e `shared-projection-jit.json`: apenas projeção sintética de Boss acima de 16, com participantes extras no banco descartável e worker desligado. Não medem admissão oficial nem combate de 50/100 participantes.

## Renderização: um Chromium com 1 a 100 entidades simuladas

**Validada em execução — compositor e Canvas reais, personagens simulados em um único cliente.** Foram usados dois visuais repetidos, um contexto novo por população, janela fria de poses de dois segundos, iniciada **depois de `qa.ready`**, e janela aquecida de dois segundos após o preparo das fontes exatas. As duas versões usaram Chromium 158, o mesmo harness e tracing ligado. Há uma amostra por condição. Não são 100 navegadores, 100 aparências distintas nem um teste autenticado de capacidade. “Frio” aqui descreve a preparação inicial das poses após o core estar pronto; a janela exclui a carga e o parsing inicial de JavaScript e não mede a entrada no HUD. Não se afirma que o cache de arquivos do sistema operacional estava vazio.

Os valores seguintes são baseline → integração. “Todos exatos” é a primeira observação de todos os personagens no compositor exato, não tempo até interação do HUD. A janela aquecida só começa depois da estabilização do preparo.

| Entidades | Todos exatos (ms) | Início da janela aquecida (ms) | RAF p95 frio (ms) | Maior RAF frio (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1359,1 → 1308,5 | 2659,0 → 2908,5 | 149,9 → 149,9 | 216,7 → 200,0 |
| 10 | 1672,1 → 2460,7 | 4822,0 → 6227,2 | 83,3 → 116,6 | 216,7 → 283,3 |
| 25 | 1751,4 → 2108,8 | 6151,2 → 6025,3 | 150,1 → 149,9 | 199,9 → 250,1 |
| 50 | 1820,6 → 1805,0 | 7953,7 → 7538,1 | 100,0 → 100,1 | 216,7 → 250,1 |
| 100 | 2099,4 → 2122,7 | 11915,7 → 11305,6 | 133,2 → 100,0 | 266,7 → 416,7 |

| Entidades | FPS aquecido | RAF mediano (ms) | RAF p95 (ms) | RAF p99 (ms) | Maior RAF (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 60,0 → 59,5 | 16,7 → 16,7 | 16,7 → 16,7 | 16,8 → 16,8 | 16,8 → 33,4 |
| 10 | 60,0 → 59,5 | 16,7 → 16,7 | 16,8 → 16,7 | 16,8 → 16,8 | 16,8 → 33,3 |
| 25 | 60,0 → 58,5 | 16,7 → 16,7 | 16,8 → 16,8 | 16,8 → 33,4 | 16,8 → 33,4 |
| 50 | 47,2 → 48,7 | 16,7 → 16,7 | 50,0 → 33,4 | 83,4 → 66,6 | 83,4 → 66,6 |
| 100 | 23,6 → 24,6 | 50,0 → 49,9 | 66,7 → 66,7 | 83,4 → 83,4 | 83,4 → 83,4 |

O ganho funcional de compartilhar composições foi comprovado pelo teste de cache, mas esta amostra não demonstra melhora universal de fluidez. Com 50 entidades, o p95 aquecido caiu de 50 para 33,4 ms; com 100, permaneceu em 66,7 ms, e o p99 permaneceu em 83,4 ms. O primeiro preparo de dez entidades piorou de 1.672,1 para 2.460,7 ms. Com 100, o maior intervalo frio subiu de 266,7 para 416,7 ms. Esses resultados são mantidos, sem transformar um gate de ausência de erros em aprovação de desempenho.

Como referência de leitura para uma apresentação próxima de 60 Hz, p95 de 33,4 ms e p99 de 50 ms são limites de avaliação desta amostra, não uma meta histórica atribuída ao projeto. Os casos aquecidos de 1/10/25 atendem a ambos; 50 ainda excede p99 e 100 excede os dois. Os percentis frios mostram que o preparo ainda produz pausas relevantes.

As tarefas longas incluem o preparo inteiro de cada população: os totais da integração foram 13/35/34/67/94 tarefas e 1.269/3.216/2.913/5.141/9.893 ms, respectivamente. O CSV inclui medianas, p95, p99 e picos de RAF e desenho. **Não executada — medição de heap, RSS ou memória GPU neste benchmark.** Limites de cache e bytes transferidos não foram usados como substitutos de memória medida. O descarte foi verificado por referências e fechamentos nos testes focados, sem uma certificação de ausência de vazamento em sessão prolongada.

Foi detectado um timestamp inicial de RAF anterior ao início do contador em cada população. Os relatórios brutos foram preservados; `firearm-raf-comparison.json` recalcula os indicadores excluindo somente intervalos não positivos (um por caso). A regra usa percentil por posto mais próximo. Não houve nova execução para produzir esses números, e a janela aquecida não teve exclusões.

## Suíte geral e regressões focadas

**Validada em execução.** A rodada completa de `npm test` passou nos 426 testes de fundação e em 462 dos 505 arquivos legados. O comando terminou com código 1. Os 43 arquivos que falharam foram executados individualmente no checkout de referência com os mesmos recursos rastreados: 41 também falharam na base. Os outros dois (`rework-authored-ordered-attacks` e `rework-female-walk-directions-world`) passaram tanto na base quanto na repetição separada do código integrado; a rodada inicial não registrou uma asserção conclusiva nesses dois casos.

Isso não torna a suíte geral verde. A lista integral e os logs constam em `general-suite-comparison.json` e `.csv`. Algumas fixtures antigas não carregam os índices gerados ou os providers atuais do navegador; outras mantêm expectativas de balanceamento/catálogo que já falham em `main`. Não foram alteradas regras de combate para satisfazer essas expectativas.

A suíte completa foi iniciada antes das últimas correções de skins e repouso sem arma. A validação dessas mudanças pertence aos gates focados finais, e não é atribuída retroativamente àquela execução. Os consumidores de roupa executados em série contra o build completo passaram em 27 de 27 casos, sem skips: 21 de composição feminina, cinco das botas e um consumidor de botas/luvas atualizado para carregar os providers realmente presentes no jogo.

O gate adicional de cabeças, cabelos e capacetes passou em 12 de 12 testes. Inclui espelhamento masculino, famílias femininas de capacete, 816 poses de cabelos nomeados, preservação da face, separação de paletas de pele/cabelo/íris e recusa de fontes sem comprovação. Isso amplia a cobertura dessas regras, sem transformar a paleta fixa da matriz principal em uma varredura de todas as cores.

## Reprodução

As dependências de arte precisam estar materializadas. O build estático gera índices que alguns testes não encontram em um checkout apenas textual.

```bash
npm ci --ignore-scripts
npm run build
npm run typecheck
python tools/build_pages.py
node --test --test-concurrency=1 tests/online-peer-raster-sharing.test.cjs tests/online-peer-preload.test.cjs tests/online-weaponless-boots.test.cjs tests/online-presentation-compatibility.test.cjs
node --import tsx --test --test-concurrency=1 tests/integration/server-online-frame-concurrency.test.mts tests/integration/server-shared-projection-batch.test.mts tests/integration/server-frame-authorization.test.mts
```

Os testes PostgreSQL exigem `TEST_DATABASE_URL` de um banco descartável autorizado e as migrações/roles de teste. Os auditores e runners acrescentados ficam em `tools/audit-online-animation-inventory.cjs`, `tools/audit-online-animation-routes.cjs`, `tools/load/shared-online-capacity.mts` e nos testes de navegador correspondentes. A configuração exata, os argumentos e os resultados da execução acompanham o pacote de evidências.

### Gate PostgreSQL final e carga compartilhada

O helper `authDatabase` exige PostgreSQL em `127.0.0.1`, `localhost` ou `::1`, cria um banco UUID por caso, aplica as migrações e remove somente esse banco ao terminar. O usuário local precisa das permissões de criação de bancos e das roles usadas pelas fixtures. O exemplo abaixo corresponde ao PostgreSQL portátil descartável desta execução; outra instalação local pode usar sua própria porta e credencial de teste.

```bash
export TEST_DATABASE_URL='postgresql://mare_test_admin@127.0.0.1:55438/postgres'

node --import tsx --test --test-concurrency=1 \
  tests/integration/server-world-warmup.test.mts \
  tests/integration/server-coliseu.test.mts \
  tests/integration/server-coliseu-http.test.mts \
  tests/integration/server-weekly-boss.test.mts \
  tests/integration/server-weekly-boss-schedule.test.mts \
  tests/integration/server-god-valley.test.mts \
  tests/integration/server-kingdom-war.test.mts \
  tests/integration/server-kingdom-war-elo.test.mts \
  tests/integration/server-pvp-animation.test.mts \
  tests/integration/server-war-poll-concurrency.test.mts \
  tests/integration/server-shared-projection-batch.test.mts \
  tests/integration/server-online-frame-concurrency.test.mts \
  tests/integration/server-frame-authorization.test.mts \
  tests/integration/server-daily-sword-capacity.test.mts

mkdir -p tmp
MARE_SHARED_LOAD_SCENARIO=weekly \
MARE_SHARED_LOAD_CLASS=gunner \
MARE_SHARED_LOAD_COUNTS=1,16 \
MARE_SHARED_LOAD_SECONDS=10 \
MARE_SHARED_LOAD_LABEL=weekly-gunner-aligned \
MARE_SHARED_LOAD_REPORT=tmp/shared-gunner-aligned.json \
node --import tsx tools/load/shared-online-capacity.mts

MARE_SHARED_LOAD_SCENARIO=swords \
MARE_SHARED_LOAD_CLASS=sword \
MARE_SHARED_LOAD_COUNTS=50,100 \
MARE_SHARED_LOAD_SECONDS=10 \
MARE_SHARED_LOAD_LABEL=swords-aligned \
MARE_SHARED_LOAD_REPORT=tmp/shared-swords-aligned.json \
node --import tsx tools/load/shared-online-capacity.mts
```

Execute as cargas em série, em janela sem testes, builds ou navegadores concorrentes. Para o antes/depois, use um checkout separado em `f7e658a`, com os assets materializados e dependências instaladas, e copie somente o mesmo `tools/load/shared-online-capacity.mts` para ele. Os helpers de fixture importados pelo runner existem nessa baseline e permanecem iguais. Execute a ordem `1,16` nas duas versões, variando os labels/caminhos dos JSONs para preservar cada resultado; compare também o `runnerSha256` registrado. O runner abre seu próprio HTTP em loopback e rejeita qualquer `MARE_LOAD_TARGET` preenchido.

Os valores de cenário são `weekly`, `swords` e `weekly-projection`. Somente o último injeta participantes acima do teto existente do Boss e desliga o worker; seus resultados são projeção sintética. `MARE_SHARED_LOAD_COUNTS` aceita de 1 a 100 por cenário de QA, `MARE_SHARED_LOAD_SECONDS` aceita de 5 a 60, e os relatórios só podem ser gravados em `tmp/` ou `infra/local/`, cujo diretório deve existir. Esses limites pertencem ao runner de teste. Campos `admitted`, `injected`, `workerEnabled`, `staging`, `correct`, `sustainedCombat` e `withinBudget` devem acompanhar os percentis; código de saída 2 sinaliza erro funcional ou combate não sustentado, enquanto um budget de latência reprovado também precisa ser lido no JSON.

O README principal e `docs/operations/LOCAL-SERVER.md` mantêm os comandos gerais de ambiente e integração. A reprodução específica deste ensaio é a sequência acima; o runner antigo `local-capacity.mts` mede outro cenário e não substitui esta comparação compartilhada.

## Dependências de implantação e limites

O cliente e o servidor devem ser publicados a partir da mesma revisão para obter o resultado completo. O cliente conserva fallback para mensagens antigas, mas o servidor antigo não fornece os históricos adicionais. O pacote Docker foi atualizado com os helpers necessários e o build estático inclui os consumidores novos. As alterações de bootstrap de permissões são para instalação do ambiente; não foi executado SQL em produção.

Não foi feita implantação nem validação de RTT, CDN, navegador móvel ou carga de jogadores reais em produção. As medições locais não são uma garantia de capacidade da VPS. Memória e descarte nos testes controlados não substituem um ensaio de longa duração em aparelhos reais.

A apresentação remota reutiliza o buffer temporal existente de 850 ms para reproduzir eventos recebidos entre polls. Esse atraso de apresentação é distinto do RTT e da idade da simulação; a melhoria de continuidade não significa remoção dessa latência visual. HP, dano, cooldowns e resultados continuam definidos pelo estado autoritativo.
