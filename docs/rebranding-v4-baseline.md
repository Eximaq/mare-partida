# Rebranding V4 — comparação com a base

Esta nota registra falhas anteriores à mudança visual. Não declara a suíte geral aprovada e não substitui os checks do commit final do [PR #445](https://github.com/Eximaq/mare-partida/pull/445).

## Revisões comparadas

- Base: `392b6b38d3b4696b0731d32b1b2bb46a822f2b7d`.
- Primeira revisão auditada no CI: `131e3747f71d471f18a4906d895159560acbbea1`.
- Head final do PR #440: `0d9643ce8c6b3d7b97fd10b85951db735c883e58`.
- O head do PR #440 e a base têm a mesma árvore Git: `b2fc543302c4329c974c09471f5d7b1db0623c97`, com diff vazio. Os jobs dessa revisão foram usados como evidência do mesmo conteúdo, sem atribuí-los ao SHA do merge.

## Suítes locais

Foundation completa: **294 testes, 286 aprovados e oito falhas**. Os oito casos foram repetidos em uma cópia isolada da base: quatro expectativas antigas de catálogo, um mock que não prevê a consulta territorial, uma comparação de patrulha aleatória, uma posição de impacto de chefe e uma expectativa de defesa. Os arquivos relevantes de domínio e teste eram idênticos. Nenhuma regra foi modificada para alterar esses resultados.

Legado completo: **417 de 470 arquivos aprovados na execução inicial**. Os 53 resultados restantes foram investigados individualmente:

| Classificação inicial | Arquivos | Verificação |
| --- | ---: | --- |
| Falhas anteriores | 34 | Mesmo caso reproduzido na base isolada. |
| Configuração de raiz de código/assets | 18 | Todos passaram na branch com as raízes e fixtures corretas. Seis também foram repetidos com sucesso na base com a configuração corrigida. |
| Encerramento por recursos | 1 | Passou isoladamente na branch e na base. |

Os resultados das repetições não foram apresentados como uma nova execução integral. A divergência de scripts de `ui-preview.html`, incluída nas 34 falhas anteriores, foi posteriormente corrigida pela sincronização da prévia com o jogo, e seu teste passou. Os demais erros de domínio não foram corrigidos pelo rebranding.

## Evidências de CI com conteúdo exato da base

| Grupo | Revisão auditada | Execução da base ou da árvore idêntica | Falha comum observada |
| --- | --- | --- | --- |
| Foundation | [run 47267740467](https://github.com/Eximaq/mare-partida/actions/runs/47267740467) | [run 47258922432](https://github.com/Eximaq/mare-partida/actions/runs/47258922432) | Mesmos oito testes; smoke do catálogo 253/252; timeout de pixels do lobby compartilhado. |
| Akainu completo | [run 47267740412](https://github.com/Eximaq/mare-partida/actions/runs/47267740412) | [run 47258797044](https://github.com/Eximaq/mare-partida/actions/runs/47258797044) | Mesma Foundation; carregamento do personagem falha antes de alcançar a janela semanal. |
| Personagem | [run 47267740410](https://github.com/Eximaq/mare-partida/actions/runs/47267740410) | [run 47258796802](https://github.com/Eximaq/mare-partida/actions/runs/47258796802) | Expectativa do campo de olhos, pixels de animação e quatro expectativas de catálogo de armas. |
| Vila Dawn | [run 47267740421](https://github.com/Eximaq/mare-partida/actions/runs/47267740421) | [run 47258922439](https://github.com/Eximaq/mare-partida/actions/runs/47258922439) | VM do teste sem `setTimeout`. |
| Arlong Park | [run 47267740732](https://github.com/Eximaq/mare-partida/actions/runs/47267740732) | [run 47258922389](https://github.com/Eximaq/mare-partida/actions/runs/47258922389) | `rules_hash` e retorno do cenário. |
| Loguetown | [run 47267740714](https://github.com/Eximaq/mare-partida/actions/runs/47267740714) | [run 47258922382](https://github.com/Eximaq/mare-partida/actions/runs/47258922382) | `rules_hash` e leitura de pixels com largura zero. |
| Masmorra de Chefes | [run 47267740776](https://github.com/Eximaq/mare-partida/actions/runs/47267740776) | [run 47258922447](https://github.com/Eximaq/mare-partida/actions/runs/47258922447) | Snapshot de colunas, operação SQL de timestamp e perfil de combate. |
| Boss semanal | [run 47267740445](https://github.com/Eximaq/mare-partida/actions/runs/47267740445) | [run 47258922498](https://github.com/Eximaq/mare-partida/actions/runs/47258922498) | Asserções de dano e mesma operação SQL. |
| Marineford | [run 47267740733](https://github.com/Eximaq/mare-partida/actions/runs/47267740733) | [run 47258922471](https://github.com/Eximaq/mare-partida/actions/runs/47258922471) | Snapshot de campos de boost e comparação SQL de timestamp. O job de navegação passou na revisão auditada. |
| Chefes das masmorras | [run 47267740451](https://github.com/Eximaq/mare-partida/actions/runs/47267740451) | [run 47258797079](https://github.com/Eximaq/mare-partida/actions/runs/47258797079) | Perfil `attackSec` e paridade da prévia; 30/32 testes em ambas as execuções. |
| Vila Syrup | [run 47267740617](https://github.com/Eximaq/mare-partida/actions/runs/47267740617) | [migração 47258922600](https://github.com/Eximaq/mare-partida/actions/runs/47258922600), [browser 47258796452](https://github.com/Eximaq/mare-partida/actions/runs/47258796452) | Lista de migrações defasada e ordem de profundidade do cenário. |
| Impel Down | [run 47267740430](https://github.com/Eximaq/mare-partida/actions/runs/47267740430) | [run 47258922358](https://github.com/Eximaq/mare-partida/actions/runs/47258922358) | Expectativa de uma caixa de marco versus zero. Compatibilidade de saves e navegação passaram antes dessa falha. |
| Baratie | [run 47267740763](https://github.com/Eximaq/mare-partida/actions/runs/47267740763) | [run 47258922361](https://github.com/Eximaq/mare-partida/actions/runs/47258922361) | Snapshot de `rules_hash`; navegação desktop/mobile passou na revisão auditada. |
| Arquipélagos finais | [run 47267740703](https://github.com/Eximaq/mare-partida/actions/runs/47267740703) | [run 47258922427](https://github.com/Eximaq/mare-partida/actions/runs/47258922427) | `rules_hash` e timeout de preparação do monstro de Thriller Bark. |
| Deserto de Alabasta | [run 47267740422](https://github.com/Eximaq/mare-partida/actions/runs/47267740422) | [run 47258922428](https://github.com/Eximaq/mare-partida/actions/runs/47258922428) | Lista de migrações, ataque 305/310 e expectativa de arte antiga no cenário. |
| Enies Lobby — navegador | [run 47275113105](https://github.com/Eximaq/mare-partida/actions/runs/47275113105) | [run 47258796436](https://github.com/Eximaq/mare-partida/actions/runs/47258796436) | Mesmo timeout aguardando a preparação do monstro Fukurou em `enies-lobby-browser.cjs:65`, antes de viajar. |

No run de Enies Lobby `47275113105`, a correção da paridade da prévia também permitiu avançar ao teste SQL, que encontrou o snapshot antigo de `rules_hash`. Esse caso não foi apresentado como uma reprodução SQL do run da base, pois ali a etapa anterior impediu sua execução. O teste de integração, os catálogos de mundo, o domínio do servidor e as migrações envolvidos são idênticos aos da base; nenhuma dessas fontes pertence à alteração visual.

Outras falhas anteriores têm reprodução local ou comparação dos arquivos exatos: Haki espera chance próxima de 5% embora a regra vigente seja 2,5%; a VM da telemetria não define `clearTimeout`; testes de criação/facção usam seletores ou textos anteriores à rotulagem atual. Essas regras, a telemetria e a criação do personagem não foram alteradas.

## Separação dos ajustes de apresentação

Falhas introduzidas pela mudança de composição são tratadas no próprio PR. Exemplos: testes passam a abrir detalhes recolhidos antes de ler seu conteúdo; a grade do inventário é avaliada como linhas compactas de células quadradas; o comparativo aguarda a medição do `ResizeObserver` antes de comparar a HUD fixa.

As fixtures de Talentos, Prisão e telas sociais passaram a reconhecer apenas a leitura exata de Guerra dos Reinos do personagem de teste. As fixtures sociais também carregam o CSS real do cliente de conta na ordem usada pelo gateway. Não foram adicionados cliques forçados, ocultação artificial de controles ou compras em contas reais.

Os testes específicos de navegador continuam exigindo seleção, comandos, custos, cancelamento, preservação de dados e acesso às ações. A workflow **Rebranding V4 — janelas internas** salva capturas dos componentes reais; seus resultados finais e os ajustes geométricos devem ser conferidos no commit final do PR.
