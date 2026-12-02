# Vila Syrup — objetos HD e ambiente vivo (PR #422)

A apresentação de `syrup` foi substituída na branch de revisão pelo cenário modular, seguindo o padrão visual e de animação de Vila Dawn V4. O jogo carrega `MareSyrupModular` antes do renderer histórico. A integração está no cliente; não depende de migração do servidor e não publica o jogo por si só.

## Composição e referências

O cenário contém mansão da Kaya, casas rurais de palha/telha/ardósia, poço, jardim com portão aberto, carvalhos, horta, varal, ferramentas, lenha, falésias, encosta sul e píer. A composição é própria. As fontes consultadas descrevem a vila rural, a propriedade da Kaya e a defesa dos acessos costeiros:

- [ONE PIECE.com — episódio 9](https://one-piece.com/anime/9/index.html)
- [ONE PIECE.com — episódio 10](https://one-piece.com/anime/10/index.html)
- [ONE PIECE.com — volume 4](https://one-piece.com/comics/o4/index.html)
- [One Piece Wiki — geografia de Syrup](https://onepiece.fandom.com/wiki/Syrup_Village)

As referências orientam a identidade; não são imagens distribuídas com o jogo nem uma reprodução exata da planta canônica. A disposição respeita a geometria jogável existente.

São **162 objetos independentes**, incluindo a representação das **34 bases físicas originais**, **22 árvores** e **98 plantas pequenas**. Foram gerados **25 tipos de objetos**, seis materiais de chão e uma superfície de falésia em seis PNGs próprios. A vegetação e as construções de outros mapas não foram copiadas. O Luffy existente aparece somente na prévia e nas capturas como referência de escala.

O terreno é composto em **3072 × 2304 pixels**, com materiais locais, caminhos e polígonos de costa. Não amplia uma imagem única da vila. Fontes, prompts, dimensões, hashes e procedência estão em `assets/syrup-village/modular-hd/`.

## Ambiente e profundidade

- Copas e plantas respondem à brisa com bases estáveis e fases diferentes.
- Mar recebe reflexos e frentes de espuma limitados à máscara de água; terra, falésias e píer ficam excluídos.
- Barco flutua suavemente; as três peças do varal se movem com os postes fixos.
- Chaminés emitem fumaça leve; folhas e pequenas rajadas de areia complementam o cenário.
- Objetos usam a fila de profundidade do jogador, outros jogadores e monstros. A silhueta do jogador segue as novas peças quando ele passa por trás.
- O relógio de `world-ambient-motion.js` conserva a pose quando o ambiente é pausado. A integração respeita movimento reduzido e a pausa de atualização da aba oculta.

O terreno e as sombras são preparados uma vez. Somente os objetos visíveis e efeitos locais são desenhados por frame; colisões e navegação não são animadas.

## Contrato preservado

`syrup-map-data.js`, `syrup-world.js` e os assets históricos permanecem intactos. O hash autoritativo continua **`3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f`**.

Mantidos: chegada `(1504,1952)`, retorno `(1504,2112)`, quatro setores (`entrada`, `vila-baixa`, `praça`, `bosque`), oito encontros Sham/Buchi de nível 23, acesso no nível 21, colisões, caminhos, dados persistidos, atributos e recompensas. Novos objetos altos decorativos ficam em bases já bloqueadas; não criam árvores atravessáveis em rotas.

## Revisão e verificação

Sirva a raiz do repositório e abra `/prototypes/maps/syrup/`. A prévia usa o renderer, a navegação e a câmera reais do projeto; oferece WASD/setas, clique/toque, visão geral, câmera 100%, ambiente e colisões. Não acessa conta nem saves.

```bash
node --test tests/syrup-modular.test.cjs tests/syrup-modular-terrain.test.cjs tests/syrup-modular-integration.test.cjs tests/syrup-village-layout.test.cjs tests/syrup-boundary.test.cjs tests/syrup-scene-compat.test.cjs tests/world-ambient-motion.test.cjs tests/lobby-harbor-integration.test.cjs tests/baratie-living-integration.test.cjs
node --expose-gc tools/render-syrup-modular.cjs --out docs/review/syrup --video
node tools/verify-syrup-modular-browser.cjs
```

As capturas de desktop e viewport estreito e o vídeo de 10 segundos/24 fps são exportações do **renderer real em Canvas**, não gravações de navegador. O registro em `docs/review/syrup/` distingue essas evidências.

Os **51 testes focados passaram**, sem falhas nem testes ignorados: contrato e limites de Syrup, terreno seco nas rotas, profundidade e integração, movimento ambiental e regressão dos hooks do lobby e Baratie. A suíte conjunta foi executada após conciliar a atualização paralela do Baratie na mesma branch. A validação de sintaxe e `git diff --check` também passou. O vídeo contém 240 frames em H.264, 1366 × 768, a 24 fps. O resumo está em `docs/review/syrup/verification.json`.

O playtest de navegador ficou bloqueado: o Chromium disponível era um launcher sem executável, e o download normal do Playwright retornou HTTP 403. A checagem de interface em VM confirmou entrada por teclado, rota ao portão e câmera, mas não substitui a inspeção de CSS em navegador real. O build global de Pages também não foi concluído neste checkout parcial, que não contém os módulos e pacotes históricos exigidos pelo exportador. Os três scripts e os assets novos constam do empacotamento; nenhuma publicação ou merge foi realizada.
