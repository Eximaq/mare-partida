# Inu Inu no Mi: Modelo Dachshund HD

Substituição da arte ativa da transformação jogável em `assets/sprites-combat-v2/inu/`, com cadastro ativo em `sprite-combat-v2-data.js`.

- Repouso: quatro direções cardeais e quatro diagonais.
- Locomoção: quatro direções. O atlas preserva a faixa de loop F3–F26 a 24 FPS; são oito desenhos de passada no ciclo.
- Ataque básico: quatro direções. O quadro de contato visual continua F19. O relógio lógico permanece 9 quadros a 12 FPS, impacto F4.
- Sofrer dano: quatro direções, com a mesma janela de 180 ms. Não vira mais para Sul nas reações cardeais.
- **Mordida de Calcanhar**: usa a nova pose de ataque, como no jogo atual. O efeito separado `assets/akuma/zoan/reworks/mordida-focal.png` foi preservado.
- Uma célula de 192×192 e a âncora de chão comum são usadas em todas as ações. A calibração visual depende do repouso da direção, não da caixa de cada quadro móvel.
- Dano, alcance, recarga, velocidade real e regras de transformação não mudam.

As pranchas são um redesenho da silhueta e da armadura da forma atualmente no jogo. Não reimporte o ZIP antigo do PixelLab por cima destes PNGs para reconstruir o cadastro. O metadado ao lado dos arquivos registra os novos quadros e limites.
