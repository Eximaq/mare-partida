# Kaizoku Idle · 25 de dezembro de 2026

**Candidato para revisão. O Beta continua ativo até a virada programada.** O PR contém somente a preparação isolada. Nenhum arquivo daqui dispara a manutenção, autoriza a reabertura ou exclui jogadores. Horários em Brasília.

## Versão e apresentação

A base de produção foi inspecionada na VPS, incluindo os arquivos montados no servidor e o frontend web-1555c0b8b111071f0a2b5b7f4f18be6aeccba88d. Há diferenças em relação à main. O pacote em ops deve ser montado sobre uma cópia dessa base. Revalidar cada diferença se a origem mudar. O serviço de virada existente prevê fechamento à 0h, interrupção das sessões pelo desligamento do servidor, página de espera, auditoria em leitura e retorno condicional às 17h. O certificado operacional de abertura fica separado desta revisão.

[Catálogo vetorial das molduras, badge de Drum e título](catalogo.svg)

| Área | Beta | Versão proposta |
| --- | --- | --- |
| Perfil | Personalização de cor e consulta por clique | Banners, molduras nos dois painéis, prévia, requisito e descrição das badges ao passar o mouse ou segurar |
| Ocultar equipamentos | O visual podia desaparecer | O dono vê os detalhes. Visitantes recebem os identificadores de desenho necessários, sem valores das peças |
| Títulos | Acabamento especial do Século Perdido | Século Perdido preservado. Era de Ouro ganha acabamento bordô e dourado |
| Drum | Aparência vinculada ao evento | 15 peças visuais, três banners, quatro molduras, títulos, badge de 1.400 pétalas e emote conforme aquisição. A aura e os efeitos temporários saem |
| Coliseu | Lista com influência de elo | Poder do conjunto PvP determina a faixa. O elo desempata. Sete molduras cumulativas até o final da temporada |
| Forja | Reforja disponível | Reforja retirada da operação, comandos, comparação e interface. Permanecem aprimoramento, transferência, reparo, fusão, pérolas e desmontagem |

As capturas da interface com dados fictícios ficam no anexo de revisão do responsável. A exportação WebP de 31 imagens soma 663.218 bytes. O uso de bordas recortadas preserva o centro dos retratos. A interface usa as mesmas peças de Drum do acervo do jogo.

## Progressão e pareamento

- Os 200 custos seguem a tabela do PDF. Na caça do Arquipélago vale a revisão de 2× nos níveis 1–59 e 0,5× desde o 60. Ilhas anteriores mantêm 90%, 75%, 60% ou 50%. O saldo fracionário segue para o crédito seguinte. Contratos usam a referência do objetivo ao completar, 7× diários e 49× semanais.
- No último mapa disponível e sem bônus, a simulação acumulou 1.956 abates até o 30, 10.042 até o 60, 122.079 até o 80 e 5.221.220 até o 200.
- A chance total de equipamento na caça comum é de 1% por oportunidade, somando raridades. A partir de monstro de nível 100, o lendário ocupa 0,025% absoluto. As peças novas dão ataque, defesa e vida, sem energia direta. Extras distintos por raridade seguem 1/1/1/2/3/3 com afinidades por arma ou slot. Inclui o trabalho anterior de Poder permanente, atributos, saque, Haki e mascotes. Hattori exige 30.000 e Suu 50.000 de Poder.
- Liga automática a partir do nível 50. Mantidos os dez desafios diários e a pontuação. Busca até cinco candidatos em faixas de 5, 10, 15, 20 e 25%. O índice é renovado por lotes de até 16 e consultado em duas direções, até 32 candidatos. A configuração dos dois lados é conferida novamente antes da luta. Mudanças invalidam a oferta sem consumir tentativa. Exclui a mesma conta, evita os últimos cinco e só recorre a um recente se faltar alternativa. Contas distintas do mesmo operador não são identificáveis apenas por esse filtro.

### Ensaio da seleção

Dez buscas por jogador em memória, selecionando a primeira oferta. A diferença e a frequência acima de 20% consideram todos os candidatos exibidos. Repetição e pontos consideram a primeira opção em listas com resposta. A última coluna estima a parcela que renderia 5 pontos em vitória. O restante renderia 10.

