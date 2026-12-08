# Mercado em grade e conjuntos de equipamento

## Mercado

As ofertas usam uma grade responsiva de cartões. Cada cartão mantém o ícone do catálogo, nível ou rank, quantidade, nome, raridade, restrição de classe quando existente, moeda, preço, vendedor e prazo. O preço por unidade aparece em lotes; leilões distinguem compra imediata de proposta mínima.

Os filtros Todos, Venda direta e Leilões, busca, paginação e painel de detalhes continuam disponíveis. Selecionar um cartão abre os detalhes; compras e propostas continuam passando pelas ações e confirmações existentes. A seleção é acessível por teclado e mantém o foco após atualizar a grade.

## Conjuntos

O catálogo já contém oito famílias de sete peças: cabeça, torso, luvas, cinto, pernas, botas e capa. Os marcos são **2/7, 4/7 e 7/7**, sem criar uma oitava peça ou mudar índices, preços ou atributos individuais dos itens.

Os bônus dos marcos são **cumulativos**. A tabela mostra o acréscimo de cada marco, mantido enquanto a quantidade necessária estiver equipada.

| Conjunto | Catálogo | 2 peças | 4 peças | 7 peças |
|---|---|---|---|---|
| Corsário das Marés | 129–135 | +2% de ataque | +4% de velocidade de ataque | +6% de dano físico |
| Peregrino de Alabasta | 136–142 | +4% de Vida máxima | +5% de defesa | +6% de Vida máxima e +4% de defesa |
| Navegador Arcano | 143–149 | +4% de Energia máxima | +4% de dano elemental | +8% de regeneração de Energia e +3% de dano elemental |
| Almirante Carmesim | 150–156 | +3% de ataque | +5% de defesa | +8% de dano físico |
| Arauto das Tempestades | 157–163 | +4% de dano elemental | +4% de velocidade de ataque | +8% de dano elemental e +5% de Energia máxima |
| Maré Sagrada | 164–170 | +5% de Energia máxima | +6% de cura | +8% de Vida máxima e +5% de regeneração de Energia |
| Soberano da Grand Line | 171–177 | +4% de ataque | +8% no multiplicador de dano crítico | +8% de dano físico e +8% de dano elemental |
| Horizonte Final | 178–184 | +5% de Vida máxima | +5% de ataque | +10% de dano físico e +10% de dano elemental |

Ataque aumenta as bases física e elemental; o personagem continua usando a base correspondente à sua classe. Percentuais de ataque e de dano do mesmo tipo são somados antes de aplicar o multiplicador. Por exemplo, Horizonte Final completo acrescenta 15% às bases física e elemental, além dos 5% de Vida máxima. Limites e arredondamentos finais do jogo permanecem em vigor. O bônus de crítico multiplica o multiplicador existente; não aumenta a chance de crítico. Cura também afeta a regeneração da bênção do curandeiro.

Peças no inventário não contam. A associação usa o ID canônico do catálogo e o slot correto, ignorando um `setId` enviado na instância. As famílias ficam nas regras compartilhadas; as definições e o hash do catálogo publicado permanecem idênticos. Frutas, pérolas, aparências, slots errados e instâncias duplicadas não concedem bônus. Misturar famílias pode ativar os marcos correspondentes de mais de um conjunto.

## Apresentação

O detalhe do item no inventário e no mercado mostra o nome do conjunto, a quantidade equipada e todos os marcos. O tooltip usa uma versão compacta. A lista de sete peças é expansível; o resumo de conjuntos ativos aparece junto dos atributos do inventário. A inspeção pública de outro personagem mostra a composição e os requisitos, sem afirmar o progresso equipado: o perfil público não fornece todos os slots necessários à contagem.

As anotações de bônus usam fonte de leitura da interface, em itálico: cinza fosco quando bloqueadas e verde discreto quando ativas. Os textos “Ativo” e “Requer X peças” complementam a cor. Os dois estados mantêm contraste mínimo de 4,5:1 sobre o fundo do bloco.

## Integração e persistência

`equipment-sets.js` contém as regras compartilhadas. `forge-system.js` agrega os modificadores das peças equipadas; `character-system.js` os aplica antes da finalização dos atributos. A comparação de equipamento usa essa mesma derivação. `equipment-sets-ui.js` apresenta o progresso sem manter uma cópia dos efeitos.

Os bônus são recalculados ao equipar, retirar, trocar ou carregar o personagem. Não são gravados como atributos extras no save e não requerem migração de banco. O servidor usa a mesma derivação para os lutadores; o módulo está incluído no pacote Docker e nos hashes das regras. O hash exato do motor anterior à mudança é reconhecido para retomar combates existentes, preservando Vida, Energia, alvos, recargas e recompensas. Hashes desconhecidos continuam bloqueados.

A publicação estática inclui os novos módulos e estilos. A ativação online depende da atualização normal do processo do servidor com esse código; a publicação de Pages não atualiza o backend.

## Verificação

- `node --test tests/equipment-sets.test.cjs`: famílias, limites, mistura, duplicatas, falsificação de associação, recálculo e efeitos reais nos atributos.
- `node --import tsx --test tests/foundation/equipment-sets-server.test.mts tests/foundation/original-character-rules.test.mts`: derivação autoritativa, recursos e compatibilidade de combate.
- `node tests/market-grid-browser.cjs`: módulos e estilos reais, seis viewports, filtros, moedas, teclado, preços de leilão, ausência de compra por seleção e texto hostil escapado.
- `node tests/equipment-sets-browser.cjs`: renderer e tooltip reais, estados 1/7, 4/7 e 7/7, bônus cumulativos, contraste, itálico, teclado, lista de peças e viewport estreito.
- Os testes de navegador usam Playwright; `CHROME_PATH`, `NODE_PATH`, `MARE_ASSET_ROOT` e `MARE_QA_DIR` permitem usar as dependências e os recursos disponíveis no ambiente.
- Publicação: `python tools/build_pages.py --static-demo`, `python tests/production_pages_test.py` e `python tests/loading_catalog_test.py`.
