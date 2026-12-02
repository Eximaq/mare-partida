# Baratie — cenário modular HD e ambiente vivo

## Entrega no PR #422

O Baratie recebe arte ambiental própria, com pisos por material e objetos independentes no padrão modular HD do PR #422. Os hooks estão ativos na branch de revisão; não houve merge ou deploy.

- Quatro imagens novas: três atlas RGBA de 1536 × 1024 e um atlas RGB de materiais de 1254 × 1254.
- 24 sprites no atlas e quatro materiais: convés de madeira, cerâmica da cozinha, mar e parquet do salão.
- 58 objetos posicionados, dos quais 33 correspondem às fontes físicas já existentes.
- Restaurante verde-menta, cabeça e cauda de peixe, velas listradas, mobiliário, cozinha e objetos de pesca e abastecimento.
- Nenhuma arte ambiental de Dawn, Conchas, lobby ou do Baratie anterior é reutilizada neste pacote.

## Contrato preservado

O cenário altera a apresentação, mantendo a geometria autoritativa, os IDs e a progressão existentes.

| Contrato | Valor |
|---|---|
| Mundo | 3072 × 2304 unidades |
| Chegada | x = 1536, y = 1952 |
| Retorno | x = 1536, y = 2112; raio 48 |
| Setores | `entrada`, `salão`, `convés`, `cozinha` |
| Encontros | Oito encontros existentes de Pearl/Gin, nível 28 |
| Hash autoritativo | `3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f` |

As imagens anteriores permanecem preservadas. Os dados físicos são lidos pelo novo renderer; os objetos decorativos adicionais não criam obstáculos novos no servidor.

## Movimento ambiental

Ondas, espuma e reflexos acompanham o mar e o casco. Velas e bandeirolas movem-se separadamente dos mastros; barcos e boia têm balanço suave. A cozinha recebe fogo, fumaça e vapor. Ervas, gaivotas e iluminação completam o ambiente.

O controle de ambiente usa o relógio compartilhado `world-ambient-motion.js`, com suporte a pausa e movimento reduzido. Personagem e combate continuam usando os controladores existentes.

## Arquivos principais

- `baratie-living-data.js`: composição visual, casco e posicionamento dos objetos.
- `baratie-living.js`: materiais, profundidade, objetos e animação ambiental.
- `assets/baratie/living-restaurant/`: artes, atlas, prompts e procedência.
- `game.js`, `index.html`, `ui-preview.html`: integração da apresentação.
- `tools/build_pages.py`: inclusão dos módulos e assets no build.
- `prototypes/maps/baratie/`: prévia navegável de revisão.

## Revisar localmente

Na raiz do repositório:

```bash
python -m http.server 8000
```

Abrir `http://localhost:8000/prototypes/maps/baratie/index.html`. A prévia permite caminhar por teclado, clique ou toque, alternar visão geral e ambiente e ajustar o zoom. Ela não substitui o teste da sessão online.

## Validação

Comandos focados para a integração:

```bash
node --check baratie-living-data.js
node --check baratie-living.js
node --test tests/baratie-living.test.cjs tests/baratie-living-integration.test.cjs tests/lobby-harbor-integration.test.cjs tests/baratie-layout.test.cjs tests/baratie-scene-compat.test.cjs tests/world-ambient-motion.test.cjs prototypes/maps/baratie/tests/navigation.test.cjs
python tests/run_honors_hd_browser.py tests/baratie_browser.cjs --offline --dist
python tools/build_pages.py --static-demo
git diff --check
```

As sete suítes Node acima passaram com **40 testes, zero falhas e zero ignorados**. Confirmam rotas cliente/servidor, preservação de estado, ordem de profundidade, transparência, origens dos atlas, piso seco, mar animado, recortes da câmera, pausa e integração. Sintaxe e `git diff --check` também passaram.

O build completo foi tentado e ficou bloqueado pelo checkout seletivo: falta `tools/build_portal.py`, importado pelo builder. A mesma falha foi reproduzida no checkout da base, antes desta alteração. Os dois módulos novos estão incluídos no builder e nos HTMLs; não há declaração de build completo aprovado.

O playtest em navegador está pendente: o launcher do Chromium está quebrado neste ambiente. As capturas em `docs/review/baratie-hd/` são renderizações do renderer real por Canvas; não validam o HUD DOM nem a sessão multiplayer.

O relatório `docs/review/baratie-hd/render-verification.json` registra visão geral, câmera desktop, cozinha e câmera estreita de 390 × 844, além do estado do renderer, contagem de objetos e chegada navegável.

## Origem das artes e referências

Todas as quatro imagens foram geradas especificamente para esta solicitação com `image_gen.imagegen`. `prompts.json` preserva os prompts; `assets.manifest.json` e `asset-register.csv` registram dimensões reais, bytes, SHA-256 e finalidade. Os materiais foram entregues em 1254 × 1254 e o atlas usa essa dimensão real, independentemente da dimensão solicitada no prompt.

As referências foram consultadas para identidade visual, sem copiar ou distribuir suas imagens:

- [ONE PIECE.com — episódio 20](https://one-piece.com/anime/20/index.html): chegada ao restaurante e introdução de Sanji; conteúdo indexado, abertura direta retornou 403.
- [ONE PIECE Base — Baratie](https://live-action.onepiece-base.com/location/baratie): forma de peixe e ambientação do restaurante; referência de live-action identificada como tal.
- [Netflix Tudum — bastidores](https://www.netflix.com/tudum/articles/one-piece-live-action-behind-the-scenes): construção do restaurante e uso de materiais náuticos.
- [Referência de fachada do anime](https://renote.net/articles/29645): verde-menta, janelas, corrimãos e velas.

A autoria da produção dos assets não constitui declaração de CC0 nem de licença ou titularidade sobre One Piece. Nenhuma fonte externa foi incluída no pacote como asset.
