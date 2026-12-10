# Evidências selecionadas de mascotes

## Escopo

As evidências separam três cenários. As imagens `game-observer-*` mostram o
**entrypoint completo do jogo**, o porto, dois personagens e seus mascotes, em
dois contextos independentes de Chromium. A ferramenta reproduz snapshots
gravados pelo teste autenticado em PostgreSQL local; não é uma sessão de
produção nem uma conexão simultânea do navegador ao banco. O boot usa os
mesmos scripts, alias `/online` e folha de estilo do gateway real. A skin
oficial de Coby, catálogo 251, é uma substituição cosmética da fixture para
evitar um índice nativo não hidratado. Espécies, propriedade, posições e
atributos permanecem nos valores do servidor. A legenda sobreposta identifica
o observador e o método.

As imagens `renderer-two-observers-*` mostram **o renderer em um palco
isolado**, reproduzindo projeções públicas do mesmo teste. A/B são marcadores
visuais dos donos; as sprites de Gonbe e Komachiyo são os assets aprovados.
Estas duas imagens não mostram o jogo completo. O teste de servidor confirmou
visibilidade recíproca, troca, saída da área, desconexão e preservação após
reconectar. A verificação visual do jogo completo é um teste separado de
apresentação dessas projeções.

As quatro imagens `hud-*` mostram o controller e a arte reais com transporte e
personagens de exemplo em fixtures isoladas. Elas documentam o layout e os
requisitos originais, sem representar resultados do simulador ou uma sessão
autenticada; o método está em [HUD.md](../HUD.md).

O benchmark usa 0, 20 e 40 donos sintéticos no renderer real em Chromium. Mede
atualização de acompanhantes, ordenação, desenho Canvas e um readback síncrono
em 600 frames após aquecimento. Não mede FPS do jogo inteiro ou de um aparelho
móvel físico. Nenhuma medição foi refeita para promover estes arquivos ao PR.

## Arquivos

| Arquivo | Conteúdo |
| --- | --- |
| [game-observer-a.png](game-observer-a.png) | Jogo completo, observador A: seu Gonbe e o Komachiyo de B; viewport 1440×900. |
| [game-observer-b.png](game-observer-b.png) | Jogo completo, observador B: seu Komachiyo e o Gonbe de A; viewport 1440×900. |
| [game-two-observers-verification.json](game-two-observers-verification.json) | Método, limites e contadores de ambos os contextos, sem snapshots de personagem. |
| [hud-colecao.png](hud-colecao.png) | HUD isolada, dez mascotes e seus estados; viewport 1440×900. |
| [hud-den-requisitos.png](hud-den-requisitos.png) | HUD isolada, Den Den Mushi e requisitos originais; viewport 1440×900. |
| [hud-mobile-hattori.png](hud-mobile-hattori.png) | HUD isolada, Hattori no celular e regra dois de três; viewport 320×700. |
| [hud-onimaru-pvp.png](hud-onimaru-pvp.png) | HUD isolada, Onimaru equipado e exceção de 10% no PvP; viewport 1440×900. |
| [renderer-two-observers-desktop.png](renderer-two-observers-desktop.png) | Duas visões do renderer isolado, viewport 1280×850. |
| [renderer-two-observers-mobile.png](renderer-two-observers-mobile.png) | As mesmas duas visões em viewport 390×844, layout empilhado. |
| [renderer-isolated-benchmark.json](renderer-isolated-benchmark.json) | Métricas executadas com os atlases compactos, contadores dos dois observadores e resultados booleanos do teste local. |
| [renderer-isolated-benchmark-before-packing.json](renderer-isolated-benchmark-before-packing.json) | Medição anterior à compactação, no mesmo tipo de cenário isolado. |
| [legacy-baseline-normalized.json](legacy-baseline-normalized.json) | Comparação de quinze arquivos legados com o baseline original; resumos normalizados e verificação subsequente da fixture. |
| [publication-assets.json](publication-assets.json) | Inventário e hashes dos 41 assets novos de mascotes e revisão do escopo de distribuição. |
| [manifest.json](manifest.json) | Tamanho e SHA-256 de cada evidência selecionada, excluindo o próprio manifest. |

O arquivo de benchmark contém somente nomes de espécies, métricas e
verificações. Não foram promovidos saves, snapshots completos de personagens
ou sessões, identificadores de conta, credenciais, cookies, tokens ou logs
brutos. A auditoria legada preserva resumos de falha, nomes de testes e hashes,
sem caminhos absolutos do ambiente.

## Resultados observados

- Os dois observadores desenharam os dois acompanhantes no renderer isolado
  e, separadamente, na página completa. Nesta última, o centro da tela contém
  o canvas do mundo, com zero imagens DOM quebradas visíveis e zero erros de
  JavaScript. O boot do teste foi corrigido para incluir a CSS conectada real.
- Quarenta acompanhantes visíveis: média de 0,2745 ms e p95 de 0,4 ms no
  componente isolado, sem novas requisições de atlas durante a medição.
- Cache de repouso/deslocamento das dez espécies: 15.181.536 bytes estimados
  por dimensões dos bitmaps, ante 110.116.864 bytes; redução de 86,21%.
- A comparação legada não é uma declaração de suíte inteira aprovada.

Os contadores de FPS/latência visíveis nas capturas completas pertencem ao
harness local e não constituem medição do jogo em produção. Alguns assets
opcionais pré-carregados de outras cenas não estavam hidratados. A captura não
valida o renderer nativo modular, já que usa a skin oficial de Coby. O benchmark
isolado permanece a única medição de desempenho desta evidência.

![Jogo completo, observador A: reprodução de estados autenticados locais](game-observer-a.png)

![Jogo completo, observador B: reprodução de estados autenticados locais](game-observer-b.png)

Detalhes e limites:
[relatório visual e desempenho](../../MASCOTES-VISUAL-E-DESEMPENHO.md) e
[auditoria legada](../LEGACY-BASELINE-AUDIT.md).
