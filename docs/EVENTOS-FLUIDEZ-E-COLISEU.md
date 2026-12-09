# Eventos: leitura do mapa, adversários e fluidez

## Direção da interface

Esta atualização mantém as artes e a paleta atuais. A Guerra dos Reinos apresenta
o território, seu dono e sua defesa no mapa; a ação aparece ao selecionar a ilha.
O Coliseu permite escolher até cinco adversários reais. God Valley conserva suas
regras e ganha correções de apresentação e menor trabalho repetido por quadro.

Referências consultadas para a interação:

- [Guild Wars 2 — objetivos de guilda](https://www.guildwars2.com/en/news/world-versus-world-guild-objective-claiming-deep-dive/): acesso ao painel contextual pelo marcador do objetivo.
- [Albion Online — mapa político](https://albiononline.com/update/Kay): identificação visual de quem controla os territórios.
- [Albion Online — Foundations](https://albiononline.com/update/foundations): sinalização de conflitos e objetivos territoriais.
- [RAID — Classic Arena](https://raid-support.plarium.com/hc/en-us/articles/360014642780-Classic-Arena): lista de adversários com informações antes da escolha.

As referências orientaram a leitura da interface. As regras, recursos e limites
continuam definidos pelos sistemas do Kaizoku Idle.

## Guerra dos Reinos

Cada ilha exibe a bandeira, a identidade da tripulação e a facção. Os defensores
aparecem no território e no painel da ilha. A formação usa páginas de seis
personagens; mudar de página ou receber uma atualização não apaga a seleção.
“Todos” considera a equipe completa, respeitando o limite existente de doze e a
indisponibilidade dos personagens que já defendem uma ilha.

As viagens usam diretamente `MareCrewVessel.render`, com `facilities`,
`shipAppearance` e a imagem gerada por `MareCrewFlag.dataUrl`. Isso liga a Guerra
ao mesmo casco, instalações, aparência, mastro e bandeira da tela da tripulação.
Uma alteração futura no componente do navio é herdada pelo mapa; não existe
uma segunda implementação do mastro nesta atualização. O workflow da Guerra
também executa quando esse componente ou suas artes mudam.

Esta entrega foi integrada sobre o [PR #499](https://github.com/Eximaq/mare-partida/pull/499),
já mesclado, que preenche as velas e permite editar a identidade da tripulação. A integração
conserva a identidade atual nos eventos em andamento e o histórico das edições
encerradas. A migração do hall usa o número 0124, após a 0123 da tripulação.

O renderizador antigo de bandeiras da Guerra interpretava a sequência como
16 × 16 cores RGBA. A leitura compartilhada preserva a grade de 32 × 32 índices
da paleta usada no editor da tripulação.

O servidor acrescenta somente a aparência e as sete instalações públicas por
uma consulta em lote. Os navios mantêm seus elementos durante atualizações;
horários do servidor determinam ida e retorno. O mapa conserva botões estáveis,
reutiliza as bandeiras e limita seu cache de apresentação. A animação para quando
a área sai de vista, a aba fica oculta, o painel fecha ou o usuário prefere
movimento reduzido. A água decorativa não mantém um loop contínuo.

O mapa foi espaçado, os trajetos ativos aparecem no mar e as legendas inferiores
ficam dentro da área visível. No celular, a seleção de integrantes ocupa o espaço
do mapa temporariamente e o botão de voltar restaura a visão territorial.
O navio usa 90 px de altura no desktop. Até quatro grupos próximos no mesmo
corredor recebem um afastamento visual determinístico, limitado a doze comparações
por quadro, sem medir o DOM nem alterar o progresso real da viagem. Esse ajuste
local não faz um rearranjo global de tráfego arbitrariamente denso.
Ocupação, combate, retirada de defensores e duração dos benefícios não mudaram.

## Coliseu

O hall oferece até cinco adversários com retrato, nome, classe, nível, poder, elo
e ação **Lutar**. Se houver menos jogadores compatíveis, exibe somente os reais.
A cota segue em dez desafios diários e o combate continua automático, sem poções.

O comando exige `hallId` e `opponentId`. O servidor valida o hall, a presença do
adversário na lista, a separação entre contas e a compatibilidade atual antes de
consumir a tentativa. A confirmação e o débito permanecem na mesma transação,
com proteção contra repetição e concorrência.

O hall é persistido por personagem, temporada, dia e tentativas utilizadas.
Permanece estável ao atualizar a janela enquanto algum adversário ainda está
elegível. Renova após a próxima tentativa confirmada, na mudança de dia ou
temporada, ou quando a lista inteira fica inutilizável. Resultados vazios têm
validade curta para evitar repetir toda a busca em cada consulta.

O pareamento prioriza a faixa já existente de 400 pontos e razão de poder 1,35,
completa as vagas respeitando os limites absolutos existentes de 800 pontos e
razão 1,75 e reduz a prioridade dos últimos três adversários. A aparência pública
é atualizada na consulta; o snapshot de combate é produzido novamente no momento
da luta e seu replay permanece imutável.

Migração necessária: `0124_coliseu_opponent_halls.sql`, com os grants correspondentes
em `infra/postgres/grant-auth.sql`. O servidor atualizado e as migrações precisam
acompanhar o cliente para habilitar a seleção no ambiente online.

## God Valley e demais HUDs

A simulação, a ambientação e o desenho compartilham a mesma amostra visual dos
outros jogadores em cada quadro. Um snapshot novo invalida o cache imediatamente;
morte, troca de sala e desconexão continuam sendo consideradas. Os efeitos das
habilidades e a quantidade de jogadores são preservados.

No lobby que antecede a entrada, as posições dos outros jogadores são lidas em
um lote pelo mesmo leitor autoritativo já usado individualmente. A ordem, o limite,
os filtros de sessão e canal, a expiração do movimento e a exclusão de quem viaja
durante a leitura permanecem iguais. O ajuste reduz consultas enquanto a sessão
está ocupada, sem acrescentar cache nem ampliar a espera da transição do evento.

A projeção pública inclui lançamentos válidos e seus metadados mínimos. O cliente
mantém um voo perceptível quando lançamento e impacto chegam no mesmo snapshot;
o dano continua sendo confirmado exclusivamente pelo servidor. Tiros cancelados
não devem sobreviver à morte do lançador, e efeitos de acertos já confirmados
podem terminar sua apresentação.

Rajadas contra quinze alvos conservam seus lançamentos, resultados e pose mesmo
quando o log comum de 24 eventos é preenchido. O histórico de apresentação tem
limites de 32 disparos, quatro poses, 3,5 segundos e 24 KiB por ator; ele expira e
fica restrito à instância de God Valley. O cliente o combina com o snapshot ao
recebê-lo. Essa apresentação não reaplica dano nem altera o custo das habilidades.

O painel de inscrição fecha na primeira entrada da arena, mas pode ser reaberto
deliberadamente. Informações complementares ficam no pequeno “?”. Boss Semanal e
Sete Lâminas usam a mesma ajuda contextual, apresentam a agenda sem repetição e
mantêm retrato e barra de vida montados entre atualizações de HP.

## Evidência e limites

As regressões cobrem seleção de integrantes entre páginas, indisponibilidade de
defensores, identidade pública do navio, persistência e validação do hall, limite
diário, repetição de pedidos, projeção de habilidades e reutilização por quadro.
PostgreSQL real foi utilizado para os contratos de dados e transações.

As fixtures Chromium exercitam desktop, celular em retrato e paisagem. O mapa da
Guerra foi verificado também em 360 × 740; as janelas de eventos em 844 × 390.
As áreas principais e a formação verificadas cabem sem rolagem. A captura da Guerra
usa o fallback real de iniciais para personagens; o Coliseu usa retratos reais.

Na medição do consumidor visual com vinte atores, três leituras por quadro e
1.200 quadros, as amostragens dos dezenove pares caíram de **68.400 para 22.800**,
com os mesmos 22.800 pares consumidos pelo desenho. Isso representa **66,7% menos
amostragens repetidas desse trecho**, não uma medição de FPS do jogo inteiro.
O teste raster também verificou dezenove projéteis visíveis, sem eventos futuros
ou expirados. Tempo de rede, dispositivos físicos e produção exigem observação
no ambiente correspondente; os testes locais não afirmam desempenho global.

No ensaio do lobby com vinte jogadores, PostgreSQL real e dois CPUs, as consultas
de movimento por snapshot caíram de vinte para duas: uma do personagem e uma do
lote de jogadores visíveis. O máximo observado de consultas do snapshot completo
caiu de 106 para 88. A suíte de God Valley e projeção compartilhada passou onze
testes, incluindo vinte e quarenta jogadores; um teste existente de JIT foi
ignorado porque o PostgreSQL local não inclui esse recurso. O limite de espera
de 750 ms e as assertivas de concorrência foram mantidos.

Os workflows existentes incluem as novas regressões e mantêm os gates de
publicação. Build de servidor, build estático, publicação no Pages e atualização
do backend são etapas distintas.
