# Crônicas do Século Perdido — implementação e aplicação no servidor

Integração no **PR #505**, após aprovação explícita das 14 artes e do Santuário dos Poneglyphs em **10/12/2026**. A branch incorpora a main `1cc66202fd4cc26e9b1b124d4f42b27cd50e76e9`, incluindo os PRs #504 e #487. O PR permanece em rascunho, disponível para revisão; esta entrega não autoriza nem executa merge ou atualização do servidor de produção.

## Comportamento disponível na branch

Monstros elegíveis do Arquipélago podem conceder o Poneglyph da sua região. O inventário oferece **Desafiar Guardião**. A preparação mostra nome, retrato, nível, dificuldade, recompensas, membros da Party e consumo. O servidor cria uma instância exclusiva do Santuário quando todos estão prontos e possuem a mesma chave. Cada participante consome uma unidade na mesma transação que inicia o encontro.

Abrir a HUD ou confirmar prontidão não consome o item. Falha na validação ou na criação reverte a operação inteira. O cliente prepara mapa e atlas antes de enviar `start`, e uma falha de carregamento interrompe esse envio. Reconexão retoma a instância persistida, sem iniciar outra tentativa. Derrota ou abandono após o início não devolvem a chave.

A capacidade é de quatro participantes. Solo exige **20 níveis acima do guardião**; o requisito libera a tentativa, sem conceder vitória. Party permite níveis mistos, com pelo menos dois membros, presença, controle válido, mesma chave e prontidão. Não há piso individual adicional baseado no nível do chefe.

O combate usa o motor autoritativo existente, posições e linha de visão reais, atributos oficiais, talentos, Haki, Akuma no Mi e poções. As poções compartilham um intervalo de **15 segundos neste modo**. O intervalo dos outros modos continua no caminho anterior.

## Catálogo e recompensas

| Região | Poneglyph / definição | Guardião | Nível | Material / definição | XP por vitória | Berry por vitória |
|---|---|---|---:|---|---:|---:|
| East Blue | Aurora / 262 | Benn Beckman | 40 | Cápsula do Haki do Ruivo / 269 | 5.999 | 20.000 |
| Alabasta | Pluton / 263 | Bon Clay | 80 | Insígnia do Okama Kenpo / 270 | 59.058 | 40.000 |
| Skypiea | Poseidon / 264 | Enel | 95 | Fragmento do Tambor Divino / 271 | 74.707 | 47.500 |
| Enies Lobby | Justiça Silenciada / 265 | Franky | 114 | Núcleo de Energia Ciborgue / 272 | 125.638 | 57.000 |
| Thriller Bark | Almas Perdidas / 266 | Brook | 130 | Essência da Alma Errante / 273 | 189.560 | 65.000 |
| Sabaody | Correntes Partidas / 267 | Eustass Kid | 150 | Núcleo Magnético / 274 | 330.195 | 75.000 |
| Marineford | Vontade Herdada / 268 | Marco | 180 | Pena da Fênix / 275 | 1.201.860 | 90.000 |

Os sete níveis foram comparados com o catálogo regional. Bon Clay permanece no nível 80 determinado pelo proprietário, embora o limite atual de Alabasta seja 75. Os demais coincidem com os limites regionais.

As 14 definições são Lendárias, negociáveis, comercializáveis no Mercado dos Mares, transferíveis entre jogadores e armazenáveis, com pilhas de até 9.999. Os índices 0–261 permanecem intactos. O Fragmento de Arma Lendária reutiliza a definição 229 e seu contrato `quantity`/`materialId`, sem um novo item equivalente. As relíquias usam `qty` e não entram nos processadores automáticos de equipamento. Não há receitas novas nesta entrega.

| Sorteio | Chance base | Quantidade | Modificadores |
|---|---:|---:|---|
| Poneglyph regional por abate de caçada elegível | 0,10% | 1 | Bônus de drop já aplicáveis à caçada, inclusive território |
| Material exclusivo por vitória elegível | 0,50% | 1 | Chance fixa individual |
| Fragmento de Arma Lendária por vitória elegível | 5% | 1 | Chance fixa individual |

Os sorteios são independentes. A vitória pode entregar material e fragmento juntos. O tamanho da Party não divide as chances ou as recompensas. XP é `floor(xpNeeded(nível do guardião) × 0,20)`, usando a curva oficial; Berry é `nível × 500`. Esses valores não recebem bônus automáticos de caçada ou redução pela diferença de nível. A recompensa é por conclusão do desafio; o teto de 1.000 Berry por abate comum permanece intacto.