| Jogadores | Diferença média | Acima de 20% | Buscas vazias | Repetição | Vitórias a 5 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 14,19% | 16,09% | 40/100 | 65% | 43,33% |
| 50 | 12,07% | 14,52% | 0/500 | 9,4% | 36% |
| 100 | 9,88% | 5,14% | 0/1.000 | 0% | 32,2% |
| 500 | 1,86% | 0% | 0/5.000 | 0% | 31,14% |
| 1.000 | 0,92% | 0% | 0/10.000 | 0% | 31,69% |
| 2.000 | 0,46% | 0% | 0/20.000 | 0% | 31,63% |

O maior lote levou 3,63 s. Pico de memória do processo completo de testes de 370.736 KiB. O ensaio mede a seleção em memória. A latência do servidor com jogadores simultâneos permanece a medir.

Em 126 lutas, nível 85, peças épicas, três ramos e lados alternados, cada classe disputou 36 confrontos. Contando empate como meia vitória, Curandeiro somou 32, Ciborgue 22, Atirador 17, Lutador e Mago 15 cada, Espadachim 13,5 e Assassino 11,5. A amostra depende dos equipamentos sorteados e não controla igualdade exata de Poder. Investigar com mais builds antes de decidir ajustes globais de PvP. Não há bots.

## Contas e correio

Simulação somente leitura de 24/12 às 22h11, antes do corte. Foram observadas 296 contas, 277 personagens, cinco tripulações e três jogadores no nível 100 ou acima. Em 268 contas havia 821 direitos individuais, incluindo 295 badges, 365 peças ou chapéus, 65 títulos, 40 molduras, 27 banners, 11 emotes, 11 visuais completos e sete créditos. Nenhum bloqueio pelas evidências internas dessa consulta. Os totais são provisórios. Repetir após encerrar as escritas e conferir a auditoria independente do serviço.

| Registro | Quantidade |
| --- | ---: |
| Beta Player por tempo positivo, movimento ou viagem antes do corte | 268 |
| Século Perdido / Era de Ouro | 35 / 3 |
| Chapéu de Palha, incluindo aquisição anterior | 4 |
| Cabeça / calça / botas / casaco / luvas da Primeira Neve | 103 / 96 / 96 / 33 / 33 |
| Badge, título, banner e moldura por 1.400 pétalas | 27 de cada |
| Moldura de loja / flocos | 13 / 11 |
| Coby / pacote Luffy | 8 / 3 |

Restituir apenas recargas confirmadas, abatendo os Kairoseki usados no pacote Luffy. Oito recargas somaram 201. Uma compra consumiu 100. Restam 101 Kairoseki. Pacote pago em reais preserva integralmente as recargas independentes. Restaurar o pacote completo com visual, título histórico único, dez boosts de XP, dez de drop, Chouchou e 30 dias de VIP no resgate. Zero renovações avulsas de VIP. Compras mistas, estornos ou documentos conflitantes exigem conciliação externa. A consulta de compras do Coby deve incluir o histórico de comandos. Uma checagem auxiliar limitada à economia deixou uma aquisição de fora.

A chave única é conta e direito. O novo perfil dispara as cartas pendentes. O servidor bloqueia a linha e confirma a concessão na mesma transação. A recriação recebe apenas pendências. A base original conserva o histórico e fica isolada. O destino começa sem personagens, sessões, tripulações, rankings ou progresso. Não redirecionar cobranças, entregas Pix e retornos antigos ao banco novo até validar a segregação dos históricos.

## Reprodução isolada

1. Em pasta de trabalho vazia, colocar esta pasta como revisao, a cópia do servidor em base e o frontend de referência em ../producao. Manter dependências da imagem de origem. Usar Python 3.11+, Node 22, playwright-core, @sparticuz/chromium e PostgreSQL 18. Nunca apontar os testes ao banco ativo.
2. Executar em ambiente privado os comandos abaixo. O gerador usa base24.json para checar e incorporar as mudanças prévias. Conferir web.json com manifest.json. pacote e client são sobreposições, não distribuições autônomas.
3. Montar as cópias base e pacote na ordem indicada em /app da imagem isolada, com revisao/tests em apps/game-server/test25 e motor e sql de revisao ao lado de test25. Disponibilizar apenas o socket do PostgreSQL descartável em /var/run/postgresql. Preparar o esquema atual no banco prova, com configurações sintéticas e as migrações 001, 002 e 003. Executar node test25/serie.mjs e node test25/ciclos.mjs em apps/game-server. Para corte, copiar só o esquema para um banco novo kz25_prova_N e executar node test25/corte.mjs kz25_prova_N. A data de teste é simulada apenas nesse ensaio.

