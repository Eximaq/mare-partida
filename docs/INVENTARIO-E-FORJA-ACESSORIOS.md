# Inventário e Forja — expansão de acessórios

Este documento reúne as adições relacionadas à expansão de 30 acessórios. O catálogo completo, as assinaturas individuais, os dez conjuntos e as regras de obtenção estão em [Acessórios e conjuntos](ACESSORIOS-E-CONJUNTOS.md). Cada conjunto favorece uma classe, sem exclusividade de uso.

## Estado do escopo

| Adição | Estado nesta branch |
|---|---|
| 30 acessórios e dez conjuntos | Implementados nos IDs 276–305; os cinco modelos anteriores permanecem. |
| Artes dos acessórios e símbolo nas pérolas de Força | 35 artes aprovadas pelo proprietário em 14/12/2026 e integradas ao registro normal de ícones. |
| Transferência com desconto | Implementada na regra compartilhada, na Forja e na confirmação. |
| Comparação por seis fontes | Implementada como prévia contextual, incluindo os benefícios territoriais permanentes expostos pelo servidor; paridade e soma das fontes cobertas por regressões. |
| Retirada de vários itens do armazém | Implementada no cliente e no contrato autoritativo, com seleção entre páginas, movimentação atômica e capacidade calculada após compactar pilhas. |
| Empilhamento de Akumas iguais | Implementado com conservação de quantidade, vínculo e reserva; equipar retira apenas uma unidade e cria uma identidade separada quando necessário. |

Esta relação não declara merge, publicação de Pages ou atualização do backend. São etapas distintas da implementação e da revisão artística.

## Artes e estado de aprovação

| Pacote | IDs | Formato | Quantidade | Tamanho dos WebPs |
|---|---|---|---:|---:|
| Acessórios de conjuntos | 276–305 | WebP lossless, RGBA, 128×128 | 30 | 475.336 bytes, aproximadamente 464 KiB |
| Pérolas de Força com punho | 33–37 | WebP lossless, RGBA, 128×128 | 5 | 74.896 bytes, aproximadamente 73 KiB |

Os acessórios têm desenhos individuais baseados no estilo dos ícones aprovados existentes. As pérolas de Força recebem um símbolo de punho para identificar o atributo; seus níveis e bônus permanecem iguais. As molduras de raridade são desenhadas pela interface, não incorporadas à arte. Não há alteração visual no personagem ao equipar colar, anel ou acessório.

Os originais e recibos ficam em `art-source/accessory-sets/` e `art-source/strength-pearls/`. As exportações ficam em `assets/ui/accessory-sets/` e `assets/ui/strength-pearls/`, com manifestos contendo proveniência, hashes e propriedades técnicas. O redimensionamento usa nearest-neighbor; a exportação WebP preserva os pixels RGBA da imagem final preparada.

O proprietário aprovou explicitamente os 30 acessórios e as cinco pérolas de Força em **14/12/2026**. Ambos os manifestos estão em `approved`, com **`approved:true` e `productionEnabled:true`** no pacote e nas entradas individuais. O registro foi regenerado com `python3 tools/build_item_art_registry.py`, sem `--accessory-review` ou `--strength-pearl-review`. Os WebPs aprovados conservam os hashes da prévia avaliada.

A [prévia local](preview-acessorios.html) é independente de serviços externos e reúne os 30 itens, dez conjuntos, a relação anterior de acessórios e o antes/depois das cinco pérolas de Força. Ferramentas responsáveis:

- [`tools/export_accessory_icons.py`](../tools/export_accessory_icons.py) e [`tools/export_strength_pearls.py`](../tools/export_strength_pearls.py): exportações e manifestos.
- [`tools/build_item_art_registry.py`](../tools/build_item_art_registry.py): resolução dos ícones por identidade do catálogo.
- [`tools/build_accessory_review.cjs`](../tools/build_accessory_review.cjs): construção da prévia.

## Transferência com desconto

Uma origem mais fortalecida transfere seu nível de aprimoramento ao destino. O destino recebe esse nível sem soma; a origem volta a +0. O custo agora desconta o fortalecimento já presente no destino:

**Total = custo acumulado até o fortalecimento da origem − custo acumulado até o fortalecimento do destino.**

