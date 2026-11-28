# Impel Down — ala de prisão em HD

O mapa `impel-down` usa uma pintura nova de uma ala de prisão: celas de ferro, portão central, grandes correntes e alvenaria azul-acinzentada. O salão horizontal conserva o tamanho compacto e os pontos de chegada do mapa anterior.

## Arte e referências

- Fonte: `assets/impel-down/infinite-prison/scene-hd.png`, **1595 × 986 pixels nativos**, 2.984.069 bytes.
- Mundo: **2176 × 1344 unidades**. Essas coordenadas não representam resolução adicional da imagem.
- PNG gerado por `image_gen`, copiado byte a byte, sem redução ou recompressão; SHA-256 `a4052b7eaee62b7eb2026117f22fd08ca19a88d43071841796188ec3b2c1cb93`.
- Prompt, proveniência e registro do asset acompanham a imagem no mesmo diretório.
- Referências visuais: [Impel Down Level 6 — Bandai Namco](https://opbr-en.bn-ent.net/stage/detail/0021.html) e [interior publicado pela VIZ](https://www.viz.com/blog/posts/six-sj-schools-you-d-rather-go-back-to-1024). A disposição jogável é original; screenshots de terceiros não foram distribuídos.
- `assets/impel-down/map.png` e sua proveniência anterior permanecem intactos. Não há monstros, baús, recompensas ou interface incorporados à nova pintura.

## Geometria e desenho

`impel-down-world.js` continua sendo o módulo usado pelo navegador, catálogo autoritativo, auditor e pacote do servidor. Não há um segundo mapa com outro ID.

| Contrato | Valor |
|---|---|
| Chegada do jogador | `(480, 736)` |
| Chegada do adversário | `(1744, 736)` |
| Piso livre | `x = 256…1920`, `y = 460…1132` |
| Navegação | Células de 32; pés de 32 × 20 |
| Saída | Ação existente de retorno ao porto |

As antigas regiões de lava passam a ser piso de pedra caminhável. Toda posição anteriormente válida permanece dentro da área livre; as paredes acompanham o novo cenário e bloqueiam movimento e projéteis. Os 100 andares, o adversário persistido de cada andar, os guardiões, os atributos e as recompensas continuam definidos pelos sistemas existentes.

A câmera recorta o PNG integral, convertendo coordenadas do mundo para pixels com escalas próprias em X e Y. A suavização de alta qualidade é local à pintura e o contexto é restaurado antes de desenhar sprites. A cobertura visual inclui toda a imagem, independentemente da área caminhável. A máscara do muro frontal recorta apenas sua própria pedra em `world-depth.js`; não redesenha chão sobre o personagem.

## Compatibilidade dos saves

A migração aditiva **0082** promove somente as assinaturas de mundo reconhecidas de antes da atualização da HUD (`a24fd0cc9dd735b8be11a4103dc358877599de95a45c8c0036b841c254e5f6c8`) e da main `b40ad129` (`649378e42f14cb79e393981ccfa5f675128ebbdacf059d5c01e5b8782726d629`) para `3669f4a8f31fda7cbc22d3e9d16a69b216739ffd57ab7e76b73b153f6dcc0b7f`.

Ela atualiza `character_world.rules_hash` e os snapshots `weekly_boss_members.return_world.rulesHash`. Posições, rotas, relógios, batalhas, vida, inventário, progresso e recibos são preservados. A repetição do SQL é idempotente; assinaturas desconhecidas continuam rejeitadas. Não é necessário reposicionar atores, pois a nova área livre contém a anterior.

A lista existente de revisões de batalha compatíveis reconhece também os dois predecessores publicados `a31777150699ae84ce1df0543b2fae5494c705e55b48fa7cb7af4bf21b280c2e` e `eb6ffa130c71fa8bd20dc6e7251b65f27ffeb00466074b291315c1362bd33daa`. Essa ponte altera somente a assinatura para `79757120bb8b9c5c757f42e41634892bc295a9f141924d6617135aded0a13f53`; conserva a lógica de patrulha da main, HP, ataques e posições. Nenhum SQL histórico foi alterado. Os gates da cadeia reconhecem os 85 arquivos de migração atuais, incluindo os históricos de numeração paralela já conciliados.

A integração incorpora as HUDs da main `b40ad129`. A revisão do manifesto do personagem foi recalculada para `native96-f101df9701d86854`: o módulo do personagem atualizado pela main já não correspondia à revisão registrada e o build recusava o pacote. Somente esse identificador foi atualizado; os 2122 recursos aprovados permanecem intactos.

## Verificação reproduzível

```bash
node --test tests/impel-down-map.test.cjs tests/impel-down-renderer.test.cjs tests/impel-down-live.test.cjs tests/world-depth.test.cjs
node tools/audit_maps.cjs --map impel-down --full
node --import tsx --test tests/foundation/world-prison.test.mts tests/foundation/prison-client.test.mts
python3 tools/build_pages.py --static-demo
python3 tests/run_honors_hd_browser.py tests/impel_down_hd_browser.cjs --offline --dist
python3 tests/run_honors_hd_browser.py tests/impel_down_browser.cjs --offline --dist
```

Com `TEST_DATABASE_URL` apontando para um PostgreSQL de testes, executar `tests/integration/server-impel-hd-scene.test.mts` também verifica a preservação integral e o replay da migração. O workflow `.github/workflows/impel-down.yml` reproduz os gates de imagem, navegação, prisão e persistência.

O teste visual cobre desktop 1366 × 768/DPR1 e celular 393 × 852/DPR2, integridade do PNG servido, três recortes de câmera, movimento real, oclusão do sprite, reabertura com o mesmo encontro e saída sem novas recompensas. O teste comportamental existente cobre combate, transição de andares, vitória única, falha/retry de gravação, morte, bolsa cheia e andar 100.

O decoder nativo usado no teste Node não aceita o chunk de proveniência do PNG. Somente esse teste decodifica os pixels com `pngjs` para a comparação de canvas. O arquivo entregue, a imagem do navegador e o arquivo incluído em `dist` permanecem byte a byte iguais ao original gerado.

A HUD móvel existente pode sobrepor o painel de XP/h ao nome e à barra do jogador; este trabalho não modifica seus estilos. Isso não representa redução da fonte do mapa.
