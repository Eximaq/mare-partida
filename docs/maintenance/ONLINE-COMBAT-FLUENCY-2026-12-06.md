# Auditoria de combate online e animações — 6 de dezembro de 2026

## Escopo e ambiente observado

Revisão iniciada na `main` `042d6b1207bbb077991cc67de1b9dadfb2d5e9a4`, com foco no Boss Semanal, God Valley, Guerra dos Reinos, Desafio das Sete Lâminas e na apresentação dos outros jogadores. As reproduções usam o serviço real, PostgreSQL 18.6 isolado, contas fictícias e Chromium. Não há importação de saves de jogadores nem execução de comandos de combate em produção.

O endereço público [kaizokuidle2d.com.br](https://kaizokuidle2d.com.br/) abriu a tela de entrada no navegador. As imagens dessa tela terminaram de carregar e não houve erro JavaScript do jogo nessa observação. A sessão disponível não estava autenticada. Isso não comprova a saúde dos workers, o FPS em combate, a conexão dos jogadores ou a versão do backend publicado. Publicação no GitHub Pages também não equivale à atualização desse servidor.

## Problemas reproduzidos e correções

| Área | Causa observada | Correção e proteção |
| --- | --- | --- |
| Simulação compartilhada | `onlineFrame` mantinha bloqueios de sessão, conta, personagem e sala durante toda a projeção. O worker abandonava o ciclo quando encontrava qualquer integrante ocupado. | Autenticação e renovação de presença terminam em uma transação curta. A projeção usa um snapshot consistente, somente de leitura. Uma consulta fresca revalida a autorização antes da resposta. Logout concorrente rejeita o frame; o vencimento do cache do provedor usa a renovação já existente. |
| Ataques remotos | Golpes curtos terminavam entre consultas e desapareciam quando apenas a pose corrente era publicada. | Boss e Guerra publicam o histórico visual recente, com identidade e relógio estáveis. O cliente apresenta o golpe uma vez e encerra a pose pelo tempo transcorrido. Dano e recompensas permanecem autoritativos. |
| Guerra dos Reinos | As posições eram aplicadas diretamente; caminhada podia ficar no primeiro quadro e a última pose podia permanecer congelada. | Interpolação entre posições confirmadas, avanço contínuo da animação e descarte ao trocar sala, morrer, renascer ou perder a conexão. |
| God Valley | O pré-carregamento de ataques reconhecia apenas a cena de caçada. Visitar o porto podia marcar a mesma direção como preparada antes do combate. | A cena de batalha aquece seus próprios clipes. Morte e renascimento recriam a apresentação para não interpolar o corpo entre duas vidas. |
| Abertura e encerramento de God Valley | O CI revelou que o limite de 100 ms para adquirir as sessões dos vinte participantes podia abandonar a transição enquanto consultas completas ainda terminavam. | Somente a aquisição dos membros nessas duas transições admite 750 ms; o limite normal é restaurado antes da simulação. A regressão segura uma consulta real por 250 ms e exige progresso na mesma tentativa. Outro caso cria o ciclo entre comando e sala, confirma rollback limitado do worker e preserva o comando e seu recibo. |
| Zoans | A mensagem de várias habilidades não identificava o clipe especial ou sua duração. Um clipe ainda frio podia trocar brevemente a transformação pelo corpo humano. | Metadados visuais de ação e duração acompanham o evento confirmado; o fallback mantém a mesma forma. A duração da investida do Lobo acompanha sua conclusão real. |
| Efeitos de Akuma no Mi | Os efeitos especializados de outros jogadores não chegavam integralmente aos consumidores PVP. A Guerra também não desenhava as auras corporais existentes. | Projeções visuais por lista explícita de campos, histórico limitado para efeitos curtos e reutilização da arte aprovada. As projeções não publicam poder, dano, custos, tokens ou recargas privadas, nem executam habilidades no cliente. |
| Custo das auras | Cada ator consultava novamente o relógio durante o mesmo quadro, invalidando o reaproveitamento dos efeitos. | Um único horário por quadro mantém a coerência visual e permite reutilizar o raster. A qualidade e as seis auras aprovadas são preservadas. |
| Sete Lâminas | A entrada, o motor compartilhado e a lista do cliente ainda tinham caminhos com teto de 16. O total de inscritos podia aparecer como zero. | O evento diário aceita participação sem esse teto, inclusive em salas persistidas com a configuração antiga. A consulta retorna a contagem real e a interface mostra participantes. O limite próprio do Boss Semanal é preservado. |
| Cadência do boss | A criação das Sete Lâminas herdava `2/3 s` do controlador antigo, apesar do perfil atual pedir `1/1,10 s`. Metadados dos almirantes modernos também divergiam de seu controlador. | Criação e recarga seguem a cadência vigente. Ação em andamento, término e próximo impacto são preservados; o controlador antigo de Akainu mantém sua própria temporização. |
| Preparação do banco | Uma role criada depois das migrações não recebia, por `grant-auth.sql`, as permissões mínimas exigidas pela entrega inicial de indicação. | O bootstrap espelha as concessões restritas da migração. Os testes continuam proibindo reatribuição, qualificação manual e alteração do histórico de recompensas. |
| Cancelamento e encerramento de efeitos | A cauda visual de Phoenix podia desaparecer cedo ou sobreviver a um cancelamento seguido de novo cast entre consultas. | A duração visual usa os quadros já aprovados e a lista autoritativa remove efeitos cancelados. A duração lógica da habilidade não é estendida. O cancelamento de Mato preserva a limpeza integral dos campos anteriores. |
| Imagem do servidor | Os novos helpers e a dependência visual carregada sob demanda por Supa precisavam entrar no pacote Docker. | COPY e allowlist incluem as dependências. O teste do espelho do container executa casts reais das seis famílias que usam imports sob demanda, além de carregar os entrypoints. |

O Mosquete de Convés possui clipe norte: a inspeção dos arquivos reais encontrou 48 ticks a 24 FPS e três estados distintos. Na vista de costas, o corpo encobre grande parte da arma; não foi criada arte substituta.

## Cobertura das Akuma no Mi e dos personagens

O catálogo atual contém **30 frutas**, cinco por rank E, D, C, B, A e S. Os contratos visuais cobrem as vinte frutas E–B e as dez A–S; isso não significa que cada habilidade ganhou um efeito novo. Buffs sem arte própria continuam usando a apresentação existente, e transformações reutilizam seus clipes corporais aprovados.

O histórico visual tem teto de **1,8 segundo, 48 efeitos, 40 amostras por efeito e 24 KiB UTF-8 por fruta**. A projeção revalida dados persistidos e reconstrói os identificadores públicos. O cliente interpola apenas posições confirmadas; impacto, fase, término e demais campos discretos não são antecipados de uma amostra futura. Os testes com captura visual ligada e desligada comparam o estado autoritativo para impedir mudanças de dano, recursos ou movimento.

Os renderers existentes agora atendem efeitos como Doru, Mato, Bomu, Hana, Beta, Kobu, Jiki, Hoya, Kuku, Beri e as famílias avançadas. A Beri substitui o corpo somente quando sua folha está pronta e restaura o personagem após o término. Falhas temporárias de carregamento tentam novamente com espera crescente, de um a oito segundos. O caminho novo de Bari não extrapola a barreira além da posição confirmada.

No Chromium, o cenário nativo desenhou dois personagens masculinos de aparências distintas, com Mosquete de Convés, em idle, caminhada interpolada e ataque norte; Phoenix em idle e dash; e Doru, Beri e Hoya com os arquivos reais. Cinco archives passaram pelo carregamento e verificação de integridade do runtime. A última execução observou 26 frames de ataque, sem exceções JavaScript nem respostas HTTP 404. Apenas transporte e snapshots foram simulados nesse cenário. Isso não equivale a uma sessão autenticada em produção nem à inspeção visual de todas as combinações de roupas, skins e gêneros.

## Evidências de desempenho

Estas medições são locais, em loopback, e não representam a latência da Internet ou o desempenho de celulares.

| Ensaio | Resultado observado |
| --- | --- |
| 17 jogadores, cinco rajadas de consulta, 85 frames | Antes da correção, o worker avançou em **0/5** ciclos tentados durante as rajadas. Depois, avançou em **5/5**. O teste determinístico também pausa uma consulta real e exige que o combate avance sem esperar a projeção. |
| Tempo de resposta nas rajadas de 17 jogadores | A base registrou mediana de 248,6 ms e p95 de 520,5 ms. Execuções corrigidas isoladas registraram mediana de 116–127 ms e p95 de 225–255 ms. Em duas rodadas com outras suítes na máquina, o p95 foi de 399,7 ms e 459,3 ms; a mediana da segunda foi 216,4 ms. O avanço do worker, confirmado também por teste determinístico, é a evidência principal. |
| Guerra dos Reinos, 24 jogadores e 72 consultas | O worker avançou nas **3/3** rajadas. O gate final registrou p95 de 211,2 ms sob carga de outras suítes. Encerramento concorrente mantém um único resultado e não duplica Elo ou recompensas. |
| Serviço HTTP com 24 clientes, 15 segundos, workers ativos | Ensaio final: **480/480 respostas HTTP 200**, nenhuma requisição perdida, p95 de **21 ms**, p99 de 56 ms; idade da simulação no p95 de 231 ms. Três workers prontos, nenhum reinício ou encerramento inesperado e nenhum personagem vivo parado por falha da simulação. É um cenário misto de caçada e consultas; a cobertura de frutas simultâneas pertence aos ensaios específicos. |
| Guerra, 24 atores, seis tipos de aura, Chromium sem interface | Fixar o relógio por quadro reduziu a média observada de 40,6 para 27,6 ms. Outro ensaio comparativo registrou 23 ms sem auras e 28 ms com auras. O fixture usa corpos simplificados para isolar esse custo; não é um certificado de 60 FPS com personagens completos. |
| Projeção avançada das frutas, 24 atores | Ensaio final com 576 passos reais do motor: 64.245 bytes de apresentação e aproximadamente 4 ms para projetar os 24 atores. Históricos e amostras têm limites explícitos. |

## Verificação reproduzível

O workflow `Fluidez do combate online` executa os contratos, regressões de apresentação, salas PVP, Boss Semanal, concorrência, autorização e bootstrap. O workflow da Guerra executa o navegador em desktop e viewport estreito e agora prepara os índices do build para o cenário de personagens nativos. Os testes que motivaram as correções foram observados falhando antes dos respectivos reparos.

As regressões principais estão em `server-online-frame-concurrency`, `server-frame-authorization`, `server-daily-sword-capacity`, `server-pvp-animation`, `server-war-poll-concurrency`, `peer-fruit-visuals`, `peer-lower-fruit-visuals`, `online-fruit-effects-presentation`, `online-lower-fruit-art`, `online-peer-preload`, `online-zoan-presentation` e `kingdom-war-online-animation`.

Verificação final local:

- `npm run build` e `npm run typecheck`: passaram.
- Fundação (`npm run test:foundation` dentro de `npm test`): **414/414** passaram; o teste Docker ampliado foi executado novamente após a revisão do empacotamento.
- Os dois blocos finais do novo workflow passaram: **142/142** contratos de servidor/runtime e **70/70** testes de apresentação.
- Integrações dos mapas que extraem `drawWorld`: **117/117** passaram depois de incluir no harness a declaração real do novo helper. As asserções de ordem, pausa e pixels foram preservadas.
- União dos dois blocos PostgreSQL do workflow, após a correção adicional das transições de God Valley: **79/79**, sem falhas, cancelamentos ou testes pulados, em 93,27 segundos. Os cenários de consulta retida e disputa com comando fazem parte do caso existente de vinte participantes.
- `kingdom-war-native-peers-browser.cjs` e `kingdom-war-arena-browser.cjs`: passaram. O segundo usa silhuetas para isolar UI, mapa e efeitos; a evidência de corpos completos pertence ao primeiro.
- Build estático compacto: **934.540.382 bytes locais** e 630.267.468 bytes de recursos originais sob demanda, abaixo do limite de publicação de 1 GB.
- `production_pages_test.py`: **10/10**; `loading_catalog_test.py`: **4/4**.
- Sintaxe dos arquivos JS/CJS alterados, carregamento dos dois workflows YAML e `git diff --check`: passaram.

Os testes antigos de dano semanal foram reconciliados com a regra já vigente de fator `0,80` para monstros, documentada em `docs/POCOES-CHAT-COMBATE-FORJA.md` e coberta por `potions-monster-dismantle`. A expectativa antiga de 195 passou a 156 para o mesmo caso de 4.000 HP; isso não altera o dano do jogo. Fixtures de Luffy e Coby passaram a carregar os auxiliares que seus consumidores reais já utilizavam, preservando as verificações de arte.

Na primeira revisão publicada do PR 467, os workflows da Guerra, Pages, Boss Semanal e Eventos/Impel passaram. O novo gate de fluidez encontrou a transição de God Valley descrita acima. A reprodução determinística também rejeitou uma espera intermediária de um segundo, que permitia ao detector de deadlock escolher o comando do jogador como vítima; a versão de 750 ms preserva o rollback no worker nesse cenário. Os testes não tiveram suas asserções ou a janela de cinco segundos relaxadas.

## Limites operacionais

A auditoria não autoriza afirmar que todos os dispositivos ou quantidades de jogadores têm desempenho equivalente. A ausência do teto artificial das Sete Lâminas não significa capacidade ilimitada de CPU, banco ou rede. Também não houve sessão autenticada com dois jogadores no domínio de produção nem acesso aos logs operacionais daquele servidor.

O único deploy automático encontrado nos workflows é o **GitHub Pages estático**. Não há pipeline de publicação do backend, envio de imagem ou atualização da VPS. O runbook `docs/architecture/ONLINE-ALPHA-HOSTING.md` descreve uma topologia possível, mas não comprova que ela esteja instalada no domínio fornecido. O servidor não expõe um identificador público documentado de release. Aplicar esta revisão no backend exige identificar o mecanismo real de publicação, atualizar o artefato do servidor e seus arquivos estáticos correspondentes, aplicar o bootstrap de permissões quando necessário e verificar os workers e os logs no host.

A execução ampla de `npm test` registrou **414/414 testes de fundação** e **308/491 arquivos legados aprovados**. Esse resultado não é um aceite integral da suíte. A rodada registrou nove arquivos de mapa antes da correção de seus harnesses; a reexecução dos quinze consumidores relacionados passou nos 117 casos. Também houve arquivos históricos com recursos não materializados e expectativas já divergentes na base. Recursos originais pequenos foram materializados e os testes correspondentes reexecutados, sem alterar a arte.

Exemplos reproduzidos na `main` de referência: expectativa de ataque de nível 21 em `attribute-rules`, cadência em `boss-dungeons`, atributos e hashes de batches antigos de armas, contagem de catálogo 247 versus 255 em `equipment-56`, `nav.clear` ausente no harness de durabilidade, helpers ausentes em fixtures de HUD/Phoenix/render e o perfil histórico Dawn de `pr394-battle-branches`. A expectativa de metadado do Akainu legado nesse último arquivo foi reconciliada com os `2/3 s` efetivamente executados pelo controlador; os prazos do golpe em andamento continuam cobertos por igualdade profunda. O outro caso, de perfil Dawn, permanece registrado como falha da base.

Os checks da base já apresentavam falhas em mercado, relatório de indicações, browser de lobby compartilhado e parte das suítes históricas. Nenhuma verificação existente foi removida ou desativada. Os resultados locais acima devem ser lidos junto com os checks do commit exato publicado na revisão; aprovação dos testes específicos não significa que toda a suíte histórica ou o servidor de produção tenha sido aprovado.

### Regra a esclarecer: cadência da invocação Hoya

O teste local que espera um acerto do Gênio aos 190 ms usa a temporização anterior: o relógio compartilhado passou a impor ciclos mínimos de 500 ms no commit `e13b11c2332c979b037fe26ba84ada4aff9b1775`, com impacto aos 275 ms. Isso explica a falha histórica desse teste e não demonstra ausência de dano online. O controlador online do summon usa outro agendamento, com ciclo mínimo de 150 ms e os multiplicadores específicos de Hoya. A documentação geral de dois ataques básicos por segundo e a regra histórica de atributos de 150%/300% não esclarecem explicitamente o teto das invocações. Essa divergência de cadência exige confirmar o alcance da regra antes de um rebalanceamento; a revisão visual preserva o controlador autoritativo existente.
