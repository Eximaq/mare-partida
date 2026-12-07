# Animações e fluidez online — auditoria de 6 de dezembro de 2026

## Escopo e identificação da execução

Esta auditoria parte de `main` em `f7e658a434e8982234a55cfc2d76000df7bd9a32` e integra, com revisão, o trabalho de apresentação e concorrência da PR #467. A implementação desta auditoria está na branch `fix/animacoes-fluidez-online`. Os resultados abaixo pertencem a esta execução; os números do documento `ONLINE-COMBAT-FLUENCY-2026-12-06.md` são históricos da PR #467 e não são reutilizados como novas medições.

Depois das medições de carga e do gate PostgreSQL de 59 testes, a branch incorporou o avanço da main para `7dda39a6e6e2aa513339e68c912ce0bd75c9cbee`, da PR #471, com os commits `1278cb16` e `dc1b500a`. Essa atualização altera três arquivos do Coliseu (`coliseu-presentation.ts`, `coliseu-combat.cjs` e seu teste de fundação), sem mudar os caminhos W4/Boss/Sete usados pelo runner. A baseline de carga permanece congelada em `f7e658a`; os números não são apresentados como nova medição posterior à atualização da main. O gate focado posterior passou em build e typecheck, nas sete assertivas de apresentação executadas contra os exports compilados e nos nove testes PostgreSQL de domínio/HTTP do Coliseu, sem skips. A cópia temporária do teste de apresentação alterou apenas três caminhos de importação, preservando todas as assertivas. `post-main471-coliseu-gate.json` e `.log` registram os comandos, resultados e hashes das fontes e do JavaScript compilado; as fontes relevantes permaneceram estáveis durante o gate. Não houve nova carga ou execução de renderer nessa verificação.

Ambiente: Linux, Node 24.22.3, PostgreSQL 17.12 local e Chromium 158.0.8127.0 sem interface. A investigação posterior de CI também executou Chromium 141.0.7390.37. O workflow usa PostgreSQL 18.6; os resultados remotos devem ser associados ao commit efetivamente executado. Todas as contas, certificados, bancos e dados de carga são descartáveis. Não houve acesso à VPS nem tráfego de carga contra produção.

Os relatórios de auditoria registram a revisão de base, alterações locais e hashes dos arquivos usados. As medições feitas antes do commit não devem ser interpretadas como medições do código limpo de `f7e658a`.

