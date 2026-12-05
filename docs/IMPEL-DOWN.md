# Impel Down — mapa e progressão jogável

Atualização de 05/12/2026: dificuldade por atributos dos inimigos, sem bloqueio de entrada por nível; curva revisão 3.
`prison-system.js` é a regra compartilhada; `apps/game-server/src/characters/prison.ts` aplica entrada, vitória e avanço no servidor. O modo online tem autoridade do servidor; a demonstração local mantém seu save separado.

## Entrada e combate

Abra **Modos de jogo (M) → Impel Down**. O modo permanece separado do Mapa do Arquipélago. São 100 andares; somente os concluídos e o próximo podem ser inspecionados. Entrada apenas no próximo ainda não concluído.

Os níveis 25, 50, 100 e 150 são referências aproximadas de força para os andares 10, 30, 50 e 75, respectivamente. **Não são requisitos de entrada nem limites máximos impostos ao personagem.** Equipamentos, atributos, habilidades e estratégia podem permitir avançar além dessas referências.

Apenas a sequência de vitórias controla a entrada. Mesmo o andar 100 pode ser tentado por um personagem de qualquer nível que tenha concluído o 99. A mudança remove também a exigência antiga de nível 200 no último andar. O servidor e a demonstração local aplicam a mesma regra.

Conclusões anteriores, identidade dos encontros, recompensas já recebidas e prêmios pendentes permanecem salvos. Carregar um save não reinicia o progresso, não expulsa um personagem de um encontro por seu nível e não gera recompensas novamente.

- Um adversário por andar, sorteado do catálogo existente de monstros comuns. Não há filtro pelo nível do jogador.
- A força segue uma curva própria de Impel Down. HP e ataque usam interpolação geométrica entre os andares 1, 10, 30, 50, 75 e 100, arredondada uma única vez; trocar a espécie ou chegar a um chefe não reinicia a curva. Defesa física/mágica preservam os marcos anteriores 1, 25, 50, 75 e 100. Velocidade, precisão, intervalo de ataque e orçamento de atributos também preservam sua progressão anterior. A fórmula não aparece na HUD.
- Chefes nos andares 5, 10, 15…100. A função spawnImpelDownBoss é o ponto de substituição pelos IDs futuros; hoje reutiliza a arte de boss existente e atributos fortes do catálogo, explicitamente identificado como Guardião Provisório.
- Atualização de28/10/2026: o inimigo se aproxima e ataca por iniciativa própria, mesmo sem receber dano. A neutralidade e o limite de perseguição das caçadas comuns não se aplicam ao duelo de Impel Down.
- Jogador à esquerda (480,736), inimigo à direita (1744,736). O encontro usa navegação, alcance, animações, impactos, habilidades e controles reais da engine.
- Vitória mostra **Andar Concluído**, salva e avança automaticamente, inclusive antes dos chefes e independentemente do nível do personagem. A conclusão do andar 100 retorna ao porto. O próximo encontro restaura a vida e as posições e mantém recargas e energia. Ataques, projéteis e controles do encontro anterior são descartados.
- Queda mantém o mesmo andar e o mesmo monstro, reiniciando o duelo com vida restaurada após o respawn. Não concede progresso.
- Após o andar 100, retorna ao porto. Sair voluntariamente preserva conclusões; o andar incompleto será reiniciado ao entrar novamente.

O combate reutiliza a cena hunt com um controlador independente. A região anterior do save não é modificada. Spawns, filtros por setor, loot e crédito regional das caçadas ficam suspensos enquanto a prisão está ativa. Não foram inventadas recompensas de XP, ouro ou equipamentos para estes encontros; continuam os marcos de caixas previamente definidos. Abates e dano entram nas estatísticas globais.

### Comparação da revisão 2 com a revisão 3

| Andar | HP anterior | HP novo | Ataque anterior | Ataque novo |
|---|---:|---:|---:|---:|
| 1 | 370 | 389 | 25 | 26 |
| 10 | 1.065 | 11.000 | 63 | 600 |
| 25 | 6.200 | 23.345 | 300 | 1.040 |
| 30 | 9.487 | 30.000 | 434 | 1.250 |
| 50 | 52.000 | 100.000 | 1.900 | 3.400 |
| 75 | 330.000 | 371.167 | 10.300 | 11.148 |
| 100 | 2.620.680 | 3.013.782 | 326.230 | 358.853 |

