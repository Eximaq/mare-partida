# Verificação da prévia V4

## Resultado V4 — vegetação sobre a base aprovada

**30 testes aprovados, zero falhas**, na execução de `npm test`, em **8.833,35 ms**. A V4 acrescenta a vegetação solicitada à base visual V3 aprovada pelo usuário. É uma prévia independente: os dados usam `version:'modular-preview-4'`, `approvedBaseVersion:'modular-preview-3'`, `approved:false` e `productionEnabled:false`; não houve integração no jogo online.

O atlas `assets/dawn-plants-v4.png` fornece **seis variedades visuais e 53 plantas**. O runtime confirma **124 objetos, 69 bases físicas, 31 árvores, 10 interações, 9 construções e 89 elementos animados**. A comparação com a base confirmou **71/71 objetos anteriores e 69/69 bases físicas exatamente iguais**. As plantas novas têm `feet:[]` e ficam fora de caminhos, entradas e espaços de interação.

O campo opcional `p.wind` limita a amplitude configurável a 1,5–3,2 unidades e aplica um teto final de 6% da altura; a velocidade fica entre 0,85 e 1,2. Os 15% inferiores permanecem fixos. As árvores anteriores conservam exatamente o movimento da V3. O controle **Ambiente** e o movimento reduzido incluem as novas plantas.

| Suíte V4 | Testes | Resultado |
|---|---:|---|
| Navegação, câmera, terreno, vento das árvores e ondas — cinco suítes da base, reexecutadas na V4 | 25 | Aprovados |
| `vegetation.test.cjs` — plantas atravessáveis e preservação de caminhos/interações | 2 | Aprovados |
| `foliage-wind.test.cjs` — limites, continuidade, base fixa, pausa e preservação do vento das árvores | 3 | Aprovados |
| **Total V4** | **30** | **30 aprovados, 0 falhas** |

No ensaio da planta `plants-meadow-8`, os instantes **0 e 1500 ms** apresentaram **807 pixels alterados na parte superior**, **0 na base inferior de 15%** e frames idênticos com o ambiente pausado.

O verificador da água passou com **0,07575 de pixels alterados no mar ativo** e **zero no cais, no solo vazio e no mar pausado**. A amostra antiga do gramado passou a conter uma samambaia animada e variou 4,388%; ela foi substituída pelo recorte de solo vazio `(1560,1450,50,50)`, protegido por uma verificação de ausência de objetos. As asserções de estabilidade do solo foram mantidas.

## Exportações V4 conferidas

| Entrega | Evidência atual |
|---|---|
| Cinco PNGs/JPGs de revisão, com os mesmos nomes e dimensões da base | Gerados; visão geral e câmera da vila inspecionadas |
| `Vila_Dawn_Mar_Animado.mp4` | `ffprobe`: 6 s, 1280 × 800, 24 fps, 144 frames e 1.698.257 bytes; frames de 0 e 2,5 s inspecionados |
| `Vila_Dawn_Preview.html` | 25.103.652 bytes; 13 imagens PNG e 9 blocos de script incorporados, sintaxe validada e zero dependências externas |

Os registros atuais ficam em `verification/runtime-results.json`, `verification/water-verification.json`, `verification/video-verification.json` e `verification/package-verification.json`. A aprovação visual da V3 não foi usada como substituta dos testes das adições V4.

**Não houve playtest concluído no navegador.** Testes em Node, renderização Canvas/Skia e inspeção das exportações não atestam todos os controles em uma sessão real nem o HUD mobile do jogo.

## Histórico — base V3 aprovada

Os resultados a seguir documentam a entrega V3 anterior às 53 plantas. Seus JSONs foram preservados em `verification/v3/`. Contagens, tamanhos de arquivos e medições desta seção são históricos; os resultados atuais da V4 estão acima.

### Resultado final registrado na V3

**25 testes aprovados, zero falhas**, na última execução completa de `node --test tests/*.test.cjs`, em **8,65 segundos** (8.650,65 ms). As cinco imagens da V3 foram geradas e inspecionadas; o verificador da água passou após o último ajuste costeiro; o vídeo e o HTML foram conferidos.

