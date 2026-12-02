# Loguetown — cidade modular e ambiente vivo

Atualização visual criada para o PR #422. O jogo nesta branch carrega a composição nova em Loguetown; os mesmos módulos também alimentam a prévia navegável em `prototypes/maps/loguetown/`. O PR continua em rascunho, sem merge ou publicação.

## Arte exclusiva do mapa

Cinco folhas foram geradas para esta entrega: quatro atlas transparentes com **36 tipos de sprite** e uma folha com **nove materiais**. A composição final contém **177 objetos independentes**, dos quais **101 recebem movimento ou emissão ambiental**. Todos os prédios, árvores, plantas, ferragens, embarcações, objetos, pisos e água desta composição são novos. Nenhuma folha de cenário de Dawn, Conchas, Orange Town, lobby ou da versão pintada anterior é carregada.

As referências temáticas consultadas foram os [episódios 48](https://one-piece.com/anime/48/index.html) e [49](https://one-piece.com/anime/49/index.html), a [ficha oficial de Ipponmatsu](https://one-piece.com/character/Matsu/index.html) e a [página de Loguetown na One Piece Wiki](https://onepiece.fandom.com/wiki/Loguetown). Elas orientaram praça de execução, loja de armas, comércio, porto e arquitetura urbana. Não foram incorporados pixels dessas páginas. A composição é própria; não se apresenta como reprodução exata da geografia do anime.

`assets/loguetown/living-city/` contém os PNGs originais, recortes do atlas, prompts, manifesto de procedência e registro de hashes. Os atlas de sprites têm 1536 × 1024 pixels; a folha de materiais tem 1254 × 1254. O mundo mede 4096 × 3072 unidades, composto por peças e materiais em resolução própria, sem transformar uma miniatura em cenário.

## Movimento e profundidade

- Água com reflexos discretos e espuma confinada à margem marítima.
- Fonte com jatos, gotas e ondulações.
- Copas, plantas, bandeiras, velas e toldos em movimento suave; bases e prédios estáveis.
- Barcos com balanço limitado; tecidos filhos acompanham o casco.
- Lanternas e fogão com luz/chama; fumaça de chaminé.
- Gaivotas e papéis leves em zonas locais.

Os objetos entram na fila real de profundidade do jogo. A máscara da silhueta considera somente objetos à frente do personagem. A animação usa o relógio compartilhado do mundo; pausa, página oculta e preferência por movimento reduzido congelam a pose sem recuperar o intervalo parado.

O terreno usa chunks de 512 pixels, com limite de 24 em cache, e os objetos são descartados do desenho fora da câmera. A prévia cacheia o piso estático reduzido somente na visão geral, evitando reconstruir o mapa inteiro a cada frame. A câmera normal continua desenhando o terreno em resolução nativa.

## Integração e contratos preservados

| Parte | Arquivo |
| --- | --- |
| Superfícies e costa | `loguetown-living-data.js` |
| Materiais e cache do piso | `loguetown-living-terrain.js` |
| Recortes e posições dos objetos | `loguetown-living-objects.js` |
| Carregamento e desenho animado | `loguetown-living-world.js` |
| Fila e silhuetas | `world-depth.js` |
| Carregamento, terreno e primeiro plano | `game.js` |
| Dependências e distribuição | `index.html`, `ui-preview.html`, `tools/build_pages.py` |

`loguetown-map-data.js` permanece byte a byte igual à base desta entrega. Os dados autoritativos não recebem sprites decorativos nem mudanças de navegação. Chegada **(2048, 2736)**, retorno **(2048, 2856)**, setores `cais`, `avenida`, `praca` e `jardins`, os oito encontros de Marinheiros de nível 40, acesso no nível 36, colisões, projéteis, recompensas e saves continuam no mesmo contrato. O hash do catálogo world permanece:

`3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f`

As imagens históricas e capas continuam preservadas no repositório. O fluxo visual ativo de Loguetown usa exclusivamente o novo conjunto; falhas de carregamento são informadas, sem desenhar uma composição parcial. Não foi necessária migração de estado no servidor.

## Prévia e verificação reproduzível

Sirva a raiz com `python -m http.server 8000` e abra `/prototypes/maps/loguetown/`. Controles: WASD/setas, clique ou toque; zoom 90–110%; visão geral; minimapa; Ambiente. As visitas rápidas aos quatro marcos são ferramentas da prévia, identificadas na interface, e não alteram regras de viagem do jogo.

```bash
node --test tests/loguetown-living-*.test.cjs tests/world-ambient-motion.test.cjs tests/loguetown-layout.test.cjs tests/loguetown-scene-compat.test.cjs
node tools/loguetown-living/verify-preview.cjs
node tools/render-loguetown-living.cjs
node tests/loguetown_living_preview_browser.cjs
```

O último comando exige Chromium real e fica disponível para playtest posterior. Nesta sessão, o launcher `/usr/bin/chromium` apontava para um binário ausente. A prévia foi executada com **Node, adaptador DOM e Canvas real** nos tamanhos 1366 × 900 e 390 × 844: inicialização, rotas completas, handlers de teclado, zoom, minimapa, pausa e retomada passaram. Esse ensaio não valida CSS nem gestos em navegador.

O conjunto focado passou **45 testes**, sem falhas ou ignorados: terreno, runtime, integração, objetos, movimento compartilhado e os nove testes históricos de Loguetown. Inclui regressão que impede colocar novas decorações sólidas sobre as faixas de caminhada preservadas.

As exportações em `docs/review/loguetown-living/` usam o renderer real: visão geral 2048 × 1536, porto/praça 1366 × 768, recorte móvel 390 × 844 e vídeo H.264 de nove segundos, 24 fps, 216 frames. O personagem da prévia é o Luffy existente, com frames e âncoras aprovados, sem duplicar seus arquivos. As imagens são **exportações Canvas**, não capturas de navegador.

A comparação de pixels confirmou movimento na água, piso interior estável e congelamento integral do ambiente pausado. Métricas, parâmetros e verificação do vídeo estão em `render-verification.json`.

### Limites observados

O build completo `python tools/build_pages.py` não pôde executar neste checkout seletivo: falta o módulo `build_portal`. A seleção e a ordem dos módulos de Loguetown, sintaxe do builder e regras de inclusão dos assets foram verificadas separadamente. O `npm test` global também depende de arquivos ausentes (`tools/run_node_tests.cjs` e testes foundation); não foi declarado como aprovado. Não houve playtest multiplayer, merge ou deploy.

## Reversão

Reverter o commit deste lote remove os hooks e os quatro módulos visuais sem migrar saves ou alterar o catálogo world. Os arquivos históricos de Loguetown permanecem disponíveis. Não remover commits dos outros mapas do PR.