O reforço é maior nos primeiros e intermediários: a proposta inicial de acrescentar apenas 5–15% de vida e 3–10% de ataque ainda permitia ao perfil de nível 25 vencer o andar 30, longe da referência solicitada. A curva acima foi ajustada por combate, sem usar o nível como barreira. Nos 100 andares, HP e ataque crescem continuamente e nunca ficam abaixo da revisão anterior.

Encontros salvos com revisão anterior mantêm a proporção de vida restante, identidade e recargas. Recarregar a revisão 3 não aplica o aumento novamente. O hash reconhecido da versão anterior é atualizado pelo motor; hashes desconhecidos continuam recusados.

### Referências de força verificadas no motor

O diagnóstico usa o motor `world-battle.cjs`, navegação real de Impel Down, ataques e habilidades automáticos da classe. O perfil é da facção Pirata, com 55% dos pontos na prioridade da classe, 25% no atributo secundário e o restante em Vitalidade; utiliza equipamentos do catálogo no nível do personagem, a melhor raridade disponível até Raro por slot, potencial 40 e melhoria +3. Não recebe frutas, Haki, talentos, pérolas, bônus de tripulação ou poções. A escolha dos extras usa semente 422; cada duelo usa as sementes de combate 1, 2 e 3, sem ganhar nível durante a tentativa.

As 84 tentativas da curva final produziram:

| Classe | Nv. 25 / andar 10 | Nv. 50 / andar 30 | Nv. 100 / andar 50 | Nv. 150 / andar 75 |
|---|---:|---:|---:|---:|
| Espadachim | 2/3 vitórias | 3/3 | 3/3 | 0/3 |
| Lutador | 3/3 | 3/3 | 3/3 | 3/3 |
| Atirador | 3/3 | 2/3 | 3/3 | 0/3 |
| Assassino | 3/3 | 3/3 | 3/3 | 3/3 |
| Ciborgue | 3/3 | 3/3 | 3/3 | 3 tentativas ainda em combate aos 300 s |
| Mago | 3/3 | 3/3 | 3/3 | 3/3 |
| Curandeiro | 3/3 | 3/3 | 3/3 | 3/3 |

Os 300 segundos são apenas o limite de observação do diagnóstico, não um cronômetro ou derrota impostos no jogo. As diferenças entre classes e builds são preservadas: os marcos não prometem vitória nem determinam um teto de andares.

A regressão também compara dois Espadachins de **mesmo nível 25** no andar 15. O perfil acima perde nas três sementes; com equipamentos até Épico, potencial 70 e +7, vence nas três. Isso verifica que a dificuldade vem do adversário e pode ser superada por preparação, sem desbloqueio artificial por nível. Os perfis são fixtures reproduzíveis, não estatísticas da população de jogadores.

Reproduzir o caso de referência: `node --import tsx --test tests/foundation/prison-reference-balance.test.mts`. A fixture `tests/fixtures/prison-reference.cjs` expõe os mesmos perfis e duelos para repetir a matriz de classes e andares.

## Mapa e colisões

Fonte: mapa PixelLab **Impel Down**, ID 5dd2fc7d-23be-4067-bfc2-925c8d494bf5. Importação de leitura, sem gerações pagas. Grade original 34×21, células64, 2176×1344 pixels; origem do export (−1,−3). As dimensões originais foram preservadas conforme a solicitação de integrar esse mapa.

Seis recortes nativos foram unidos sem redimensionar a arte. Hash e procedência em assets/impel-down/provenance.json. Os 45 objetos da fonte estavam em estado ok. A matriz possui 699 células pintadas e 15 vazias na margem exterior direita; não foram encontrados objetos fantasmas a remover.

- Celas/grades superiores e paredes do perímetro bloqueiam movimento e projéteis. Hitboxes da base física; ambos os atores usam o mesmo navegador.
- Lava e exterior não são transitáveis. Chão e pequenos detritos decorativos não bloqueiam disparos.
- Imagem plana desenhada exclusivamente atrás dos atores. Nenhuma cópia de piso no primeiro plano.
- A auditoria percorre a grade de navegação, valida os spawns e simula ambos os trajetos. Um único componente transitável, 624 células abertas, 2/2 rotas válidas, zero colisores inválidos/duplicados no Impel Down.

Executar: node tools/audit_maps.cjs --full --map impel-down. A opção --map permite limitar a auditoria a um cenário; sem ela, os demais mapas continuam sendo verificados.

## Salvamento e recompensas