Os dois termos usam o nível e a tabela canônica de aprimoramento do equipamento de origem. Usar a mesma escala evita que diferenças entre os níveis dos equipamentos produzam um desconto incorreto. Entram somente os passos bem-sucedidos; gastos de tentativas que falharam não são reconstruídos.

Exemplo com equipamento de origem de nível 1, fortalecido a +10, e destino já em +6:

| Parcela | Berry |
|---|---:|
| Integral de +0 até +10 | 192.500 |
| Desconto equivalente de +0 até +6 | −45.500 |
| **Total dos quatro passos de +6 até +10** | **147.000** |

A operação continua consumindo **uma Medalha de Transferência**. Origem e destino devem pertencer à mesma família; o destino precisa ter fortalecimento menor. Potencial, extras, pérolas, níveis e identidades continuam em cada peça. As regras de vínculo são preservadas: se a origem ou a medalha é vinculada ao personagem, o destino recebe esse vínculo. Um destino +0 mantém o custo integral anterior.

`forge-system.js` calcula o plano e executa a cobrança; cliente e servidor compartilham essa regra. A tela e `operation-summary.js` mostram integral, desconto e total antes da confirmação. O comando enviado ao servidor identifica as instâncias e a revisão da Forja; não aceita preço ou desconto calculado pelo cliente.

## Comparação contextual por seis fontes

`equipment-comparison.js` compara o item atual e o selecionado usando uma referência comum: o personagem com aquele slot vazio, mantendo os demais equipamentos. Cada fonte é acrescentada à anterior, nesta ordem:

| Fonte | Parcela atribuída |
|---|---|
| Base | Nível, raridade e condição atual da peça, sem as fontes seguintes. |
| Potencial | Escala da base pelo potencial salvo; não sorteia extras. |
| Aprimoramento (+) | Efeito do fortalecimento sobre a base e o potencial já aplicados. |
| Extras da reforja | Todas as linhas atuais, sejam originais ou reforjadas; o histórico anterior à reforja não é reconstruído. |
| Pérolas | Mudança causada pelas pérolas instaladas sobre os atributos do personagem. |
| Conjuntos | Bônus de conjunto acrescentados ou perdidos ao ocupar o slot com aquela peça. |

Os conjuntos que continuam ativos com o slot vazio já pertencem à referência. A última etapa mede somente a diferença provocada pela peça comparada. A soma dos incrementos recompõe a contribuição naquele slot, e a diferença entre as duas contribuições recompõe a mudança de poder do personagem.

Essa é uma decomposição em ordem fixa: interações, limites e arredondamentos pertencem à etapa em que aparecem. Não são seis pontuações independentes do personagem. Por exemplo, o potencial também influenciou o orçamento original de extras, mas os valores já sorteados são apresentados juntos na etapa de extras; não se inventa uma rolagem alternativa para atribuir esse histórico ao potencial.

A comparação é uma prévia permanente, sem efeitos temporários de combate. Mostra poder e atributos relevantes, pois uma troca pode melhorar um efeito sem mudar o número de poder. A prévia não grava atributos, não reforja itens e não substitui a validação autoritativa ao equipar.

No modo online, `combatPreview.territory` transporta explicitamente os percentuais de ataque, defesa, Vida e Energia que o servidor já aplica. As projeções usam o mesmo contexto nos dois lados, depois da derivação de atributos/equipamentos e antes dos talentos; o bônus de Vitalidade da tripulação também participa. Não se infere um multiplicador a partir de atributos finais, nem se usa o snapshot autoritativo apenas para o item atual. Mudanças territoriais invalidam o cache da comparação.

O campo territorial é opcional para preservar snapshots antigos; quando ausente, a prévia mantém o comportamento anterior, sem um benefício territorial informado. Ele é produzido pelo servidor e não é aceito como bônus em comandos do jogador. A regressão `tests/foundation/equipment-comparison-territory.test.mts` compara o `getDerived` real com a derivação autoritativa, incluindo talentos de valor fixo, tripulação e hierarquia, e verifica a soma das seis fontes.

## Balanceamento observado

