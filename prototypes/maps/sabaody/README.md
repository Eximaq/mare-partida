# Sabaody — prévia do cenário vivo

![Visão geral de Sabaody com os quatro bosques conectados por pontes](preview.jpg)

Sirva a raiz do repositório por HTTP e abra `/prototypes/maps/sabaody/index.html`:

```sh
python -m http.server 8000
```

A página usa o renderer real `MareSabaodyLiving`, os contratos de `MareLateArchipelago` e a navegação de `MareWorld`. As quatro instâncias compartilham o mesmo arquipélago de 3072 × 3072; o seletor muda a instância inspecionada e retorna o avatar à chegada original.

| Instância | Encontro do contrato | Níveis |
|---|---|---|
| `sabaody-01` | Pacifista | 131–135 |
| `sabaody-02` | Urouge | 136–140 |
| `sabaody-03` | Basil Hawkins | 141–145 |
| `sabaody-04` | X Drake | 146–150 |

Esses nomes identificam os contratos existentes. A prévia não inicia combates. O piso, os 62 objetos originais (47 físicos e 15 decorativos), os pontos de chegada/retorno, os três distritos e os seis encontros por instância permanecem nos módulos do jogo; os objetos visuais novos são desenhados pelo renderer comum.

## Controles

- **Setor** alterna entre as quatro instâncias.
- **Observar** leva o avatar à chegada, ao bar de Shakky, ao parque, à oficina ou ao bosque 41 para facilitar a revisão.
- **Visão geral** enquadra o arquipélago completo; **Acompanhar** retorna ao personagem.
- **WASD**, **setas**, clique/toque no cenário ou no minimapa permitem caminhar com as colisões reais.
- O direcional aparece em telas estreitas ou em paisagem com toque. **Esc** interrompe o caminho; **M** alterna a visão geral. **Enter** ou **Espaço** no minimapa também alternam essa visão.
- O zoom varia de **90% a 110%**.
- **Ambiente** pausa e retoma as animações. A preferência de movimento reduzido inicia o ambiente pausado, e abas ocultas não acumulam tempo de movimento.

Luffy usa o avatar já existente exclusivamente como referência de escala e caminhada. O cenário vem de `assets/sabaody/living-groves/`. A página não solicita a pintura antiga nem os sprites de cenário de outros mapas.

Esta é uma prévia independente: não carrega `game.js`, não usa contas, não grava saves e **não é multiplayer**. O seletor e os atalhos de observação alteram somente o estado local desta página.

## Verificação reproduzível

```sh
node --test prototypes/maps/sabaody/tests/selection.test.cjs
node --check prototypes/maps/sabaody/demo.js
node --check tools/render-sabaody-living.cjs
```

Os três testes de seleção e navegação usam os mapas e `Navigation` reais: verificam a troca dos quatro IDs, a rejeição de IDs/pontos inexistentes sem perder a rota ativa, a preservação dos dados físicos e a caminhada completa até sete destinos. O teste foi executado antes da implementação de `preview-state.js`, falhou pela ausência do módulo e passou após sua implementação.

### Imagens pelo renderer real

Depois de os módulos e assets estarem prontos:

```sh
node tools/render-sabaody-living.cjs --out docs/review/sabaody-living --focus park --instance sabaody-01
```

O exportador lê os assets locais e produz `overview.jpg` (1536 × 1536, sem avatar), `detail.png` (1366 × 768), `mobile.png` (390 × 844) e `verification.json`. O relatório registra as câmeras, as rotas dos quatro setores e o snapshot real do renderer. `--focus` aceita `arrival`, `bar`, `park`, `workshop`, `grove41`, `south_plaza` e `pier`; `--instance` aceita somente os quatro IDs da tabela.

No foco `park`, o detalhe usa uma câmera de inspeção em torno de `(2242,590)`, com zoom de 75%, para mostrar a roda inteira. O avatar permanece no ponto real `(2242,1019)`. A vista mobile mantém zoom de 100%; a câmera e os controles do jogo não são alterados.

Requer `@napi-rs/canvas`, disponível no runtime desta revisão. O script também aceita a instalação indicada por `CODEX_PRIMARY_RUNTIME_NODE_MODULES` e não instala pacotes nem altera dependências do projeto.

### Vídeo após revisão das imagens

```sh
node --expose-gc tools/render-sabaody-living.cjs --out docs/review/sabaody-living --focus park --video
```

Essa opção acrescenta `motion.mp4`: oito segundos, 1280 × 720, 20 fps e H.264. O parque usa o mesmo foco de inspeção do detalhe com zoom de 70%. Requer `ffmpeg` e `ffprobe`. O exportador limita a codificação a duas threads, libera a superfície Canvas a cada quadro, mede pixels de ambiente alterados fora da área do avatar e verifica duração, dimensões e decodificação completa.

## Evidências desta revisão

- [Visão geral](../../../docs/review/sabaody-living/overview.jpg), [detalhe do parque](../../../docs/review/sabaody-living/detail.png) e [vista mobile](../../../docs/review/sabaody-living/mobile.png).
- [Vídeo de oito segundos](../../../docs/review/sabaody-living/motion.mp4) e [relatório de verificação](../../../docs/review/sabaody-living/verification.json).

O relatório confirmou 11 destinos alcançáveis em cada uma das quatro instâncias. O vídeo contém 160 quadros, passou pela decodificação completa e apresentou 162.034 pixels de ambiente alterados fora da região do avatar entre os quadros 0 e 60. Os quadros codificados 0, 60 e 159 também foram inspecionados visualmente.

## Limite da verificação

O ambiente desta revisão não tem o executável Chromium. A tentativa de instalação já feita na etapa anterior recebeu HTTP 403 do CDN; ela não foi repetida. As exportações são imagens do renderer real em Canvas, **não capturas de navegador**. Elas verificam a arte e o enquadramento desktop/mobile, mas não comprovam interação por toque, foco, CSS ou sobreposição dos controles em um navegador. Esses itens permanecem para uma sessão com navegador disponível.
