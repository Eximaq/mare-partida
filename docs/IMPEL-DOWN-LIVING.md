# Impel Down — prisão modular e ambiente vivo

Esta atualização apresenta `impel-down` com terreno e objetos independentes, seguindo a escala, o desenho HD e o movimento ambiental compartilhado do PR #422. A ala de celas tem pedra fria, ferro escuro, iluminação quente localizada e sinais discretos de umidade. A sala central permanece livre para o combate.

São **54 objetos**: 50 peças na fila de profundidade e quatro ralos incorporados ao terreno. As três imagens novas contêm 12 tipos de objetos e quatro materiais; arquitetura e objetos têm 1536 × 1024 pixels, e materiais têm 1254 × 1254 pixels nativos. Os PNGs gerados foram preservados integralmente, com recortes e pivôs em `assets/impel-down/living-prison/atlas.json`.

O ambiente combina seis braseiros com chamas, brasas e fumaça, quatro lanternas com luz suave, quatro correntes suspensas com movimento mínimo, dois canais de água, quatro poças, duas goteiras e dois pontos de vapor. O piso e as estruturas pesadas ficam estáveis. Materiais, objetos e efeitos foram criados para Impel Down; a infraestrutura ambiental compartilhada segue o padrão do PR.

## Referências visuais

As referências orientam materiais, proporções e identidade. Seus pixels não são distribuídos junto ao cenário.

