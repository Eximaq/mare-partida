# Orange Town — mapa modular HD

Prévia explorável do **Kaizoku Idle**, preparada para o **PR #422** no mesmo padrão de terreno, escala e apresentação da Vila Dawn. A cidade tem identidade própria: fachadas claras com telhados terracota, ruas de pedra, Pet Food, Drinker Pub e referências ao Buggy.

**Este pacote é uma versão de revisão independente.** Ele não substitui a geometria do jogo online, altera saves ou concede itens. Os marcadores `approved:false` e `productionEnabled:false` identificam essa etapa. A inclusão no PR não implica merge ou publicação em produção; os mapas e o lobby já presentes no PR permanecem fora do escopo deste diretório.

## Direção visual e arte própria

A composição usa objetos independentes, com bases físicas separadas da altura visual. Construções e personagens podem passar à frente de quem caminha atrás deles. O terreno é montado a partir de materiais e caminhos editáveis, sem transformar o mapa inteiro em uma imagem estampada.

Foram criados **18 sprites próprios para Orange Town**, organizados em três atlas transparentes de 1536 × 1024:

| Atlas | Peças novas |
|---|---|
| `orange-architecture.png` | Pet Food, Drinker Pub, casa do prefeito, duas casas urbanas e armazém |
| `orange-landmarks.png` | Navio do Buggy, pavilhão listrado, Buggy, Chouchou, canhão de carro vermelho e fonte de peixe |
| `orange-props.png` | Banca de mercado, carga com barris e cordas, poste de ferro, banco, gradil e esquife |

O reaproveitamento visual se limita a materiais de terreno e costa, árvores, plantas e à sprite jogável de Luffy já existentes no projeto. As construções, os personagens de cenário e os objetos urbanos e portuários foram gerados para esta prévia. Do atlas antigo de natureza, apenas as três árvores são pertinentes; seus outros objetos não integram a composição de Orange Town.

O [manifesto de assets](assets.manifest.json) registra os arquivos, hashes, origens, referências e a justificativa de cada reutilização. As imagens consultadas na internet servem de referência; não são distribuídas como sprites do pacote. A cena é uma adaptação explorável para o jogo, sem pretensão de reproduzir uma planta oficial ou um quadro específico do anime.

## Explorar a prévia

A câmera acompanha o personagem em 100% de zoom. A visão geral é uma opção separada, e o minimapa permite escolher destinos. A navegação considera o raio dos pés, bases sólidas e piso válido; o desenho ambiental não desloca as colisões.

| Controle | Ação |
|---|---|
| WASD ou setas | Caminhar |
| Clique no cenário ou minimapa | Procurar um caminho até o destino |
| E ou botão Interagir | Abrir a interação próxima |
| R ou Voltar ao cais | Retornar à chegada da prévia |
| M ou Visão geral | Alternar entre acompanhamento e mapa completo |
| +, − ou roda do mouse | Ajustar o zoom de acompanhamento entre 90% e 110% |
| Ambiente | Ativar ou pausar o movimento ambiental |
| Camadas | Mostrar bases físicas e informações da composição |
| Direcional na tela | Caminhar em telas estreitas ou dispositivos de toque |
| Escape | Fechar conversa ou sair da visão geral |

As conversas e ações são demonstrações locais. A pesca, o descanso e a inspeção de provisões não se conectam à conta do jogo. Recarregar a página reinicia o estado da visita.

O movimento ambiental reutiliza o loop da prévia e seus módulos de vento, costa e atmosfera. O botão Ambiente também controla os efeitos próprios de Orange Town. A preferência `prefers-reduced-motion` define o estado inicial dos efeitos; a câmera, a navegação e as interações continuam disponíveis.

## Abrir e reproduzir

Não há etapa de compilação frontend. Para executar os arquivos editáveis, abra um terminal neste diretório e sirva o conteúdo localmente:

```bash
python -m http.server 8080 --bind 127.0.0.1
```

