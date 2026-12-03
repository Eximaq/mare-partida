# Good Valley — mapa de quatro facções

Good Valley é um destino real do mundo de Kaizoku Idle, integrado ao mesmo
personagem, câmera, movimentação, ordenação de profundidade e servidor dos
mapas existentes. A entrada fica em **Modos de Jogo → Good Valley**. O comando
online é `world.travel` com `islandId: "good-valley"`; o servidor escolhe a
chegada consultando a facção do personagem no banco.

Esta entrega constrói o ambiente e permite explorá-lo. A sala multiplayer da
guerra diária, dano entre jogadores, agenda, placar, proteção de nascimento e
recompensas ainda precisam ser conectados pelo sistema do evento. O mapa não
anuncia uma partida ativa, não inicia uma caçada e não concede recompensas de
exploração ou combate. A Guerra dos Reinos do PR #435 é outro evento e não foi
incorporada nesta branch.

## Dimensões e circulação

- Mundo: **3840 × 3072 unidades**, na escala normal do jogo.
- Praça central: **900 × 760**; centro livre para movimentação e efeitos de combate.
- Caminhos principais: largura nominal **320**; alternativas e anel: **240**.
- Cada base: **640 × 480**, com dois acessos ao restante do mapa.
- Retorno comum no sul: **(1920, 2784)**, além do botão **Voltar ao porto**.
- Geometria do terreno e obstáculos compartilhada entre cliente e servidor.
  Árvores e edifícios têm colisão nos pés; os vãos reais das ruínas são separados
  dos apoios de pedra.

| Facção | Cor | Chegada | Construção e objetos |
|---|---|---|---|
| Piratas | Vermelho | (740, 660), noroeste | Posto de madeira, bandeiras, canhões, suprimentos e naufrágio próximo |
| Marinha | Azul | (3100, 660), nordeste | Posto fortificado de pedra, bandeiras, canhões e torre |
| Revolucionários | Verde | (740, 2412), sudoeste | Acampamento, suprimentos, bandeiras, canhões e torre |
| Governo Mundial | Branco | (3100, 2412), sudeste | Edifício claro, estandartes, canhões e torre |

Os percursos e saídas são verificados pelo `MareWorld.Navigation` real. O terreno
visível não é usado como uma máscara improvisada de colisão. A largura nominal
dos caminhos é projeto de espaço, não uma medida de balanceamento já testada
com grupos de jogadores.

## Arte e renderização

O acabamento segue as folhas HD modulares do Porto das Correntes e dos mapas
atuais. Foram criados **16 sprites originais** em dois atlas transparentes e
**quatro materiais** em uma folha de terreno. `assets/good-valley/atlas.json`
descreve recortes e pivôs. `materials.json` descreve os quatro materiais.
`assets.manifest.json` registra origem, referências, dimensões e SHA-256;
`prompts.json` mantém as instruções de geração.

As estruturas, ruínas, montanha partida, árvores, canhões e suprimentos somam
107 objetos independentes. O personagem pode passar à frente e atrás deles pelo
ordenamento do jogo. Os emblemas usados no piso e nas bandeiras já pertencem
ao projeto. Solo e mar reaproveitam também a folha aprovada de materiais de Dawn.

O piso é composto uma vez em Canvas, aproximadamente 45 MiB de pixels RGBA na
dimensão total. Cada quadro desenha apenas o recorte da câmera e os objetos
próximos. Mar, folhagem, bandeiras e braseiros usam `MareAmbientMotion`; o piso
de combate fica estável. Movimento reduzido e aba oculta congelam a apresentação
na última pose. As bandeiras orientam o tecido para o interior das bases e
preservam a leitura dos emblemas.

## Arquivos e contrato

