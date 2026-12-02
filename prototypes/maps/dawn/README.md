# Vila Dawn — mapa 2D modular V4

Prévia independente para avaliação do **Kaizoku Idle**, com terreno montado a partir de materiais, construções e árvores separadas, colisão nos pés, profundidade, vento e mar animados. A exploração começa acompanhando o personagem em **100% de zoom**, como na base V3 aprovada.

**Esta versão ainda não foi integrada ao jogo online.** Os dados mantêm `approved:false` e `productionEnabled:false`. A prévia demonstra o cenário e suas interações locais; não altera contas, saves, inventário ou recompensas do projeto.

## Revisão V4 — vegetação discreta

**O usuário aprovou a base visual V3 e solicitou as adições desta revisão.** A V4 acrescenta **53 plantas**, distribuídas fora dos caminhos, entradas e espaços de interação. O novo atlas transparente `assets/dawn-plants-v4.png` contém seis variedades visuais: arbusto, capim costeiro, samambaia, arbusto florido, folhas largas e flores amarelas.

As plantas são objetos decorativos sem colisão. O cenário passa a ter **124 objetos**, mantendo **69 bases físicas, 31 árvores e 10 interações**. O vento leve das plantas usa amplitude configurável entre **1,5 e 3,2 unidades**, limitada a **6% da altura**, velocidade de **0,85 a 1,2** e os **15% inferiores fixos**. As árvores conservam o movimento aprovado na V3. O botão **Ambiente** também controla a nova vegetação.

Os arquivos de entrega conservam os mesmos nomes; o vídeo de 6 segundos foi atualizado para mostrar as novas plantas. Os 71 objetos e as 69 bases físicas anteriores foram preservados exatamente. Resultados atuais e histórico da V3 estão separados em `VERIFICACAO.md`.

## Revisão no repositório

O pacote está em `prototypes/maps/dawn/`, em uma branch de trabalho para reunir os mapas, sem merge. O `index.html` desta pasta é a prévia versionada. O HTML único, ZIP e vídeo foram entregues separadamente para revisão e não são duplicados no Git.

### Complemento de ambiente vivo

A atualização do lobby no mesmo PR acrescenta à Dawn o módulo compartilhado `../../../world-ambient-motion.js`: os dois barcos balançam suavemente, a vela e o mastro acompanham o movimento e pequenas rajadas ficam restritas a sete faixas da praia. **Ambiente** congela a última pose e retoma sem salto; o relógio do Luffy permanece independente. O minimapa não altera o tempo da cena. A composição, as 69 bases físicas e os 124 objetos são preservados.

Após esse complemento, `npm --prefix prototypes/maps/dawn test` aprovou **34/34 testes**. O padrão para as próximas atualizações está em [MAPAS-AMBIENTE-VIVO.md](../../../docs/MAPAS-AMBIENTE-VIVO.md). A prévia continua sem ativação online.

## Abrir e explorar

O arquivo reunido **`Vila_Dawn_Preview.html`** incorpora o código e as imagens para abertura direta no navegador. O estado da geração e conferência da V4 está em `VERIFICACAO.md`.

Para trabalhar nos arquivos editáveis desta branch, sirva a **raiz do repositório**, incluindo o módulo compartilhado de ambiente. Com Python disponível:

```bash
python -m http.server 8000
```

Abra `http://localhost:8000/prototypes/maps/dawn/index.html`. Use HTTP para os fontes: o renderer lê pixels de um Canvas, operação que alguns navegadores restringem quando as imagens são abertas por `file://`. O empacotador de HTML incorpora também o módulo compartilhado, mantendo a entrega em arquivo único independente.

| Controle | Ação |
|---|---|
| W, A, S, D ou setas | Caminhar |
| Clique ou toque no terreno | Caminhar até um destino por uma rota livre |
| Clique no minimapa | Escolher um destino |
| E ou botão **Interagir** | Abrir a interação próxima |
| R ou **Voltar ao cais** | Voltar ao ponto de chegada |
| M ou **Visão geral** | Alternar entre acompanhamento e visão da vila inteira |
| Roda do mouse ou botões − / + | Ajustar o zoom de 90% a 110%, em passos de 5% |
| **Camadas** | Exibir bases físicas, pivôs e alcance das interações |
| **Ambiente** | Ativar ou desativar vento, água, balanço dos barcos, moinhos e gaivotas |
| Esc | Fechar diálogo ou sair da visão geral |
| Direcional na tela | Caminhar em telas de toque |

A interação aparece quando o personagem se aproxima. Os diálogos interrompem seu movimento até serem fechados. **Visão geral** é uma ferramenta opcional de inspeção; o acompanhamento do personagem é o modo inicial.

## Terreno construído a partir dos dados

