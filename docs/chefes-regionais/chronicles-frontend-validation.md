# Validação do frontend — Crônicas do Século Perdido

Data: 10 de dezembro de 2026. Integração para o PR #505 após aprovação explícita das artes e do mapa. As imagens originais e os atlas aprovados permanecem intactos.

## Resultado observado

- **18 testes automatizados aprovados**, sem falhas, nos quatro arquivos de teste específicos do frontend.
- **Chromium 158.0.8127.0 real**: 12 combinações de viewport e estado verificadas; nenhuma falha JavaScript ou recurso ausente.
- Preparação, encontro ativo e conclusão cabem em **1280 × 800, 390 × 844, 360 × 640 e 844 × 390**, sem rolagem horizontal ou vertical. O cenário usa quatro membros e, na conclusão, dois drops.
- A linha de drops do Arquipélago mantém três itens de lista. O Poneglyph compartilha a linha do fragmento de Akuma. Altura medida: **130,75 px antes; 131,5 px depois**, tanto no desktop quanto no celular. O popover compartilhado mostra nome, raridade, taxa, guardião, nível e uso.
- Os sete guardiões foram selecionados individualmente. Cada seleção inicial solicita somente o JSON e as duas folhas WebP daquele guardião. O mapa solicita suas 12 texturas apenas quando necessário. Reentrada com cache não gerou novas requisições de atlas ou mapa.

O arquivo `chronicles-browser-validation.json` contém as medidas brutas dessa execução. As capturas foram revisadas visualmente, incluindo preparação em paisagem, resultado no celular, mapa e geometrias de aviso.

## Fluxo e fronteira de autoridade

O inventário oferece **Desafiar Guardião** para Poneglyphs. Abrir a confirmação e marcar prontidão não altera a quantidade. A interface exibe os membros sem a pedra pelo nome e aguarda prontidão do grupo. Antes de enviar `start`, aguarda o mapa e os atlas selecionados; falha de imagem interrompe essa tentativa sem enviar o comando de consumo.

As operações usam `chronicles.execute` no cliente autenticado existente e preservam o nonce da preparação. O frontend não calcula dano, consumo, concessão de recompensas ou resultado. Retomada de encontro ativo ou concluído utiliza a projeção recebida, sem enviar outro início.

Os resultados exibem os nomes e níveis da equipe, sem repetir estados de prontidão da preparação. XP, Berry, drops e indicação de correio vêm da projeção do servidor. A preparação usa os valores do catálogo autoritativo.

A prévia automatizada usa `rewardsForGuardian`/`rewards` e a função oficial `xpNeeded`, carregada do build do servidor. Para Benn Beckman, o cenário exibe **5.999 XP e 20.000 Berry**. Nenhum valor de recompensa ilustrativo foi usado como valor de produto.

## Arena, sprites e avisos

A arena `santuario-poneglyphs` usa as 12 texturas aprovadas em um mundo de 1536 × 1152. Os testes chamam a navegação real do projeto: todas as quatro entradas alcançam o guardião; o mar e os limites externos bloqueiam passagem. As geometrias do manifesto e do runtime coincidem.

O renderer usa âncoras e proporções do atlas aprovado, com a folha separada de seis quadros de caminhada. Avisos de círculo, anel, linha e cone preservam a geometria enviada pelo servidor. O centro seguro do anel, largura da linha e abertura do cone possuem verificação por pixels. Emissões sequenciais e leques usam os pulsos já confirmados; pulsos futuros ou expirados não geram impacto visual.

O rótulo **Pressão em Xs** acompanha `chroniclesPressure.startsAt` e o relógio sincronizado. **Pressão do Guardião** só aparece após o servidor enviar `phase: active`; o cliente não ativa uma fase por conta própria. Há teste específico do limite entre aviso e ativação. A ajuda do evento explica que os ataques se intensificam com o tempo.

## Medidas de renderização e limites

Foram medidos 90 intervalos de frame para cada guardião, com mapa e um personagem no renderer de componentes, em Chromium headless com SwiftShader. A faixa observada foi **59.34–60.01 FPS**, com maior intervalo de **33.30 ms**. Esses valores descrevem somente essa cena local; não medem combate multiplayer, latência de rede, carga do servidor nem o jogo completo.

A execução solicitou **18,722,191 bytes** de assets no total ao percorrer os sete guardiões, o mapa e os ícones utilizados. Esse total não representa o download de um único encontro. Os tempos de seleção foram obtidos em HTTP local, sem simular uma conexão móvel. Benn já estava em cache na etapa de medição, e está identificado como `already-cached`. Medidas de cache iguais a zero estão rotuladas como abaixo da resolução do relógio.

O navegador usa snapshots controlados na fronteira de comandos para verificar apresentação, prontidão, nonce e retomada. **Esta execução não é uma sessão real conectada ao servidor.** Transações, consumo atômico, recompensas, reconexão multiplayer e combate autoritativo são responsabilidade dos testes de integração do backend, documentados separadamente.

## Reprodução

Testes de lógica, navegação, pixels e contratos de apresentação:

```sh
node --test tests/chronicles-world.test.cjs tests/chronicles-art.test.cjs tests/chronicles-ui.test.cjs tests/chronicles-peer-presentation.test.cjs
```

Verificação visual em navegador:

```sh
CHROMIUM_PATH=/caminho/do/chromium node tools/verify_chronicles_browser.cjs /tmp/chronicles-browser-verification
```

A verificação visual requer Node compatível com o projeto, o build atual do servidor em `apps/game-server/dist`, Playwright e um Chromium real. Usa os assets versionados do repositório e não exige conta de jogador. Gera `report.json` e capturas dos componentes no diretório informado.

## Integração com a base

`game.js` e `index.html` receberam merge de três vias com o main `0fb453388a61624c4740442dde87ca7acbd8d630`, preservando as mudanças do PR #504. O navegador usa `chronicles-rules.js` para receber o versionamento de assets do Pages; o wrapper `.cjs` permanece para consumidores CommonJS. Publicação e merge do PR não fazem parte desta validação local.
