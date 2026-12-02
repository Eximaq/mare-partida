# Desafio das Sete Lâminas — prévia de cenário

Prévia navegável que usa `MareSevenBlades`, o terreno modular original e a física real do mapa `arena-espadachins`, incluindo seus 38 colisores. Os dados de piso, chegada, retorno e objetivos vêm de `daily-sword-arena-data.js`.

## Abrir

Na raiz do repositório, execute:

```bash
python -m http.server 8000
```

Abra [a prévia das Sete Lâminas](http://localhost:8000/prototypes/maps/seven-blades/index.html). Sirva a raiz inteira, pois a página compartilha os módulos do jogo e os sprites da Dawn.

| Controle | Ação |
| --- | --- |
| WASD, setas ou direcional na tela | Caminhar usando a navegação original. |
| Clique ou toque no chão | Encontrar um caminho até o ponto escolhido. |
| Centro do duelo | Caminhar até o centro pela mesma navegação. |
| Visão geral ou tecla M | Alternar entre o mapa inteiro e a câmera do personagem. |
| − / + ou roda do mouse | Ajustar o zoom entre 90% e 110%. |
| Ambiente | Pausar ou retomar o movimento do cenário. |
| Recomeçar | Voltar ao ponto de chegada. |
| Escape | Cancelar o caminho e sair da visão geral. |

A preferência de movimento reduzido é respeitada. Luffy usa altura de 105 unidades, como na prévia da Dawn. Mihawk usa somente o sprite local `idle-south`, com altura de referência de 118 unidades, no centro da arena. **É uma referência de escala; não indica o chefe ativo do dia.** A página não executa combate, recompensas, sessão multiplayer ou gravação de save.

## Imagens e sequência de revisão

O harness usa o renderer real em Canvas/Skia, a navegação real e os sprites locais:

```bash
node tools/render-seven-blades.cjs --out artifacts/seven-blades
node tools/render-seven-blades.cjs --out artifacts/seven-blades --frames
```

Ele produz visão geral de **1536 × 1344**, detalhe de **1366 × 768**, recorte móvel de **390 × 844** e `render-verification.json`. O detalhe e o recorte móvel mostram Luffy em um ponto alcançável ao sul de Mihawk.

`--frames` acrescenta uma sequência JPEG de **10 segundos a 24 fps**, com caminhada real da entrada até a aproximação do duelo. A exportação reutiliza um único Canvas; o relatório inclui amostras de memória, o diretório temporário e o padrão `frame-%04d.jpg`. Os frames ficam fora de `docs/`. A codificação do vídeo é uma etapa separada. É possível informar `--frames /caminho/temporario` e `--fps 24`.

Essas imagens validam o desenho do cenário em Canvas; **não são capturas nem aprovação de navegador**. O relatório mantém `browserPlaytest: false` e não afirma validação do layout da página.

O ambiente segue o [padrão compartilhado](../../../docs/MAPAS-AMBIENTE-VIVO.md). Esta prévia acompanha os mapas do PR #422, que permanece **sem merge**.
