# Acessórios e conjuntos por classe

O catálogo acrescenta **30 acessórios nos IDs 276–305**, distribuídos em dez conjuntos de três peças: um colar (`necklace`), um anel (`ring`) e um acessório (`charm`). São três conjuntos Raros, três Épicos, três Lendários e um Supremo. Há exatamente **um modelo Supremo por slot**.

Os três slots já existiam e não alteram a projeção visual do personagem. A expansão mantém os cinco acessórios anteriores e as oito famílias de vestimentas. Todas as sete classes têm pelo menos um conjunto favorecido; essa indicação orienta a escolha de atributos e bônus, **sem restringir quem pode equipar**.

As fontes das regras são [`item-catalog.js`](../item-catalog.js), [`equipment-sets.js`](../equipment-sets.js), [`forge-system.js`](../forge-system.js) e [`character-system.js`](../character-system.js). A documentação dos conjuntos de roupas permanece em [Conjuntos e mercado](CONJUNTOS-E-MERCADO.md). As artes próprias, a transferência com desconto, a comparação por fontes e a avaliação de balanceamento estão em [Inventário e Forja — expansão de acessórios](INVENTARIO-E-FORJA-ACESSORIOS.md).

## Antes e depois

Antes da expansão, os três slots reuniam somente cinco modelos, sem acessórios Épicos, Lendários ou Supremos nativos:

| ID | Nome anterior preservado | Slot | Raridade nativa |
|---:|---|---|---|
| 10 | Amuleto das Correntes | Acessório | Incomum |
| 11 | Pingente de Madrepérola | Acessório | Raro |
| 20 | Colar das Marés | Colar | Incomum |
| 27 | Anel de Coral Cinzento | Anel | Incomum |
| 28 | Anel da Caldeira | Anel | Raro |

A contagem é de modelos do catálogo, não de instâncias possuídas ou de raridades modificadas em equipamentos antigos.

| Slot | Modelos antes | Raros novos | Épicos novos | Lendários novos | Supremos novos | Modelos depois |
|---|---:|---:|---:|---:|---:|---:|
| Colar | 1 | 3 | 3 | 3 | 1 | 11 |
| Anel | 2 | 3 | 3 | 3 | 1 | 12 |
| Acessório | 2 | 3 | 3 | 3 | 1 | 12 |
| **Total** | **5** | **9** | **9** | **9** | **3** | **35** |

| Raridade nativa | Antes | Adicionados | Depois |
|---|---:|---:|---:|
| Incomum | 3 | 0 | 3 |
| Raro | 2 | 9 | 11 |
| Épico | 0 | 9 | 9 |
| Lendário | 0 | 9 | 9 |
| Supremo | 0 | 3 | 3 |
| **Total** | **5** | **30** | **35** |

## Famílias e bônus reais

Os conjuntos de acessórios ativam marcos **2/3 e 3/3 cumulativos**. A terceira peça mantém o bônus de duas peças e acrescenta o segundo efeito. As roupas continuam com os marcos 2/7, 4/7 e 7/7 e contagem independente.

| Conjunto | IDs | Raridade | Classe favorecida | Com 2 peças | Acréscimo com 3 peças |
|---|---|---|---|---|---|
| Passos de Sabaody | 276–278 | Raro | Assassino | +2% de Destreza | +3% de velocidade de ataque |
| Punhos de Dressrosa | 279–281 | Raro | Lutador | +2% de Força | +3% de Vida máxima |
| Ecos de Skypiea | 282–284 | Raro | Mago | +2% de Inteligência | +3% de dano elemental |
| Mira de Water Seven | 285–287 | Épico | Atirador | +3% de Destreza | +4% no multiplicador de dano crítico |
| Núcleo de Enies Lobby | 288–290 | Épico | Ciborgue | +3% de Vitalidade | +4% de defesa |
| Bênção de Ryugu | 291–293 | Épico | Curandeiro | +3% de Espírito | +4% de cura |
| Voto de Wano | 294–296 | Lendário | Espadachim | +4% de Força | +5% de dano físico |
| Sombra de Thriller Bark | 297–299 | Lendário | Assassino | +4% de Destreza | +5% no multiplicador de dano crítico |
| Sabedoria de Ohara | 300–302 | Lendário | Mago | +4% de Inteligência | +5% de dano elemental |
| Legado de Joy Boy | 303–305 | Supremo | Lutador | +5% de Força | +5% de Vida máxima |

Os percentuais de Força, Destreza, Vitalidade, Inteligência e Espírito entram nos atributos antes de o personagem derivar dano, defesa, recursos, velocidade e cura. Os efeitos do terceiro marco são aplicados à derivação correspondente. Limites e arredondamentos finais continuam no sistema de atributos.

