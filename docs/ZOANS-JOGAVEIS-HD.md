# Zoans jogáveis HD

Camada exclusivamente visual dos nove Zoans jogáveis. Os novos atlases WebP são registrados no renderizador sem alterar os dados de combate, os tempos de impacto ou os VFX separados.

- Os novos estados de repouso, locomoção, ataque básico, reação a dano e especiais substituem os caminhos de animação antigos no renderizador. Não há fallback para PNG legado nessas formas.
- Fênix: repouso bate asas em Sul, Norte, Oeste e Leste. A leitura visual passa de 24 para 32 FPS (ciclo de 1 s para 0,75 s); a locomoção continua no ritmo existente. Phoenix Flame tem atlas de recolhimento das asas separado.
- Animações próprias: Arrancada do Cavalo Alado, bote do Leopardo, cabeçada da Girafa, investida do Lobo, arrancada do Bisão, mordida e cauda do Ryu-Ryu e Phoenix Flame. Estados que reutilizavam ataque básico seguem reutilizando o básico, agora em HD.
- Quando não há arte diagonal de uma ação, o renderizador usa uma direção cardinal HD. Albatroz tem as oito direções na locomoção.
- Os arquivos originais ficam preservados no repositório até uma auditoria confirmar que não servem a outro consumidor. Não são carregados pelo fluxo desses nove Zoans. Os efeitos que eram pintados dentro de uma imagem antiga não estão incorporados no novo sprite; a regra de combate e os VFX independentes continuam iguais.

## Correção independente do Helmeppo

O Helmeppo mantém exatamente o repouso original e a mesma proporção de corpo. A caminhada e o ataque usam o mesmo eixo visual sem redimensionar por quadro. O disparo original e o contato no quadro 18 foram preservados. O Sul usa os quadros de dano originais; as outras direções fazem o recuo com a arte base correspondente, sem virar para o sul. Nenhum atributo do inimigo foi alterado.
