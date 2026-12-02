# Ilha dos Animais Raros — contrato de integração

## Escopo no PR #422

`prototypes/maps/rare/` reúne a composição modular autoral para revisão, no mesmo fluxo das prévias de Dawn e Conchas. Sua navegação, fauna e interações são locais. **Nenhuma geometria, encontro, save ou recompensa do jogo online é ativada por este pacote.** Manter o PR aberto, sem merge.

O cenário usa quatro atlas próprios. O código de câmera, navegação e ambiente vivo, assim como as seis folhas de Luffy referenciadas em `../dawn/assets/luffy/`, são as dependências reutilizadas necessárias. As artes dos mapas anteriores não compõem o novo terreno ou os objetos da ilha.

## Contrato autoritativo preservado

Referência: `rare-animals-map-data.js`, `world-map-exports.js`, `world-catalog.cjs` e [documentação do mapa ativo](../../../docs/ILHA-ANIMAIS-RAROS.md), na base `5c23bee`.

| Campo | Valor |
|---|---|
| Destino do Arquipélago | `animais-raros` |
| Área persistida / ID do mundo | `rare` |
| Dimensões | 3072 × 2304 unidades, origem (0, 0) |
| Célula de navegação | 16 unidades |
| Chegada | (1504, 1952) |
| Retorno | ID `return`, posição (1504, 2112), raio 48 |
| Setores persistidos | `entrada`, `subbosque`, `mata-fechada`, `copa-antiga` |
| Encontros | Oito Cocox de nível 18 |
| Faixa recomendada | 16–20, entrada a partir do nível 16 |

A prévia mantém as dimensões, a chegada, o retorno e os IDs de setor. As posições e os nomes visuais de suas clareiras pertencem à nova composição. **Eles não substituem as coordenadas autoritativas atuais.** Os oito encontros conservam os IDs `rare-entrada-{0,1}`, `rare-subbosque-{0,1}`, `rare-mata-fechada-{0,1}` e `rare-copa-antiga-{0,1}` no jogo.

O rochedo e os cinco baús vazios são marcos visuais. Não há novos drops, moedas, itens, XP ou recompensas. As criaturas decorativas da prévia não alteram os sprites, os atributos, o hitbox ou as animações de combate de Cocox.

## Condições para futura ativação

Uma promoção posterior precisa adaptar o renderer e a geometria compartilhada, validar as rotas e reancorar os encontros pelos mesmos IDs. `rare-animals-map-data.js` participa dos hashes de navegação e batalha: alterar esse arquivo exige compatibilidade de estado e, quando aplicável, migração aditiva e idempotente. Não editar migrações já aplicadas.

O renderer ativo de Rare ainda parte de uma pintura completa e redesenha silhuetas apenas para oclusão. A versão modular deverá desenhar todos os objetos visíveis na fila de profundidade, conservar `prepare()`/`state()` e usar o loop existente com tempo em segundos. Água e espuma precisam permanecer sob máscara de mar; vento, fauna e canoa não podem deslocar a física. O [padrão de ambiente vivo](../../../docs/MAPAS-AMBIENTE-VIVO.md) define pausa, movimento reduzido, âncoras e limites de desenho.

Antes de ativar, conferir entrada/saída, navegação real, colisão, câmera, oclusão, carga, save/reload e compatibilidade de encontros no jogo, em desktop e viewport estreito. As verificações desta prévia não equivalem a migração aplicada, teste do servidor ou publicação em produção.
