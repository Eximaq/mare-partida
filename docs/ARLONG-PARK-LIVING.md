# Arlong Park — cenário modular vivo

O destino `arlong` recebe terreno próprio e objetos independentes no padrão de apresentação do PR #422. O cenário tem **120 instâncias**, construídas com **15 tipos de sprites e seis materiais novos**. A geometria de navegação continua sendo a de `arlong-map-data.js`; esta atualização altera a apresentação, sem migração de saves ou mudança de regras de combate.

## Arte e referências

Todos os PNGs em `assets/arlong-park/living-park/` foram gerados para este cenário e copiados sem alteração de pixels, alfa ou recompressão. Não foram importados objetos, vegetação ou texturas de outros mapas. O Luffy existente aparece somente como personagem de referência na prévia.

| PNG | Resolução | Conteúdo |
| --- | --- | --- |
| `palace.png` | 1536 × 1024 | Palácio com pagode e ornamento de tubarão |
| `structures.png` | 1536 × 1024 | Pilar do portão, muralha, pavilhão, estátua, bandeira e suporte de rede |
| `nature.png` | 1536 × 1024 | Duas palmeiras, vegetação costeira, rocha coralina, carga e braseiro |
| `details.png` | 1254 × 1254 | Poste de amarração e jardineira de pedra com folhagem |
| `materials.png` | 1536 × 1024 | Seis painéis de 512 × 512: calcário, pavimento verde, areia, grama, mar e água rasa |

`atlas.json` registra 21 recortes, pivôs nos pés e regiões móveis. A jardineira separa a folhagem da base de pedra; haste e postes ficam fora dos recortes animados da bandeira e da rede. `provenance.json`, `asset-register.csv` e `generation-prompts.md` registram origem, referências, prompts e hashes dos cinco PNGs.

Referências visuais: [Arlong Park A](https://opbr-en.bn-ent.net/stage/detail/0015.html) e [Arlong Park B](https://opbr-en.bn-ent.net/stage/detail/0016.html), da Bandai Namco, além da [localização no portal oficial de ONE PIECE](https://live-action.onepiece-base.com/location/arlong-park/). As imagens externas serviram de referência e não integram os assets. A geração de novas composições não estabelece exclusividade sobre a propriedade intelectual de ONE PIECE.

## Módulos e comportamento

| Arquivo | Responsabilidade |
| --- | --- |
| `arlong-park-data.js` | Posições, tamanhos e parâmetros dos 120 objetos; substitutos visuais das 21 peças físicas existentes |
| `arlong-park-terrain.js` | Terreno composto em Canvas, pavimento, jardins, praia, piscinas e cais, com cache nas dimensões do mundo |
| `arlong-park.js` | Carregamento dos cinco PNGs, pivôs, recortes, visibilidade, desenho dos objetos e animação |
| `world-ambient-motion.js` | Rotinas compartilhadas de vento, tecido, mar, fogo e fumaça; reutiliza código, sem reutilizar arte de outros mapas |
| `game.js` | Seleção do cenário quando pronto, profundidade dos objetos junto aos atores, silhueta e efeitos de primeiro plano |
| `index.html`, `ui-preview.html`, `tools/build_pages.py` | Entrada e empacotamento dos três módulos novos |

O mar recebe ondulação e espuma na costa; as piscinas têm reflexos suaves. Palmeiras e plantas respondem ao vento; bandeiras e redes oscilam; braseiros têm fogo e fumaça, e folhas ocasionais atravessam os jardins. As máscaras mantêm os efeitos aquáticos fora do piso e do cais. O relógio permite pausa na pose atual, sem acumular o intervalo pausado, e integra a preferência de movimento reduzido.

O desenho ordena objetos e personagens pela base. Durante carregamento, falha ou ausência do módulo, a apresentação anterior continua disponível. A nova arte não substitui capas, retrato de chefe ou os PNGs históricos.

## Contratos preservados

O mundo permanece com **3072 × 2304 unidades**, chegada em **(1536, 2080)** e retorno em **(1536, 2208)**. Os quatro setores, oito IDs de encontro Kuroobi/Chew, nível 33 dos inimigos, áreas caminháveis, água bloqueada, colisões e bases físicas permanecem inalterados. As adições decorativas não criam colisões. Jardineiras ficam fora dos pisos navegáveis.

O relatório `prototypes/maps/arlong/verification/integration-review.json` compara a geometria antes/depois e a integridade das fontes autoritativas. A revisão registra 120 objetos, 14 palmeiras e 65 plantas, incluindo 28 jardineiras; os seis postes de amarração usam a nova arte de `details.png`.

## Prévia e evidências

Sirva a raiz do repositório e abra `/prototypes/maps/arlong/index.html`. Instruções e controles estão no [README da prévia](../prototypes/maps/arlong/README.md).

- `docs/review/arlong-living/overview.jpg`: visão geral.
- `docs/review/arlong-living/detail.png`: enquadramento desktop, 1366 × 768.
- `docs/review/arlong-living/mobile.png`: enquadramento estreito, 390 × 844.
- `docs/review/arlong-living/motion.mp4`: oito segundos, 1280 × 720, 20 fps.
- `docs/review/arlong-living/verification.json`: dimensões, rotas e verificação do movimento.
- `prototypes/maps/arlong/verification/packaging.json`: escopo do empacotamento parcial.

As imagens e o vídeo usam o renderer real `MareArlongPark` por `@napi-rs/canvas`. São evidências de renderização Canvas, não capturas de uma sessão de navegador. Para reproduzir a exportação, com `@napi-rs/canvas` e `ffmpeg` disponíveis:

```bash
node --expose-gc tools/render-arlong-park.cjs --out ../arlong-canvas-review --video
```

## Verificação e limites

Os **35 testes focados passaram** e abrangem apresentação de Arlong, navegação, compatibilidade, integração com atores, preservação do lobby e movimento ambiente. O comando requer `@napi-rs/canvas` acessível ao Node, diretamente ou por `NODE_PATH`:

```bash
node --test tests/arlong-park*.test.cjs tests/arlong-scene-compat.test.cjs tests/loguetown-scene-compat.test.cjs tests/lobby-harbor-integration.test.cjs tests/world-ambient-motion.test.cjs
```

Limites da verificação local desta entrega:

- **Navegador não executado:** havia um launcher Chromium sem binário; o download pelo Playwright retornou HTTP 403. Controles, disposição de HTML e comportamento de navegador ainda exigem a execução dos testes browser na CI ou em ambiente com Chromium.
- **Build completo não executado:** foi verificado somente o empacotamento parcial dos três módulos, HTMLs de entrada, atlas e cinco PNGs, incluindo versionamento e catálogo de carregamento. O relatório não valida a materialização integral, os gates de personagem ou todas as dependências do jogo.

O checkout seletivo não comprova o build completo nem a publicação. `.github/workflows/arlong-park.yml` mantém build, navegador e persistência como verificações próprias.
