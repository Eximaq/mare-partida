# HUD mobile do Kaizoku Idle

Em retrato, o painel do personagem fica à esquerda dos atalhos. Vida, energia, XP, nome e nível ficam visíveis. O botão de detalhes mostra os saldos, a classe, a tripulação e a distribuição de atributos. Em paisagem, os atalhos usam uma faixa superior e o canal e as habilidades dividem a base da tela.

O canal recolhido mostra a última mensagem pública ou da tripulação no canal selecionado. O mesmo campo de texto continua em uso ao recolher o chat ou mudar de orientação. Ao digitar, o chat acompanha a área visível informada pelo navegador.

No inventário mobile, as seções Equipamentos, Mochila e Detalhes usam a mesma janela. Tocar num item abre os detalhes. A aba Visual usa as mesmas seções para a coleção cosmética. Perfil, Social, Contratos, Tripulação, Forja, Loja e Mapa usam os componentes existentes dentro da área segura da tela.

## Antes e depois

Capturas do jogo executado no Chromium com sessão online simulada localmente. As dimensões são em pixels CSS. Na referência, o canal foi aberto para mostrar a área que ocupava.

| Antes · 360 × 640 | Depois · 360 × 640 |
| --- | --- |
| ![HUD anterior com chat aberto](hud-mobile/antes-retrato.webp) | ![HUD compacta em retrato com chat recolhido](hud-mobile/depois-retrato.webp) |

![HUD compacta durante a caçada em paisagem, 844 × 390](hud-mobile/depois-paisagem.webp)

| Área medida | Antes | Depois |
| --- | ---: | ---: |
| Painel do personagem em 360 × 640 | 320 × 238 | 236 × 131 |
| Painel do personagem em 390 × 844 | 320 × 238 | 252 × 131 |
| Painel do personagem em 844 × 390 | 296 × 258 | 272 × 131 |

Em 1366 × 768, as posições e dimensões do painel do personagem, atalhos, chat aberto e habilidades coincidiram com a revisão base `751c1a5dc` dentro de um pixel CSS.

## Como conferir

1. Gere e sirva a build com `python tools/build_pages.py` e `python -m http.server 8175 --directory dist`.
2. Abra o jogo e passe por 360 × 640, 390 × 844 e 844 × 390 com toque. Abra os detalhes do personagem, selecione um item e gire a tela nos detalhes. Volte à mochila e alterne para Visual.
3. Abra o canal, digite um rascunho, gire a tela e reabra o canal. Num celular, abra o teclado e confira o campo e o botão de envio. Na verificação automatizada, a redução de área do teclado foi emulada via `VisualViewport`.
4. Feche as janelas e toque numa área livre do mapa. Faça a mesma checagem no porto após a rotação. Em caçada, confira o alvo, o acesso de retorno e as habilidades.
5. Repita a abertura das janelas no desktop. O teste `tests/glass-hud-browser.cjs` usa `MARE_TEST_URL` e um Chromium acessível ao Playwright.