A seleção regional exige simultaneamente origem `world` e uma área de caçada cadastrada. PvP, Impel Down, masmorras e eventos não relacionados não geram as chaves. Se um drop não couber em uma pilha existente ou na mochila, o Correio oficial preserva o item.

## Participação, persistência e proteção contra repetição

O servidor controla entrada, prontidão, consumo, dano, sorteios e conclusão. O cliente transmite intenções limitadas e o nonce da preparação. O personagem precisa ter consumido a própria chave, participado com dano, cura efetiva de aliado ou suporte e estar presente no momento da vitória. Não há um mínimo percentual de dano que elimine curandeiros. Tempo conectado, observação passiva e regeneração própria não criam elegibilidade.

Cada instância mantém um único HP de guardião e um único relógio dos estados compartilhados. Veneno, veneno do clone e queimadura registram o autor; a contribuição não é atribuída ao membro que avança o relógio. O EMP não perde duração mais rapidamente em Party. Efeitos reativos de proteção contam como suporte quando beneficiam aliados vivos. `Execution` reconhece o guardião como chefe. Essas correções possuem casos de regressão que reproduziram as falhas antes do ajuste.

Consumo, mudança de estado, XP, Berry, itens, Correio e recibos são transacionais. A migração adiciona vínculos e restrições de unicidade. Um trigger impede apagar ou reescrever recibos de consumo, resultado, retorno e recompensa já registrados. Atualizar a página ou repetir comandos não concede outra recompensa.

A consulta expõe a projeção pública da equipe e somente o resultado individual do solicitante. IDs de contas e sessões, tokens de controle, IDs dos itens consumidos e recibos internos não integram a projeção do evento. A aparência dos companheiros utiliza o contrato público já existente.

O cliente de sessão real aceita as cinco operações de `chronicles.execute` e atualiza a projeção de Crônicas em cada frame, incluindo sua limpeza ao retornar. Quatro testes do `createSession` original, com transporte controlado apenas na fronteira HTTP, verificam esse contrato, os payloads rejeitados e a retomada por carga/refresh sem outro início.

## Guardiões, habilidades e arena

| Guardião | Habilidades especiais |
|---|---|
| Benn Beckman | Disparo de Haki; Rajada de Precisão; Mira do Vice-Capitão |
| Bon Clay | Bombardier Arabesque; Dança do Okama Kenpo; Contra-Ataque Acrobático |
| Enel | El Thor; Descarga Divina; 200 Milhões de Volts — Amaru |
| Franky clássico | Strong Right; Weapons Left; Coup de Vent |
| Brook | Hanauta Sancho — Yahazu Giri; Dança da Lâmina; Passo Espectral |
| Eustass Kid | Atração Magnética; Punho Magnético; Repel |
| Marco | Investida da Fênix; Chamas Azuis; Chamas da Ressurreição |

Cada ataque possui área, preparação, impacto, recuperação e recarga próprios. O servidor confirma cada pulso uma única vez. Linhas, cones, círculos, anéis e múltiplas zonas usam a geometria enviada ao renderer. O rifle básico de Benn acompanha o mesmo alvo durante a preparação, atualizando a linha visível; o impacto continua exigindo alcance e linha de visão. Os especiais mantêm as áreas fixadas no anúncio. Uma provocação altera o foco futuro, preservando a ação já anunciada. Investidas e empurrões verificam o piso durante o deslocamento. Marco pode recuperar 8% do HP máximo em cada uma de, no máximo, duas ativações por encontro.

As técnicas e o comportamento estão adaptados ao jogo. **Pressão do Guardião** é uma mecânica de encontro: a fase possui tempo e intensidade fixos no perfil de cada chefe, com aviso antes da ativação. Seu relógio avança somente na simulação ativa e pausa durante a suspensão por desconexão. Ela não consulta nível, HP ou equipamento do desafiante para determinar dano.

Os perfis partem dos valores finais das Masmorras de Chefes, interpolados quando necessário. O ataque efetivo é calculado uma vez; o caminho de dano das Crônicas não reaplica o multiplicador de masmorra. As calibrações, atributos finais, limites, intervalos e resultados por configuração estão em [CHRONICLES-BALANCE.md](CHRONICLES-BALANCE.md).

A matriz de balanceamento executou **2.334 tentativas em 778 configurações**, com três sementes: 566 vitórias, 1.768 derrotas e nenhum timeout ou respawn. Não houve vitória solo no mesmo nível ou dez níveis acima, inclusive no recorte de desvio de Benn. As Parties fortes de quatro integrantes venceram 185 de 189 tentativas; com três, 151 de 168; com dois, 93 de 168.

