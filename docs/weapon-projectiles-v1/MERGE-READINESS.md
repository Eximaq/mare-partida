# Preparação do PR #531 para merge — 11/12/2026

O proprietário solicitou deixar o PR #531 pronto para merge. Esta preparação integra a main `ada5b32b5190017be9e6cdc4fd8285aef6dfd710` à branch que estava em `57142120f65bbc07cddea4663b9b3d72195c9438`, preservando ambos os históricos. Não executa merge na main nem implantação.

## Integração revisada

A main avançou 23 commits desde `b406c609` e passou a conter o remake original, a correção das habilidades secundárias, Poneglyph solo e o pipeline de atlas de criaturas. A comparação completa das subárvores Git identificou dez arquivos alterados pelos dois lados. As resoluções preservam essas mudanças e acrescentam os projéteis e a apresentação pública dos talentos.

- Renderer único no HTML e no build, com um início por desenho; iluminação, tint contínuo e preloads direcionais preservados.
- Posição e relógio confirmados para os talentos do jogador local, peers e replays. Campos ativos permanecem visíveis após cancelamento.
- As 346 tags externas de scripts de `ui-preview.html` coincidem com a produção, incluindo ordem e atributos. Foram acrescentados somente os quatro módulos novos do complemento.
- As habilidades secundárias livres e a entrada solo de Poneglyph permanecem como na main. Os testes incluem uma habilidade livre já pendente durante a atualização.
- O Docker inclui `talent-visuals.cjs`; o teste monta o runtime a partir dos manifests reais de empacotamento.

## Continuidade dos combates salvos

| Versão | rulesHash confirmado por importação |
| --- | --- |
| Main `ada5b32` | `65dc4cc0d736f39f0fcb3ff555535fb78883f3ea52ff012ab71b19938e5252ca` |
| Integração desta preparação | `5d3e8ee9bb2ecf618fb0e3f6799f29851163230c25a1d9fdc6221cc20f860f09` |

Dos 108 arquivos que participam da assinatura, somente `world-battle.cjs` difere da main. A exceção de atualização reconhece o predecessor exato antes da cadeia histórica de reprojeção. Um snapshot criado pelo runtime real da main, com habilidade secundária pendente, foi carregado pela integração: apenas a assinatura mudou, a segunda atualização foi idempotente e o combate retomou sem cobrar energia novamente.

## Verificações concluídas

| Conjunto | Resultado |
| --- | --- |
| Cliente, incluindo 22 testes de habilidades secundárias | 237/237 |
| Servidor focado, incluindo a migração da main atual | 138/138 |
| Runtime, regras e empacotamento | 21/21 |
| `npm test`: Foundation | 248/248 |
| `npm test`: arquivos legados | 119/119 |
| Paridade da prévia e integração dos módulos | 5/5 |
| Build de shared/servidor e typecheck | Aprovados |
| Chromium do remake, 1280×900 e 390×844 | 171 atlas, 85 consumidores e oito ancoragens; sem falhas |
| Chromium do complemento, nos mesmos viewports | 16 armas, 12 extras e nove talentos públicos; sem falhas |

O comando completo `npm test` terminou com código 0. O runner legado mantém seu harness de navegador separado, como na main. Os conjuntos têm sobreposição. Os relatórios de navegador desta preparação estão em `merge-remake-browser-validation.json` e `merge-extra-browser-validation.json`. Os hashes e os resultados finais consolidados estão em `merge-readiness-validation.json`. As seis falhas antigas listadas na etapa anterior foram reavaliadas contra a main atual; esse conjunto passou em 17/17 após recuperar seus inputs autênticos.

Foram recuperados 98 inputs originais ausentes, totalizando 39.624.987 bytes, todos conferidos contra os blobs da main nas duas árvores. Os 13 arquivos de teste que dependiam deles passaram em 41/41 testes na integração e na main. Esses inputs já pertencem à main e não integram o diff deste PR.

## Limites do ambiente e checks remotos

O build do cliente foi executado com o pipeline atual da main e interrompeu na ausência de `assets/sprites-combat-v2/absalom/attack-east.png`. O inventário inicial do gerador encontrou 1.401 fontes exigidas, com 1.317 ausentes nesta cópia parcial. O pipeline foi preservado; não foram criados placeholders nem removidos gates para obter um resultado verde. Um checkout completo é necessário para concluir esse build.

Os 26 workflows de push consultados para a própria main `ada5b32` encerraram com falha; os jobs de foundation, Docker e navegador inspecionados retornaram zero etapas executadas. O mesmo comportamento já ocorria no head anterior do PR. A causa específica não foi confirmada e nenhuma regra de CI foi relaxada.

A mudança de estado do PR para Ready for review atende à solicitação expressa do proprietário. Ela não representa aprovação dos checks remotos, validação de combate autenticado entre duas contas, benchmark de FPS ou deploy de produção. Para a revisão final, use os checks do novo head e um checkout completo com os comandos de build e testes registrados na implementação.