| Arquivo | Responsabilidade |
|---|---|
| `good-valley-map-data.js` | Ilha, caminhos, bases, chegadas, objetos e colisões autoritativas |
| `good-valley-terrain.js` | Composição do solo e definição visual da costa |
| `good-valley-world.js` | Carregamento dos atlas, objetos, pivôs e animação ambiente |
| `world-system.js`, `world-catalog.cjs` | Registro do mapa e resolução de destino |
| `game.js`, `index.html`, `ui-preview.html` | Menu, cena, câmera, retorno e camadas do renderer |
| `apps/game-server/src/characters/world.ts` | Chegada por facção confirmada no servidor |
| `apps/game-server/src/characters/commands.ts` | Visita ao campo sem crédito indevido de ilha de caçada |
| `tools/build_pages.py`, `infra/docker/game-server.Dockerfile`, `.dockerignore` | Inclusão dos módulos nas distribuições |

`world.area` é `null` em Good Valley; `mapId` continua `good-valley`. O mapa não
entra no catálogo de ilhas de caçada, não altera níveis mínimos nem chegadas dos
destinos existentes. Sair de uma caçada elimina a simulação antiga antes de
entrar no campo. Não se aceita uma facção ou posição arbitrária no comando de
viagem. A facção vem de `mare_game.characters.faction_id`.

### Migração

`0098_good_valley_map.sql` promove apenas o hash conhecido do mundo anterior
para o novo catálogo. Preserva mapa, posição, caminho e relógios salvos; promove
também o hash dos retornos guardados por bosses semanais. É idempotente e não
altera hashes desconhecidos.

**Antes de integrar ou publicar**, reconciliar a ordem com as migrações 0096 e
0097 das branches paralelas. O runner exige o histórico aplicado como prefixo
da lista ordenada. Esta migração não foi aplicada ao banco de produção.

## Verificação e revisão

Verificação final desta branch: **28 testes focados aprovados**, incluindo
navegação, renderização, viagens por facção, comando completo com conquistas,
contexto Docker, cadeia de migrações e regressão das quatro ilhas do East Blue.
`npm run typecheck`, `npm run build`, sintaxe dos módulos e `git diff --check`
também passaram.

Testes focados:

```bash
node --test tests/good-valley-navigation.test.cjs tests/good-valley-render.test.cjs tests/good-valley-integration.test.cjs
node --import tsx --test tests/foundation/good-valley-world.test.mts
node --import tsx --test tests/foundation/docker-context.test.mts tests/foundation/enies-lobby-migration.test.mts
node --test tests/east-blue-modular-integration.test.cjs
node --import tsx --test tests/integration/server-good-valley-migration.test.mts
npm run typecheck
npm run build
```

O teste de migração requer PostgreSQL de testes configurado. Nesta sessão ele
parou no requisito `Configure isolated loopback PostgreSQL` por falta de
`TEST_DATABASE_URL`; a SQL não foi validada em banco.

Para inspecionar as mesmas camadas que o jogo desenha:

```bash
node tools/render-good-valley.cjs artifacts/good-valley
```

O script exporta a ilha, a arena, as quatro bases e uma janela de 390 × 844.
Esses exports são evidência de renderização Canvas e não incluem o personagem;
não substituem um playtest no navegador.

O jogo publicado foi visitado para comparar Porto, Dawn e Conchas. O navegador
desta sessão não conseguiu acessar a cópia local. A revisão interativa da nova
versão continua pendente: entrada e reload nas quatro facções, WASD/clique,
contorno das ruínas, passagem do herói atrás das construções, câmera desktop e
móvel e retorno ao porto.

O build estático integral encontrou uma dependência antiga ausente neste
checkout parcial (`tools/rework-modular-outfits-hd/index.json.gz`). A suíte legacy
geral foi interrompida após encontrar assets históricos não materializados.
Uma execução ampla de `npm test` encontrou 12 falhas na fundação: duas novas
(contexto Docker e cadeia de hashes) foram corrigidas e revalidadas; as dez
restantes foram reproduzidas com os arquivos da main `39ae3cd`, abrangendo os
harnesses de tick/logout, fingerprint fixo do catálogo, histórico paralelo de
migrações e expectativas antigas de combate/patrulha. Não se declara a suíte
global verde. O PR registra esses limites; não equivale a uma publicação ou a
um aceite de produção.
