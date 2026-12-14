# Auras passivas contínuas — revisão 2

A revisão visual aprovada na prévia `kaizoku_auras_comparacao.html` foi integrada às seis frutas: Yami, Mera, Hie, Beta, Gura e Fênix. Fumaça, chama, névoa, viscosidade e pressão são campos contínuos que acompanham a silhueta, com 144 quadros em um ciclo de três segundos, amostrado a 48 quadros/s.

## Renderização e carregamento

`fruit-body-aura-material.js` contém a receita compartilhada pelo gerador e pelo renderer. Os seis WebPs em `assets/akuma/body-aura-v2/` armazenam três parâmetros RGB por ponto da grade de 2 × 4 pixels. Cada arquivo tem 1932 × 828 pixels e organiza 144 campos de 161 × 69 em 12 colunas. São imagens opacas de dados; a transparência visível da aura é reconstruída a partir da distância ao corpo e da densidade do material.

`fruit-body-aura.js` continua recebendo o callback que desenha a pose real. A máscara é calculada em 320 × 252, mantendo a âncora dos pés e excluindo os pixels ocupados pelo personagem. Equipamento, direções, ataques e formas amplas usam o mesmo material. Os consumidores são o mundo, os peers, os retratos, a Guerra dos Reinos e o replay do Coliseu.

`preload(id)` retorna `Promise<boolean>`, compartilha pedidos simultâneos por fruta e mantém o RGB decodificado. Falhas usam espera progressiva de 1 a 8 segundos. Enquanto a imagem não está disponível, a mesma receita gera o campo necessário; a entrada no combate não aguarda o download cosmético. Ao carregar, o renderer invalida inclusive snapshots do modo reduzido. Esse modo fixa a fase em 75% do ciclo e reduz a opacidade a 70%.

O cache retém até seis materiais, 48 geometrias e seis snapshots de um mesmo quadro. Os WebPs somam 16.400.152 bytes. Os seis arrays RGB ocupam 28.794.528 bytes; as tabelas numéricas acrescentam 1.136.472 bytes. Esses valores não incluem canvases, máscaras ou memória temporária do decoder. O catálogo mantém os arquivos como unidades independentes dos packs de ícones.

## Fidelidade e reprodução

WebP lossless preserva exatamente os coeficientes RGB gerados. O render carregado é idêntico ao fallback para o mesmo campo, pose e instante. A amostragem espacial é uma aproximação da fórmula integral apresentada na prévia: nas 192 amostras comparadas, o erro médio RGB ficou entre 0,137 e 0,572 em uma escala de 0–255, com PSNR entre 47,26 e 58,77 dB. O contorno e a exclusão do corpo permanecem na resolução completa da amostra.

O pipeline exige Node e Python com Pillow/WebP:

```sh
node tools/build_body_aura_materials.cjs
node tools/build_body_aura_materials.cjs --check
node --test tests/fruit-body-aura.test.cjs tests/fruit-body-aura-material.test.cjs tests/fruit-body-aura-preload.test.cjs
python3 -m unittest discover -s tests -p loading_catalog_test.py
python3 tools/build_pages.py
```

O manifesto registra receita, gerador, encoder, dimensões, bytes e hashes do conteúdo comprimido e dos dados RGB. A geração verifica o round-trip de cada WebP.

## Validação visual

```sh
MARE_CHROMIUM_EXECUTABLE=/caminho/do/chromium \
MARE_AURA_QA_DIR=/diretorio/de/saida \
node tests/fruit-body-aura-browser.cjs
```

O harness utiliza poses V6 reais e duas poses amplas da Fênix. Foram verificadas 180 composições em viewports de 1280 × 900 e 390 × 844, incluindo quatro direções, repouso, dois momentos do ataque e retratos em escala 0,67. As verificações encontraram zero sobreposição sobre o personagem, zero alterações em seus pixels opacos, zero tinta nas bordas do canvas e zero erros de rede ou console. Os seis ciclos fecharam exatamente em três segundos; todos os WebPs carregaram e pedidos repetidos reutilizaram o cache.

A forma Fênix conserva as partículas já separadas no seu sprite, que também recebem a aura de contorno. As imagens de validação são fixtures de renderização; não representam uma sessão autenticada de multiplayer nem um benchmark de FPS em aparelhos reais.