O mundo mede **3072 × 2304 unidades**. O chão é montado no carregamento pelo módulo `terrain.js` e guardado em camadas Canvas para o desenho dos frames.

O atlas `dawn-materials-v3.png` fornece seis materiais: duas variações de grama, terra, areia, água e pedra. O atlas organiza os materiais em células de **512 × 512 pixels**. O renderer usa repetição de **192 unidades de mundo**, ou **256 para água**; as duas gramas usam recortes limpos dentro das células, e não a célula inteira. Os materiais são repetidos com bordas espelhadas, mesclados em manchas irregulares e aplicados aos caminhos e ao litoral definidos nos dados. O atlas transparente `dawn-ground-details-v3.png` acrescenta detalhes locais de chão.

As trilhas usam curvas e bordas irregulares com vegetação; a costa combina areia, rocha, água rasa e espuma. O desenho acompanha a geometria editável. A pintura única do chão da versão anterior foi abandonada na V3.

Construções, copas e personagens continuam separados do chão. O renderer organiza os objetos pela coordenada da base; as áreas sólidas correspondem aos pés das construções e aos troncos. Assim, a extensão visual de uma copa não impede a passagem por trás dela.

## Composição e escala

A vila apresenta terra até as bordas **norte e oeste**, com litoral ao **sul e leste**. O bar é inspirado no Partys Bar, os moinhos usam lavanda e as árvores formam grupos com copas sobrepostas e exemplares isolados.

| Elementos | Quantidade |
|---|---:|
| Objetos independentes | 124 |
| Bases físicas | 69 |
| Árvores | 31 |
| Plantas decorativas da V4 | 53 |
| Variedades de plantas da V4 | 6 |
| Construções, incluindo banca e moinhos | 9 |
| Trechos de cerca | 7 |
| Embarcações | 2 |
| Interações | 10 |
| Metas de navegação | 9 |
| Setores com os IDs existentes | 7 |

O personagem de escala é o **Luffy real do projeto**, com seis folhas originais de animação: parada e caminhada para sul, norte e leste; oeste usa espelhamento. São oito frames de 512 × 512 por folha, com âncora nos pés e altura de apresentação de **105 unidades**. Os arquivos de imagem do personagem não foram redesenhados.

## Vento e mar

`DawnWind` mantém os **15% inferiores da árvore fixos** e move a copa com amplitude configurada entre **4 e 9 unidades**. As fases variam pelo ID da árvore, evitando que todo o bosque balance em sincronia. O movimento é visual e preserva troncos, bases e colisões.

`DawnShoreMotion` acrescenta frentes de onda que avançam de até **82 unidades mar adentro** em direção à costa, alcançam a margem e recuam em um ciclo de **5 segundos**. O avanço sobre a margem varia gradualmente de **2 unidades nos trechos rochosos** até **12 na praia**. O deslocamento de água e o balanço dos barcos já existentes continuam na composição.

O botão **Ambiente** controla esses movimentos, os moinhos e as gaivotas. Quando o navegador informa preferência por movimento reduzido ao abrir a prévia, o movimento ambiental começa desativado.

## Câmera e limites

`camera-profile.js` usa zoom manual de 90% a 110%, arredondamento da área visível e suavização de acompanhamento com fator 9, conforme o perfil retangular auditado no jogo. O documento `CAMERA.md` explica os cálculos, as fontes e as diferenças restantes, incluindo o deslocamento de enquadramento que o HUD mobile real aplica.

**O mundo continua finito.** A câmera para em `x=0` e `y=0`; as trilhas que apontam para norte/oeste não criam uma passagem para outro mapa. Esta versão ainda precisa de uma decisão futura entre fechar essas extremidades com paisagem e colisão coerentes ou ampliar a área. Esse fechamento não foi realizado na V3.

## Interações locais

| Local | Resposta da prévia |
|---|---|
| Bar da Makino | Diálogo e descanso na varanda |
| Poço | Recolher água |
| Banca de provisões | Inspecionar mantimentos |
| Estaleiro da vila | Descrição da oficina dos pescadores |
| Moinho | Descrição do local |
| Placa | Indicações dos caminhos |
| Lanterna do cais | Acender e apagar |
| Pesca no cais | Linha, boia e resultado após uma espera curta |
| Cargas do porto | Inspecionar cordas, velas e barris |
| Retorno ao porto | Reposicionar o personagem na chegada |

As ações não concedem itens, moedas ou XP. Bar e oficina não abrem interiores. Comércio, pesca persistente, combate e viagens online dependem da futura integração. O estado local da visita é descartado ao recarregar.

## Arquivos editáveis

