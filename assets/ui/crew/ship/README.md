# Instalações externas do navio

As 30 imagens desta pasta são módulos transparentes para a composição de
`MareCrewVessel`. Os cinco cascos originais continuam em `../hull-1.png` a
`../hull-5.png`; não foram redesenhados.

Cada instalação tem cinco variantes com detalhes físicos diferentes:
enfermaria, cozinha, comando, oficina, navegação e armazém. As peças foram
geradas como uma única prancha de 5 colunas por 6 linhas, tomando o casco 3
existente como referência de perspectiva, madeira, contornos e paleta. A
integração fez apenas recorte, redução e compressão WebP; `manifest.json`
registra os limites de cada recorte e as dimensões finais. O total das 30
imagens é aproximadamente 350 KiB. Uma cena usa somente seis dessas imagens.

## Composição

- `crew-vessel.js` define as âncoras por casco em porcentagens da imagem
  original. O ponto de cada instalação representa o centro inferior da peça.
- Casco, instalações e bandeira usam a mesma caixa de coordenadas, incluindo
  em telas compactas. As coordenadas do mastro preservam o contrato do jogo.
- A bandeira é a imagem PNG já produzida pelo editor da tripulação, passada
  em `flagUrl`. Não há desenho ou cadastro paralelo de bandeiras.
- As aparências `classic`, `corsair` e `naval` são tratamentos de pintura
  sobre os mesmos pixels e a mesma geometria; não alteram dados do navio.
- A prévia incrementa apenas a instalação selecionada no modelo de exibição
  e não modifica o objeto salvo. A mesma cena pode alternar entre Atual e Após.

## Integração

Carregar `crew-vessel.css` e `crew-vessel.js` antes da interface da tripulação.
Dar altura ao contêiner da cena, por exemplo 350 px no painel de navio e
240 px na versão compacta. A renderização é estática, sem timers, canvas,
carregamento em cada quadro ou dependências de biblioteca.

```js
MareCrewVessel.render(group, {
  activeFacility: 'workshop',
  preview: false,
  appearance: group.shipAppearance,
  compact: false,
  flagUrl: MareCrewFlag.dataUrl(group.flag)
});
```

`MareCrewVessel.facilities[id].src(level)` fornece a mesma arte para os
seletores de instalação. `describe(group, options)` fornece o modelo visual
normalizado, sem modificar dados de jogo.