A primeira publicação desta auditoria está no [PR #472](https://github.com/Eximaq/mare-partida/pull/472), em rascunho. O commit local de validação `4c7d062db4961dae66d83d08c6960d4bd3bdcae5` e o commit publicado `5d9f8b309a11204cee2543c65d8eb68b84bd6b90` têm a mesma árvore Git, `16de691eba09e9db4bd868c30fa3473274e791a4`; a diferença de SHA é de metadados da publicação. A primeira rodada de CI aprovou as 142 verificações de fundação do workflow de fluidez, as 113 regressões CJS, o gate publicado de 81 testes e o workflow completo do Coliseu. Porém, revelou uma divergência adicional de Canvas no Chromium 141, contenção na transição God Valley e uma captura de caminhada que não concluiu no shared-lobby. As causas e as correções posteriores estão descritas abaixo. Os GREEN locais não substituem o estado vermelho daquela primeira execução remota; a decisão de merge exige conferir os checks do novo commit publicado e resolver falhas novas, obrigatórias ou de relação incerta, conforme `AGENTS.md`.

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

### Caminhada fria: percurso e disputa com o preparo de fundo

**Validada em execução — dois clientes autenticados com o jogo completo, Chromium 141.** O timeout da primeira comparação `walk/east` foi reproduzido. A tecla permaneceu pressionada por 90,98 s, mas o servidor aceitou apenas dois deslocamentos antes de o personagem alcançar um obstáculo. O preparo lateral terminou depois que a caminhada havia cessado; nenhum dos lados capturou a pose exata, portanto a comparação RGBA daquela etapa ainda nem tinha ocorrido.

O harness mantém o primeiro gesto frio e, se a captura ainda não existir ao atingir o limite navegável, percorre novamente o trecho já atravessado. Ele não aquece a pose antes do gesto, não altera o timeout de 90 s e conserva a igualdade exata. A reconexão compara a direção autoritativa em que o ator efetivamente parou. Com apenas esse percurso corrigido, o agendamento anterior já passou na comparação visual e na reconexão; isso separa a limitação do percurso da latência fria real.

A cronologia também demonstrou trabalho evitável: um segundo ataque de fundo começava enquanto a caminhada solicitada ainda era preparada. A guarda em `drainWorldPrime` impede iniciar novo trabalho de fundo durante a preparação prioritária e preserva o job que já começou. O teste unitário reproduziu quatro jobs onde deveriam existir três; depois da mudança, as duas suítes de recuperação/agendamento passaram em 14/14. Elas foram acrescentadas ao workflow de fluidez, cujo bloco CJS ampliado passou localmente em 127/127.

| Medida fria, mesmo harness e recursos | Agendamento anterior | Com a guarda |
| --- | ---: | ---: |
| Duração do preparo local de `walk/east` | 4.821,3 ms | 3.597,4 ms |
| Duração do preparo remoto de `walk/east` | 3.861,3 ms | 3.742,3 ms |
| Captura local desde o primeiro keydown | 10.424,0 ms | 4.301,9 ms |
| Captura remota desde o primeiro keydown | 4.252,7 ms | 4.121,6 ms |

O preparo local caiu 1.223,9 ms, ou 25,4%, **neste único par**. No candidato, o ataque seguinte começou depois da conclusão da caminhada; a captura exata de ambos os lados ocorreu no primeiro gesto. Os sete PNGs normalizados de pose, roupas e reconexão permaneceram idênticos entre A e B. Screenshots do mapa inteiro têm posições finais diferentes e não são usados como prova de preservação da arte.

O custo frio remanescente de aproximadamente 3,7 s continua sendo uma limitação. Este A/B usa o modo visual até a reconexão; atraso artificial, lease, taxa sustentada, viagem e logout pertencem ao gate completo posterior. O teste serviu apenas o arquivo de agendamento anterior/candidato em memória sobre o mesmo `dist`, com os hashes registrados. `shared-lobby-cold-walk-report.{json,md}` conserva a cronologia original, os comandos, o A/B e as limitações. A igualdade estática dos arquivos antigos de mapa/agendamento com a baseline não é chamada de reprodução dinâmica na baseline.

**Validada em execução — gate integral posterior no pacote publicado.** O `shared-lobby-browser.mts` completo passou com duas contas autenticadas, HTTPS local, Node/PostgreSQL reais e Chromium 141, sem `VISUAL_ONLY`, trace de preparo ou substituição do módulo servido. Além dos pixels, roupas e posições, passaram caminhada, recuperação após falha de snapshot, reconexão, atraso artificial de 100 ms por pedido, retomada de controle expirado, 22 turnos de comandos com zero respostas 429, viagem/retorno, logout removendo o peer e preservação do save de demonstração. O código de saída foi 0; o tempo de parede, incluindo coleta, foi 143,23 s.

Os 312 scripts publicados e as fontes críticas ficaram idênticos durante esse gate; o fingerprint do conjunto publicado é `ed88e438fd35e5b4876b4fe701e03af0ab183eb694bd357b2291848a98e1e59f`, com `assetRevision=native96-0425c2013b7f5ec4`. `shared-lobby-final-published-141/result.json`, `provenance.json`, séries de movimento, capturas e log externo conservam o resultado. A sequência integral desse lobby passou; o cenário distinto de três sessões no HUD do Boss continua sem aprovação.

### Prova de posição quando um raster é compartilhado

**Validada em execução — defeito de instrumentação reproduzido de forma controlada.** No CI do head `89d4e7af`, o shared-lobby aprovou os quatro rasters idle, mas expirou na espera por chamadas de composição associadas aos dois nomes e à ação solicitada. Esse registro não era o contrato do produto: o raster ajustado pode ser composto por um ator e desenhado por outro, e uma fonte preparada para caminhada pode servir ao repouso. O probe também tinha um histórico limitado a 2.000 entradas. O artifact remoto não incluiu a fila; portanto, não se atribui o caso remoto especificamente a saturação, a um nome ou a determinada ordem de preparo.

A repetição local com o probe antigo e diagnóstico passou integralmente e não reproduziu esse timeout. A regressão controlada usa o cache real do lobby, o editor real de posições e um Canvas de 12×12: os pixels comprovam o deslocamento aprovado `[2,1]`, mas o raster compartilhado não gera uma nova composição com o nome do segundo consumidor. Outro caso demonstra o alias caminhada/repouso sem nova composição. Ambos falharam com a instrumentação anterior.

A correção fica em `tests/helpers/peer-visual-pixels.cjs`, `tests/shared-lobby-browser.mts` e `tests/peer-position-probe.test.cjs`. A prova acompanha o bundle preparado até o desenho efetivo no mundo e a captura normalizada. Exige manifesto integral, revisão, aplicação/bake dos ajustes, identidade visual, ator, fonte, direção e o mesmo bundle nos dois desenhos. A identidade local usa `characterId`; a remota usa `id`. Ausência de vínculo ou configuração incompatível falha fechada. Nenhum módulo de runtime, imagem ou deslocamento aprovado foi alterado.

**Validada em execução — regressões e gate integral posterior.** Os dez casos Node passaram, incluindo negativas de configuração não aplicada, ajuste não incorporado, manifesto diferente com mesma revisão, bundle sem prova e adulterações de identidade/fonte/direção. As 21 suítes CJS do workflow passaram em **137/137**, sem skips, em 4,61 s. A repetição integral no Chromium 141/PostgreSQL passou em **128,735 s**, sem `VISUAL_ONLY`, trace ou substituição de arquivos, com as quatro provas de posição e todas as etapas de roupa, caminhada, reconexão, atraso de 100 ms, controle, comandos, viagem/retorno e logout. Os 345 JavaScripts encontrados recursivamente em `dist` permaneceram inalterados; esse escopo é maior que os 312 scripts da raiz contados anteriormente. Evidências: `shared-lobby-position-probe/` e `final-cjs-position-probe.{json,log}`. A aprovação local não reclassifica o CI anterior; o novo head precisa do seu próprio resultado remoto.

### Botas em ações sem arma

**Validada em execução — seleção e Canvas real.** Três provedores de botas rejeitavam a flag de arma oculta mesmo depois de o compositor isolar apenas a roupa sobre a pose desarmada. A primeira consulta podia gravar a omissão em cache, tornando o resultado dependente da ordem de carregamento.

A correção normaliza as flags somente na consulta interna da peça já isolada. A configuração externa continua sem arma, e a arma equipada não é removida do personagem. Foram exercitadas 560 combinações de classe, corpo, bota e direção; as ordens arma oculta primeiro e arma visível primeiro foram verificadas. A comparação de 256 frames reais, com peitoral e calça, exigiu igualdade RGBA com a pose desarmada aprovada e movimento entre fases. Itens e variantes desconhecidos continuam recusados.

O teste de navegador também expôs uma falha de preparo do repouso sem arma, efetivamente solicitado pelo plano de gestos de fruta: as luvas 25/26 eram recusadas ao norte/sul pela flag externa, apesar de a peça já estar isolada. A consulta interna de luvas agora usa o repouso desarmado normal, mantendo os testes de corpo, material, rig e propriedade da fonte. A regressão de seleção cobre 160 casos e preserva a recusa de itens/variantes desconhecidos. Outros 96 desenhos reais de repouso foram comparados com suas referências, totalizando 352 frames de roupa nesse gate. A repetição final em dois navegadores passou nos 24 casos de gesto sem arma e em 144 comparações de fase, sem erros de preparo.

### Luffy e Coby diferiam entre dono e observador

**Validada em execução — reprodução no Chromium e regressões de cache.** A preparação local criava um raster de mundo com metade das dimensões do atlas, mas a consulta de um observador independente usava o atlas original. Mesmo com a mesma ação, fase, âncora e escala, a reamostragem resultava em contornos diferentes. O teste exigia igualdade de pixels e permaneceu falhando até a correção; não foi ampliada sua tolerância.

Os dois consumidores agora obtêm a mesma representação de mundo já usada pelo personagem local. Cada skin conserva sua qualidade de reamostragem existente; os originais completos continuam disponíveis para inventário e retratos. Cada cache de rasters de mundo de Luffy/Coby possui orçamento de 12 fontes e 32 MiB, com proteção das referências do plano local e da pose mantida durante transições. Esse orçamento descreve a retenção do cache, não todas as imagens ainda referenciadas ou toda a memória do personagem. A exceção para manter um único atlas maior permanece; os atlases aprovados testados cabem no orçamento. Zoro não recebe esse mesmo limite. Os testes também verificam pedido de inventário durante resize, troca de plano, conclusão atrasada após desequipar e liberação única.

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

A primeira correção usa testemunhos finitos para os **214 pixels da máscara que cruzam a borda do polígono**, em oito fases. Antes de aplicar um resultado, verifica a autoridade, as fontes, o polígono, a máscara, a contagem e os valores RGBA do corpo original, arma, recorte e material atual. Nessa etapa, os demais pixels mantinham a comparação anterior; a diferença opaca descoberta depois está detalhada na seção seguinte. O gerador lê as fontes reais e desativa a consulta à tabela em memória, para não gerar uma prova a partir dela mesma; as guardas antigas permanecem ativas durante a captura. Após a correção posterior, o gerador também desativa o helper escalar.

Foram capturadas **190 configurações e 1.520 estados**, com oito peles nos dois corpos, dez cores de cabelo e seis cores de olhos nos controles descritos pelo gerador. A tabela final tem **1.571 materiais inequívocos**, preservando byte a byte as 1.509 entradas masculinas anteriores e acrescentando 62 materiais femininos. Não houve mudança de entrada na borda nas 144 comparações de cabelo nem nas 30 de olhos. Essas contagens representam a captura do material nessa região, não 1.520 sessões de jogo.

A regressão masculina compara **todos os pixels de 64 quadros** com a composição independente das fontes originais, incluindo alpha, íris, relógio e paleta. Também rejeita seis adulterações de corpo, metal, recorte, máscara, polígono e contagem. A primeira repetição no Chromium passou nas **36 configurações e 288 pares de ataque**, mas o processo continuou marcado como falha por três erros adicionais no aquecimento de idle/walk sul de W15. Esse resultado intermediário permanece em `owned-contacts-browser-final/report.json`; ele não é chamado de aprovação integral do navegador.

O caminho de repouso/caminhada usa a mesma placa F0, mas mantém uma separação própria entre corpo e equipamento. A correção adicional conserva os 30 pixels de borda e sua cobertura alfa canônica, com 177 pares distintos de material/resultado. A equivalência com o estado0 do ataque foi provada em 240 comparações das oito peles. **Todos os 272 quadros de idle/walk nos dois corpos permaneceram idênticos à baseline**, incluindo os 16 estados de caminhada. O teste também verifica as duas superfícies de composição e rejeita sete adulterações.

**Validada em execução — primeira repetição Chromium 158 após ambas as correções.** O gate passou em **68/68 configurações e 544 comparações exatas**, sem erro de JavaScript nem recurso ausente, em 156,06 s. Foram 36 configurações de ataque, 16 de idle e 16 de caminhada, em dois contextos independentes. Idle e caminhada são preparados e desenhados explicitamente, para que a falha de um aquecimento assíncrono não fique escondida atrás de um ataque aprovado. A evidência está em `owned-contacts-browser-post-carry/report.json`.

O primeiro gate consolidado do build publicado passou em **81/81**, sem skips, em 52,15 s: 27 regressões de material feminino, sete de botas/luvas, seis de W119, o teste dos 64 quadros completos de ataque W15 e 40 regressões de carry. Essas contagens de testes e de quadros são medidas distintas.

### Composição opaca de W15/W117 no Chromium 141

**Validada em execução — reprodução fiel da falha de CI e correção adicional.** Fora da borda de W15, o Chromium 141 também quantizava de maneira diferente a sobreposição de equipamento parcialmente transparente sobre corpo opaco. No primeiro ponto observado, `(258,335)`, o patch autorado era `[250,172,121,255]` e a composição neutra retornava `[250,171,120,255]`. Foram isoladas 601 divergências desse tipo em W15. W117 apresentou a mesma causa em 5.676 pontos/estados; as outras 18 configurações de famílias investigadas passaram no diagnóstico, que continuou marcado como falha por W117.

O helper canônico calcula cada canal como `round(equipamento * alpha / 255) + round(corpo * (255 - alpha) / 255)`, com arredondamento separado das parcelas. O caminho exige corpo original e material recolorido opacos, fonte/crop exatos e autoridade assinada. Em W15, exclui o interior da restauração e preserva a prioridade dos testemunhos da borda. As tabelas de **214 pontos no ataque e 30 no carry** e suas autoridades permanecem byte a byte iguais. A expansão provisória de witnesses foi descartada; não entrou no runtime nem se ampliou a tolerância.

O auditor independente `tools/audit-cyborg-south-opaque.cjs` passou em **380 configurações, 3.040 estados e 2.308.120 pixels opacos**, com zero divergências. Ele captura a composição original antes da canonização e desativa os dois helpers somente em memória, mantendo as guardas antigas. A matriz cobre, para cada arma, dois corpos, oito peles e dez cabelos com olhos azuis, mais cinco outras cores de olhos nas peles light/porcelain/ebony com cabelo preto. Não representa o produto cartesiano completo de todas as aparências. Relatórios: `cyborg-south-opaque-reproducible.json` e `.log`.

As regressões Node focadas passaram em **50/50**: W15 e W117 comparam todos os pixels de 64 quadros cada; carry conserva os 272 quadros e seus planos. Foram verificadas 32 recusas de adulterações de fontes, máscara ou autoridade, além de cores desconhecidas. A expectativa antiga que recusava olhos cinza foi corrigida somente depois de confirmar que as seis paletas publicadas já são aceitas pelo runtime original.

Os gates finais passaram em **68 configurações e 544 pares exatos por navegador**, zero erros/404: Chromium 141 em 73,49 s e Chromium 158 em 152,52 s. São dois contextos independentes com compositor/PNGs reais e transporte de fixture. Os 544 quadros da rodada anterior do 158 e os 144 quadros das famílias que já passavam no diagnóstico 141 permaneceram idênticos. Os rasters finais diferem entre versões do Chromium, inclusive nas famílias não alteradas; igualdade dono/observador dentro de cada versão não significa igualdade entre motores. Os relatórios `owned-contacts-chromium141-scalar-isolated`, `owned-contacts-chromium158-scalar-isolated` e `cyborg141-scalar-browser-comparison.json` preservam essas distinções.

**Validada em execução — build publicado posterior.** A revisão calculada de `player-pack.json` foi regenerada após a mudança do agendador; nenhuma imagem ou flag de aprovação foi alterada. O build passou e os cinco módulos conferidos têm hashes idênticos entre fonte e `dist`. O gate publicado final passou em **90/90**, sem skips, em 62,29 s: 27 testes de material feminino, sete de botas/luvas, seis de W119, os scripts de 64 quadros de W15 e W117 e 48 regressões de carry. `final-published-hd90.{json,log}` registra o resultado. A tentativa anterior perdeu a sessão antes do resumo e código de saída, sem asserção conclusiva, e permanece inconclusiva em `final-published-hd-interrupted.*`.


### Outros caminhos integrados

| Caminho | Correção | Evidência desta execução |
| --- | --- | --- |
| Projeção online e worker | Autenticação/presença em transação curta; projeção consistente `REPEATABLE READ READ ONLY`; autorização fresca antes da resposta | Testes PostgreSQL de progresso concorrente, revogação, expiração e tomada de controle |
| Leitura de aparências em salas compartilhadas | Lotes de até 32 apenas para projeção de leitura; escrita e simulação conservam lotes de quatro. A leitura maior desliga JIT apenas na transação atual | RED com cinco execuções do SELECT principal para 17 jogadores; GREEN com uma. EXPLAIN e teste real de restauração da configuração após COMMIT |
| Inicialização HTTP | Catálogo canônico preparado antes dos workers e de abrir a porta HTTP | Três testes do entrypoint compilado, incluindo falha de preparo |
| God Valley | Preparo de cena de batalha e reinicialização da apresentação ao morrer/renascer; espera limitada nas transições, incluindo a liberação final dos advisory locks | Contas e salas reais em PostgreSQL, incluindo contenção, corrida no COMMIT e rollback limitado |
| Guerra dos Reinos | Interpolação das posições confirmadas, avanço de caminhada e histórico de ataques/efeitos | Testes de apresentação e concorrência com 24 participantes/observadores |
| Zoans e frutas | Ação/duração visual das habilidades, manutenção da forma durante carga, efeitos e caudas com expiração/cancelamento | Regressões do motor e consumidores; a matriz detalha a modalidade visual |
| Espada inicial W0 ao sul | Correção do arredondamento de alpha do Canvas a partir das camadas originais | Regressões de pixel e preparação das fontes, sem alteração dos PNGs |
| Sete Lâminas | Remoção dos caminhos residuais de teto de 16 e contagem pública correta | Admissão e simulação de 17 contas comuns; configuração antiga também exercitada |
| Bootstrap de banco | Concessões mínimas já previstas na migração de indicação para roles criadas posteriormente | Banco local com permissões reais; histórico de recompensas continua protegido |

### Transições God Valley após a primeira execução de CI

**Validada em execução — duas condições diferentes reproduzidas em PostgreSQL real.** A etapa remota inicial passou em 69/70 testes e falhou ao exigir que uma transição terminasse numa tentativa sob polling contínuo. A repetição local em um núcleo encontrou uma corrida de produto: o worker já havia adquirido as vinte sessões e vinte contas, mas `pg_try_advisory_xact_lock` ainda retornava falso. A inspeção de `pg_locks` e `pg_stat_activity` identificou o leitor terminando seu `COMMIT`; seus bloqueios de linhas estavam disponíveis antes de concluir a liberação do advisory.

A abertura e o encerramento agora usam a aquisição advisory com espera, sob o mesmo `lock_timeout` de 750 ms já aplicado à transição. Ticks normais e poções conservam a tentativa imediata e o limite normal de 100 ms. A configuração de 100 ms é restaurada depois da aquisição bem-sucedida; uma falha provoca rollback integral. Não há retry automático dentro do tick. A regressão mantém um advisory real no cliente PostgreSQL após o COMMIT das linhas para ampliar a janela observada: o código publicado devolve zero, e a correção conclui a abertura e o encerramento com vinte atores e recibos únicos.

A assinatura `55P03` das sessões tinha outra explicação demonstrada. A pausa de 250 ms do teste ficava no meio da projeção; depois dela ainda havia 75 consultas. Acrescentar 30 ms de latência controlada por resposta manteve a transação por 3.011 ms e reproduziu o mesmo timeout, já com a corrida advisory corrigida. Liberar a pausa não significava liberar o bloqueio. O helper agora retém o leitor imediatamente antes do COMMIT e verifica sua conclusão real dentro dos 750 ms. Os outros dezenove leitores continuam consultando o estado integral a cada 80 ms, e a exigência de uma tentativa permanece.

Um caso separado segura a leitura além do limite e exige `55P03`, rollback sem estado parcial ou recompensa e progresso em uma nova chamada explícita após a liberação. O teste do ciclo entre comando e worker também passou: a instrumentação espera observar o estado real `Lock` no PostgreSQL, em vez de confundir o envio da query com o início de sua execução.

**Validada em execução — gate local posterior:** três casos focados em um núcleo passaram em 18,65 s; a etapa completa de PostgreSQL do workflow, com os mesmos dezesseis arquivos e duas regressões adicionais, passou em **72/72**, sem skips, em 82,35 s. A etapa adicional de bootstrap, grupo e prisão passou em **24/24**, sem skips, em 31,34 s. Build e typecheck passaram. `ci-pr472-god-valley-diagnosis.{md,json}`, `ci-pr472-online-pg-corrected.{json,log}` e `ci-pr472-bootstrap-party-prison.{json,log}` registram resultados, comandos e hashes. Esses resultados locais não tornam verde o CI do head anterior `5d9f8b3`; cada head publicado precisa de sua própria verificação.

## Regras preservadas

As alterações de cadência contidas na PR #467 foram excluídas desta integração. A cadência dos almirantes, o perfil de combate das Sete Lâminas e o modificador PVP `0.25` da versão atual foram preservados. Os testes de compatibilidade aceitam apenas a assinatura conhecida da versão anterior, mantendo HP, relógios, RNG, projéteis, contribuições e recibos.

Nenhum teto novo de participantes foi acrescentado. Sete Lâminas deixa de aplicar o teto residual de 16. O Boss Semanal já possui máximo configurado de 16 e esse valor foi preservado como regra existente. Por isso, os ensaios com 25, 50 e 100 registros de Boss são explicitamente testes sintéticos de projeção, com worker desligado e participantes adicionais inseridos somente no banco descartável. Eles não demonstram admissão oficial de 100 jogadores nem capacidade de combate para esse volume.

## Inventário e matriz

**Verificada estaticamente.** O inventário foi extraído dos catálogos, recursos e registro efetivo após instalar os adaptadores, com 255 itens de catálogo, 95 itens visuais (92 equipamentos e três Visuais Completos), 5.976 registros de animação, 41.633 frames/ticks declarados e 27.880 dependências. As 483 fontes compactadas foram verificadas. Todas as dependências estavam disponíveis após gerar os índices do build; não houve problema de integridade no inventário gerado. O registro inclui o `hurt` sul de Phoenix acrescentado pelo adaptador em execução, que uma leitura isolada do arquivo de dados não identificava.

**Validada em execução de seleção, sem decodificação de imagens.** A matriz final percorreu 50.800 consultas, 1.270 conjuntos e os 92 equipamentos, nos dois corpos e nas quatro direções. Foram 25.400 consultas por corpo, incluindo idle com arma oculta, ataque sem arma, ataque equipado e caminhada. Todas selecionaram uma rota e declararam os slots visíveis esperados. A expectativa de chapéus 18/19 respeita a política real de ocultação aplicável; isso é registrado como ocultação intencional.

**Validada em execução — primeira varredura integral de Canvas.** Os 92 itens produziram 2.208 configurações de peça/corpo/ação/direção. Houve 8.788 desenhos equipados e 4.800 controles sem a peça, totalizando 13.588 desenhos efetivos. Foram 997 configurações de armas renderizadas, 1.176 configurações de roupa com diferença visível de pixels e 24 ocultações previstas pela política. Onze configurações de nove armas femininas falharam durante a preparação, apesar de terem passado na seleção. Os 44 desenhos previstos para essas configurações não foram contados como executados.

As falhas da primeira varredura são preservadas: W15 sul; W32 leste/oeste; W71–74 sul; W112 sul; W117 sul; W119 leste/oeste, todas em ataque feminino. Essa rodada é anterior às correções específicas subsequentes. As 736 caminhadas renderizadas apresentaram quatro rasters distintos; os 725 ataques que chegaram ao Canvas apresentaram dois a quatro, e o repouso permaneceu estático conforme a pose usada. A peça individual foi testada em um receptor de classe compatível; isso não demonstra todas as combinações peça/arma/classe.

**Validada em execução — repetição integral das 42 armas após as correções locais.** Foram aprovadas 1.008 de 1.008 configurações e executados 4.032 desenhos, sem falha de preparação, configuração marcada ou erro fatal. Os 3.988 rasters que já existiam na primeira rodada permaneceram exatamente iguais; as onze configurações recuperadas acrescentaram os 44 desenhos anteriormente impedidos. O gate terminou com código 0 em 353,58 s, sobre o commit local limpo `4c7d062d`, com proveniência de fonte `5d26f15928332e10e122dcb8276c1cef95a7975548a17d0e28f0222541b9f76c`. As 336 caminhadas apresentaram quatro rasters distintos; os 336 ataques apresentaram dois a quatro, e os 336 repousos permaneceram estáticos. Essa repetição usa Canvas Node: não substitui a reprodução específica no Chromium 141 identificada depois pelo CI.

As 50 peças de roupa conservam a proveniência da primeira varredura. Não se afirma que os 92 itens foram novamente desenhados no commit final. `animation-raster-post-fixes/report.json`, `matrix.csv`, `animation-raster-post-fixes-comparison.json` e `animation-post-fixes-evidence-manifest.json` registram os resultados e hashes; os relatórios originais com as onze falhas continuam preservados.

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
| Armas corrigidas e W15 idle/walk, correção escalar no Chromium 141 | 68 | 544 | Passou; zero erros/ausências |
| Mesma matriz no Chromium 158 | 68 | 544 | Passou; preservou os 544 quadros da rodada anterior |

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

**Validada em execução — admissão real, HTTP e PostgreSQL locais; falhou em sustentar combate neste ensaio.** Todos os participantes entraram pelo comando normal, com a arma inicial de Espadachim; nenhum foi injetado. A primeira conta possui o papel de operador usado na montagem da fixture, mas ingressa pela mesma rota pública. O guard de pausa do produto e a mesma topologia de processo único foram preservados. A janela alvo foi de dez segundos; a duração efetiva, incluindo conclusão das requisições e do tick em voo, foi de 10,81/12,02 s.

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

O alinhamento remove o atraso artificial acumulado durante a montagem; a falha de continuidade persiste nessa rodada. Auto zero é a consulta ao fim da medição, não uma afirmação de inatividade durante toda a janela: com cinquenta participantes houve 143 respostas com pose e cinquenta inícios distintos de ataque. HTTP 200 e zero roster malformado não bastam para classificar o caso como combate saudável. Os budgets e o critério de combate sustentado falharam; o runner terminou com código 2. CPU acima de 100% significa mais de um núcleo equivalente usado pelo processo do ensaio. A saturação observada não demonstra, por si, o limite dos workers separados da produção.

O resultado está em `shared-swords-aligned.json`. Seu runner SHA256 é `7c0a80c8dfdc5d34884472636ba07fdb658cc7cf6d7df15735b80ced976c4384`; a única mudança posterior para o runner do par Boss foi registrar `null` para arquivo ausente na proveniência. A montagem e o critério de combate sustentado são os mesmos.

### Rodadas anteriores preservadas

- `shared-weekly-baseline.json` e `shared-weekly-integrated.json`: primeira comparação, anterior ao batching; o caso decisivo de 16 clientes foi executado sem a transferência de assets que coincidiu com volumes menores. A proveniência complementar está em `weekly-comparison-provenance.json`.
- `shared-weekly-baseline-clean.json` e `shared-weekly-final.json`: rodada com lote 32 antes da proteção JIT, incluindo a regressão de 2.167,98 ms em 16 clientes. O Boss recusou as tentativas de 25/50/100 ao atingir seu teto existente de 16.
- `shared-weekly-jit.json`: repetição de 16 clientes após proteção JIT, antes do alinhamento final, com p95 HTTP de 50,34 ms, idade p95 de 214 ms e todos os 16 em auto. Não é o par equivalente final de gunner.
- `shared-swords-final.json` e `shared-swords-jit.json`: rodadas anteriores à correção da montagem do ensaio. A de 25 participantes sustentou a atividade; 50/100 apresentaram atrasos e auto desligado. A saída 0 do runner antigo em parte dessas rodadas não representa aprovação do combate; o critério foi corrigido e a repetição alinhada acima permanece vermelha.
- `shared-projection-integrated.json`, `shared-projection-final.json` e `shared-projection-jit.json`: apenas projeção sintética de Boss acima de 16, com participantes extras no banco descartável e worker desligado. Não medem admissão oficial nem combate de 50/100 participantes.

## Renderização: um Chromium com 1 a 100 entidades simuladas

**Validada em execução — compositor e Canvas reais, personagens simulados em um único cliente.** A rodada final foi executada após as correções de carry e o sweep funcional de 42 armas. Usou o commit local `4c7d062db4961dae66d83d08c6960d4bd3bdcae5`, árvore `16de691eba09e9db4bd868c30fa3473274e791a4`, com checkout limpo no início. Os 49 hashes de scripts, harness e fixture no relatório conferem com esse commit; os seis hashes registrados antes da execução também coincidem. O commit publicado pela API pode ter outro SHA para a mesma árvore; a proveniência mantém o SHA realmente executado.

Essa é a última rodada RAF realizada, anterior às correções adicionais encontradas no CI e à guarda de agendamento. A medição posterior dessa guarda é o A/B de caminhada fria descrito acima. Os valores deste benchmark não foram renomeados como medições do novo head.

Foram usados dois visuais repetidos, um contexto novo por população, janela fria de poses de dois segundos iniciada **depois de `qa.ready`** e janela aquecida de dois segundos após o preparo das fontes exatas e a estabilização das preparações de fundo. Base e rodada final usaram Chromium 158, o mesmo loop de renderização e tracing ligado. Há uma amostra por condição. Não são 100 navegadores, 100 aparências distintas nem um teste autenticado de capacidade. A janela fria exclui a carga e o parsing inicial de JavaScript; a fixture não monta o HUD completo. Não se afirma que o cache de arquivos do sistema operacional estava vazio.

Os valores seguintes são **base f7e658a → integração final pós-carry**. “Todos exatos” é a primeira observação de todos os personagens no compositor exato, não tempo até interação do HUD. A rodada intermediária anterior continua separada em seus relatórios originais.

| Entidades | FPS frio | Todos exatos (ms) | Início da janela aquecida (ms) |
| --- | ---: | ---: | ---: |
| 1 | 25,50 → 20,67 | 1359,10 → 1655,50 | 2659,00 → 2922,10 |
| 10 | 29,00 → 23,70 | 1672,10 → 2076,70 | 4822,00 → 5059,90 |
| 25 | 25,72 → 29,22 | 1751,40 → 1860,70 | 6151,20 → 5810,50 |
| 50 | 28,14 → 26,22 | 1820,60 → 1787,40 | 7953,70 → 8087,20 |
| 100 | 25,79 → 24,41 | 2099,40 → 2021,50 | 11915,70 → 10921,10 |

| Entidades | RAF frio p50 (ms) | RAF frio p95 (ms) | RAF frio p99 (ms) | Maior RAF frio (ms) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 16,70 → 16,70 | 149,90 → 200,00 | 216,70 → 283,30 | 216,70 → 283,30 |
| 10 | 16,70 → 16,70 | 83,30 → 133,30 | 216,70 → 300,00 | 216,70 → 300,00 |
| 25 | 16,70 → 16,70 | 150,10 → 116,70 | 199,90 → 183,30 | 199,90 → 183,30 |
| 50 | 16,70 → 16,70 | 100,00 → 133,30 | 216,70 → 199,90 | 216,70 → 199,90 |
| 100 | 16,70 → 16,70 | 133,20 → 116,70 | 266,70 → 266,60 | 266,70 → 266,60 |

| Entidades | FPS aquecido | RAF aquecido p50 (ms) | RAF aquecido p95 (ms) | RAF aquecido p99 (ms) | Maior RAF aquecido (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 60,00 → 60,00 | 16,70 → 16,70 | 16,70 → 16,80 | 16,80 → 16,80 | 16,80 → 16,80 |
| 10 | 60,01 → 60,00 | 16,70 → 16,70 | 16,80 → 16,80 | 16,80 → 16,80 | 16,80 → 16,80 |
| 25 | 60,00 → 60,00 | 16,70 → 16,70 | 16,80 → 16,80 | 16,80 → 16,80 | 16,80 → 16,80 |
| 50 | 47,22 → 45,74 | 16,70 → 16,70 | 50,00 → 50,00 | 83,40 → 66,70 | 83,40 → 66,70 |
| 100 | 23,61 → 24,59 | 50,00 → 50,00 | 66,70 → 66,70 | 83,40 → 83,30 | 83,40 → 83,30 |

**A rodada final manteve aproximadamente 60 FPS aquecidos em 1/10/25 entidades. Com 50, foram 45,74 FPS e p95 de 50,00 ms; com 100, 24,59 FPS e p95 de 66,70 ms.** A base mediu 47,22 e 23,61 FPS nesses dois casos. O primeiro preparo de dez entidades levou 1.672,10 → 2.076,70 ms. Não houve melhora consistente do aquecimento, e a amostra única não permite atribuir diferenças pequenas ao patch. A comprovação funcional de compartilhamento do cache não é uma comprovação de melhora universal de fluidez.

Como referência de avaliação para uma apresentação próxima de 60 Hz, p95 de 33,4 ms e p99 de 50 ms são limites usados nesta análise, não metas históricas atribuídas ao projeto. Os casos aquecidos de 1/10/25 atendem a ambos; **50 e 100 excedem os dois na rodada final**. Os percentis frios também mostram pausas relevantes durante o preparo.

O custo de draw abaixo cobre o loop síncrono de desenho de toda a população em JavaScript/Canvas; não mede toda a composição final do navegador.

| Entidades | Janela | Draw p50 (ms) | Draw p95 (ms) | Draw p99 (ms) | Maior draw (ms) |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | Fria | 0,10 → 0,10 | 0,40 → 0,20 | 0,60 → 1,00 | 0,60 → 1,00 |
| 1 | Aquecida | 0,10 → 0,10 | 0,20 → 0,20 | 0,90 → 0,20 | 3,90 → 0,20 |
| 10 | Fria | 0,20 → 0,20 | 0,60 → 0,40 | 5,70 → 0,70 | 5,70 → 0,70 |
| 10 | Aquecida | 0,30 → 0,20 | 0,50 → 0,40 | 0,90 → 0,50 | 9,30 → 0,60 |
| 25 | Fria | 0,30 → 0,30 | 0,70 → 1,20 | 1,20 → 1,60 | 1,20 → 1,60 |
| 25 | Aquecida | 0,50 → 0,50 | 0,90 → 0,70 | 1,20 → 1,10 | 1,40 → 1,20 |
| 50 | Fria | 0,40 → 0,40 | 2,00 → 1,10 | 14,10 → 15,10 | 14,10 → 15,10 |
| 50 | Aquecida | 0,80 → 0,90 | 1,30 → 1,40 | 3,70 → 1,70 | 3,70 → 1,70 |
| 100 | Fria | 0,60 → 0,60 | 1,30 → 1,60 | 12,20 → 14,30 | 12,20 → 14,30 |
| 100 | Aquecida | 1,50 → 1,40 | 2,30 → 2,10 | 2,30 → 3,60 | 2,30 → 3,60 |

As tarefas longas incluem o período inteiro de preparo de cada população. Os timestamps disponíveis não permitem repartir com exatidão entre a janela fria e a aquecida.

| Entidades | Tarefas longas | Soma (ms) | p50 (ms) | p95 (ms) | p99 (ms) | Máximo (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 11 → 10 | 1328,00 → 1605,00 | 117,00 → 121,00 | 234,00 → 308,00 | 234,00 → 308,00 | 234,00 → 308,00 |
| 10 | 26 → 29 | 2065,00 → 2663,00 | 65,00 → 70,00 | 150,00 → 171,00 | 224,00 → 305,00 | 224,00 → 305,00 |
| 25 | 33 → 34 | 2712,00 → 2754,00 | 66,00 → 68,00 | 186,00 → 166,00 | 210,00 → 207,00 | 210,00 → 207,00 |
| 50 | 71 → 78 | 5658,00 → 6169,00 | 69,00 → 70,00 | 123,00 → 138,00 | 280,00 → 208,00 | 280,00 → 208,00 |
| 100 | 94 → 94 | 10457,00 → 9468,00 | 101,00 → 96,00 | 217,00 → 195,00 | 399,00 → 319,00 | 399,00 → 319,00 |

NavigationTiming foi coletado separadamente, após o loop da rodada final. Inclui carregamento e inicialização desta fixture, sem isolar parsing de JavaScript. A base não registrou esses campos, portanto não há comparação retrospectiva. Os campos ResourceTiming de bytes de scripts retornaram zero apesar dos scripts carregados; são **N/D como medida do tamanho transferido/decodificado**, não evidência de zero bytes.

| Entidades | DOM interactive (ms) | DOMContentLoaded (ms) | Load (ms) | Bytes de scripts transferidos/decodificados |
| --- | ---: | ---: | ---: | --- |
| 1 | 240,90 | 240,90 | 240,90 | N/D / N/D |
| 10 | 137,20 | 137,20 | 137,30 | N/D / N/D |
| 25 | 93,90 | 93,90 | 93,90 | N/D / N/D |
| 50 | 114,60 | 114,70 | 114,70 | N/D / N/D |
| 100 | 118,70 | 118,70 | 118,80 | N/D / N/D |

**Memória: N/D — não foi executada medição de heap, RSS ou memória GPU neste benchmark.** Limites de cache e bytes transferidos não substituem memória medida. O descarte foi verificado por referências e fechamentos nos testes focados, sem certificação de ausência de vazamento em sessão prolongada.

O timestamp inicial de RAF antecedeu o início do contador em cada população. Os dados brutos foram preservados; o comparador final exclui somente intervalos não positivos e o draw correspondente, com a mesma regra para base e integração. Na rodada final, foi uma exclusão fria por população e nenhuma exclusão aquecida. Os percentis usam posto mais próximo. Todas as populações desenharam cada entidade na janela aquecida, sem erros JavaScript ou recursos ausentes.

Evidências da rodada final: `evidence/firearm-raf-post-carry/report.json`, `provenance.json` no mesmo diretório, screenshots e traces por população; comparação derivada em `evidence/firearm-raf-post-carry-comparison.{json,csv,md}`. O JSON derivado registra a conferência dos 49 hashes e o SHA-256 do relatório bruto. A base está em `evidence/firearm-raf-baseline/report.json`. A rodada intermediária e seu comparador permanecem intactos em `evidence/firearm-raf-integrated/report.json` e `evidence/firearm-raf-comparison.json`. Todos os processos locais desta rodada foram encerrados.

## Suíte geral e regressões focadas

**Validada em execução.** A rodada completa de `npm test` passou nos 426 testes de fundação e em 462 dos 505 arquivos legados. O comando terminou com código 1. Os 43 arquivos que falharam foram executados individualmente no checkout de referência com os mesmos recursos rastreados: 41 também falharam na base. Os outros dois (`rework-authored-ordered-attacks` e `rework-female-walk-directions-world`) passaram tanto na base quanto na repetição separada do código integrado; a rodada inicial não registrou uma asserção conclusiva nesses dois casos.

Isso não torna a suíte geral verde. A lista integral e os logs constam em `general-suite-comparison.json` e `.csv`. Algumas fixtures antigas não carregam os índices gerados ou os providers atuais do navegador; outras mantêm expectativas de balanceamento/catálogo que também falharam na referência `f7e658a`. Não foram alteradas regras de combate para satisfazer essas expectativas. Essa reprodução na referência não classifica automaticamente toda falha de CI na base atual como preexistente.

A suíte completa foi iniciada antes das últimas correções de skins e repouso sem arma. A validação dessas mudanças pertence aos gates focados finais, e não é atribuída retroativamente àquela execução. Os consumidores de roupa executados em série contra o build completo passaram em 27 de 27 casos, sem skips: 21 de composição feminina, cinco das botas e um consumidor de botas/luvas atualizado para carregar os providers realmente presentes no jogo.

O gate adicional de cabeças, cabelos e capacetes passou em 12 de 12 testes. Inclui espelhamento masculino, famílias femininas de capacete, 816 poses de cabelos nomeados, preservação da face, separação de paletas de pele/cabelo/íris e recusa de fontes sem comprovação. Isso amplia a cobertura dessas regras, sem transformar a paleta fixa da matriz principal em uma varredura de todas as cores.

As vinte suítes CJS do workflow de fluidez, incluindo a regressão de prioridade da pose, passaram em **127/127** em 4,45 s. `final-cjs-127.{json,log}` conserva o comando e a proveniência. A adição posterior do script W117 à etapa HD não alterou o comando CJS executado.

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

O gate HD de 90 testes usa `HD_PUBLISHED_ROOT=dist HD_ASSET_ROOT=dist node --expose-gc --test --test-concurrency=1` com os seis arquivos indicados na etapa correspondente de `.github/workflows/online-combat-fluency.yml`. O auditor independente adicional pode ser reproduzido com `node --expose-gc tools/audit-cyborg-south-opaque.cjs --runtime-root . --assets-root dist --out /caminho/qa/cyborg-opaco.json`. A saída precisa apontar para um local gravável. Durante desenvolvimento, a ferramenta existente `python tools/player96_release.py --write` atualiza a assinatura calculada quando um módulo que a compõe muda; o build continua verificando-a.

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
