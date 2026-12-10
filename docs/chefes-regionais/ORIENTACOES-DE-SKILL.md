# Kaizoku Idle: sete chefes regionais, orientação para o PR

## Revisão da caminhada

A caminhada usa agora o arquivo próprio `<id>-walk.webp`, nas quatro direções, com seis poses distintas por direção e um ciclo de **900 ms**. Os dados estão na chave `walk` de `<id>.json`. Use `walk.rects` e `walk.ratios` para a caminhada, não as linhas da prancha base. A escala do clipe é única e não é recalculada pela caixa de cada quadro; a âncora de cada pose mantém o pé de apoio no chão. Não altere a velocidade de deslocamento do personagem no mapa para ajustar esse ritmo visual.

## Como localizar

Ao copiar este pacote para a raiz do repositório, os sprites ficam em `assets/regional-bosses-hd/` e esta orientação em `docs/chefes-regionais/ORIENTACOES-DE-SKILL.md`.

Cada ID na tabela abaixo tem o atlas base e os dados na pasta de assets: **`<id>.webp`** (prancha transparente, sem perdas) e **`<id>.json`** (retângulos em pixels nativos, âncora, escala, direção, estados e tempos). `efeitos-preview.js` contém efeitos de demonstração, incluindo projétil, rastro ou área quando aplicável. O HTML entregue separadamente compõe a arte e esses efeitos. O código do HTML não é o sistema de combate.

- Colunas: 0 Sul, 1 Norte, 2 Leste, 3 Oeste. Use a coluna própria; não espelhe novamente.
- Linhas da prancha base (índices de base zero): 0 repouso, 1 inspiração, 2 e 3 poses de caminhada antigas (não usar), 4 contato do **ataque básico**, 5 reação ao dano, 6 pose ativa do **especial**.
- Estado com retorno: básico entra na pose ativa aos **145 ms**; especial aos **420 ms**. São marcas visuais desta prévia a sincronizar com o evento real do servidor na integração, não recargas.
- Para projéteis, a marca visual autoriza o disparo. O acerto deve corresponder à colisão do projétil, não ao início do efeito. A pose retorna sem repetir o acerto.
- Para corpo a corpo, a marca visual indica o contato. Para especial em área, desenhe primeiro a área de aviso e use a mesma origem/geometria no efeito e no acerto. O raio em pixels do HTML não define a área no jogo.
- Mantenha o pivô no chão e o porte por personagem. Transformações não devem deslocar a posição real, ampliar colisão ou alterar atributos sem regra definida.

| ID / região | Ataque básico, linha 4 | Especial, linha 6 | Orientação de efeito e resolução |
|---|---|---|---|
| `benn-beckman` / East Blue | Disparo de rifle, clarão curto | Disparo fortalecido com Haki | Separar clarão de boca do cano, projétil com rastro violeta escuro e impacto no alvo. Precisão e dano ficam no perfil de combate. |
| `bon-clay` / Alabasta | Chute rápido | Bombardier Arabesque | Usar crescente rosa no arco do chute, perto do pé ativo. A geometria acompanha a direção da pose, sem atingir atrás fora do arco. |
| `enel` / Skypiea | Golpe de bastão | 200 Milhões de Volts: Amaru | Aviso circular centrado no chefe, pose elétrica e descarga radial. A área atingida deve coincidir com a marca no chão. |
| `franky` / Enies Lobby | Soco mecânico | Coup de Vent | Ondas de ar alinhadas ao antebraço em cone à frente. O último anel se dissipa, sem novo acerto. |
| `brook` / Thriller Bark | Corte preciso de espada-bengala | Hanauta Sancho: Yahazu Giri | Rastro estreito e breve na direção do corte; clarão no alvo no impacto. Não mover o chefe só para acompanhar o rastro. Se usar deslocamento real, usar a regra de movimento já existente. |
| `eustass-kid` / Sabaody | Golpe com punho metálico temporário | Repel | Atração visual de sucata na preparação e dispersão no especial. Use uma área definida, sem aplicar um acerto extra por fragmento visual. Braços naturais fora do ataque. |
| `marco` / Marineford | Chute com chama azul | Transformação em Fênix | Trocar para a pose direcional de Fênix no especial, com chamas ciano. A arte não inicia cura por conta própria. Limite e janela de regeneração precisam ser definidos no perfil; a linha 6 é a referência visual da transformação, não um conjunto completo de ações da forma. |

## Handoff para Codex

> Leia `docs/chefes-regionais/ORIENTACOES-DE-SKILL.md` e os sete JSON em `assets/regional-bosses-hd/`. Identifique como os chefes atuais resolvem pose direcional e evento de acerto. Conecte os sprites e, separadamente, o efeito do básico e do especial conforme a tabela. Use a direção real e o mesmo pivô entre as ações. Não copie dano, área, recarga ou status da demonstração: ligue os eventos à lógica autoritativa existente. Teste as quatro direções, a sincronização de acerto uma vez por ação e a correspondência de área com o aviso. Não ative spawns nem publique sem orientação.

Porte e estilo comparados com Luffy HD, Mihawk e Rayleigh do Desafio das Sete Lâminas, e Aokiji semanal, diretamente das artes do repositório. As animações deste pacote utilizam poses-chave; não representam desenhos intermediários feitos um por um. Chefes regionais sem spawn, cadastro de combate ou valores de balanceamento neste PR.

### Arquivos atuais do jogo para usar como referência

- `daily-sword-boss-art-data.js`: dados de clipes por direção, limites visíveis, âncora, duração e altura dos chefes do desafio.
- `daily-sword-boss-specials.json`: exemplo de descrição **visual**, com arte e geometria de prévia; não é fonte de dano.
- `sprite-combat-v2.js` e `sprite-combat-v2-data.js`: consumo e cadastro da arte de combate. Adapte o formato em vez de escrever um segundo motor de animação.
- `daily-sword-boss-combat.js` e `boss-dungeon-combat.js`: referências para separar desenho, evento de acerto e regras de combate. Não plugar os novos chefes nesses modos por associação de nome.
