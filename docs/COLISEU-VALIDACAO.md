# Validação da Liga do Coliseu — 06/12/2026

Base conferida: `042d6b1207bbb077991cc67de1b9dadfb2d5e9a4`, a `main` remota
verificada durante a tarefa. Este relatório registra verificações locais; não
comprova publicação do frontend, migração do banco ou implantação do servidor.

## Verificação final da implementação

| Verificação | Resultado observado |
|---|---|
| Build do servidor e pacote compartilhado | Passou |
| TypeScript (`npm run typecheck`) | Passou |
| Regras, simulação, viewer, HUD, mapa e movimento ambiente | 74/74 |
| Protocolo, busca de candidatos, continuidade de replay e contexto Docker | 7/7 |
| PostgreSQL real e fluxo HTTP com cliente de sessão do jogo | 9/9 |
| Consumidores do empacotamento após a correção | 24/24 |
| Build estático completo e verificação de scripts, versão e mapa sob demanda | Passou |
| HUD no Chromium em 1440×1000 e 390×844 | Passou |
| Reprodução no pacote publicado, em 1366×900 e 390×844 | Passou |
| Personagem NativeHD com espada 0, casaco 6 e botas 8, em 1366×900 | Passou |
| `git diff --check` | Passou |

A rodada geral de foundation passou em **321/321** testes. Dois testes novos de
continuidade do projetor foram acrescentados depois e passaram na rodada final
focalizada de sete testes acima.

Os testes PostgreSQL cobrem oponente offline, cota de dez desafios, concorrência,
recibo idempotente, resposta perdida, falha transacional, autorização do replay,
validação das consultas, poções manuais e automáticas, resgate único e permissões
do runtime restrito. Não há alteração dos pontos ou inventário do defensor.

No navegador foram verificados carregamento e retry, navegação por abas,
reprodução com pausa/velocidade/câmera, recarga durante a luta e conclusão em 2×
sem antecipar a liberação do próximo desafio. Falha ao abrir um replay mantém
os controles desabilitados e não reproduz a partida anterior. O mapa preserva
as quatro entradas, a plataforma navegável, o fosso e a animação ambiente.

O combate visual usa o simulador e o projetor de produção, com personagens de
teste isolados. A HUD usa respostas de API de teste identificadas; o fluxo HTTP
foi exercitado separadamente com PostgreSQL real. As evidências não representam
uma sessão pública autenticada nem uma matriz de todas as classes, gêneros e
combinações de equipamento. A combinação NativeHD verificada desenhou caminhada
e ataque com todos os três equipamentos, sem omissões; console e HTTP ficaram
sem erros nas rodadas visuais finais. Skins exclusivas permanecem pendentes.

## Suíte geral: resultado e comparação com a base

`npm test` terminou com **exit 1**. A etapa legada executou todos os **493
arquivos**, com **444 aprovados e 49 falhas no log original**. Das 49 falhas:

- **44 foram reproduzidas na main**, com os mesmos casos e erros.
- **5 eram regressões no empacotamento desta alteração e foram corrigidas**;
  os 24 testes dos cinco arquivos passaram depois da correção.
- **Nenhuma diferença nova ficou sem resolução** nas comparações realizadas.

A rodada geral não foi repetida por inteiro após a correção do empacotamento;
foram repetidos os consumidores afetados e as verificações finais do módulo.
Portanto, não se declara a suíte geral verde.

Cada arquivo com falha foi executado individualmente na base. A comparação
considerou casos, mensagens de erro, valores obtidos/esperados e stack,
normalizando apenas caminhos dos checkouts, duração e memória dos processos.
Índices e exports ignorados de wardrobe foram materializados a partir dos
arquivos do próprio commit base para igualar a preparação. Nenhum arquivo
rastreado do checkout base foi alterado.

### Falhas preexistentes confirmadas

Todos os nomes abaixo ficam em `tests/`:

- `akainu-combat.test.cjs`
- `attribute-rules.test.cjs`
- `boss-dungeons.test.cjs`
- `captain-hd.test.cjs`
- `character-status-avatar.test.cjs`
- `class-weapons-batch-1.test.cjs`
- `class-weapons-batch-2.test.cjs`
- `class-weapons-remaining.test.cjs`
- `coby-game-consumers.test.cjs`
- `east-blue-modular-render.test.cjs`
- `equipment-56.test.cjs`
- `equipment-durability.test.cjs`
- `haki-system.test.cjs`
- `hoya-system.test.cjs`
- `hud-standardization.test.cjs`
- `hud-telemetry-display.test.cjs`
- `map-physics-audit.test.cjs`
- `new-islands.test.cjs`
- `paper-doll-motion.test.cjs`
- `phoenix-hurt.test.cjs`
- `pr394-battle-branches.test.cjs`
- `progression-hud-balance.test.cjs`
- `rank-c-art.test.cjs`
- `render-hot-path.test.cjs`
- `rework-eighth-world-bundle.test.cjs`
- `rework-eleventh-world.test.cjs`
- `rework-exact-boots-gloves.test.cjs`
- `rework-focus-glove-coverage.test.cjs`
- `rework-independent-lateral-appearance.test.cjs`
- `rework-lateral-boot-backing.test.cjs`
- `rework-ninth-world-bundle.test.cjs`
- `rework-ordered-world-bundle.test.cjs`
- `rework-pistol114-south-core.test.cjs`
- `rework-punch-coat172-sleeves.test.cjs`
- `rework-seventh-world-bundle.test.cjs`
- `rework-starter-coat.test.cjs`
- `rework-technology-south-gloves.test.cjs`
- `rework-tenth-world-bundle.test.cjs`
- `rework-wardrobe-map-action.test.cjs`
- `rework-world-submitted-head-fits.test.cjs`
- `skypiea-expansion.test.cjs`
- `sword-compendium.test.cjs`
- `visual-completo-luffy-game.test.cjs`
- `weekly-boss-battle.test.cjs`

### Regressões de empacotamento corrigidas

A adição do mapa passou a usar uma variável na lista de módulos. Consumidores
existentes extraem listas literais do AST do builder e não conheciam essa
variável. A correção preservou as listas explícitas, sem mudar as asserções.
Os cinco arquivos abaixo passaram na nova execução, totalizando 24/24 testes:

- `alabasta-living-package.test.cjs`
- `alubarna-living-integration.test.cjs`
- `east-blue-modular-pages.test.cjs`
- `kingdom-war-pages.test.cjs`
- `loguetown-living-integration.test.cjs`

### Integração de autenticação preexistente, separada da contagem acima

A execução anterior de `tests/integration/server-auth-privileges.test.mts`
falhou com `permission denied for table account_referrals`, em
`takeWelcomeBoost`. O mesmo erro foi reproduzido na base `042d6b12`, na mesma
instrução de atualização de `welcome_delivered_at`. Essa falha não faz parte
dos 49 arquivos legados. O teste de permissões específico do Coliseu passou
com um runtime recém-provisionado e sem privilégios de administração.

## Reprodução e ativação

Os comandos de build, testes e navegador estão em
[LIGA-DO-COLISEU.md](LIGA-DO-COLISEU.md#verificação-e-implantação). O workflow
`coliseu-ranked.yml` reúne os gates do módulo para futuras revisões no GitHub.
Ativar o módulo exige migração 0114, backend correspondente e frontend
correspondente; um build local não altera o ambiente público.
