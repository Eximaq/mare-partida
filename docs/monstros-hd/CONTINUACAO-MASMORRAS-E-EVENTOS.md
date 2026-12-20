# Redesenho HD: masmorras e chefes semanais

Continuação do PR [#424](https://github.com/Eximaq/mare-partida/pull/424). Este lote parte da main e não altera os arquivos de arte do Arquipélago. As entradas deste PR são prévias para auditoria sob `docs/monstros-hd/`. Não substituem os sprites ativos, o registro de monstros, as tabelas de loot, as colisões ou os eventos de combate.

O inventário ativo inclui 18 chefes de masmorra, 3 chefes semanais e a forma Zoan de Rob Lucci. O Desafio das Sete Lâminas está fora desta revisão de arte; o modo e seus chefes não foram alterados no jogo.

Referência: Visuais Completos de Luffy e Coby na resolução nativa. O redesenho mantém identidade e porte do chefe e alinha todos os quadros pelo ponto de apoio dos pés. Os atlas usam WebP com alfa, células fixas e as linhas Sul, Norte, Oeste e Leste. Nas masmorras, as ações são repouso, respiração, caminhada, ataque básico e sofrer dano. Os semanais preservam a ausência de clipe de dano e incluem repouso, respiração, caminhada, ataque básico e as poses de conjuração dos dois especiais. Os efeitos e a lógica das skills permanecem os originais. Atributos de combate e skills especiais permanecem inalterados.

A faixa `timelineByDirection` dos atlas separa os quadros visuais da cadência do sprite original. `impactFrameByDirection` identifica o quadro lógico de contato em cada direção. Os dados do clipe original de reação estão em `sourcePlaybackByDirection`. As direções que não tinham reação própria no jogo estão marcadas em `directionsWithoutNativeHurt` e receberam uma reação redesenhada nesta prévia.

Os atlas semanais preservam a cadência variável em `frameDurationsMs`. O ataque básico atinge o quadro de contato de índice 2 aos 250 ms do clipe visual, sem alterar a sincronização com o servidor. Oeste espelha Leste, como no renderizador original.

### Poses HD dos especiais semanais

Cada almirante inclui `special_2` (especial direcionado) e `special_area` (especial em área). São seis quadros por direção e por ação. Oeste espelha Leste como no jogo. Os quadros inicial e final usam a pose de repouso aprovada para evitar troca de visual na transição. O quadro de impacto de índice 3 começa no instante visual de 500 ms no direcionado e 750 ms no especial em área, remapeado pelo renderizador para o impacto do servidor como no original. Nenhum VFX é incorporado ao sprite; telegráficos, raios, mudanças de opacidade, área, dano, intervalos e duração de combate continuam nos sistemas existentes. Estes atlas são prévias, não têm referência ativa no jogo.
