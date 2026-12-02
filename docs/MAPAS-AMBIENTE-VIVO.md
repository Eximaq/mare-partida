# Padrão de ambiente vivo

Por solicitação do proprietário, este é o padrão para todas as atualizações de mapas: objetos independentes, terrenos legíveis e animação ambiente suave onde houver elementos apropriados. Está aplicado ao lobby modular, ao protótipo Vila Dawn V4 e à arena do [Desafio das Sete Lâminas](SEVEN-BLADES-HD.md), entre os mapas do PR #422. A brisa tem ritmo comum, com fase própria para cada objeto. O piso permanece estável; a areia soprada é uma camada discreta, e a água animada fica restrita ao mar. A animação não altera colisões, pontos de interação, navegação ou saves.

`world-ambient-motion.js` fornece `MareAmbientMotion` no navegador e os mesmos exports em Node. Não cria timers nem consulta DOM. O renderer do mapa chama os helpers no seu próprio frame, com **tempo em segundos**.

## Objetos e camadas

| Elemento | Comportamento | Dados do mapa |
| --- | --- | --- |
| Árvores e plantas | Copa/folhas ao vento, 15% inferiores fixos | Sprite independente e pivô na base; plantas com `vegetation:true` |
| Bandeiras e velas | Tecido preso por uma borda, extremidade livre ondulando | Recorte só do tecido; `anchor:'left'` ou `'top'` |
| Navios | Balanço lento inferior a um grau; mastro acompanha o casco | Centro de rotação junto à linha d'água |
| Fornalhas | Três camadas de chama, luz quente local | Boca da fornalha em coordenadas do mundo |
| Chaminés | Fumaça leve que sobe e se dissipa | Emissor independente, sem cobrir serviços/personagens |
| Praia | Pequenas rajadas de grãos, sem mover a textura de areia | Zonas explícitas de areia; máscara de praia no renderer |
| Costa | Frentes de espuma que se aproximam da margem | Segmentos com normal apontando para o mar; máscara de água |

Novos mapas devem selecionar os efeitos adequados ao local. O padrão não exige preencher cada espaço com partículas. Objetos pesados permanecem firmes; o tecido e a folhagem respondem ao vento. Os elementos animados pertencem à mesma fila de profundidade dos personagens.

## Contrato de desenho

Os recortes fonte são arrays `[sx,sy,sw,sh]`. Destinos usam `{x,y,w,h}`. `foliage` aceita ainda `{id,base,vegetation,flip,wind:{amplitude,speed}}`. `base` é a coordenada vertical de contato com o chão. Câmeras aceitam `{x,y,width,height}` ou `{x,y,w,h}`.

```js
const motion = MareAmbientMotion;
const clock = motion.createClock(); // Uma instância por renderer.

function drawEnvironment(ctx, worldSeconds, paused, camera) {
  const t = clock.sample(worldSeconds, paused);
  // O clock congelado preserva a pose ao pausar e retoma sem recuperar o intervalo.
  motion.foliage(ctx, treeAtlas, treeRect, tree, t);
  motion.cloth(ctx, flagAtlas, flagRect, flag, t, {
    id: flag.id, anchor: 'left', amplitude: 3
  });
  motion.fire(ctx, furnaceOpening, t);
  motion.smoke(ctx, chimney, t);
  motion.sand(ctx, beachZones, t, camera);
  motion.sea(ctx, coast, t, camera);
}
```

`paused` deve considerar preferência de movimento reduzido, controle Ambiente e documento oculto. Para congelar a última pose sem desaparecerem partículas, use o clock como no exemplo e continue desenhando com o tempo congelado. Os helpers também aceitam um argumento `reduced=true` para consumidores que optem explicitamente por uma composição estática com partículas omitidas; esse modo não substitui a pausa do relógio.

- `fire(ctx,{x,y,w,h,seed,glow?,smoke?},t,reduced)`: `x,y` é o **centro da base**; a chama ocupa `w` de largura e sobe `h`. `glow:false` desativa o halo. O renderer pode acrescentar o recorte da abertura sobre a chama.
- `smoke(ctx,{x,y,w,h,seed},t,reduced)`: `x,y` é a saída da chaminé; `h` é a altura da fumaça. O emissor não move o edifício.
- `sand(ctx,[{id,x,y,w,h,count?}],t,camera,reduced)`: desenha apenas zonas visíveis, até 16 partículas por zona e 80 por chamada.
- `sea(ctx,{segments,strength?},t,camera,reduced)`: cada segmento é `{ax,ay,bx,by,nx,ny}`. A normal aponta da costa para o mar. O renderer aplica a máscara de água antes da chamada.
- `shipPose(t,id,reduced)` retorna `{x,y,rotation}`; `rotation` usa radianos. A transformação deve abranger casco e mastro juntos. A vela pode receber `cloth` adicional.

O renderer deve limitar os objetos desenhados ao viewport. Terreno, sombras estáticas e recortes devem ser preparados uma vez. Somente os objetos visíveis e efeitos locais mudam por frame; não reconstruir o mapa inteiro para animar o mar.

Quando a costa física segue uma grade, as frentes de espuma podem usar curvas contínuas suavizadas, como em `seven-blades-world.js`, com o mesmo relógio ambiental e recorte obrigatório na água. Essa suavização pertence somente à apresentação: o contorno físico e a máscara navegável continuam intactos. Em estandartes pendurados, preserve também a bainha superior no sprite estático antes de animar o tecido abaixo dela.

## Verificação do módulo

`node --test tests/world-ambient-motion.test.cjs` exercita âncoras, movimento limitado, pausa/retomada, partículas dentro das zonas, chama confinada e espuma no lado do mar. Os testes de pixels usam Canvas real. A aparência e o custo no mapa completo ainda devem ser conferidos pelo renderer consumidor, em desktop e viewport estreito.