O bônus de conjunto de dano crítico aumenta o **multiplicador** do golpe crítico; não aumenta sua chance. A assinatura individual `crit`, descrita abaixo, aumenta a **chance de crítico**. Cura também afeta a regeneração da bênção do curandeiro, conforme a regra compartilhada existente.

Somente instâncias equipadas no slot correto contam. A associação é determinada pelo ID canônico, sem confiar em um `setId` enviado pelo cliente. Peças no inventário, slots incorretos, frutas, pérolas e uma mesma instância repetida não completam conjuntos. Duas peças de uma família e uma de outra ativam somente o marco de duas peças da primeira. Roupas e acessórios podem conceder seus bônus ao mesmo tempo.

## Relação completa das novas peças

“Assinatura” é a linha de atributo extra garantida **ao gerar o item ou reforjar todos os atributos**. Seu valor depende da geração; não é um bônus de valor fixo. A reforja individual permite trocar essa linha deliberadamente.

| ID | Item | Slot | Raridade | Assinatura | Classe favorecida |
|---:|---|---|---|---|---|
| 276 | Colar do Salto de Sabaody | Colar | Raro | Destreza | Assassino |
| 277 | Anel da Sombra dos Manguezais | Anel | Raro | Chance de crítico | Assassino |
| 278 | Vivre Card do Fugitivo | Acessório | Raro | Energia | Assassino |
| 279 | Colar do Gladiador de Dressrosa | Colar | Raro | Vitalidade | Lutador |
| 280 | Anel do Rei do Coliseu | Anel | Raro | Força | Lutador |
| 281 | Medalhão da Arena Corrida | Acessório | Raro | Vida | Lutador |
| 282 | Colar das Nuvens de Skypiea | Colar | Raro | Espírito | Mago |
| 283 | Anel do Sino de Shandora | Anel | Raro | Inteligência | Mago |
| 284 | Dial do Sopro Celeste | Acessório | Raro | Energia | Mago |
| 285 | Colar do Atirador de Water Seven | Colar | Épico | Energia | Atirador |
| 286 | Anel da Mira Ferroviária | Anel | Épico | Chance de crítico | Atirador |
| 287 | Luneta do Trem Oceânico | Acessório | Épico | Destreza | Atirador |
| 288 | Colar do Aço de Enies Lobby | Colar | Épico | Vida | Ciborgue |
| 289 | Anel do Núcleo Mecânico | Anel | Épico | Vitalidade | Ciborgue |
| 290 | Regulador de Energia de Enies Lobby | Acessório | Épico | Energia | Ciborgue |
| 291 | Colar das Pérolas de Ryugu | Colar | Épico | Espírito | Curandeiro |
| 292 | Anel do Palácio das Marés | Anel | Épico | Inteligência | Curandeiro |
| 293 | Talismã da Árvore Eva | Acessório | Épico | Vida | Curandeiro |
| 294 | Colar do Juramento de Wano | Colar | Lendário | Vitalidade | Espadachim |
| 295 | Anel das Duas Lâminas | Anel | Lendário | Força | Espadachim |
| 296 | Omamori do Voto de Wano | Acessório | Lendário | Energia | Espadachim |
| 297 | Colar da Névoa de Thriller Bark | Colar | Lendário | Destreza | Assassino |
| 298 | Anel do Passo Sem Sombra | Anel | Lendário | Chance de crítico | Assassino |
| 299 | Relógio da Meia-Noite de Thriller Bark | Acessório | Lendário | Espírito | Assassino |
| 300 | Colar da Árvore do Conhecimento | Colar | Lendário | Energia | Mago |
| 301 | Anel dos Arqueólogos de Ohara | Anel | Lendário | Inteligência | Mago |
| 302 | Fragmento do Saber de Ohara | Acessório | Lendário | Espírito | Mago |
| 303 | Colar dos Tambores da Libertação | Colar | Supremo | Vitalidade | Lutador |
| 304 | Anel do Riso do Amanhecer | Anel | Supremo | Força | Lutador |
| 305 | Relicário da Vontade de Joy Boy | Acessório | Supremo | Vida | Lutador |

Cada definição tem `fixedRarity:true`, `recommendedClass`, `signatureStat`, `extraPool` e uma descrição de sua especialidade. Não há `requiredClass`. As dez famílias cobrem Assassino, Lutador, Mago, Atirador, Ciborgue, Curandeiro e Espadachim.

## Geração, potencial e reforja