**Não houve playtest concluído no navegador.** Os resultados abaixo vêm de testes em Node, renderização Canvas/Skia, inspeção das exportações e análise dos arquivos. Eles não atestam a interface em uma sessão real nem a reprodução integral do HUD mobile do jogo.

### Suítes executadas na V3

Comandos de reprodução, na pasta do pacote; executados nos arquivos atuais, eles verificam a V4:

```bash
npm install
npm test
```

`npm test` executa `node --test tests/*.test.cjs`. O pacote fixa `@napi-rs/canvas` em `0.1.100`.

| Suíte | Testes | Cobertura | Resultado V3 |
|---|---:|---|---|
| `navigation.test.cjs` | 5 | API sem navegador, chegada/retorno, água/limites, interações/metas, copa/tronco | Aprovado |
| `camera-profile.test.cjs` | 8 | Escala CSS/mundo, zoom, arredondamento, limites, viewport maior, seguimento, salto de foco, DPR/visão geral | Aprovado |
| `terrain.test.cjs` | 2 | Estrada alterada nos dados muda o chão; água exclui terra e cais | Aprovado |
| `wind.test.cjs` | 7 | Parte inferior fixa, amplitude/continuidade, fases por ID, movimento reduzido, determinismo e colisão preservada | Aprovado |
| `shore-motion.test.cjs` | 3 | Aproximação/recuo, movimento reduzido e continuidade das frentes | Aprovado |
| **Total** | **25** | | **25 aprovados, 0 falhas** |

A navegação é verificada por segmentos de até 4 unidades, usando `DawnWorld.move`, com raio físico de 10. A suíte alcança as 10 interações e as 9 metas. Isso não equivale a explorar todas as posições ou a verificar diálogos e controles no navegador.

### Contratos e arte examinados na V3

A versão dos dados examinada era `modular-preview-3`: mundo de 3072 × 2304, passo 16, chegada `(1536,1808)`, retorno `(1536,2112)`, 71 objetos, 69 bases físicas e 31 árvores. `approved` e `productionEnabled` estavam falsos.

O atlas do terreno organiza seis materiais em células de 512 × 512. A repetição no mundo usa 192 unidades, ou 256 para água. As gramas usam recortes limpos dentro de suas células; não é correto afirmar que as seis células inteiras são aplicadas em 192 unidades. Caminhos, praia, barranco e água são construídos pela geometria, com transições graduais. Os detalhes transparentes também estão no runtime; a pintura única anterior deixou de ser usada e foi retirada do pacote V3.

`DawnWind` mantém os 15% inferiores das árvores fixos e calcula a copa com fase por ID e amplitude configurada de 4 a 9 unidades. `DawnShoreMotion` acrescenta avanço e recuo em ciclos de 5 segundos, com alcance sobre a margem variando gradualmente de 2 a 12 unidades. O botão **Ambiente** controla vento, mar, barcos, moinhos e gaivotas; a preferência de movimento reduzido desativa o movimento inicial.

A câmera inicia em acompanhamento a 100%, segundo o perfil documentado em `CAMERA.md`. A comparação com a câmera real usou main `cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec`. A prévia não reproduz o deslocamento adicional aplicado pelo HUD mobile real.

Os seis PNGs originais de Luffy têm 2048 × 1024 pixels, oito frames de 512 × 512 por folha e apresentação de 105 unidades. A inspeção conferiu escala e procedência, sem alterar a arte do personagem.

### Comparação integrada de vento e costa na V3

O ensaio independente do renderer comparou os instantes **0 e 1000 ms**, com estes resultados:

| Região ou condição | Resultado |
|---|---|
| Copa de `dawn-east-lane-tree` | 57.070 pixels alterados |
| Faixa inferior de 15% dessa árvore | 0 pixels alterados |
| Cais inteiro | 0 pixels alterados |
| Frames do ensaio com ambiente pausado | Idênticos |
| Normais da costa verificadas | 301 |
| Normais invertidas | 0 |