A preservação de itens existentes e o poder das novas escolhas são verificações diferentes. A amostra determinística de **1.053 gerações anteriores**, incluindo atributos calculados, mantém o hash pré-expansão em `tests/accessory-catalog.test.cjs`. As definições anteriores e os pisos globais de geração foram preservados. Isso não significa que substituir um colar Incomum e dois acessórios Raros por três Épicos produza os mesmos atributos.

A fixture `tests/fixtures/prison-reference.cjs` mantém `catalogLimit:276` por padrão para proteger o cenário histórico de poções e masmorras. `catalogLimit:Infinity` permite medir a expansão. Congelar a fixture evita mudar a amostra inadvertidamente, mas **não comprova equivalência de balanceamento**. Como a fixture usa uma única sequência de sorteios para todos os slots, trocar modelos também pode mudar extras sorteados nas peças seguintes.

Foi feita uma comparação no motor real contra Akainu: Espadachim nível 180, potencial 70, aprimoramento +7, atributos na distribuição 55/25/20, sem fruta, talentos, compêndios ou tripulação. O perfil usa sorteio de equipamento com semente 422 e combate com semente 1. O trio novo é Mira de Water Seven, IDs 285–287. Valores arredondados na tabela:

| Cenário | Vida máxima | Defesa | Ataque | Regeneração de Vida/s | Vitória ativa | Poções de Vida na vitória | Sem atacar |
|---|---:|---:|---:|---:|---:|---:|---|
| Histórico: IDs 20, 28 e 11 nos três slots | 61.481 | 4.198 | 10.358 | 1.120 | 28,9 s | 1 | Derrota em 84 s |
| Expansão automática da fixture | 79.476 | 5.040 | 11.130 | 1.590 | 25,8 s | 0 | Vivo ao encerrar 180 s |
| Troca controlada: somente o trio novo, demais peças históricas intactas | 73.069 | 4.695 | 11.248 | 1.462 | 25,3 s | 0 | Vivo ao encerrar 180 s |

O caso controlado confirma ganho real de atributos e sustentação, além do efeito de mudar a sequência de sorteios da fixture. Retirar apenas os bônus de Destreza/dano crítico do trio não reduz a Vida máxima desse cenário; o ganho defensivo vem da composição dos itens e das regras existentes de raridade, atributos e extras. Sobreviver aos 180 segundos observados não prova sobrevivência indefinida.

A decisão desta expansão é manter as fórmulas existentes de raridade, combate e chefes, sem criar um limite defensivo exclusivo para os acessórios novos. A progressão de completar slots antes pouco atendidos é um ganho de poder assumido e deve ser acompanhada separadamente da regressão de saves e dos cenários históricos. Esses diagnósticos não representam a distribuição dos personagens em produção nem todos os sorteios possíveis.

## Verificações para a entrega integrada

Os comandos abaixo são verificações recomendadas; a lista não declara aprovação artística, sucesso de CI ou publicação:

```bash
node --test tests/accessory-catalog.test.cjs tests/accessory-sets.test.cjs tests/forge-transfer.test.cjs tests/forge-transfer-ui.test.cjs tests/equipment-comparison.test.cjs
node --import tsx --test tests/foundation/forge-transfer-discount.test.mts tests/foundation/equipment-comparison-territory.test.mts tests/foundation/accessory-inventory-contract.test.mts tests/foundation/accessory-sets-server.test.mts
npm run typecheck
npm test
git diff --check
```

Os cenários transacionais com banco estão em `tests/integration/server-forge-transfer.test.mts` e `tests/integration/server-fruit-item-stacks.test.mts`. As verificações de navegador estão em `tests/forge-transfer-client-browser.cjs`, `tests/inventory-comparison-browser.cjs` e `tests/warehouse-withdraw-browser.cjs`, incluindo desktop e viewports estreitos. Precisam ser executadas onde PostgreSQL isolado e Chromium estiverem disponíveis. As regras locais e os contratos têm cobertura de quantidade, capacidade após compactação, reserva em ambas as pontas, vínculo, falha de gravação e equipar uma unidade; a integração de banco acrescenta replay, troca parcial e mercado com entrega por Correio.

A geração da prévia local usa `node tools/build_accessory_review.cjs`. A revisão dos manifestos, o build estático, os checks do commit e a publicação precisam ser confirmados separadamente, respeitando o estado de aprovação visual.
