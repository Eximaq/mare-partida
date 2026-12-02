# Porto — prévia do lobby HD

Esta página permite explorar o rebranding do lobby do **Kaizoku Idle**, usando os mesmos módulos de terreno, objetos e animação ligados ao cliente do jogo. A navegação e as posições dos serviços vêm do mapa existente; as interações desta prévia são apenas locais.

Na raiz do repositório, execute:

```bash
python -m http.server 8000
```

Abra [a prévia do porto](http://localhost:8000/prototypes/maps/lobby/index.html). Sirva a raiz inteira: a página compartilha os módulos do jogo e o personagem de referência da Dawn.

| Controle | Ação |
| --- | --- |
| WASD ou setas | Caminhar. |
| Clique ou toque no chão | Escolher um destino pela navegação do lobby. |
| Direcional na tela | Caminhar em telas de toque. |
| Visão geral | Ver o porto inteiro ou voltar à câmera do personagem. |
| − / + | Ajustar o zoom. |
| Ambiente | Pausar ou retomar as animações. |
| Recomeçar | Voltar ao ponto de chegada. |

A preferência de movimento reduzido é respeitada. O cenário tem 158 objetos, incluindo 67 plantas novas, e usa Luffy como referência de escala. A página não altera contas, saves, inventário ou recompensas.

[Documentação e verificações](../../../docs/LOBBY-HARBOR-HD.md) · [Padrão de ambiente vivo](../../../docs/MAPAS-AMBIENTE-VIVO.md) · [Visão geral](../../../docs/review/lobby-hd/Lobby_Visao_Geral.jpg)

O trabalho acompanha a nova Vila Dawn no **PR #422**, sem merge. O renderer está conectado ao lobby na branch; a publicação no jogo online depende da revisão e integração do PR.