**Prioridade definida pelo proprietário em 10/12/2026:** impedir o solo próximo ao nível do guardião; chegar ao nível 80 ainda exige uma boa build para enfrentar Benn. Essa orientação refina o critério anterior de facilidade por nível e mantém os atributos fixos do chefe, sem escalar com o desafiante. A calibração medida foi preservada após essa decisão.

**Alcance da calibração:** as builds intermediárias testadas (`equipped`, refino +10 e pérolas Nv.3) perderam todas as 1.113 tentativas, inclusive em Party. A viabilidade medida pertence às builds `strong`, com +20, pérolas Nv.5 e progressão veterana. Contra Benn Nv.40, as builds principais fortes de Nv.80 venceram 16 de 21 tentativas automáticas; o Lutador/Gura adicional venceu três de três, enquanto Lutador/Bari precisou de desvio. Marco não foi derrotado sozinho no Nv.220 nas 21 tentativas fortes; o equipamento disponível termina no Nv.180. Todas as classes aparecem em grupos vencedores de três/quatro; nas duplas vencedoras medidas de Benn e Bon, Cyborg aparece em todas. Esses resultados delimitam a evidência de viabilidade e composição, sem garantir vitória para qualquer jogador ou combinação.

A arena aprovada é `santuario-poneglyphs`, 1536 × 1152 unidades, com navegação de 16 unidades. Os quatro pontos de entrada alcançam o centro; água, ruínas e bordas bloqueiam deslocamentos. O evento não aparece como viagem comum. Consulte [geometria e recursos do mapa](SANTUARIO-DOS-PONEGLYPHS.md).

## Arte, interface e desempenho

Os arquivos aprovados não foram regenerados. Os ícones em `assets/ui/regional-relics/` são resolvidos diretamente pelo catálogo novo. A moldura e a cor de raridade são do inventário. Originais de 1254 px e prévias de 512 px não são carregados no jogo. O Santuário reutiliza seus 12 blocos WebP sem perdas, e cada seleção solicita somente o JSON e as duas folhas WebP do guardião escolhido.

A HUD utiliza fundo escuro, contornos dourados, ícones compactos e a interrogação vermelha compartilhada. Preparação, encontro e resultado foram observados em 1280 × 800, 390 × 844, 360 × 640 e 844 × 390, com quatro participantes e dois drops, sem rolagem horizontal ou vertical. O Poneglyph fica junto ao fragmento de Akuma no mapa; o bloco de drops passou de 130,75 para 131,5 px nos dois tamanhos medidos.

[O relatório do frontend](chronicles-frontend-validation.md) e [as medidas em JSON](chronicles-browser-validation.json) registram o ensaio Chromium 158 real. Cache aquecido não gerou novas requisições de mapa/atlas. As medidas abaixo da resolução do relógio são identificadas assim; não são apresentadas como carregamento instantâneo do jogo. A renderização local ficou próxima de 60 FPS na cena de componentes. HTTP local e essa cena não medem latência de internet, carga do backend ou uma sessão multiplayer completa.

As capturas usam componentes e recursos reais com snapshots controlados na fronteira de comandos. Combate, reconexão, consumo e recompensas foram exercitados separadamente no motor e em PostgreSQL real. Não foi usada uma conta de produção para simular vitória ou conceder itens.

## Verificações e reprodução

As verificações específicas cobrem catálogo aditivo, pilhas, negociação, exportação sem perdas, geometria real, telegraphs, pulsos, deslocamentos, estados compartilhados, autoria, suporte, poções, compatibilidade de hash, consumo, replay, abandono, correio e isolamento. A rodada final passou nos **66 testes Node específicos de Crônicas**, nos **três testes Python do exportador** e no typecheck. Após conciliar a main, o backend passou por **27 testes PostgreSQL reais** (14 Crônicas, 12 regressões de Party e um de comunicados), incluindo uma Party de níveis mistos, upgrade após 0129 e reaplicação vazia da migração. Os três testes foundation dos comunicados também passaram. Shared e game-server compilaram. O hash do motor dessa verificação é `1ffe74326a9d920d00f85252ceceabe959b6b405d4815b1c5cc6fb5c8e48d088`.

```sh
npm ci --ignore-scripts
npm run build
npm run typecheck
node --test tests/chronicles-*.test.cjs
node --import tsx --test tests/foundation/chronicles-*.test.mts tests/foundation/current-game-catalog.test.mts tests/foundation/world-battle.test.mts
python -m unittest discover -s tests -p 'test_regional_relic_export.py'
```

Para integração, usar exclusivamente um banco de teste isolado com as configurações esperadas pela suíte existente:

