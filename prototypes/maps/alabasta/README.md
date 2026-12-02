# Deserto de Alabasta — Kaizoku Idle

Mapa 2D modular no padrão de ambiente vivo do PR #422. Esta pasta contém a arte, o terreno, a animação e a prévia editável. O cliente do jogo consome os mesmos dados visuais por `alabasta-living.js`.

## Conteúdo

- Mundo de 3072 × 2304, 121 objetos independentes e 18 tipos de objeto em três atlas originais.
- Uma quarta folha fornece seis materiais: areia, trilha, piso de arenito, dunas, água e terra seca.
- Ruínas ao norte, oásis a oeste, santuário atravessável, abrigo e posto de caravana.
- Folhagem com base fixa, tecido com pontos presos, água restrita ao oásis, areia discreta, chama e fumaça no braseiro.
- Câmera de acompanhamento em 100%, ajuste manual de 90% a 110% e visão geral.

O terreno é composto por materiais e máscaras; os objetos entram separadamente na ordem de profundidade. Os PNGs originais têm 1536 × 1024. Nenhuma imagem ambiental da Dawn foi reaproveitada.

## Abrir a prévia

Na raiz do repositório:

```sh
python -m http.server 8000
```

Abrir `http://localhost:8000/prototypes/maps/alabasta/index.html`.

Use WASD ou setas para caminhar, clique/toque para escolher um destino, E para interagir e R para voltar à chegada. O botão Ambiente pausa as animações preservando sua pose. Há direcional de toque, minimapa e visão geral.

As oito interações desta página demonstram o cenário. Não concedem itens, moeda ou progresso no jogo. A skin de Luffy é a referência existente em `../dawn/assets/luffy/` e não foi duplicada.

## Verificação e exportação

```sh
npm --prefix prototypes/maps/alabasta test
npm --prefix prototypes/maps/alabasta run render
npm --prefix prototypes/maps/alabasta run package:html
npm --prefix prototypes/maps/alabasta run video
```

Os exportadores usam `@napi-rs/canvas`; o vídeo também usa FFmpeg. Geram a prévia HTML autossuficiente, imagens e vídeo na pasta irmã `alabasta-output`. Os arquivos gerados grandes são entregues separadamente, sem duplicação no Git.

Para os testes da integração, a partir da raiz:

```sh
node --test tests/alabasta-living-adapter.test.cjs tests/alabasta-living-integration.test.cjs tests/alabasta-living-package.test.cjs tests/loguetown-living-integration.test.cjs
```

Resultado desta entrega: 15 testes do mapa e 23 testes de integração/regressão aprovados. As renderizações desktop e estreita foram inspecionadas. O build completo e o playtest em navegador permanecem pendentes; veja `VERIFICACAO.md`.

## Integração e revisão

O PR inclui a seleção desta apresentação para a região `alabasta`. A física, os encontros, o retorno e os dados salvos continuam pertencendo ao jogo. Os campos de revisão `approved:false` e `productionEnabled:false` registram que a arte está entregue para avaliação, sem publicação. O PR deve permanecer em rascunho e sem merge conforme solicitado.

`INTEGRACAO.md` descreve o contrato preservado. `REFERENCIAS.md`, `ART-PROMPTS.json` e `assets.manifest.json` registram direção, prompts e origem dos arquivos.
