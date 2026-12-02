# Thriller Bark — prévia navegável

Sirva a raiz do repositório com `python3 -m http.server 8080` e abra `http://localhost:8080/prototypes/maps/thriller/`.

Esta prévia executa o cenário modular `MareThrillerLiving`, os **cinco atlas e dois sprites HD de mansões** exclusivos de `assets/thriller-bark/living-island/` e a navegação do jogo. O mundo tem **3840 × 4992 unidades**; a chegada permanece em **(1896, 4822)**. O piso, as colisões, os objetivos e os encontros vêm de `MareLateArchipelago` e `MareWorld.Navigation`, com a grade real de 16 unidades.

## Exploração

- **WASD ou setas:** caminhar. Em telas de toque, use o direcional.
- **Clique ou toque no chão ou minimapa:** seguir uma rota válida. Água, construções e obstáculos mantêm as colisões do mapa.
- **Visão geral / M:** ver o navio completo ou voltar a acompanhar Luffy.
- **Minimapa / N:** mostrar ou recolher o minimapa. Ele começa recolhido em telas de até 600 pixels.
- **Ambiente / P:** pausar ou retomar as animações ambientais. A caminhada continua disponível. Movimento reduzido do sistema e página oculta são respeitados.
- **Zoom:** inicia em 100%, com ajuste de 90% a 110% pelos botões ou pela roda do mouse.
- **Visitar lugar:** viagem rápida, exclusiva da prévia, para Entrada, Cemitério, Mansão de Hogback ou Jardim de Perona. Cada chegada é validada pela navegação real.
- **Escape:** cancelar a caminhada, fechar os lugares e sair da visão geral.

O seletor **Escolher caçada** usa os quatro destinos existentes:

| Destino | Encontros | Níveis |
| --- | --- | --- |
| `thriller-bark-01` | Absalom | 114–117 |
| `thriller-bark-02` | Perona | 118–121 |
| `thriller-bark-03` | Ryuma | 122–126 |
| `thriller-bark-04` | Oars | 127–130 |

A seleção preserva a posição de Luffy e atualiza os seis marcadores e nomes de encontros. Os marcadores representam os slots reais; a prévia não executa combate, recompensas, progressão, saves ou conexão de sessão.

Luffy usa diretamente as imagens e os metadados existentes em `../dawn/assets/luffy/`, com altura de mundo **105** e pivôs preservados. O personagem é o ator de exploração. Nenhuma arte de cenário de Dawn ou de outro mapa é carregada.

## Estrutura

- `controls.js`: estado local de navegação, câmera e seleção de destino; sem dependências de persistência.
- `demo.js`: carregamento dos atlas, desenho do cenário com profundidade, interface e eventos de teclado, ponteiro e toque.
- `index.html` e `styles.css`: interface de madeira escura, latão e vidro. Os controles são elementos HTML reais com nomes acessíveis e foco visível.
- `tests/controls.test.cjs`: rotas e controles executados sobre a geometria original.

A dependência `marineford-map-data.js` fornece os dados necessários à inicialização de `late-archipelago-world.js`, que reúne três regiões. A prévia não prepara nem carrega imagens de Marineford. A visão geral mantém uma cópia reduzida apenas do chão estático; a câmera normal usa os chunks nativos do terreno, enquanto objetos e ambiente continuam desenhados pelo runtime real.

## Verificação e exportação

Execute a partir da raiz, com `@napi-rs/canvas` disponível no Node:

```sh
node --test prototypes/maps/thriller/tests/controls.test.cjs
node tools/thriller-living/verify-preview.cjs --output /tmp/thriller-preview.json
node tools/render-thriller-living.cjs --stills-only --output /tmp/thriller-review
node tools/render-thriller-living.cjs --output /tmp/thriller-review
```

O verificador executa os scripts reais e as imagens reais em Canvas, usando um adaptador explícito de DOM e eventos em **1366 × 900** e **390 × 844**. Ele verifica as quatro seleções, controles, rotas, minimapa, pausa, retorno de foco, movimento reduzido e ausência de acesso a saves. **Não é um teste de navegador:** CSS, gestos físicos, requisições HTTP e publicação precisam de validação própria em um navegador disponível.

O exportador produz uma visão geral limpa em **1920 × 2496**, entrada e cemitério em **1366 × 900**, a mansão completa em **1366 × 1200** e uma vista móvel em **390 × 844**. O vídeo tem **9 segundos a 24 fps**, com três câmeras fixas; `ffprobe` confere duração e número de quadros. As capturas usam o cenário e Luffy reais, sem acrescentar uma interface ilustrada. `render-verification.json` registra hashes, dimensões, câmeras, materiais, isolamento do movimento da água e congelamento do ambiente.
