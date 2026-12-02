# Atualizações modulares dos mapas — Kaizoku Idle

PR de trabalho para reunir as atualizações visuais dos mapas. **Não fazer merge enquanto o proprietário reúne os demais mapas.**

## Vila Dawn

A pasta `dawn/` contém a V4 solicitada: terreno por materiais, 124 objetos independentes, 53 plantas novas, vento suave e ondas na costa. A base V3 foi aprovada pelo proprietário; o envio da V4 neste PR foi autorizado.

Para abrir a prévia, sirva a raiz do repositório com `python -m http.server 8000` e acesse `http://localhost:8000/prototypes/maps/dawn/index.html`.

Os fontes, sprites, manifesto de procedência, testes e registros estão em `dawn/`. A prévia usa interações locais e não modifica saves, recompensas, servidor ou o mapa ativo do jogo. O contrato para futura integração está em `dawn/INTEGRACAO.md`.

Os próximos mapas podem seguir a estrutura `prototypes/maps/<id>/`. Este pacote não está registrado nos workspaces nem no carregamento do jogo.

Validação da Dawn: `npm --prefix prototypes/maps/dawn install` e `npm --prefix prototypes/maps/dawn test`.
