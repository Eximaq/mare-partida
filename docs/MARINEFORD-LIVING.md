# Marineford vivo — PR #422

Marineford usa agora terreno de materiais e objetos independentes no cliente ativo, compartilhados pelas seis caçadas e pelo boss semanal oficial. A fortaleza branca, os telhados azul-marinho, a plataforma de madeira e a baía formam uma composição contínua, com a praça central livre para personagens e indicadores de ataque.

Esta atualização é de apresentação. A fonte geométrica de `marineford-map-data.js`, os contratos regionais e as regras do evento permanecem intactos. A pintura e os recursos anteriores continuam no repositório. O trabalho pertence ao PR #422 em rascunho, sem merge ou deploy.

## Direção e referências

O padrão do PR #422 é aplicado como cenário HD modular: materiais próprios, objetos com transparência, ordenação pela base, animação ambiente discreta e câmera do jogo. Nenhuma imagem de outro mapa foi reutilizada como cenário de Marineford.

Referências consultadas em 2 de dezembro de 2026:

- [Arco Marineford — ONE PIECE.com](https://one-piece.com/story/marineford/index.html): identidade do quartel e contexto da batalha.
- [Episódio 459 — ONE PIECE.com](https://one-piece.com/anime/459/index.html): preparação da sede e plataforma de execução.
- [Episódio 461 — ONE PIECE.com](https://one-piece.com/anime/461/index.html): chegada da frota de Barba Branca à baía.
- [Episódio 473 — ONE PIECE.com](https://one-piece.com/anime/473/index.html): recinto naval e muralhas.
- [Marineford — One Piece Wiki](https://onepiece.fandom.com/wiki/Marineford): baía, praça, canhões e organização do conjunto.
- [Moby Dick — One Piece Wiki](https://onepiece.fandom.com/wiki/Moby_Dick): referência da silhueta de baleia do navio.

As cinco imagens foram geradas para esta atualização com `image_gen`. As referências orientam a composição; screenshots externos não são distribuídos. Os PNGs originais estão preservados byte a byte. O atlas define recortes em memória, sem redesenhar, apagar fundos ou substituir os arquivos gerados. Prompts, dimensões, hashes e proveniência acompanham os assets.

## Composição

| Camada | Conteúdo |
| --- | --- |
| Terreno | Mundo 3072 × 2304, pedra clara na praça e no cais, alvenaria nas defesas, madeira no deck e nas escadas, mar azul-esverdeado |
| Quartel | Fortaleza original em proporção 3:1, alas defensivas, sino, pinheiros e jardineiras |
| Praça | Plataforma de execução com três objetos separados e escada central aberta; piso limpo no centro do combate |
| Defesas | Quatro torres, bandeiras, canhões, barricadas, munição e braseiros nas laterais |
| Baía | Dois navios de guerra, navio-baleia e embarcação de patrulha; cais central desobstruído |

São **53 objetos independentes**, de **20 tipos**: 19 substituem os objetos físicos existentes e 34 são detalhes de apresentação. Os 27 apoios físicos originais e suas bases de profundidade são copiados sem alteração. Grupos com bases separadas são desenhados em segmentos, sem criar uma parede visual entre eles.

Os cinco PNGs fonte são `marineford-fortress.png` (2172 × 724), `marineford-structures.png` (1536 × 1024), `marineford-materials.png` (1536 × 1024), `marineford-fleet.png` e `marineford-props.png` (ambos 1254 × 1254), em `assets/marineford/living-headquarters/`. Os seis materiais ocupam células de 512 × 512; não se declara que cada objeto tem a resolução da folha inteira.

## Animação e profundidade

- Reflexos na água e espuma nos 139 segmentos visíveis de costa ficam recortados para o lado do mar. O cais, as escadas e a praça continuam secos.
- Os quatro navios têm balanço lento e limitado, sem acumular deslocamento.
- Bandeiras animam apenas o tecido; mastros e pontos de fixação permanecem estáveis.
- A vegetação responde à brisa mantendo sua base no chão.
- Quatro braseiros recebem chama, brilho e fumaça; três zonas laterais recebem poeira discreta.
- Objetos, jogador, outros jogadores e inimigos compartilham a ordenação por pés. A silhueta do personagem usa o alpha real do objeto que o cobre.
- O relógio ambiente é compartilhado: pausa e preferência de movimento reduzido conservam a última pose de todas essas camadas. O combate mantém seu controlador próprio.

Terreno e sombras são preparados uma vez. Os recortes de objetos ficam em cache e os objetos fora da câmera não são desenhados. Não há medição de FPS em navegador nesta entrega.

## Caçadas e boss semanal

| Destino | Contrato preservado |
| --- | --- |
| `marineford-01` | Squard, Nv.151, seis encontros |
| `marineford-02` | Onigumo, Nv.156, seis encontros |
| `marineford-03` | Little Oars Jr., Nv.161, seis encontros |
| `marineford-04` | Izo, Nv.166, seis encontros |
| `marineford-05` | Vista, Nv.171, seis encontros |
| `marineford-06` | Jozu, Nv.176, seis encontros |
| `marineford` | Arena oficial do evento semanal, com Akainu, Aokiji ou Kizaru conforme a configuração existente |

As caçadas mantêm os 36 IDs de encontro, os setores `west-courtyard`, `north-courtyard` e `east-courtyard`, a chegada em **(1536, 1824)** com raio seguro 160 e o retorno em **(1536, 2112)** com raio 40.

No evento oficial, a âncora do chefe continua **(1536, 1280)**. Os padrões atuais do servidor usam a entrada do mapa, **(1536, 1824)**, ao chamar `MareWeeklyAdmirals.defaultConfig` em `apps/game-server/src/characters/weekly-boss.ts`. Configurações persistidas não são reescritas. O mapa oficial não recebe portal regional nem zona segura; mantém a saída do evento. O ensaio privado `quest-dungeons` e a arena `arena-espadachins` continuam separados.

Sprites, tamanhos, ataques, efeitos frontais, congelamento e apresentação de derrota dos almirantes usam os módulos existentes. Nenhuma regra de ativação, balanceamento, recompensa, HP, cooldown, save, migração ou geometria foi alterada.

A assinatura autoritativa conferida nesta revisão é `3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f` (`world-catalog.cjs`).

## Arquitetura

| Arquivo | Responsabilidade |
| --- | --- |
| `marineford-living-data.js` | Objetos visuais e referências às bases físicas originais |
| `marineford-living-terrain.js` | Materiais, contorno, escadas, cais, máscara de água e zonas de ambiente |
| `marineford-living.js` | Carregamento, recortes, cache, render, animação, visibilidade e estado |
| `game.js` | Seleção para os sete destinos, preparação, chão, profundidade, silhueta e foreground |
| `index.html`, `ui-preview.html` | Ordem de carregamento dos novos módulos |
| `tools/build_pages.py` | Inclusão dos módulos no empacotamento estático |
| `tools/build-marineford-atlas.cjs` | Metadados dos recortes, manifest e registro das imagens originais |
| `tools/render-marineford-living.cjs` | Capturas e vídeo locais do renderer real em Canvas |

`MareMarinefordLiving.has` aceita apenas os sete IDs acima e exige a fonte geométrica carregada. O cliente prepara os novos assets e os inimigos correspondentes sem baixar a pintura substituída. Carregamento e falha ficam explícitos; uma página que não inclui o módulo opcional mantém o caminho legado.

## Prévia e evidências

Após servir a raiz do repositório, abrir `/prototypes/maps/marineford/`. A prévia usa navegação e câmera reais, permite alternar os seis destinos e o evento semanal, selecionar qualquer um dos três almirantes, caminhar por teclado ou toque, ver colisões, pausar o ambiente e alternar entre câmera 100% e visão geral.

“Ver chefe” percorre uma rota real até a praça; não teleporta o personagem nem modifica a entrada oficial. A prévia é uma bancada de apresentação, sem login, ativação de evento ou distribuição de recompensas.

Evidências em `docs/review/marineford-living/`:

- `Marineford_Visao_Geral.jpg`: composição completa, 1536 × 1152.
- `Marineford_Chegada.png`: chegada com câmera 100%, 1366 × 768.
- `Marineford_Fortaleza.png`: enquadramento de revisão com zoom 0,8, 1366 × 768.
- `Marineford_Boss_Semanal.png`: Akainu e entrada oficial, câmera 100%, 1366 × 768.
- `Marineford_Mobile.png`: recorte do cenário em 393 × 852.
- `Marineford_Mundo_Vivo.mp4`: demonstração do ambiente e da arena semanal, 11 segundos a 24 quadros por segundo, sem áudio.
- `render-verification.json`: recursos carregados, câmeras, posições e características do vídeo.
- `verification.json`: verificações de código e limites desta entrega.

Capturas e vídeo executam os módulos reais com `@napi-rs/canvas`. O Luffy da bancada usa 105 unidades de altura; os almirantes usam `MareWeeklyAdmiralArt` e suas escalas aprovadas. Essas imagens não são screenshots da sessão online, nem comprovam o layout CSS do HUD.

## Verificação e limites

Os novos testes exercitam ausência de fonte, sete destinos exatos, carregamento e erro, seleção de assets, piso seco, água animada, pausa do quadro completo, geometria preservada, oclusão, silhueta, efeitos semanais e controles da prévia. As regressões existentes cobrem rotas do cliente/servidor, 36 encontros, regras semanais e recursos aprovados dos inimigos e dos três almirantes. Os consumidores dos hooks compartilhados também são verificados.

Depois de incorporar as atualizações paralelas de Alabasta, Enies Lobby, Alubarna e Sete Lâminas, a suíte consolidada passou em **111/111 testes**, com zero falhas e nenhum caso ignorado. As verificações de sintaxe JavaScript/Python e de whitespace também passaram. A última conciliação, incluindo Impel Down e Thriller Bark, foi seguida por **91/91 testes da matriz de integração compartilhada**, também sem falhas. A geometria e o renderer de Marineford permaneceram iguais nessa etapa. Os cinco PNGs conferem com os hashes dos originais. Os dois testes de navegador existentes foram adaptados à apresentação modular, mas não executados; uma sonda de Canvas confirmou os recortes de terreno e a abertura da plataforma.

Foi observada a falha específica antes da implementação nos módulos novos, e a regressão de fonte ausente falhou antes da correção do guard. O relatório registra os resultados finais e o comando usado.

Não foi possível realizar playtest em Chromium: o executável não está instalado neste ambiente, e a tentativa anterior de obter o navegador foi bloqueada por HTTP 403. Não se afirma teste em navegador, sessão semanal online ou performance medida. O build completo `python tools/build_pages.py --static-demo` para no import de `build_portal`, ausente no checkout parcial; a lista de exportação e a sintaxe são verificadas separadamente. A publicação estática completa e o teste online ficam pendentes antes de um eventual merge/deploy.