A conclusão sequencial é persistida antes da troca do estado em memória e antes de avançar. Falha no armazenamento pausa o modo; **Ver andares → Salvar conclusão** tenta novamente, sem duplicar abates ou recompensas. Voltar ao porto também exige resolver a gravação pendente. Recarregar após uma falha definitiva mantém apenas o último andar efetivamente salvo.

A primeira vitória de cada andar concede uma Caixa de Pérolas. Os andares 1 a 14 concedem nível 1, os andares 15 a 29 concedem nível 2 e os demais concedem nível 3. Quando a mochila está cheia, a vitória é registrada e a caixa fica em **Recompensas pendentes** no topo da janela. **Resgatar** entrega a caixa uma única vez quando há espaço.

Abrir caixa continua sendo uma troca de um item por uma pérola do mesmo nível, com20% para cada atributo. Funciona em mochila cheia; cancelamento, item bloqueado e falha de storage não consomem itens. Caixas não são equipamentos nem materiais de forja. IDs de itens e estoque de pérolas anteriores permanecem estáveis.

Monstros comuns/chefes das caçadas não fornecem pérolas, gemas ou caixas. A exceção existente Senhor do Submundo conserva sua regra e origem underworld. Gemas continuam sem novo item/recompensa nesta atualização.

Save impelDown v1 preservado: cleared, claimed e campos antigos são migrados de forma idempotente, sem conceder estoque. As preferências antigas de autoAdvance/pauseBeforeBoss permanecem armazenadas por compatibilidade; a expedição atual segue a subida automática solicitada e não exibe esses controles antigos. Saves DEV e normal continuam separados.

## Arquivos e validação

- prison-system.js: catálogo elegível, escala, máquina de estados, chefe provisório e transações.
- impel-down-world.js e assets/impel-down/: mapa, terreno, geometria e procedência.
- game.js: encontro, vitória, respawn, HUD e entrada/resgate.
- world-system.js, HTMLs e build_pages.py: registro e distribuição estática com caminhos relativos.
- tests/impel-down-live.test.cjs, impel-down-map.test.cjs e prison-system.test.cjs: regras, 100 andares, fidelidade da arte, navegação e recompensas.
- tests/prison-progression-balance.test.cjs e prison-entry-ui.test.cjs: entrada/avanço sem limite de nível, sequência de vitórias, prêmios antigos e apresentação da HUD sem barreiras por nível.
- tests/foundation/world-prison.test.mts: combate real e atualização preservadora de encontros feridos; tests/integration/server-prison.test.mts: entrada/avanço autoritativos com PostgreSQL descartável, ausência de bloqueios por nível, recibos e recompensas.
- tests/impel_down_browser.cjs: entrada real, movimento/combate, progressão, chefe5, duplicação de hit, recarga do save, falha de storage, queda, mochila cheia, marco pendente, fim do andar100 e capturas desktop/celular.

A execução atual de testes e o build estão registrados no changelog. Capturas são temporárias, fora do Git. O antigo prison_browser.py documenta o roteiro de prévia anterior; o aceite do modo jogável é impel_down_browser.cjs.

## Limites e reversão

No jogo online, o backend decide entrada, avanço, vitória e entrega. O cliente não pode pular andares nem declarar uma vitória, mas o nível do personagem não bloqueia sua próxima tentativa. No modo de demonstração, as mesmas regras são aplicadas ao save local. O registro de chefes continua dependendo da configuração vigente de encontros; esta revisão não troca arte nem adversários.

Para reverter, retornar ao commit anterior da branch e manter backup do save; não apagar impelDown nem renumerar o catálogo. A versão anterior reconhece o mesmo progresso e ledger, mas restaura a curva anterior e a exigência de nível 200 no último andar.


## Prévia persistente e HUD HD — 01/11/2026

A prévia agora prepara e salva somente o próximo encontro liberado, usando o mesmo resolvedor do combate. Identidade reaproveitada na entrada e após recarregar, sem reroll ao reabrir. Último encontro concluído preservado; inspeções antigas sem registro mostram desconhecimento. Falha de armazenamento bloqueia o início do encontro até salvar. Regras, combate e recompensas permanecem iguais. Detalhes, arte e validação em [Mapa e prisão HD](MAPA-PRISAO-HD.md).

## Janela da prisão

Os marcos por andar ficam ao lado do encontro no desktop e abaixo dele no celular. O painel **Regras da prisão** pode ser expandido junto aos marcos. O inventário e o Impel Down usam os mesmos três ícones de caixas, gerados para esta interface e otimizados como WebP com transparência em `assets/ui/items-hd/impel-pearl-box-{1,2,3}.webp`.