Essas medidas demonstram mudança na copa e estabilidade nas regiões examinadas. Não representam uma medição de todas as árvores, de todos os frames ou da interface completa.

### Verificação de água após o ajuste costeiro na V3

`tools/verify-water.cjs` passou novamente após o último ajuste de largura da praia e transição do barranco:

| Amostra | Fração de pixels alterados |
|---|---:|
| Mar ativo | 0,07575 — 7,575% |
| Piso do cais | 0 |
| Gramado | 0 |
| Mar pausado | 0 |

O critério conta pixels cuja soma das diferenças absolutas RGB entre os dois instantes excede 3. São recortes amostrados do renderer Canvas; o ensaio não mede toda a costa. Pode ser reproduzido com `npm run verify:water`.

### Exportações conferidas na V3

| Arquivo | Formato / enquadramento | Evidência |
|---|---|---|
| `Vila_Dawn_Preview.png` | Mapa completo, 3072 × 2304 | Gerado e inspecionado |
| `Vila_Dawn_Visao_Geral.jpg` | Visão geral, largura 1536 pixels | Gerado e inspecionado |
| `Vila_Dawn_Detalhe.png` | Detalhe, largura 1600 pixels | Gerado e inspecionado |
| `Vila_Dawn_Camera_Cais.png` | 1366 × 768, 100%, chegada | Gerado e inspecionado |
| `Vila_Dawn_Camera_Vila.png` | 1366 × 768, 100%, vila | Gerado e inspecionado |
| `Vila_Dawn_Mar_Animado.mp4` | 6 s, 1280 × 800, 24 fps, 144 frames | ffprobe conferido; frames de 0 e 2,5 s inspecionados |
| `Vila_Dawn_Preview.html` | 12 imagens PNG e 9 blocos de script incorporados | Blocos analisados sintaticamente; zero dependências externas |

O vídeo tem **1.417.309 bytes**. Seu enquadramento de demonstração usa câmera `(1560,750)`, área de mundo de 1440 × 900 e zoom `8/9`. Ele não corresponde ao zoom manual inicial da exploração. A reprodução de `npm run video` requer `ffmpeg` no PATH.

O HTML tem **22.647.985 bytes**, versão `modular-preview-3` e 9 blocos: 8 provenientes dos arquivos de script e 1 com os dados incorporados. A consistência de `dawn-map.json` também foi conferida. As exportações podem ser reproduzidas por `npm run render` e `npm run package:html`.

As imagens e o vídeo são exportações da implementação em Canvas/Skia, não capturas de uma sessão de navegador.

### Registros históricos de evidência da V3

| Arquivo | Conteúdo |
|---|---|
| `verification/v3/runtime-results.json` | Resultado dos 25 testes e comparação integrada de árvore, cais e costa |
| `verification/v3/water-verification.json` | Resultado amostrado de água ativa/pausada, cais e gramado |
| `verification/v3/video-verification.json` | Dimensões, duração, fps, frames, câmera e tamanho do vídeo |
| `verification/v3/package-verification.json` | Versão, imagens, scripts, tamanho e dependências do HTML |

Resultados de outras versões não foram reutilizados como evidência final da V3.

## Limites da verificação e do escopo

O playtest de navegador permanece bloqueado: o ambiente não possui Chromium instalado, a instalação foi recusada pela rede e o navegador remoto não acessa o servidor local. Controles, diálogos, dispositivos móveis, preferências de movimento e animação percebida precisam ser exercitados no navegador para confirmação completa. O perfil da câmera da prévia não inclui o deslocamento de foco do HUD mobile real.

Para abrir os fontes, use HTTP local, evitando restrições de leitura de pixels em `file://`. O HTML com as imagens incorporadas é a forma de abertura direta.

As bordas norte/oeste continuam finitas e as trilhas nessas extremidades ainda não foram fechadas visual e fisicamente. Não existe transição automática nem expansão do mapa. Essa decisão de projeto permanece para a futura integração e não é resolvida pelos testes de navegabilidade.

A prévia não foi integrada ao servidor ou ao jogo online. Nenhum resultado aqui atesta migração de saves, encontros, economia, publicação ou aprovação para produção.
