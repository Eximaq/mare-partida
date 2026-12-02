# Câmera — Orange Town

A prévia reutiliza o perfil retangular aprovado da Vila Dawn V4, com nomes de módulo próprios. O mundo mede **3072 × 2304** e a câmera inicia seguindo o personagem em **100%**, com zoom manual de **90% a 110%**. O acompanhamento usa suavização exponencial de fator 9; o enquadramento respeita os limites do mundo.

A chegada fica em **(1536,1712)** no cais e o retorno em **(1536,1984)**. A visão geral é opcional e enquadra todo o mundo; não substitui o modo normal de exploração. O deslocamento específico que o HUD mobile do jogo online aplica ao enquadramento não é reproduzido na prévia isolada.

`camera-profile.js` é a fonte do cálculo. `demo.js` fornece o viewport e aplica a densidade de pixels. `world.js` transforma o desenho e descarta os objetos fora da câmera. Animações são puramente visuais, sem deslocar bases ou o caminho do personagem.

## Verificação desta entrega

O teste de câmera herdado exercita limites, zoom, acompanhamento e formato estreito. As capturas do renderer usam cenas em **1366 × 768** (cais, Buggy, Chouchou e praça) e **390 × 844** (praça), com 100% de zoom. Os parâmetros observados constam de `verification/render.json`.

Essas imagens mostram o Canvas do cenário. Não são screenshots de navegador nem validam por si mesmas sobreposições e controles do HUD DOM. O playtest interativo ficou indisponível nesta sessão por ausência de executável local e impossibilidade de acesso remoto ao servidor local.