Acesse [a prévia local](http://127.0.0.1:8080/). O HTML de exportação `Orange_Town_Preview.html` incorpora os scripts e as imagens, permitindo revisar o pacote em um único arquivo.

As ferramentas de imagem e verificação usam Node.js e a dependência `@napi-rs/canvas`, fixada em `0.1.100`:

```bash
npm install
npm test
npm run render
npm run verify:water
npm run package:html
```

Para exportar o vídeo, é necessário também ter `ffmpeg` no PATH:

```bash
npm run video
```

Os scripts de exportação escrevem os arquivos em `deliverables`, quatro níveis acima deste pacote. Mantêm nomes próprios de Orange Town para não sobrescrever as exportações de Dawn ou Conchas.

## Estrutura editável

| Arquivo | Responsabilidade |
|---|---|
| `map-data.js` | Composição, atlas, pontos, objetos, bases e caminhos |
| `terrain.js` | Materiais e transições entre ruas, solo, areia e mar |
| `world.js` | Carga, cache, navegação, profundidade e renderização |
| `wind.js` | Movimento da vegetação preservando raízes e pivôs |
| `shore-motion.js` | Movimento das frentes de onda na costa |
| `ambient.js` | Efeitos e movimento dos objetos e do ambiente |
| `camera-profile.js` | Enquadramento, limites, zoom e acompanhamento |
| `demo.js`, `index.html` | Controles, HUD e interações locais |
| `assets/`, `assets.manifest.json` | Arte, metadados e proveniência |
| `tests/`, `tools/` | Verificações e exportação reproduzível |
| `CAMERA.md`, `INTEGRACAO.md` | Perfil da prévia e contrato do jogo atual |

A chegada de referência é **(1536, 1712)**, e o retorno fica em **(1536, 1984)**. O mundo mede **3072 × 2304**. A área e o mapa persistidos são `orange`; o destino do arquipélago é `orange-town`. O contrato atual de cinco setores e dez encontros está documentado em [INTEGRACAO.md](INTEGRACAO.md), sem ativar essa integração pela prévia.

## Exportações e evidências

| Saída | Uso |
|---|---|
| `Orange_Town_Preview.png` | Mapa completo em resolução nativa |
| `Orange_Town_Visao_Geral.jpg` | Visão geral para revisão |
| `Orange_Town_Detalhe.png` | Recorte de detalhe |
| `Orange_Town_Camera_Cais.png` | Enquadramento da chegada |
| `Orange_Town_Camera_Buggy.png` | Enquadramento da área de Buggy |
| `Orange_Town_Camera_Chouchou.png` | Enquadramento da Pet Food e Chouchou |
| `Orange_Town_Camera_Praca.png` | Enquadramento da praça |
| `Orange_Town_Camera_Estreita.png` | Canvas em viewport 390 × 844 |
| `Orange_Town_Mapa_Vivo.mp4` | Exportação animada, 1280 × 800, 24 fps |
| `Orange_Town_Preview.html` | Prévia completa em um arquivo |

Os relatórios do renderer, da separação entre água e terreno e do vídeo ficam em `verification/`. A geração de uma imagem prova a exportação daquele enquadramento; não valida os botões, o HUD DOM ou a experiência de navegação no browser.

### Validação desta entrega

Os relatórios desta versão confirmam:

| Verificação | Resultado observado |
|---|---|
| [Suíte da prévia](verification/tests.json) | **43 testes aprovados**, zero falhas, cancelamentos ou testes ignorados; 12,086 s |
| [Renderização](verification/render.json) | Cena carregada; 105 objetos, 79 bases com colisão, 13 interações e 62 elementos animados |
| Composição exportada | 21 construções, 19 árvores, 22 plantas, quatro bandeiras, sete painéis de tecido, três chaminés, uma fonte, sete lâmpadas, dois personagens de cenário e dois barcos |
| Câmeras | Quatro enquadramentos em 1366 × 768 e um Canvas estreito em 390 × 844, a 100% de zoom |
| [Separação do movimento](verification/motion-isolation.json) | Mar ativo variou entre os instantes; as amostras de píer e chão seco permaneceram iguais. Com Ambiente pausado, as amostras de mar e cidade não variaram |
| [HTML completo](verification/package.json) | 26.799.856 bytes, 13 imagens incorporadas, dez blocos de script e nenhuma referência externa de script; sintaxe e correspondência dos bytes dos assets verificadas |
| [Vídeo](verification/video.json) | Exportação Canvas de 12 segundos em 1280 × 800, 24 fps e 288 frames, com três enquadramentos |

As categorias visuais se sobrepõem: uma construção pode incluir bandeira, tecido ou chaminé. As contagens não devem ser somadas como se fossem objetos adicionais. A verificação de movimento compara as regiões registradas no relatório; não é uma medição de desempenho de todos os dispositivos.

O navegador não está disponível nesta sessão. A revisão visual utiliza exportações do renderer Canvas; não é apresentada como playtest interativo, migração aplicada, merge ou publicação online.

## Referências consultadas

A seleção de fontes e seus limites de acesso estão detalhados no manifesto:

- [Orange Town — Toei Animation](https://www.toei-anim.co.jp/tv/onep/character/orange/index.html): referência oficial de personagens e cidade, consultada pelo índice de busca.
- [Hocker — ONE PIECE.com](https://one-piece.com/character/Hocker/index.html): referência oficial relacionada à Pet Food e Chouchou.
- [Buggy — ONE PIECE.com](https://one-piece.com/character/Buggy/index.html): referência oficial de personagem.
- [Orange Town — One Piece Wiki](https://onepiece.fandom.com/wiki/Orange_Town): referência complementar de locais, consultada por resultado indexado.
- [Vista da cidade no anime](https://one-piece-shop.fr/wp-content/uploads/2021/12/Orange_Town_Anime_Infobox-990x557.png) e [porto de Orange Town](https://one-piece-shop.fr/wp-content/uploads/2021/12/Orange_town.jpeg): referências visuais de arquitetura e atmosfera, não incorporadas ao pacote.