```sh
python3 revisao/build.py
mkdir -p previas motor
cp -R base/. motor/
cp -R pacote/. motor/
node revisao/web/arte.cjs
node revisao/web/galeria.cjs
node revisao/tests/direitos.cjs
node revisao/tests/progressao.cjs
node revisao/tests/motor.cjs
OLD=1 node revisao/tests/tela.cjs
node revisao/tests/tela.cjs
```

Passaram os ensaios de 882 peças, 37 mapas na tabela de progressão, 200 custos, sete classes, autenticação local com provedor simulado, rotação de sessão, correio cheio e concorrente, reversão de transação, repetição, mudança de personagem, selo de temporada e alteração da configuração de combate. Duas janelas de simulação com estados sintéticos salvos avançaram em solo, grupo e duelo sem reinícios. A cópia sintética foi restaurada e conferida. A interface foi exercitada em Chromium isolado com dados simulados, incluindo 390, 844 e 1.024 px.

## Procedimento futuro e recuperação

1. Manter manutenção e confirmar bloqueio de todos os escritores, inclusive integrações. Conferir corte e auditoria da virada, pagamentos e estornos com o provedor, direitos e eventuais pendências. Guardar cada saída em diretório privado com data, sem incluir dados pessoais no repositório.
2. Disponibilizar armazenamento externo. Usar backup.sh com PGDATABASE e PGHOST de origem, KZ_ARCHIVE em novo caminho absoluto, KZ_RESTORE_HOST, KZ_RESTORE_PORT e KZ_RESTORE_DB vazio no padrão kz25_restauro_N. Preservar papéis e chaves em cofre. Conferir SHA-256, restauração integral, contagens e leitura funcional. O teste de cópia até aqui usou dados sintéticos.
3. Com pg disponível, motor/preparar.cjs simular apenas consulta. Após o horário e com a origem congelada, congelar /diretorio/novo grava corte.json e revisar.json privados. Guardar o digest exibido. Conferir a lista de direitos e interromper diante de divergências. Atestar manualmente o digest, shaBackup, destino e os campos backupRestaurado, estornosConciliados, congelado e autorizado. Esses campos registram conferências humanas, sem substituir autorização expressa ou prova externa.
4. Somente com autorização, usar destino separado kz25_candidato_N com esquema vazio migrado, PGDATABASE e KZ_DESTINO_CONFIRMADO iguais ao destino. O modo importar exige diretório do corte e arquivo de revisão privado. Revalida os direitos contra o corte e rejeita destino ocupado, dados alterados ou pendências. Uma segunda importação idêntica é inócua.
5. Antes de autorizar a abertura, testar novamente o conjunto exato com recuperação de batalhas históricas da versão ativa isoladas, consumo de itens, recompensas, mapas e modos, carga integrada, dispositivos reais, restauração, pagamento e aprovação visual. Validar inicialização completa e conexão com o provedor. Manter a versão estável enquanto faltar evidência. O candidato não grava o certificado de reabertura.
6. Reversão antes de abrir consiste em manter o acesso bloqueado, isolar o candidato e restaurar os apontamentos do servidor, frontend e banco originais como conjunto. Confirmar sessões e simulações antes de qualquer retorno. Depois de aceitar progresso novo, congelar novamente, guardar os dois estados e reconciliar o progresso e lançamentos financeiros antes de trocar versões. Conferir falhas, reinícios, consumo, latência e avanço das batalhas em várias janelas após qualquer ativação.

## Conferência após o encerramento

O serviço registrou o corte em 25/12/2026 às 00h00min03s de Brasília, após o desligamento do jogo. A comparação com a auditoria preliminar fechou em 834 direitos de 268 contas. Uma nova conta se qualificou para o Século Perdido, de 35 para 36. Nenhuma conta adicional se qualificou para Beta Player ou para o chapéu de nível 100. As calças e botas da Primeira Neve passaram de 96 para 100 unidades cada. Badge, título, molde e banner de 1.400 pétalas passaram de 27 para 28.

A conciliação confirmou 20 pedidos Pix no provedor. Oito recargas e dois pacotes foram pagos. Três recargas e sete pedidos de pacote expiraram. O pacote restante foi pago com 100 Kairoseki. Permanecem 101 Kairoseki e três pacotes completos, sem divergência nessa consulta. Os comprovantes permanecem privados. A cópia integral comprimida do corte ocupa 1,7 GB e passou pela conferência de hash e decodificação de todo o arquivo.

### Batalhas e carga com dados do corte