A assinatura ocupa **uma das linhas e parte do orçamento normal de extras**. Não acrescenta uma linha gratuita nem aumenta `generation.extraBudget`. As demais linhas são sorteadas sem repetição entre as opções da peça.

| Raridade | Linhas geradas por novo acessório | Opções em `extraPool` |
|---|---:|---:|
| Raro | 3 | 4 |
| Épico | 4 | 5 |
| Lendário | 5 | 6 |
| Supremo | 6 | 7 |

A opção adicional mantém alternativas para a reforja individual. A reforja completa preserva o potencial e redistribui o orçamento existente, garantindo novamente a assinatura. A reforja individual segue as regras normais de pontos, atributos já ocupados e limites, podendo substituir inclusive a assinatura. A escolha permanece ao salvar e recarregar: a normalização não sorteia novamente extras já existentes nem restaura a assinatura removida.

O tratamento da assinatura é restrito às novas definições. Modelos anteriores mantêm sua seleção histórica de extras e sequência de sorteios. Os novos acessórios usam as receitas e os custos existentes de fusão, reforja e aprimoramento. A melhoria de transferência incluída nesta atualização desconta os níveis de fortalecimento já presentes no destino, conforme a [regra documentada](INVENTARIO-E-FORJA-ACESSORIOS.md#transferência-com-desconto).

A fusão continua consumindo seis equipamentos da mesma raridade e produzindo uma peça básica na raridade seguinte, no menor nível dos materiais. Como colar, anel e acessório não possuem modelos Comuns, esses três resultados usam os moldes históricos de raridade variável: Colar das Marés (20), Anel de Coral Cinzento (27) e Amuleto das Correntes (10). A escala reduzida da família básica e os custos existentes permanecem; não são criados IDs nem alteradas definições anteriores. A prévia da Forja mostra o nome e a raridade desse resultado antes da confirmação.

Usar peças de conjunto como materiais não transfere o conjunto ao resultado. A fusão não fabrica os modelos novos de raridade fixa nem libera os Lendários e Supremos reservados para obtenção especial. Armas continuam seguindo o molde Comum da classe, e Lendário → Supremo permanece bloqueado. Materiais bloqueados, reservados, com pérolas ou vinculados a outro personagem são recusados. Quando algum material é vinculado ao próprio personagem, o resultado conserva esse vínculo; equipamentos vinculados à conta não são elegíveis.

As bases não multiplicadas dos novos modelos são iguais por slot em todas as raridades:

| Slot | Ataque base | Defesa base | Vida base |
|---|---:|---:|---:|
| Colar | 3 | 1 | 7 |
| Anel | 2 | 1 | 11 |
| Acessório | 3 | 0 | 10 |

Esses valores não elevam os máximos e pisos que o catálogo anterior já estabelecia para os três slots em `qualityFloors`. Não foram acrescentados atributos intrínsecos nas definições; a especialização vem dos extras e conjuntos. Os multiplicadores de raridade, nível, potencial e aprimoramento continuam centralizados na forja. Os equipamentos antigos não recebem aumento de base pela inclusão dos modelos novos.

## Obtenção e restrições de drop

| Itens novos | Política do catálogo | Aquisição nesta expansão |
|---|---|---|
| Raros, IDs 276–284 | `normalDrop:true` | Entram nos pools Raros existentes de caçada e caixas compatíveis. |
| Épicos, IDs 285–293 | `normalDrop:true` | Entram nos pools Épicos existentes de caçada e caixas compatíveis, incluindo a caixa épica de masmorra. |
| Lendários, IDs 294–302 | `normalDrop:false` | Excluídos do drop comum e das caixas aleatórias. Obtenção especial ainda não definida. |
| Supremos, IDs 303–305 | `normalDrop:false` | Excluídos do drop comum e das caixas aleatórias. Obtenção especial ainda não definida. |

O filtro é aplicado em `forge-system.js:normalLoot`, `reward-items.js:openBox` e `boss-dungeon-system.js:openEpicBox`. Cliente e servidor consomem essas mesmas funções e definições. A flag pertence ao catálogo; não é uma preferência enviada na instância do jogador.

As chances gerais de obter equipamento e de sortear cada raridade permanecem as existentes. A inclusão dos modelos Raros e Épicos amplia as opções dentro de cada pool: isso redistribui a chance entre modelos, sem aumentar a quantidade total de equipamentos concedidos. Os drops de Lendários que já existiam mantêm suas regras; a exclusão é dos novos acessórios assinalados.

O nível de um item obtido segue sua fonte: o drop normal mantém o limite da faixa do mapa, as caixas de login usam o nível do personagem e a caixa épica de masmorra mantém o nível da própria caixa. Não há nível mínimo adicional por nome de acessório.

Não foram criadas receitas, moedas, custos ou recompensas especiais para os novos Lendários e Supremos. A síntese de fragmentos continua restrita a armas e a fusão Lendário → Supremo permanece desabilitada. Cadastrar um modelo e seu conjunto não implica disponibilizá-lo como recompensa.

## Aparência, apresentação e persistência

Cada um dos 30 acessórios tem uma arte própria de inventário, exportada como WebP lossless RGBA de 128×128 em `assets/ui/accessory-sets/`. O pacote ocupa 475.336 bytes, aproximadamente 464 KiB. As referências visuais foram os ícones aprovados dos slots existentes; os novos objetos têm desenhos individuais. Originais e recibos de geração permanecem em `art-source/accessory-sets/`.

O proprietário aprovou explicitamente as 30 artes de acessórios e as cinco pérolas de Força em 14/12/2026. Os dois manifestos e suas entradas mantêm `approved:true` e `productionEnabled:true`; o registro foi regenerado pelo comando normal, sem opções de revisão. A [prévia local](preview-acessorios.html) reúne os 30 itens e dez conjuntos, além do antes/depois das cinco pérolas de Força que receberam o símbolo de punho. O [documento de integração](INVENTARIO-E-FORJA-ACESSORIOS.md#artes-e-estado-de-aprovação) registra os dois pacotes e suas ferramentas.

Essas imagens são ícones de inventário. Não foram acrescentadas camadas, sprites ou animações ao personagem: colar, anel e acessório continuam sem alterar a seleção visual do renderer V6.

Inventário, mercado e tooltips usam o mesmo componente de conjuntos das roupas, com progresso de três peças, lista expansível, marcos ativos/inativos e indicação da classe favorecida. A inspeção pública continua sem afirmar quantas peças o outro personagem equipou quando o perfil não fornece os slots necessários.

Os IDs 0–275 mantêm suas definições; os novos itens são anexados ao fim do catálogo. A lista passa de 276 para 306 definições, e o contrato compartilhado de inventário admite os novos IDs até 305. O hash do catálogo muda por causa da expansão. Os bônus de conjunto são derivados do equipamento atual, sem gravar aumentos permanentes nos atributos do save.

A amostra determinística de 1.053 gerações de equipamentos anteriores preserva seu hash de geração e atributos. Isso demonstra compatibilidade dessa amostra, não equivalência de força entre o catálogo antigo e o ampliado: completar os três slots com Épicos melhora atributos e sustentação em relação ao antigo conjunto misto Incomum/Raro. A fixture histórica limitada aos primeiros 276 IDs protege o cenário anterior; os resultados da expansão e da troca controlada estão na [avaliação de balanceamento](INVENTARIO-E-FORJA-ACESSORIOS.md#balanceamento-observado).

A compatibilidade do motor de combate e do inventário precisa ser verificada junto dos consumidores do servidor. Publicação estática e atualização do backend são etapas distintas: este documento descreve a implementação e não comprova que uma versão foi publicada ou ativada online.

## Verificação recomendada

Os comandos abaixo são verificações a executar; sua presença nesta documentação não declara que passaram nesta versão.

```bash
node --test tests/accessory-catalog.test.cjs tests/accessory-fusion.test.cjs tests/accessory-sets.test.cjs tests/accessory-battle-compat.test.cjs tests/equipment-sets.test.cjs tests/equipment-potential.test.cjs tests/equipment-distribution.test.cjs tests/forge-system.test.cjs tests/reward-items.test.cjs
node --import tsx --test tests/foundation/accessory-inventory-contract.test.mts tests/foundation/accessory-sets-server.test.mts tests/foundation/equipment-sets-server.test.mts tests/foundation/original-character-rules.test.mts tests/foundation/current-game-catalog.test.mts
node tests/equipment-sets-browser.cjs
git diff --check
```

As regressões cobrem identidade dos itens anteriores, geração e atributos legados, assinatura e orçamento dos novos extras, normalização/reload, filtros de drop e caixas, contagem de peças, efeitos reais por classe, coexistência com vestimentas, contrato de inventário/armazenamento e compatibilidade de combate. A verificação de navegador deve incluir os estados 1/3, 2/3 e 3/3 e viewport estreito.

Para validar o pacote estático, executar também `python tools/build_pages.py --static-demo`, `python tests/production_pages_test.py` e `python tests/loading_catalog_test.py`. Confirmar separadamente os resultados do build, os checks do commit e o workflow de publicação antes de declarar a versão disponível.
