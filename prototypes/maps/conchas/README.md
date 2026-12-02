# Cidade das Conchas — mapa modular vivo

Prévia explorável do **Kaizoku Idle**, preparada para o **PR #422**, no mesmo padrão visual e técnico da Vila Dawn V4. O cenário é composto por materiais, objetos transparentes independentes e animações ambientais. O personagem de escala usa as folhas originais de Luffy do jogo.

**Este pacote está em revisão no PR, sem merge e sem ativação no jogo online.** `approved:false` e `productionEnabled:false` identificam a etapa atual. O contrato da futura integração está em [INTEGRACAO.md](INTEGRACAO.md).

## Cenário

O quartel branco com faixas verdes domina a parte norte, acompanhado por torres, alojamentos, muralhas e um portão aberto. Zoro aparece inteiro no pátio, preso ao poste de madeira, com sua aproximação acessível. A cidade conecta o Food Foo, os sobrados, o mercado e a oficina dos pescadores ao cais. Rochas irregulares e árvores fecham os limites terrestres; praia, costão e água rasa acompanham a geometria do litoral.

O piso usa os materiais aprovados da Dawn, com caminhos de pedra e um pátio arenoso gasto pelo uso. Árvores, casas, pessoas e demais objetos são ordenados pela base. Copas e telhados podem encobrir o personagem, enquanto a colisão considera seus pés.

| Elemento | Quantidade |
|---|---:|
| Dimensões do mundo | 3072 × 2304 |
| Objetos independentes | 123 |
| Bases de colisão | 97 |
| Construções | 13 |
| Árvores | 27 |
| Plantas decorativas | 23 |
| Bandeiras independentes | 7 |
| Braseiros | 4 |
| Chaminés com fumaça | 6 |
| Embarcações | 2 |
| Pontos de interação | 13 |
| Metas adicionais de navegação | 8 |

O contador do renderer identifica **71 elementos ambientais animados**, incluindo o mar e objetos com movimento. As bandeiras pintadas no quartel e no navio também se movem por recortes próprios; elas não são contadas como postes independentes.

## Movimento ambiental

- Ondas avançam e recuam na costa, com água rasa e espuma alinhadas ao litoral.
- Árvores e plantas balançam com fases diferentes, mantendo raízes, troncos inferiores e colisões fixos.
- Bandeiras ondulam a partir do ponto de fixação; mastros permanecem estáveis.
- Navio e barco balançam suavemente; velas e pequenos pavilhões têm deformação própria.
- Braseiros exibem chama, pequenas brasas e fumaça; chaminés liberam fumaça leve.
- Guardas respiram discretamente com os pés fixos.
- Gaivotas cruzam o porto, borboletas aparecem nos jardins e pequenas rajadas de poeira ficam limitadas às áreas indicadas.
- O poço possui ondulações discretas.

**Ambiente** pausa o movimento dos objetos e remove as partículas flutuantes. O estado inicial respeita `prefers-reduced-motion`. Os efeitos são determinísticos, limitados à câmera e não acumulam partículas nem alteram os dados físicos do mapa.

## Abrir a prévia

Da raiz do repositório:

```bash
python -m http.server 8000
```

Abrir `http://localhost:8000/prototypes/maps/conchas/index.html`.

O arquivo separado **Cidade_das_Conchas_Preview.html**, entregue no chat, incorpora os 15 PNGs e os 9 módulos. Pode ser baixado e aberto no navegador sem servidor ou rede.

| Controle | Ação |
|---|---|
| WASD ou setas | Caminhar |
| Clique/toque no chão ou minimapa | Caminhar por uma rota livre |
| E / Interagir | Abrir a interação próxima |
| R / Voltar ao cais | Reposicionar na chegada |
| M / Visão geral | Alternar o enquadramento completo |
| Roda / − / + | Zoom de 90% a 110% |
| Ambiente | Pausar ou retomar os efeitos |
| Camadas | Inspecionar bases e interações |
| Esc | Fechar o diálogo ou a visão geral |

