# Redesenho HD: masmorras e chefes semanais

Continuação do PR [#424](https://github.com/Eximaq/mare-partida/pull/424). Este lote parte da main e não altera os arquivos de arte do Arquipélago. As entradas deste PR são prévias para auditoria sob `docs/monstros-hd/`. Não substituem os sprites ativos, o registro de monstros, as tabelas de loot, as colisões ou os eventos de combate.

O inventário ativo inclui 18 chefes de masmorra, 3 chefes semanais e a forma Zoan de Rob Lucci. O Desafio das Sete Lâminas está fora desta revisão de arte; o modo e seus chefes não foram alterados no jogo.

Referência: Visuais Completos de Luffy e Coby na resolução nativa. O redesenho mantém identidade e porte do chefe e alinha todos os quadros pelo ponto de apoio dos pés. Os atlas usam WebP com alfa, células fixas e as linhas Sul, Norte, Oeste e Leste. Nas masmorras, as ações são repouso, respiração, caminhada, ataque básico e sofrer dano. Os semanais preservam a ausência de clipe de dano; as skills especiais já existentes permanecem fora desta revisão. Atributos de combate e skills especiais permanecem inalterados.

A faixa `timelineByDirection` dos atlas separa os quadros visuais da cadência do sprite original. `impactFrameByDirection` identifica o quadro lógico de contato em cada direção. Os dados do clipe original de reação estão em `sourcePlaybackByDirection`. As direções que não tinham reação própria no jogo estão marcadas em `directionsWithoutNativeHurt` e receberam uma reação redesenhada nesta prévia.

Os atlas semanais preservam a cadência variável em `frameDurationsMs`. O ataque básico atinge o quadro de contato de índice 2 aos 250 ms do clipe visual, sem alterar a sincronização com o servidor. Oeste espelha Leste, como no renderizador original.