```sh
node --env-file-if-exists=.env.test.local --import tsx --test --test-concurrency=1 tests/integration/server-chronicles.test.mts tests/integration/server-party.test.mts
```

O comando geral `npm test` foi executado no checkout parcial. A parte foundation materializada passou; o conjunto legado não ficou integralmente verde: faltam os PNGs anteriores de `items-approved`, o renderer legado de Dachshund e texturas dos almirantes neste checkout. O teste `bulk dismantling enumerates eligible items beyond the first page...` também falha na base anterior, com o mesmo item `too-low`; essa falha da Forja não foi ocultada nem alterada para passar. Os testes focados do evento e seus consumidores são relatados separadamente. Um checkout completo deve executar as suítes normais de CI.

O build completo de Pages foi tentado e depende de metadados e assets nativos ausentes no checkout parcial (`tools/native-index-transport.json`). Os cinco arquivos web novos passaram pelo otimizador real de publicação em um pacote isolado, preservando as APIs globais. Isso não equivale ao build integral do jogo. A situação do check remoto deve ser conferida no commit final do PR antes de eventual merge.

## Aplicação no servidor online

As etapas abaixo destinam-se ao operador quando aprovar a atualização. Nenhuma delas foi executada contra produção nesta entrega.

1. Atualizar o checkout para o commit aprovado do PR e revisar o diff. Preservar as configurações de ambiente existentes.
2. Instalar as dependências fixadas e compilar shared e game-server com os comandos acima. O Dockerfile já inclui `chronicles-rules.cjs`, `chronicles-rules.js`, `chronicles-battle.cjs` e `chronicles-world.js`; atualizar também os workers para o mesmo commit.
3. Executar o migrador oficial usando a credencial de migração já configurada em `MIGRATION_DATABASE_URL`, normalmente por `.env.migration.local`:

   ```sh
   npm run db:migrate
   ```

4. Confirmar a aplicação de `0130_chronicles.sql`, depois das migrações 0128 e 0129 já presentes na main. A numeração respeita o prefixo de migrações de instalações atualizadas. Ela adiciona as tabelas do evento, índices e proteção dos recibos, amplia os tipos de evento de inventário e concede ao papel `mare_runtime` as permissões necessárias. `infra/postgres/grant-auth.sql` também cobre instalações novas.
5. Reiniciar/recriar API e worker pelo procedimento de implantação já adotado no servidor. Cliente estático, backend e worker precisam usar o mesmo catálogo e regras.
6. Conferir a preparação, a retomada e o retorno com a instalação de homologação. Consumo e recompensas devem continuar passando pelo worker; não cadastrar um endpoint de concessão manual nem rodar uma simulação de benchmark contra contas reais.

A migração do mundo atualiza somente o predecessor auditado `297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a` para `0eba66c7c8fcdd663d8cdcfcc1155f76a6fc7430375192ffd1b3a0722a4d98c1`. Assinaturas desconhecidas permanecem intactas. O motor reconhece seu predecessor compatível `778bb6aea40d37b9cd3740786fa3f64701ee1a757f676adbb04683486c1362eb` e preserva HP, identidades, ataques pendentes, recursos e recargas. Não há renumeração de itens nem reset geral dos personagens.

## Mapa dos arquivos

| Área | Arquivos principais |
|---|---|
| Regras e combate | `chronicles-rules.js`, wrapper `.cjs`, `chronicles-battle.cjs`, hooks de `world-battle.cjs`, `ultimate-system.js`, `talent-combat.js` |
| Servidor | `characters/chronicles.ts`, `chronicles-store.ts`, `chronicles-worker.ts`, `chronicles-rewards.ts`, comandos, projeção, isolamento de atividades e worker |
| Persistência e contratos | `0130_chronicles.sql`, `grant-auth.sql`, schemas de Crônicas/comandos/inventário |
| Itens | `item-catalog.js`, `item-art.js`, `item-art-data.js`, `inventory-batch.js`, `forge-system.js`, classificação de mercado |
| Mundo e interface | `chronicles-world.js`, `chronicles-art.js`, `chronicles-ui.js`, `chronicles.css`, `game.js`, `world-system.js`, `world-catalog.cjs`, `voyage-ui.js`, cliente de contas |
| Publicação e exportação | `index.html`, `tools/build_pages.py`, Dockerfile, `.dockerignore`, exportadores e manifestos de arte |
| Evidências | testes `chronicles-*`, `server-chronicles`, benchmark reproduzível, relatório de balanceamento e verificação Chromium |

A lista exata de arquivos alterados permanece no diff do PR. Recursos dos guardiões, caminhada e Dachshund já presentes no #505 foram preservados durante a integração.