O Beta leu as 275 batalhas salvas. A primeira revisão do candidato recusou 97 assinaturas da versão usada no momento do corte. A correção registra esse predecessor específico. Uma segunda falha de compatibilidade vinha do contador antigo de Reforja, ainda presente no inventário salvo. O candidato aceita e remove o contador no carregamento enquanto mantém desabilitadas as operações de Reforja.

Com as duas correções, passaram 275 mundos, 275 inventários e 275 batalhas. A leitura de 408 replays do Coliseu avançou por 50.936 quadros. Os 15 duelos que existiam no arquivo já estavam encerrados. O cenário ativo de duelo foi exercitado separadamente com dados fictícios.

O ensaio de carga usa o banco isolado com 47 estados ativos no corte, dos quais quatro em grupo. Correm simultaneamente os processos reais de simulação, a consulta ao Coliseu, a ficha e o correio. Nas duas janelas do candidato, os 47 estados avançaram. Foram registradas 211 recompensas ao fim do ensaio, com 10.372 XP e 16.159 Berry. O grupo de quatro processos completou a execução sem falhas ou reinícios. Foram concluídas 216 leituras, com p95 de 1.818 ms por conjunto de três chamadas. Houve seis listas vazias em 72 buscas entre 36 personagens elegíveis. A menor disponibilidade é esperada quando a faixa de Poder é estreita. Os números medem o ensaio na VPS e dependem da carga concorrente da máquina.

A revisão maior do Curandeiro rodou 576 lutas em quatro níveis, com troca de lados, frutas, Haki, mascotes, estilos e talentos. A versão candidata somou 74,48% dos pontos possíveis. A variante com ataque básico reduzido em 15% e proteção pessoal limitada a 12% chegou a 63,72%. O resultado ainda supera 50% por 13,72 pontos percentuais. Os 43 desafios históricos iniciados na classe vieram de um único personagem e tiveram 26 vitórias. A variante permanece experimental.

Para reproduzir esses ensaios, restaurar o esquema e os estados relevantes em um PostgreSQL descartável e isolado. Executar tests/historico.mjs para leitura, tests/carga.mjs com um banco descartável kz25_labN para ciclos e concorrência, e tests/ciclos.mjs para duelo ativo, consumo e recompensas. Os testes de matriz e da variante usam a sobreposição local em motor. Nenhum histórico é enviado ao GitHub.

A importação do corte em um destino descartável carregou 296 contas e 834 direitos. A repetição do mesmo corte deixou as quantidades iguais. Ao criar os 268 perfis de teste, o correio gerou as 834 cartas uma única vez. O teste reverteu a transação. O processo principal subiu nesse destino com as migrações da versão montada e a autenticação apontada para um provedor fictício em uma rede isolada. O teste de duelo ativo confirmou o débito de uma poção.

As oito tabelas grandes foram restauradas separadamente e conferidas pela contagem total de cada tabela, somando 23.097.536 registros. As demais tabelas foram restauradas juntas para os ensaios de comportamento. A restauração simultânea de todo o banco, com todas as tabelas e índices, ainda requer um segundo volume. A limpeza removeu caches, logs antigos e volumes descartados de QA. O banco do Beta, os backups históricos e a cópia integral do corte foram conservados.

## Preparação da abertura às 17h

O responsável autorizou o reset e a reabertura automática. O frontend da versão oficial foi montado em diretório separado. O banco candidato contém 296 contas, zero personagens e 834 direitos. O servidor candidato usa a mesma imagem e os arquivos montados do Beta com as correções do pacote. O ambiente de ensaio iniciou com as permissões reais e validou login, criação, reconexão das sete classes, o crédito em Kairoseki, o pacote Luffy e VIP. A migração 004 condiciona o crédito à carta de lançamento da conta, na mesma transação do resgate. O ensaio também recusou nova concessão e identificador de personagem alheio.

A tarefa de sistema das 17h só troca o cliente e o servidor após a validação registrada localmente do candidato, dos pagamentos, do correio e da possibilidade de reversão. As trocas sem confirmação pública voltam à manutenção com a versão anterior preservada. O monitor confere a abertura em janelas de 20 segundos e recoloca a manutenção se houver falhas consecutivas, preservando o banco de lançamento.

A restauração integral foi concluída em um volume temporário isolado. As 202 tabelas do jogo e de metadados apresentaram as mesmas contagens da origem, com índices e restrições restaurados. O volume de teste foi removido. A validação operacional foi registrada e o agendamento de 25/12 às 17h de Brasília ficou ativo. O banco candidato e o frontend aguardam a troca. O acesso público permanece em manutenção até o horário e a aprovação da saúde do servidor.
