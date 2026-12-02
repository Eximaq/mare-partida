# Loguetown — prévia navegável

Abra `prototypes/maps/loguetown/index.html` a partir da raiz servida deste repositório. Por exemplo, execute `python3 -m http.server 8080` na raiz e visite `http://localhost:8080/prototypes/maps/loguetown/`.

A prévia usa diretamente `MareLoguetownLiving`, os materiais e objetos de `assets/loguetown/living-city/`, e os módulos de navegação do jogo (`MareMapExports` e `MareWorld.Navigation`, grade de 16 unidades). Não há uma imagem estática substituindo o mapa nem alteração de saves, combate, recompensas ou dados de navegação.

## Exploração

- WASD ou setas: caminhar; no celular, use o direcional.
- Clique ou toque no chão ou no minimapa: caminhar por uma rota navegável.
- Visão geral / M: ver a cidade completa e voltar à câmera que acompanha o personagem.
- Minimapa / N: mostrar ou recolher o minimapa.
- Ambiente / P: pausar ou retomar o relógio real das animações ambientais. As preferências de movimento reduzido do dispositivo são respeitadas.
- Zoom: de 90% a 110%, com 100% ao abrir.
- Visitar lugar: deslocamento imediato, exclusivo desta prévia, para Porto, Praça, Mercado ou Quartel. O destino é validado pela navegação.

O ponto de chegada é o mesmo do mapa: `(2048, 2736)`, no cais. Luffy usa os sprites e metadados existentes em `../dawn/assets/luffy/`, sem duplicar arquivos; o personagem é apenas o ator de exploração. Todo o cenário vem do novo conjunto próprio de Loguetown.

Todos os recursos são locais ao repositório. Não há CDN, fontes remotas ou serviços externos. A página precisa permanecer junto dos módulos compartilhados e não é um HTML independente.

## Verificação opcional em navegador

`node tests/loguetown_living_preview_browser.cjs` abre um servidor local temporário e verifica desktop 1366×900 e celular 390×844, movimentação, rotas, pausa do ambiente, zoom, minimapa e visão geral. Requer Playwright e Chromium executável; `CHROMIUM_EXECUTABLE` permite informar o caminho do navegador. Capturas e relatório ficam em `.maintenance-local/browser/loguetown-living/` ou em `MARE_QA_DIR`. O script só grava um relatório de sucesso depois de completar as verificações reais.
