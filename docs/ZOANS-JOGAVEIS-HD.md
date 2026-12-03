# Zoans jogáveis HD

Camada exclusivamente visual dos nove Zoans jogáveis. Os novos atlases WebP são registrados no renderizador sem alterar os dados de combate, os tempos de impacto ou os VFX separados.

- Os novos estados de repouso, locomoção, ataque básico, reação a dano e especiais substituem os caminhos de animação antigos no renderizador. Não há fallback para PNG legado nessas formas.
- Fênix: repouso bate asas em Sul, Norte, Oeste e Leste. A leitura visual passa de 24 para 32 FPS (ciclo de 1 s para 0,75 s); a locomoção continua no ritmo existente. Phoenix Flame tem atlas de recolhimento das asas separado.
- Animações próprias: Arrancada do Cavalo Alado, bote do Leopardo, cabeçada da Girafa, investida do Lobo, arrancada do Bisão, mordida e cauda do Ryu-Ryu e Phoenix Flame. Estados que reutilizavam ataque básico seguem reutilizando o básico, agora em HD.
- Quando não há arte diagonal de uma ação, o renderizador usa uma direção cardinal HD. Albatroz tem as oito direções na locomoção.
- As folhas PNG substituídas em `sprites-combat-v2` e as cópias de corpo em `assets/akuma` foram retiradas. Os tempos de impacto continuam no catálogo lógico. Os VFX independentes e as fontes originais usadas pelo Helmeppo permanecem disponíveis.

## Correção independente do Helmeppo

O Helmeppo mantém exatamente o repouso original e a mesma proporção de corpo. A caminhada e o ataque usam o mesmo eixo visual sem redimensionar por quadro. O disparo original e o contato no quadro 18 foram preservados. O Sul usa os quadros de dano originais; as outras direções fazem o recuo com a arte base correspondente, sem virar para o sul. Nenhum atributo do inimigo foi alterado. O catálogo mantém as folhas direcionais atuais e as folhas combinadas antigas do Helmeppo foram removidas junto das dez cópias de monstros de `assets/new-islands` que já usavam o renderizador direcional. Os mapas e a origem dos sprites permanecem registrados.
