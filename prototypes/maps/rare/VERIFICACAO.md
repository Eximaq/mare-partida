# Verificação — Ilha dos Animais Raros modular

Resultados observados em 02/12/2026, antes do envio ao PR #422. A nova composição está isolada em `prototypes/maps/rare/`; os dados ativos do jogo e os módulos compartilhados não foram alterados.

| Verificação | Resultado observado |
|---|---|
| `node --test prototypes/maps/rare/tests/world.test.cjs` | 5 aprovados, zero falhas: chegada/retorno, todas as metas e interações, costa fechada, colisão da rocha e pausa/retomada/aba oculta |
| `node --test tests/world-ambient-motion.test.cjs` | 8 aprovados, zero falhas, com Canvas real |
| Sintaxe dos módulos e scripts de exportação | Aprovada; sete módulos incorporados no HTML também compilados |
| `git diff --check` | Aprovado |
| `tools/verify-render.cjs` | Movimento observado na árvore, fauna e oceano; zero pixels alterados nos recortes de cais e trilha seca |
| Pausa visual | Zero pixels alterados em 1.769.472 pixels comparados; retomada preserva a primeira pose e volta a mover o cenário |
| HTML único | Dez imagens e sete módulos incorporados; inicialização e desenho confirmados a partir de diretório vazio, sem os arquivos do projeto |
| Imagens | Renderizações reais de `RareWorld.draw`: mapa completo 3072×2304, visão geral 1536×1152, desktop 1366×768 e câmera estreita 393×852 |
| Vídeo | MP4 de 12 segundos, 1280×960, 24 fps e 288 quadros, metadados confirmados por `ffprobe` e quadro inspecionado |

As imagens e o vídeo usam o renderer real em `@napi-rs/canvas`. O mapa geral, os detalhes, a chegada, a escala do personagem e a câmera estreita foram inspecionados. Os dados numéricos estão em `verification/`. A imagem HD, o HTML único e o vídeo foram entregues separadamente, evitando duplicar esses exports no Git.

## Ajustes verificados

A revisão visual suavizou costa e trilhas com amostras compartilhadas de geometria, reduziu as bandas costeiras e alinhou os cinco baús ao topo da rocha. A canoa balança como um conjunto; não há deformação independente da vela.

A exportação de vídeo inicialmente excedeu a memória. O diagnóstico identificou snapshots de canvases de sprites vivos a cada desenho. Terreno, sombras e recortes passaram a ser imagens imutáveis depois da montagem, como na infraestrutura Dawn. No mesmo ensaio de 12 quadros, o RSS final passou de 4.792 MB para 606 MB. O vídeo completo foi então exportado. Essa medição é do processo de exportação Canvas; não mede desempenho no navegador.

## Limites explícitos

- **Playtest de navegador pendente:** `/usr/bin/chromium` é apenas um wrapper e seu executável não está instalado. As capturas Canvas não validam o layout DOM, os botões ou gestos móveis em navegador real. O controlador DOM do HTML teve a sintaxe verificada, sem alegar execução de suas interações.
- **Build completo do site não concluído:** `python tools/build_pages.py` parou no import de `build_portal`, ausente neste checkout seletivo. O arquivo existe na árvore Git da base; essa limitação não foi contornada alterando o builder. O pacote independente da ilha foi montado e inicializado com sucesso.
- Sem teste de sessão multiplayer, migração, ativação do novo mapa no servidor, merge ou publicação. Esse é o mesmo escopo de revisão de Dawn e Conchas no PR #422.
