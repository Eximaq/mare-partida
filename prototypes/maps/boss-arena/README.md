# Masmorra dos Chefes — cenário vivo

Arena marítima de 3072 × 2304, integrada ao mapa real `quest-dungeons` do cliente no PR #422. A prévia carrega exatamente os três módulos de apresentação usados pelo jogo, além da geometria original; não contém uma segunda implementação do cenário.

![Visão geral da arena](preview.jpg)

## Composição e movimento

São 28 objetos independentes: 11 acompanham as bases físicas originais e 17 adornam as áreas externas ao piso caminhável. Doze tipos de objetos e seis materiais foram criados para a arena: portão monumental, galerias, bastiões, pilares, muralhas, escada, braseiro, estandarte, armas, canhão, baú e âncora.

Os seis braseiros combinam chama, carvão, brasas, luz e fumaça. Quatro estandartes animam somente o tecido preso à travessa. O mar, a espuma e a névoa respeitam uma máscara que exclui todo o piso; poeira discreta fica nas bordas da arena. O relógio do ambiente congela na pausa, na aba oculta e no modo de movimento reduzido, sem recuperar o intervalo perdido ao retomar. Os suportes de pedra, ferro e correntes permanecem fixos.

## Abrir e explorar

Sirva o repositório por HTTP e abra `/prototypes/maps/boss-arena/`, ou abra o HTML autônomo `Masmorra_dos_Chefes_Preview.html` produzido pelo empacotador. Este arquivo inclui os nove PNGs necessários e todos os scripts, sem depender de downloads externos.

- WASD, setas ou direcional na tela: andar.
- Clique/toque no chão ou minimapa: traçar caminho.
- E: abrir a descrição do baú quando próximo.
- M: alternar visão geral e câmera do personagem.
- R: voltar à entrada.
- Roda do mouse e controles de zoom: ajustar entre 90% e 110%.
- Ambiente: pausar ou retomar as animações do cenário.

A prévia serve para explorar o cenário. Não simula um chefe nem concede recompensas. No jogo, a seleção de chefe, o combate, o estado da masmorra e a concessão do baú continuam nos sistemas já existentes. A alteração também acompanha o ensaio privado de Akainu quando ele utiliza esta arena; não muda a apresentação de Marineford.

## Reprodução

Requisitos para exports locais: Node.js, `@napi-rs/canvas` 0.1.100 e FFmpeg. Os scripts abaixo partem da raiz do repositório.

```sh
node --test --test-concurrency=1 tests/boss-arena-living-*.test.cjs
node prototypes/maps/boss-arena/tools/render.cjs
node --expose-gc prototypes/maps/boss-arena/tools/video.cjs
node prototypes/maps/boss-arena/tools/package.cjs
```

O render exporta o mapa, a visão geral e quatro enquadramentos; o vídeo usa o renderer real durante 12 segundos a 24 quadros por segundo. O empacotador verifica a sintaxe dos scripts incorporados e a ausência de referências externas a scripts. Os relatórios ficam em `verification/`.

## Validação e limites

Os 23 testes específicos cobrem a ponte com o jogo, seleção de mapa, fila de profundidade, silhueta, preservação de geometria e IDs, caminhos até os pontos originais, união das máscaras, apoios opacos, preparação única, falha de assets, pausa/retomada, culling, assets embutidos e travessa imóvel dos estandartes. Os 15 testes existentes de Baratie e Syrup, nove de Enies Lobby e cinco de apresentação de Alubarna também passaram durante a integração dos commits concorrentes do PR. Dois casos autoritativos adicionais de Alubarna passaram na árvore completa em modo somente leitura. São 54 testes direcionados distintos; os nove testes de integração da masmorra foram repetidos após o último merge.

O cenário foi exportado e inspecionado com Canvas em vistas geral, de entrada, da recompensa e estreita. Não houve execução em navegador: o ambiente disponível não ofereceu uma sessão utilizável. Assim, responsividade do HUD, eventos DOM e uma luta completa no cliente ainda requerem conferência em navegador. A suíte global e o build completo também não foram executados neste recorte parcial do repositório, que não contém o `package.json` da raiz nem todas as dependências de `tools/build_pages.py`.

O contrato detalhado da integração está em [INTEGRACAO.md](INTEGRACAO.md); origem dos assets, referências e prompts estão em [ASSETS.md](../../../assets/quest-dungeons/boss-arena-living/ASSETS.md). Esta contribuição atualiza o PR sem fazer merge ou deploy.
