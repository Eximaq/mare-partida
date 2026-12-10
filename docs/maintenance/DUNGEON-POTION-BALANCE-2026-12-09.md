# Masmorra de Chefes e recarga das poções — 09/12/2026

## Regras aplicadas

Vida e Energia compartilham uma recarga de **9 segundos**, tanto no uso manual quanto no automático. Na **Masmorra de Chefes**, ambas compartilham **15 segundos**. Sair da masmorra, morrer, recarregar ou alternar o tipo da poção não elimina uma recarga que já começou. Recargas anteriores ao release terminam no prazo já persistido; o próximo consumo usa a regra nova.

A regra única fica em `item-catalog.js`, consumida pelo jogo local, motor autoritativo e fallback transacional do servidor. A recuperação permanece em 25%, com os modificadores existentes. O Coliseu continua proibindo poções.

O código anterior aplicava 3 segundos, enquanto a mensagem de erro online dizia 5. A HUD também subtraía o relógio local do prazo emitido pelo servidor: com o computador atrasado 60 segundos, uma recarga de 9 segundos aparecia como 69. A contagem agora parte do `serverNow` do snapshot recebido e avança pelo relógio monotônico do navegador. Descrição, título e mensagem informam 9/15 segundos.

## Dano dos chefes

A correção se aplica somente à origem `boss-dungeon`. Mobs regionais, Impel Down, chefes semanais e PvP mantêm suas fórmulas de dano.

O ataque efetivo anterior era `ATQ × 0,8`. Agora é:

`ATQ × 0,8 × (3 + (nível do chefe / 25)²)`

Após defesa, proteção e variação do golpe, o dano da masmorra tem um teto fixado pelo nível do chefe:

`arredonda(75 + 8 × nível + 0,045 × nível²)`

Essa curva acompanha o crescimento da defesa e da regeneração sem consultar o equipamento ou a vida do jogador para aumentar o ataque do inimigo. O teto evita que a mesma curva elimine com um golpe a amostra de equipamento comum. Equipamento melhor continua reduzindo o dano. HP, defesa, alcance, cadência e frames de impacto dos chefes permanecem iguais.

A assinatura conhecida de combate da main `b9498e67` é reconhecida sem apagar estado: monstros feridos, ataques pendentes, recargas e recibos permanecem intactos. O dano novo é calculado no próximo impacto; não há restauração dos inimigos em andamento.

## Medição reproduzível

`node tools/measure_dungeon_balance.cjs` executa o motor autoritativo com sementes fixas, passos de 100 ms, espadachim Pirata no mesmo nível do chefe, todos os slots disponíveis, atributos 55/25/20, sem fruta/talentos/compêndio/tripulação e estoque finito de 100 poções de Vida/50 de Energia. Auto poção: Vida 65%, Energia 20%. São amostras de diagnóstico, não contas reais.

| Chefe | Nv. | Épico potencial 70, +7: vitória | HP mínimo | Poções de Vida | Sobrevivência sem atacar, com regen e poções |
|---|---:|---:|---:|---:|---:|
| Alvida | 10 | 10,4 s | 83,5% | 0 | 131,6 s |
| Morgan | 20 | 8,0 s | 85,3% | 0 | 86,9 s |
| Krieg | 50 | 24,2 s | 51,6% | 1 | 52,2 s |
| Crocodile | 90 | 26,0 s | 38,6% | 1 | 48,6 s |
| Kuma | 120 | 28,2 s | 35,3% | 2 | 48,5 s |
| Akainu | 180 | 31,9 s | 50,8% | 2 | 84,0 s |

Na amostra comum potencial 40/+3, um golpe representa aproximadamente 16–36% da vida; essa preparação continua insuficiente para vencer os chefes em combate automático. Na amostra Supremo potencial 100/+20, a vantagem do equipamento permanece muito alta. Classes defensivas, ataques à distância e outras combinações podem produzir resultados diferentes; não se afirma dificuldade uniforme.

O aumento geral das poções para 9 segundos também reduz a sustentação em Impel Down. Na referência antiga Nv.25/raro potencial 40/+3, o andar 10 deixa de ser vencido apenas por poções rápidas; a amostra épica +7 no mesmo nível continua vencendo os andares 10 e 20. Os atributos dos monstros de Impel não foram alterados.

## Regressões

- `tests/dungeon-potion-balance.test.cjs`: prazos reais 9/15, Vida/Energia, saída/reload, compatibilidade, relógio local ±60 s, teto para comum, pressão sobre épico e luta completa.
- `tests/foundation/world-dungeons.test.mts`: todos os chefes e contatos nas quatro direções, identidade e recursos persistentes.
- `tests/integration/server-dungeons.test.mts`: consumo real no PostgreSQL, prazo de 15 s, replay e saída sem zerar a recarga.
- `tests/integration/server-original-inventory.test.mts`: 9 s no worker e consumo transacional de ambas as poções.

A publicação do frontend e a atualização do servidor autoritativo são etapas diferentes. As regras online só passam a ser aplicadas quando o servidor carregar este código.
