# Talentos HD — Kaizoku Idle

Estado V4 atualizado em 04/12/2026. A origem da apresentação HD permanece na branch feature/talents-hd, base 003a90cf99ca1b1a0ec6463b4555a7d64c1d4965 (PR #178), com referência “Árvore de Talentos do Espadachim.png”. O V4 segue a proposta aprovada lote_01/03_proposta_final_V1.png.

## Interface

A tela V4 usa duas áreas: árvore e detalhes do talento selecionado. A identidade da classe e o orçamento de PT ficam no cabeçalho, com ramos utilizados e pontos pendentes separados dos confirmados. O acabamento é vidro escuro com linhas douradas; o oceano e os medalhões aprovados permanecem.

O painel direito reúne medalhão, nome, descrição, bônus e níveis. As margens transparentes das imagens são desconsideradas somente ao desenhar o conteúdo original. Requisitos ficam em detalhes expansíveis. As três colunas da árvore ocupam a largura útil, com cinco marcadores de tier e faixas separadas para os exclusivos intermediários e finais.

A configuração canônica exportada continua com plano de 960 × 1.360 e ícone de 96 unidades para consumidores existentes. Na montagem, presentation() projeta esse conteúdo conforme a proporção real da área disponível: as posições de Canvas, conexões, alvos HTML, rótulos e teste de clique usam a mesma projeção. Cada linha reserva uma linha de nome nas colunas largas; nas estreitas, os nós comuns têm duas linhas e os especiais têm três, acomodando os nomes completos como Aura Demoníaca (Asura) sem invadir a legenda seguinte. A fonte não aumenta inversamente ao zoom. O mesmo cálculo reserva títulos das faixas, nomes dos ramos e tronco central.

O enquadramento inicial e “Enquadrar” mostram os 21 talentos e o tronco por inteiro e podem ficar abaixo de 58%. Botões de zoom, roda, teclado e pinça mantêm o intervalo manual de 58%–180%; arte e tipografia crescem juntas. O arraste fica limitado à área projetada e o foco por teclado revela o talento. Redimensionar recalcula a projeção e o bitmap, inclusive quando a proporção da janela permanece igual.

A janela tem largura máxima de 1.120 px e altura máxima de 850 px, limitada ao viewport. No celular, detalhes e árvore alternam no mesmo espaço pelos botões “Voltar à árvore” e “Detalhes”. A projeção conserva as últimas dimensões enquanto a árvore está oculta e se ajusta ao reaparecer.

## Dados e compatibilidade

Nenhum ID, requisito, valor, classe, custo, passivo ou formato de save foi modificado. Seleção, prévia, confirmação transacional, descarte e redefinição somente no porto continuam nos sistemas existentes.

O painel destaca o bônus total verdadeiro do nó. Exemplo: Esquiva II em 10/10 concede +3%; em 9/10, +2,7%. Valores ainda não confirmados são marcados como prévia e exibem o total confirmado separadamente. O nível atual vem do save; o próximo nível acompanha a prévia.

As descrições dos exclusivos vêm do catálogo canônico. Aparar Perfeito mantém sua passiva de 12% de aparar/contra-atacar; não recebe o bônus de esquiva ilustrativo presente na referência. A informação por ponto fica em “Requisitos e detalhes”. O tooltip redundante dos nós é suprimido nesta tela porque o painel já apresenta o conteúdo; os botões de ajuda continuam ativos.

Ao sair da tela, o cabeçalho movido e os observadores/callbacks são removidos. Outras HUDs não recebem os estilos desta tela.

## Artes

Somente `assets/ui/talents-hd/sidebar.png` foi gerado no PixelLab AI Pro: 300×600 nativo, 25 gerações cobradas, job `345ca40a-cb92-4417-94eb-b8035542b0b1`. Origem, prompt e SHA-256 estão no manifesto da mesma pasta.

Todos os PNGs em `assets/ui/talents/` foram preservados. Os medalhões HD de 512 px e os exclusivos de 256 px continuam sendo os mesmos. Os ícones da seleção de classe não foram redesenhados globalmente.

## Arquivos

- `talent-ui.js`: layout, bônus totais, painel de detalhes, centralização óptica e limites do arraste.
- talents-hd.css e rebrand-progression.css: base da apresentação e acabamento responsivo V4.
- `game.js`: ativação/limpeza do tema e prevenção do tooltip redundante.
- `index.html`, `ui-preview.html`, `tools/build_pages.py`: carregamento e pacote público.
- `tests/talent-hd.test.cjs`, testes de navegador e workflow de talentos: validação do layout, valores reais e compatibilidade.

## Validação V4

O comando node tests/talents-glass-browser.cjs --validate-layout valida sete classes em cinco proporções, largura dos ramos, limites de ícones/rótulos/tronco, ausência de colisão vertical e preservação de IDs, imagens, ranks, elegibilidade, conexões e hit tests. Os testes Node de Canvas, HD e talentos continuam cobrindo regras e transações.

O mesmo arquivo em Playwright mede as caixas reais de todos os 21 rótulos, cinco tiers, três legendas e duas faixas, em oito viewports; repete as sete classes em desktop e celular. Também verifica zoom, inspeção sem investimento e retorno aos detalhes. Salva PNGs e JSON de geometria em MARE_QA_DIR antes das asserções e captura falhas de interação. A execução em navegador é verificada pelo CI e não é inferida do resultado Node.

Os testes legados talent_canvas_browser.py e talent_visual_browser.py passam a medir a projeção atual e o enquadramento completo; mantêm os cenários de interação, persistência, transparência, seleção, toque e limites do zoom manual.

## Registro de validação da versão HD original

- Node: `talent-system`, `talent-canvas`, `talent-hd`, `achievements-ultimates` e `ui-system` aprovados.
- Chromium real: sete classes, 21 nós por classe, seleção única alinhada, imagens sem cobertura, zoom por botões/roda/teclado/pinça, prévia sem persistência, confirmação/descarte, recarga e falha simulada de armazenamento.
- Responsividade: 1920×1080, 1366×768, 1280×720, 1024×768, 393×852, 360×800 e 320×568, sem transbordamento horizontal.
- Build: `python tools/build_pages.py`; a versão em `dist/` é validada novamente no navegador.
- Capturas ficam fora do versionamento, em diretório temporário. Não incluir saves ou evidências em massa no PR.

Rollback: reverter o commit desta interface; os saves não exigem migração. Não há mudança de balanceamento ou nova mecânica. Aprovação visual permanece a cargo do proprietário.

## Alto-mar — 05/11/2026

A janela tem até 1.120 × 650 px e usa a moldura de corda, placas de latão e fontes Georgia e Barlow Semi Condensed da janela Personagem. O rodapé mantém as ações de prévia e confirmação à vista. Em telas estreitas, os detalhes ocupam o espaço da árvore e os botões Voltar à árvore e Detalhes alternam os painéis. A rolagem interna dos detalhes acomoda requisitos mais longos quando a altura disponível é menor.

`assets/ui/talents-hd/open-sea.jpg` (1.080 × 720) foi gerado com ImageGen, ID `exec-717ea5bd-bcfd-4536-8463-0d5ba33a1020`, e convertido para JPEG. O movimento da água e dos reflexos usa duas camadas CSS independentes da árvore e respeita a preferência de movimento reduzido. Os ícones, as regras de talentos e a escala da árvore foram preservados.
