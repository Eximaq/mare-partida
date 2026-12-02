# Integração visual de Alabasta

## Contrato preservado

| Item | Valor |
| --- | --- |
| Região | `alabasta` |
| Destino de viagem | `alabasta-desert` |
| Mundo e navegação | 3072 × 2304, passo 16 |
| Chegada | (1536, 1728) |
| Retorno | (1840, 1920), raio 48 |
| Setores | entrada, oeste, norte, leste, sul |
| Encontros | dez slots existentes |
| Pés físicos | 45 retângulos existentes |
| Pontos de navegação | doze, inclusive passagem sob o arco |

Os arquivos autoritativos `alabasta-desert-map-data.js`, `world-map-exports-data.js`, `world-map-exports.js`, `world-system.js` e `world-catalog.cjs` não fazem parte do diff. Não há migração de saves, colisões, IDs, recompensas, monstros ou regra de combate.

## Caminho do desenho

`index.html` e `ui-preview.html` carregam os três módulos visuais desta pasta e `alabasta-living.js`. O adaptador prepara quatro atlas sob demanda; não carrega Luffy nem os controles da prévia. `game.js` seleciona o terreno para Alabasta e passa o relógio e a preferência de movimento. `world-depth.js` mistura os objetos novos com os atores reais e restringe a silhueta aos objetos à frente.

O adaptador e a prévia compartilham `map-data.js`, `terrain.js`, `ambient.js` e a camada `terrain.shadows`. As imagens permanecem independentes do terreno, com recortes em cache e descarte de objetos fora da câmera. Água e areia animada são camadas abaixo dos personagens; estruturas sólidas não são deformadas pelo vento.

`tools/build_pages.py` inclui os módulos aninhados e as quatro folhas no catálogo de arquivos exportados. Os módulos de apresentação não entram na lista de fontes autoritativas de `world-catalog.scripts`.

## Limites da entrega

As interações do HTML de revisão são locais e não criam serviços novos no jogo. A integração mantém os personagens e encontros atuais. Esta entrega está no PR #422 para revisão; nenhum merge ou deploy foi solicitado ou executado.