A câmera acompanha o personagem inicialmente em 100%. O modo de visão geral é uma ferramenta de revisão. Há controles de toque, diálogos com foco de teclado e minimapa recolhível. Ver [CAMERA.md](CAMERA.md).

## Interações locais

Zoro, quartel, portão, canhões, Food Foo, poço, banca, oficina, placa, lanterna, cargas, pesca e retorno ao porto. Food Foo permite descansar, o poço permite recolher água, a lanterna acende/apaga e a pesca mostra a linha com um resultado local. Esses estados são descartados ao recarregar; não concedem itens, moedas, XP ou recompensas ao jogo online. Não há combate ou interiores nesta prévia de cenário.

## Fontes e assets

| Arquivo | Função |
|---|---|
| `map-data.js` / `conchas-map.json` | Geometria, objetos, bases, caminhos e interações |
| `terrain.js` | Materiais do piso, calçamento, pátio e litoral |
| `world.js` | Navegação, câmera de desenho e composição por profundidade |
| `wind.js` / `shore-motion.js` | Vento e movimento das ondas herdados da Dawn |
| `ambient.js` | Bandeiras, fogo, fumaça, barcos, velas, respiração e partículas |
| `camera-profile.js` | Zoom, acompanhamento e limites |
| `index.html` / `demo.js` | Interface, controles e interações locais |
| `assets/conchas-architecture.png` | Seis objetos arquitetônicos novos |
| `assets/conchas-objects.png` | Navio, Zoro, canhão, guarda, braseiro e sobrado |
| `assets/dawn-*.png` | Materiais, vegetação e objetos aprovados reutilizados |
| `assets/luffy/` | Animações e metadados originais de Luffy |
| `assets.manifest.json` | Origem, recortes, dimensões e hashes dos assets |
| `tests/` / `verification/` | Testes e resultados desta entrega |

Os dois atlas novos foram produzidos com **image_gen.imagegen**, com transparência real e seis objetos por folha. A direção foi manter o desenho HD da Dawn, com arquitetura da Marinha em branco/verde, perspectiva frontal levemente elevada e silhuetas separadas. A composição usa as [referências de Shells Town](https://opwiki.org/wiki?filetimestamp=20091223160251&title=Datei%3AShellstown_1.PNG) e o contexto dos [episódios oficiais do East Blue](https://one-piece.com/anime/index.html?category=eastblue&page=0&sort=asc). As imagens externas serviram como referência e não são assets distribuídos. A base da Dawn foi recuperada do commit `6f99bc0e4fc46a4046071edc0616b3e64c1bf0ab`.

## Verificação e reprodução

```bash
npm --prefix prototypes/maps/conchas install
npm --prefix prototypes/maps/conchas test
npm --prefix prototypes/maps/conchas run render
npm --prefix prototypes/maps/conchas run verify:water
npm --prefix prototypes/maps/conchas run video
npm --prefix prototypes/maps/conchas run package:html
```

O pacote fixa `@napi-rs/canvas` em `0.1.100`; o vídeo também requer `ffmpeg`. As exportações são gravadas em `../deliverables/` em relação à raiz do repositório, para não duplicar o HTML incorporado, o vídeo e capturas no Git. Uma única `preview.jpg` acompanha o pacote para revisão no PR.

A execução final confirmou **41 testes aprovados, zero falhas e zero testes ignorados**. A verificação de isolamento confirmou movimento no mar e nenhuma alteração no piso do cais, no chão seco ou no pátio com o ambiente pausado. Foram renderizados o mapa completo, detalhes e câmeras em 1366 × 768 e 390 × 844.

**Limite da verificação:** as imagens e o vídeo vêm do renderer Canvas. Não foi concluído um playtest no navegador: o executável local estava ausente e o navegador remoto não pôde acessar a prévia local. A captura estreita valida o cenário e a câmera, sem afirmar validação visual do HUD DOM mobile. Não foi realizado build ou deploy do jogo online, pois o pacote não é registrado no runtime ativo.