- [ONE PIECE.com — Impel Down](https://one-piece.com/story/impel_down/index.html): contexto da prisão submarina e separação dos ambientes por nível.
- [Bandai Namco — Impel Down Level 6](https://opbr-en.bn-ent.net/stage/detail/0021.html): arquitetura das celas e portões na apresentação oficial do jogo.
- [VIZ — painel de Impel Down](https://www.viz.com/blog/posts/six-sj-schools-you-d-rather-go-back-to-1024): pedra monumental, grades, correntes e passarelas.

A composição reúne os elementos de uma ala prisional coerente. Não mistura lava, gelo e floresta vermelha dos diferentes níveis em uma mesma arena.

## Contrato preservado

| Elemento | Contrato |
|---|---|
| ID | `impel-down` |
| Mundo | 2176 × 1344 unidades |
| Piso caminhável | `x = 256…1920`, `y = 460…1132` |
| Chegada do jogador | `(480, 736)` |
| Chegada do adversário | `(1744, 736)` |
| Navegação | Células de 32; pés de 32 × 20 |
| Geometria autoritativa | `impel-down-world.js` |
| Progressão e encontros | Sistemas existentes de prisão |

A apresentação nova não adiciona inimigos, baús, atributos ou recompensas. Os andares, o adversário persistido, os bloqueios, o combate, a saída e os saves continuam sendo controlados pelos sistemas existentes. Não há migração de geometria ou reposicionamento do jogador nesta atualização.

## Arquivos de apresentação e integração

- `impel-down-living-data.js`: composição do cenário.
- `impel-down-living-terrain.js`: preparação do terreno.
- `impel-down-living.js`: carregamento dos recursos, objetos e efeitos ambientais; API `MareImpelLiving`.
- `world-ambient-motion.js`: relógio e utilitários de animação compartilhados pelo PR.
- `game.js`: seleção do renderer, profundidade, silhueta e primeiro plano.
- `index.html` e `ui-preview.html`: carregamento na ordem dados → terreno → renderer, após o módulo ambiental.
- `tools/build_pages.py`: inclusão dos módulos no pacote web. A rotina existente copia os recursos de `assets/`.

`mapImageState()` inicia o carregamento mesmo quando a prisão é acessada diretamente ou recuperada numa sessão online. A apresentação modular só entra quando todos os seus recursos ficam prontos. Durante carregamento ou falha dos novos recursos, o cenário anterior permanece disponível. Se o PNG anterior falhar, o carregamento modular ainda pode concluir normalmente; uma falha de ambos os caminhos é comunicada pelo estado de carregamento do jogo.

Piso, objetos e primeiro plano trocam juntos. Os objetos usam a mesma fila de profundidade dos personagens e adversários. A silhueta do jogador fica recortada pela parte do cenário que o cobre. O terreno é preparado uma vez; as animações usam o relógio compartilhado, pausam preservando a pose e respeitam movimento reduzido. A preferência de movimento do personagem é independente da animação ambiental.

Objetos montados usam `anchorY` para posição física e `base` para profundidade da parede de apoio: correntes, janelas, lanternas e braseiros não desaparecem atrás das próprias estruturas. A chama é desenhada sobre o carvão e recoberta apenas pela borda frontal do braseiro. Duas regressões de pixels reproduziram e verificaram essas correções usando a ordenação real de `game.js`.

Hash autoritativo observado, idêntico à base: `3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f`.

## Prévia navegável

Servir a raiz do repositório:

```bash
python3 -m http.server 8000
```

Abrir `/prototypes/maps/impel/index.html`.

- Câmera acompanha o personagem inicialmente em 100%.
- **Visão geral** mostra toda a ala; **Acompanhar** retorna à câmera normal.
- **Ambiente** pausa ou retoma as animações. A preferência de movimento reduzido do dispositivo prevalece.
- Setas ou WASD movem o personagem; toque ou clique no piso define um percurso.
- **Voltar ao início** ou R retorna à chegada existente.
- A aba oculta suspende o movimento e limpa entradas pendentes.

A prévia usa `MareWorld.Navigation` com o mesmo mapa do jogo. Não acessa contas, serviços de jogo ou saves. Luffy aparece apenas como referência de escala, usando as folhas já versionadas em `prototypes/maps/dawn/assets/luffy/` e os respectivos metadados. Os dois atlas da direção leste carregam na abertura; as outras direções são carregadas quando necessárias, e oeste espelha leste. Não há nova arte de personagem nem cópia desses atlas para a pasta de Impel Down.

## Verificação do pacote final

**Verificado em 02/12/2026:** 48 testes focados aprovados, zero falhas e zero ignorados. Incluem renderer real, integração, carregamento/falha, camadas, chama, objetos montados, movimento reduzido, pausa/retomada, cortes de câmera, regras existentes da prisão e regressões dos consumidores compartilhados (lobby e Baratie). A auditoria do mapa verificou **10/10 rotas**, um componente caminhável, zero colisores inválidos e zero duplicados.

O empacotamento focado executou as rotinas reais de cópia, versionamento de HTML e filtragem de assets do builder. Confirmou os três módulos, as duas páginas, o atlas e as três folhas com bytes preservados. Isso não equivale ao build completo de Pages.

Capturas do renderer Canvas foram inspecionadas em 2176 × 1344, 1440 × 900 e 393 × 852. O vídeo tem nove segundos, 24 fps, 216 quadros, H.264, 1440 × 900 e não contém áudio. Capturas e vídeo usam a mesma ordenação de profundidade do jogo; não são gravações de uma sessão de combate no navegador.

**Limites observados:** não há executável Chromium neste executor; o wrapper local aponta para uma instalação ausente e o lançamento do Playwright confirmou a ausência. O teste de navegador está preparado no workflow, mas não foi executado localmente. O build completo local parou em `tools/native-index-transport.json` ausente no checkout seletivo. Não se afirma validação do HUD DOM, da sessão multiplayer ou do build global nesta etapa. Os gates completos de build, navegador e persistência permanecem no workflow, sem atalhos.

```bash
node --check impel-down-living-data.js
node --check impel-down-living-terrain.js
node --check impel-down-living.js
node --check prototypes/maps/impel/preview.js
node --check game.js
node --test tests/impel-living.test.cjs tests/impel-living-integration.test.cjs tests/impel-down-map.test.cjs tests/impel-down-live.test.cjs tests/impel-down-renderer.test.cjs tests/world-depth.test.cjs tests/world-ambient-motion.test.cjs tests/baratie-living-integration.test.cjs tests/lobby-harbor-integration.test.cjs
node tools/audit_maps.cjs --map impel-down --full
python3 prototypes/maps/impel/verify-package.py
node tests/impel_living_browser.cjs --canvas
node tools/render_impel_living.cjs --dest docs/review/impel --duration 9 --fps 24
# Gates completos, requerem checkout integral e Chromium:
node tests/impel_living_browser.cjs
python3 tools/build_pages.py --static-demo
git diff --check
```

Evidências em `docs/review/impel/`: `Impel_Down_Preview.png`, `Impel_Down_Detalhe.png`, `Impel_Down_Mobile.png`, `Impel_Down_Movimento.mp4` e `render-verification.json`. O benchmark de 60 quadros mede apenas Canvas nativo neste executor (média 28,10 ms); não mede FPS no navegador ou desempenho do jogo completo. O terreno foi construído uma vez, com 30 objetos visíveis na câmera de entrada.

## Estado de publicação

Integração preparada para a branch de revisão do PR #422. Manter o PR em rascunho. Esta etapa não autoriza merge ou publicação de produção.