| Arquivo | Responsabilidade |
|---|---|
| `map-data.js` | Geometria, caminhos, objetos, bases, setores e interações |
| `terrain.js` | Materiais e transições do chão, camadas de água e geometria da costa |
| `wind.js` | Movimento das árvores e plantas, mantendo a parte inferior fixa |
| `shore-motion.js` | Aproximação e recuo das ondas na costa |
| `camera-profile.js` | Zoom, acompanhamento, limites e visão geral |
| `world.js` | Navegação, colisão e composição das camadas |
| `demo.js` e `index.html` | Controles, interface e interações da demonstração |
| `assets/dawn-materials-v3.png` | Seis materiais do terreno |
| `assets/dawn-ground-details-v3.png` | Atlas transparente de detalhes locais do chão |
| `assets/dawn-plants-v4.png` | Seis variedades de plantas decorativas com vento leve |
| `assets/dawn-buildings-v2.png`, `dawn-nature-v2.png` e `dawn-props-v2.png` | Construções, árvores, embarcação e objetos menores |
| `assets/dawn-objects.png` | Rochas e barco pequeno do atlas anterior |
| `assets/luffy/*.png` e `metadata.js` | Folhas originais, frames, âncoras e escala do Luffy |
| `assets.manifest.json` | Procedência, dimensões e hashes dos assets |
| `tests/*.test.cjs` | Suítes de navegação, câmera, terreno, vento, ondas e vegetação |
| `package.json` e `tools/` | Dependências, testes e exportação de imagens, vídeo e HTML |
| `CAMERA.md`, `INTEGRACAO.md`, `VERIFICACAO.md` | Enquadramento, migração futura e evidências de verificação |

Para ajustar objetos, use `x/y/w/h`, `base`/`pivotY` e `feet` em `map-data.js`. Os pontos de interação devem permanecer sobre piso livre. Alterar a arte não substitui a revisão das bases físicas.

## Arquivos de revisão

| Arquivo | Enquadramento ou formato |
|---|---|
| `Vila_Dawn_Preview.png` | Mapa completo, 3072 × 2304 |
| `Vila_Dawn_Visao_Geral.jpg` e `Vila_Dawn_Detalhe.png` | Composição e detalhe, com larguras de 1536 e 1600 pixels |
| `Vila_Dawn_Camera_Cais.png` | 1366 × 768, acompanhamento em 100%, região de chegada |
| `Vila_Dawn_Camera_Vila.png` | 1366 × 768, acompanhamento em 100%, interior da vila |
| `Vila_Dawn_Mar_Animado.mp4` | 6 segundos, 1280 × 800, 24 fps, mostrando vento e mar |

Essas imagens e o vídeo são exportações do renderer Canvas. Não constituem uma sessão de playtest no navegador. A geração e inspeção da V4 e o histórico da V3 são registrados em `VERIFICACAO.md`.

## Verificação

Na pasta do pacote, com Node.js e npm disponíveis:

```bash
npm install
npm test
```

O pacote fixa `@napi-rs/canvas` em `0.1.100`. Para reproduzir as exportações, use `npm run render`, `npm run verify:water`, `npm run video` e `npm run package:html`. A exportação do vídeo requer `ffmpeg` disponível no PATH.

A execução da V4 aprovou **30 testes, com zero falhas**, em 8.833,35 ms. As cinco renderizações foram geradas; a visão geral e a câmera da vila foram inspecionadas. O vídeo de 6 segundos foi conferido com `ffprobe` e teve os frames de 0 e 2,5 segundos inspecionados. O HTML incorpora **13 imagens PNG e 9 blocos de script**, com sintaxe validada e zero dependências externas. O histórico aprovado da V3 permanece identificado em `VERIFICACAO.md`; seus resultados não substituem a verificação das adições atuais.

## Origem da arte

Os materiais, detalhes e atlas do cenário foram gerados por `image_gen.imagegen` para este pedido, como fan art inspirada em Dawn/Foosha. As animações de Luffy vêm de `Eximaq/mare-partida`, main `cf2f187a1ba49cbcd12bbbcdf20bfc3eff21adec`. O manifesto distingue essas origens.

As referências incluem uma [imagem do anime publicada pela Sportskeeda](https://staticg.sportskeeda.com/editor/2023/11/17831-17011347244627-1920.jpg), uma [imagem do Partys Bar catalogada no IMDb](https://m.media-amazon.com/images/M/MV5BOWZmMTA0ZjUtMzExZS00ZjFmLWI0MzMtNTc3MGQyZGQ5N2YyXkEyXkFqcGc%40._V1_.jpg) e as páginas oficiais de [Windmill Village](https://live-action.onepiece-base.com/location/windmill-village/) e [Makino](https://one-piece.com/character/Makino/index.html). As imagens externas de referência não são distribuídas como assets. A composição é uma adaptação para a prévia, sem pretensão de reproduzir uma planta oficial ou estabelecer licenças externas sobre One Piece.
