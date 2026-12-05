# Skypiea — evidências do renderer

Capturas do módulo de produção `MareSkypieaLiving`, exportadas por `tools/render_skypiea_living.cjs` com Canvas real. Não são uma nova página de jogo, nem um mockup.

- `Skypiea_Visao_Geral.jpg`: mundo de 4608 × 3072 enquadrado em 1536 × 1024.
- `Skypiea_Shandora.png`: campanário, sino e bosque no norte, em 1366 × 900.
- `Skypiea_Camera_Mobile.png`: câmera de 393 × 852 na chegada.
- `Skypiea_Movimento.mp4`: 8 segundos, 20 fps, 160 frames, 1280 × 720, H.264.
- `render-verification.json`: dimensões, enquadramentos, estado, objetos e alcance da verificação.

59 testes focados passaram: renderer de Skypiea, integração, ambiente compartilhado e regressões de Enies Lobby, Baratie, Sabaody e lobby. O piso cobre a união física das áreas; entrada, retorno e rotas para todos os encontros permanecem navegáveis. Novas estruturas grandes não ocupam caminhos sem colisão, e as raízes da folhagem ficam estáveis.

Estas exportações verificam a cena Canvas. Não validam o HUD DOM nem uma sessão multiplayer. O Chromium local está ausente; o ensaio completo de navegador está no workflow `skypiea.yml`. Os limites locais e a falha histórica de estatísticas, reproduzida na base, estão em `docs/SKYPIEA-MODULAR-VIVA.md`.
