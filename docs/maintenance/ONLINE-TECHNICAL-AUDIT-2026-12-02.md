# Auditoria técnica do Kaizoku Idle

Base de 02/12/2026 em `838a08c4` (PR #425). Os testes de rede e banco desta auditoria usam fixtures locais.

## Comunicação e desempenho

- O HUD media da chamada de `fetch` à leitura e validação do estado. Isso acumulava rede, espera no backend, transferência do corpo e processamento no navegador. A referência a `client.realtime` era um caminho sem implementação nesta revisão.
- O HUD mantém a duração HTTP completa. A dica do indicador detalha tempo até os cabeçalhos, trabalho no servidor pelo `Server-Timing`, corpo e leitura no cliente e idade da simulação quando fornecida pelo frame. O tempo até os cabeçalhos ainda inclui o backend e eventuais atrasos de entrega no cliente. O número some enquanto a aba está oculta ou a medição tem mais de cinco segundos.
- Durante uma atividade o protocolo 2 segue com frames compactos. O intervalo periódico de estado completo passa de 3 para 10 s. Mudança de versão, roster incompatível e virada dos contratos ainda pedem estado completo imediatamente. No retorno à aba a renovação e a atualização são serializadas.
- A Party projeta somente os campos públicos da atividade ao consultar a linha da instância. A leitura do roster atualiza a presença do membro da sessão controladora no máximo uma vez a cada dois segundos. O mesmo limite vale para gravações de presença no chefe semanal.
- O exemplo Nginx reutiliza conexões HTTP/1.1 para o backend local. A auditoria da infraestrutura hospedada ficou restrita aos dados públicos.

### Medição local da cadência

O código de montagem do HUD da main e da correção foi executado com o mesmo relógio controlado e com respostas de versão e roster estáveis.

| Janela | Main | Correção |
| --- | --- | --- |
| 30 s de caçada visível | 10 snapshots completos, 30 frames, 1 renovação | 3 snapshots completos, 37 frames, 1 renovação |
| 68 s com aba oculta | 0 snapshots, 0 renovações | 0 snapshots, 3 renovações |
| Retorno à aba | 3 snapshots completos, 1 renovação | 1 snapshot completo, 1 renovação |

As contagens medem chamadas à sessão, antes de eventuais consultas CSRF e revalidações. A redução de 70% dos snapshots completos no caso estável deixa margem para os frames de ação. A latência de Internet e o tempo de renderização em máquinas de jogadores exigem medições em produção.

## Continuidade da caçada

A aba oculta renova a concessão no momento da troca e a cada 30 s enquanto o navegador permite. Party e chefe semanal consideram esse sinal até o vencimento da concessão de 120 s, com sessão, token, epoch e validade do provedor exigidos. A simulação, o relógio e os recibos de XP, itens e dano continuam no servidor. A exibição volta com dados atuais.

Se a página for suspensa ou perder a conexão além da concessão, a simulação para quando expira a autorização vigente. A mesma sessão pode recuperar a caçada nos 60 s seguintes com novo epoch e os inimigos remanescentes. O servidor invalida ações em curso, preserva a ativação da auto-caçada e descarta o intervalo suspenso para fins de progresso. Outra sessão segue a regra vigente de tomada de controle.

Uma instância de Party admite até quatro membros do mesmo grupo. Duas duplas na mesma ilha recebem IDs de instância e rosters distintos. O browser apresenta participantes do grupo ou evento da instância atual.

## Animações e distribuição dos assets

A timeline de cada jogador remoto mantém a direção e o horário publicados pelo servidor. Entrada ou retorno após uma lacuna descarta animações já encerradas e começa pela fase da ação que ainda estiver ativa. O compositor prepara repouso, caminhada e a ação relevante de cada direção encontrada, compartilha composições compatíveis e mantém a última silhueta HD durante a troca de equipamento. Quando chega uma ação nova o compositor descarta poses de ataques anteriores. A apresentação também passa a adotar a posição autoritativa quando o personagem muda de posição no mesmo mapa sem uma rota para interpolar. O teste no Chromium expôs esse caso com um reposicionamento de velocidade zero. Uma transformação com o clipe atual em decodificação pode usar o repouso da própria forma.

A revisão continua vinculada ao compositor e às posições aprovadas da Bancada HD. O pacote de produção deixou de carregar os dois módulos de ensaio de acessórios, que só tinham efeito com `?reworkTest=accessories`. São 9.804 bytes de fonte e dois scripts a menos na montagem padrão. Os módulos têm cobertura própria e continuam disponíveis com `--include-reviews`. O fornecedor de composição usado pelo jogo e os PNGs oficiais continuam no pacote. O service worker mantém a verificação dos recursos por hash e deixa os caminhos `/v1/` fora do cache.

## Verificações do GitHub

A branch `main` retornou `protected:false` e zero regras efetivas em `/rules/branches/main`. O ruleset `25519975` não listava `required_status_checks`. Os checks visíveis em PRs como o #408 e na main incluem suítes de mapa, publicação, fundação e ensaios de navegador. Os nomes repetidos de navegação correspondem a mapas e migrações distintos.

- `docker-smoke` falhava na main com 97 migrações aplicadas e a expectativa fixa de 85. Passa a comparar nomes e SHA-256 do conteúdo das migrações empacotadas com o histórico do banco. As verificações de privilégios, isolamento, saúde e catálogos continuam no workflow. [Log do smoke na main](https://github.com/Eximaq/mare-partida/actions/runs/46913071537/job/143573502574)
- `foundation` tinha mocks de combate sem os métodos de navegação necessários e um teste de menu esperando um botão de repetição manual depois de recuperar o controle. Os testes ajustados agora exercitam movimento e preservação do comando para recuperação automática. Outras falhas da base precisam de avaliação pelos contratos dos seus sistemas. [Log da fundação na main](https://github.com/Eximaq/mare-partida/actions/runs/46913071537/job/143573502035)
- `shared-lobby-browser` confirmou pixels e equipamento iguais em duas sessões na main e falhou posteriormente ao esperar um quadro de caminhada. A cobertura de caminhada, ação, equipamento e reconexão continua pertinente. [Log do navegador na main](https://github.com/Eximaq/mare-partida/actions/runs/46913071537/job/143573503004)

O job de deploy da main recebeu um artefato de 2.039.386.464 bytes e expirou após dez minutos. O GitHub Pages aceita sites de até 1 GB. O build local completo ocupou 2.215.514.364 bytes em arquivos. As maiores parcelas vêm dos atlas de visuais completos e dos bancos de composição indexados. O workflow passa a medir o pacote antes do upload da main e a expor o limite imediatamente. A publicação do jogo completo exige um destino compatível com o volume ou uma revisão de empacotamento com cobertura dos recursos remotos e do modo offline. [Log do deploy](https://github.com/Eximaq/mare-partida/actions/runs/46913071006/job/143577360144) · [Limites do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

A migração aditiva `0095_background_hunt_presence.sql` deve acompanhar o backend. Ela adiciona um campo opcional à concessão de controle e preserva o histórico de migrações, os personagens e os registros econômicos.

## Validação

- `npm run build`, `npm run typecheck` e `git diff --check` concluídos.
- Node, 74 de 75 testes focados aprovados. A expectativa de vigor do talento Armamento (165 no teste, 114 observado) também falha na main e continua preservada para auditoria de balanceamento.
- PostgreSQL descartável, quatro testes de integração aprovados. Incluem enquadramento da presença, progresso e recibo único em segundo plano, recuperação da concessão, isolamento de duas duplas, autorização do frame e compatibilidade da migração de navegação. A reaplicação das 98 migrações confirmou todos os hashes com zero reaplicações.
- Chromium, Node e PostgreSQL com duas sessões HTTPS independentes e contas fictícias. O teste conferiu movimento compartilhado, reposicionamento, a habilidade Corte de Maré em ambas as direções, paridade dos pixels nos dois observadores, troca de visibilidade, falha HTTP simulada e recuperação na mesma instância. A rodada final preparou as poses exatas usando o compositor real antes de comparar os pixels. Em rodadas anteriores, a captura imediata de um dos golpes foi intermitente.
- `python tools/build_pages.py`, nove testes de publicação e dois testes do catálogo de conteúdo concluídos. A publicação do site completo segue limitada pela capacidade do Pages.
