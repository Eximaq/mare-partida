# Serviços em Minha Profissão

Base de revisão 2d2d7ba, PR #545. A aba Serviços é separada da Tarefa diária. Quem ainda não escolheu uma profissão pode consultar pedidos, estoque pessoal e efeitos. Os marcos usam o nível pessoal. O melhor especialista da tripulação continua valendo mesmo offline, limitado pela instalação conforme as regras nativas.

| Profissão | Passivo nativo máximo na base | Adicional pessoal nos níveis 5 / 7 / 10 |
| --- | --- | --- |
| Médico | +15% de cura por poção de Vida | Desconto de 10 / 15 / 20% na loja, 5% desde o nível 1. II no 5 e III no 7 |
| Cozinheiro | +10% de Vitalidade | Uma refeição de +3 / 5 / 8% em um dos cinco atributos por uma hora de relógio |
| Carpinteiro | 25% de desconto em obras | +2 / 4 / 6% da contribuição de ataque da arma. No 10 pode escolher um encaixe temporário em lugar do ataque |
| Navegador | +25% de Berry de monstros | +5 / 7 / 10% sobre o Berry individual já calculado na caçada em PT |
| Oficial de Comando | +10% de XP de combate | +5 / 7 / 10% sobre a XP individual da caçada em PT após divisão e modificadores |

Os melhores profissionais presentes são escolhidos por abate entre os elegíveis, inclusive de outras tripulações. Basta o próprio profissional estar no alcance em uma PT. O indicador no HUD usa a proximidade do jogador, a liquidação usa o monstro. Baús, chefes com recibo próprio, contratos, vendas e transferências ficam fora. A base não tem teto ordinário de Berry por abate. A função compartilhada admite um limite fornecido pelo consumidor e só o Navegador 10 pode ultrapassá-lo. O destino do loot permanece o do #545.

## Loja e cozinha

Os fatores ficam em `profession-services.js`. O servidor lê o preço do catálogo atual. Para poções, multiplica o lote pelos fatores de preço 100 / 150 / 200% e pelo desconto restante usando inteiros, depois arredonda uma vez ao inteiro mais próximo com empate para cima. Exemplo de três II com desconto de 15% resulta em 134 Berry para referência 35 e 383 para referência 100. A confirmação informa o total esperado e o servidor rejeita divergências. O Fragmento Rank C continua na oferta por contribuição.

Vida e Energia conservam as recargas separadas do #545. Cada recurso compartilha seu relógio entre I, II e III, uso manual e automático. O estoque antigo usa I até o jogador autorizar outra prioridade. Não há compra automática. A recuperação vem da função da poção comum. II e III usam 120 / 140% no mundo e 110 / 120% em instâncias e PvP onde já havia permissão. O Médico só aumenta Vida.

| Material vinculado | Sorteio independente por abate elegível | Consumo por operação |
| --- | --- | --- |
| Erva Marinha | Médico, 3% | 20 por 100 poções II, 30 por 100 III, de Vida ou Energia. I dispensa preparo |
| Tempero dos Mares | Cozinheiro, 5% | 10 / 20 / 30 por prato de 3 / 5 / 8% |
| Madeira Naval | Carpinteiro, 3% | 10 / 20 / 30 para ataque ou 30 para encaixe. O aceite consome do profissional, inclusive em autoatendimento |

O material tem identidade virtual na mochila e contador persistente, sem ocupar espaços de equipamentos. A caçada automática conta. Em PT o sorteio acompanha a elegibilidade individual e independe de quem recebe o item comum. Chefes usam a vitória elegível, sem duplicar o sorteio no resgate de baús ou de Correio. A configuração implica médias de 200 / 400 / 600 abates por prato, 667 / 1.000 por lote II / III e 333 / 667 / 1.000 por ajuste. São médias de sorteios independentes, sem garantia por contador.

O comprador paga à tesouraria 50 / 75 / 100 vezes o preço de Vida I por prato. O lote conserva a potência se o Cozinheiro sair. Força, Destreza, Vitalidade, Inteligência e Espírito são opções mutuamente exclusivas. O novo efeito substitui o anterior sem somar tempo ou alterar os pontos permanentes.

## Operação

Aplique a migração aditiva 0139 após a base. Ela inicializa `game_inventory.services` com objeto vazio, cria estoques da tripulação, pedidos, recibos, índice de vencimentos e proteção de posse. Não há alteração de índices de itemDefs. O comando `profession.service` usa o controle, a versão e a idempotência do serviço de personagens.

A oficina é restrita à própria tripulação e não cobra Berry. Cada pedido expira em 15 minutos. O proprietário autoriza uma arma, recebe a proposta e confirma. Uma arma ajustada deve ser encerrada em Serviços antes de venda, troca, destruição ou transferência de aprimoramento. Guardar e retirar conserva o prazo. Um encaixe temporário reserva uma unidade separada dos encaixes permanentes. O término devolve pela mochila ou Correio. A fórmula PvE ignora efeitos vencidos imediatamente. A limpeza agendada tenta liquidar até 40 personagens por rodada de cinco segundos, podendo haver atraso na entrega com fila ou servidor desligado.

## Calibração e testes

Simulação com `tests/fixtures/dungeon-reference.cjs`, espadachim de referência, bônus de cura do Médico em 15%, sem atacar por até 240 segundos. Cinco sementes por combinação de chefe e tier, com estoque suficiente. A tabela mostra a média de segundos até a derrota, arredondada. Em 2d2d7ba com a expansão, nenhuma das 60 execuções chegou a 240 s.

| Poção | Krieg | Crocodile | Kuma | Akainu |
| --- | ---: | ---: | ---: | ---: |
| I | 58 | 53 | 52 | 102 |
| II | 68 | 55 | 54 | 135 |
| III | 73 | 67 | 66 | 195 |

Em b5b1e14 com a expansão, Akainu chegou a 240 s em todas as tentativas de todos os tiers. A mudança de base do PR #545 alterou o resultado. A amostra mede sobrevivência passiva de um perfil e não comprova equilíbrio entre classes ou substituição de curandeiros. O preço II / III sobe mais que a cura, em especial nas instâncias.

O teste de encaixe usa uma arma Suprema nível 100 com cinco pérolas de Força nível 5. O agregado passa de 50% para 60% com a sexta unidade temporária. O teste alternativo soma 6% da contribuição da arma sem tocar nos cinco encaixes.

Para reproduzir os testes, use `node --test tests/profession-services.test.cjs tests/profession-battle.test.cjs` e, com PostgreSQL de testes isolado em `TEST_DATABASE_URL`, `node --import tsx --test --test-concurrency=1 tests/integration/server-profession-services.test.mts tests/integration/server-party.test.mts tests/integration/server-crew-professions.test.mts`. Com Chrome e Playwright disponíveis, `node tests/profession-services-browser.cjs` usa dados simulados e aceita `MARE_QA_DIR` para as capturas em 1280 e 360 pixels.
