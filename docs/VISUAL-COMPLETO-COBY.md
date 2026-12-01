# Coby — Visual Completo / Tripulação da Alvida

O visual usa o Coby do início da história: porte pequeno, cabelo rosa, óculos redondos e roupa da época da tripulação da Alvida. A identidade aprovada é a referência para todas as direções e animações.

## Item, posse e compatibilidade

`visual_completo_coby` ocupa o índice **251**, acrescentado ao final do catálogo. Os índices 0–250 permanecem intactos, incluindo Zoro no 187, Luffy no 246 e os consumíveis de troca de classe/facção no 249/250. O ícone fica em `assets/skins/visual-completo/coby/icon.png`.

O item usa o slot `visual_completo` e aceita Espadachim, Lutador, Atirador, Gatuno, Ciborgue, Estrategista e Curandeiro. Equipar, substituir e retirar passam pelos fluxos de instância possuída já existentes. A extensão do limite do schema para 251 permite ler e salvar o item no servidor; índices a partir de 252 continuam rejeitados.

O visual não concede atributos, armas funcionais, habilidades, impactos ou recursos. Não há concessão automática, inclusão em drops, alteração de instâncias antigas ou mudança dos benefícios de doação do Luffy.

## Sete aparências de equipamento

Cada classe usa uma única aparência temática do Coby, independentemente do ID da arma funcional. Essa escolha é intencional: a arma original continua equipada, mantém seus atributos e executa as regras normais de combate.

| Classe | Família visual | Habilidade 0 | Habilidade 1 |
| --- | --- | --- | --- |
| Espadachim | `sword_sabre` | `special_sword_tide` | `special_sword_horizon` |
| Lutador | `brawler_bare` | `attack_brawler_bare` | `guard_brawler_bare` |
| Atirador | `gunner_rifle` | `attack_gunner_rifle` | `burst_gunner_rifle` |
| Gatuno | `rogue_dual_daggers` | `attack_rogue_dual_daggers` | `dance_rogue_dual_daggers` |
| Ciborgue | `cyborg_cannon` | `taunt_cyborg_cannon` | `guard_cyborg_cannon` |
| Estrategista | `strategist_staff` | `channel_strategist_staff` | `channel_strategist_staff` |
| Curandeiro | `healer_staff` | `channel_healer_staff` | `bless_healer_staff` |

As sete famílias têm repouso, caminhada, ataque e dano, totalizando 28 ciclos básicos. Dez ciclos especiais e `cast_palm_shared` completam o contrato de **39 ciclos**, com oito quadros em cada uma das quatro direções: **1.248 quadros direcionais**. Oeste espelha Leste, mantendo a ordem temporal.

Sem arma funcional, o personagem usa os movimentos de mãos livres. Os poderes com mão livre selecionam `cast_palm_shared`, ocultam a aparência da arma durante o gesto e retornam à classe equipada. A proteção do Ciborgue sem arma usa `guard_brawler_bare`. Zoan conserva prioridade e morte segue o caminho nativo existente.

## Renderização e continuidade

- `coby-animation.js` seleciona as sete famílias e reutiliza o cálculo puro de quadro, contato, desenho e enquadramento de `luffy-animation.js`. Nenhuma arte do Luffy é usada pelo Coby.
- `visual-completo-coby.js` carrega apenas os atlases necessários, valida retângulos e dimensões, prepara a classe local e mantém uma pose pronta enquanto a próxima imagem chega.
- `visual-completo-renderer.js` despacha entre Zoro, Luffy e Coby. As caches das duas skins de sete classes são independentes; desenhar um jogador remoto não assume a preparação do personagem local.
- `game.js` transmite índice de habilidade, direção e relógio tanto para o jogador local quanto para os pares online, inclusive habilidades de proteção/cura.
- `paper-doll-96-lobby.js` conserva o corpo nativo enquanto o Coby não estiver pronto em mapa, silhueta, retrato e pares. A projeção de fallback não modifica o equipamento salvo.

A altura corporal do Coby no mapa é **96 unidades**, inferior às 105 do Luffy, com a âncora nos pés. Hitboxes, alcance, deslocamento e combate permanecem no sistema existente. O desenho usa nearest-neighbor; a redução de texturas para o mapa usa o modo `pixelated`.

## Contrato dos assets

O runtime lê `assets/skins/visual-completo/coby/atlas.json`. O arquivo declara `skinId`, `loadouts`, `skills`, `clips` e `sources`. Cada clipe precisa de oito quadros válidos por direção, `rect`, `anchor`, `visibleBounds`, `bodyHeight`, `scale`, `fps` e `loop`; golpes usam `contactFrame:4` em sincronia com o relógio real.

Cada fonte declara caminho relativo sob `atlases/`, dimensões e SHA-256. Para reutilizar a textura Leste no Oeste, o atlas declara `worldPresentation.mirrorWest:true`, o mesmo `sourceSha256` nos dois lados e células de dimensões iguais. Correções horizontais de caminhada podem ser registradas em `worldPresentation.walkOffsets`; elas não alteram a posição lógica.

`tools/build_pages.py`, `index.html` e `ui-preview.html` incluem o seletor e o renderer novos. Alterações no compositor nativo exigem regenerar `tools/paper-doll-96-v3/player-pack.json` pelo comando existente `python3 tools/player96_release.py --write` antes da publicação.

## Verificação

Os testes de Coby exercitam o catálogo real, posse/equipamento, preservação dos itens 0–250, todas as 42 armas funcionais, 14 habilidades, mãos livres, relógio de contato, preparação e retenção de poses, espelhamento, consumidores locais/remotos e fallback. A fixture pequena de atlas serve aos testes de código; ela não substitui a inspeção das imagens entregues.

Comandos focados:

```bash
node --test tests/coby-visual-completo.test.cjs tests/coby-game-consumers.test.cjs tests/visual-completo-luffy-renderer.test.cjs tests/visual-completo-luffy-game.test.cjs tests/visual-completo-consumers.test.cjs
node --import tsx --test tests/foundation/coby-visual.test.mts tests/foundation/visual-completo.test.mts tests/foundation/current-game-catalog.test.mts
```

A validação dos PNGs, a revisão visual de cada ciclo e a execução em navegador com o pacote final são etapas separadas da validação do código.

### Validação local da retomada — 01/12/2026

- 77 testes de Coby, Luffy e consumidores compartilhados passaram; os seis testes focados de foundation/catálogo também passaram.
- Os quatro testes de `tests/coby-assets.test.cjs` passaram com o pacote final: hashes dos PNGs, oito poses por direção, limites dos recortes, escala do Atirador e resolução de todas as ações/classes/habilidades.
- A prévia HTML foi corrigida para carregar `luffy-animation.js` antes de `coby-animation.js`. A falha foi reproduzida com os scripts declarados no HTML e a mesma resolução de pose passou após a correção.
- A prévia em vídeo usa os sprites e o módulo de animação reais: 39 ciclos, 1280×580, 24 FPS, aproximadamente 70 segundos. Ela não comprova execução dentro do mapa.
- A suíte antiga do Zoro apresentou duas limitações separadas: PNG de fonte ausente neste checkout parcial e harness de `useSkill` sem `classSkillArt`. A segunda falha foi reproduzida no `game.js` original da base `ebd793c`.
- O build local não chegou a gerar `dist`: o transporte do índice nativo (`tools/native-index-transport.json` / `tools/rework-modular-outfits-hd/index.json.gz`) não estava materializado nesta cópia. Os helpers recuperados permaneceram idênticos à base; nenhuma verificação foi desativada. Os workflows existentes de PR executam o build no checkout completo.
- A verificação visual em navegador permaneceu indisponível: o lançador Chromium local não possui o binário e o navegador remoto recusou acesso à prévia local. Não foi realizado playtest no mapa nem validação online entre dois clientes nesta sessão.

### Base preservada do catálogo

O snapshot desta integração foi obtido do `item-catalog.js` sem alterações em `ebd793cd57ad341345ec425fd7585f18473e81bb`: **251 definições existentes**, incluindo Luffy, os dois boosts e as trocas de classe/facção. O teste fixa o hash de todas essas definições e das regras de inventário em `fbc444626872b8cac98651f494d920c47ab0ea46928c4baa8783cd6f41eed653`; Coby entra somente depois delas, no índice 251.

Os snapshots anteriores dos prefixos 103 e 246 já falhavam nessa base. A causa foi isolada nas três caixas de pérolas, índices 58–60: [571e46d](https://github.com/Eximaq/mare-partida/commit/571e46d607e0bf12f5440acafe07f5492a0b7053) adicionou seus ícones e [3d820c7](https://github.com/Eximaq/mare-partida/commit/3d820c7b1f85cf9367b958fd3d2b8432a88ceb82) substituiu `boxQuantity:1` por `stackLimit:99999`. Reverter somente esses campos em memória reproduziu exatamente os três hashes antigos. A atualização dos testes reconhece essas alterações já presentes em `main` e protege integralmente a base atual; esta integração não altera caixas, regras de empilhamento ou migrações.

### Oferta por Berry e painel móvel

A arte do anúncio e o botão vieram dos dois PNGs fornecidos para a oferta. Os arquivos em `assets/ui/coby-offer/` preservam as dimensões de 1122×1402 e 2172×724, respectivamente. A janela usa a arte inteira e a posição do botão é calculada como proporção da imagem. O Coby fica diretamente abaixo do BETA, em uma coluna separada do painel do personagem. Na HUD móvel recolhida, a carteira volta a mostrar Berry, Kairoseki e VIP.

A oferta usa o índice 251. A compra online usa o comando `items.buy-coby`, sem parâmetros de preço enviados pelo cliente. O servidor valida a capacidade e o saldo, debita 1.000.000 de Berry e grava uma unidade negociável e o recibo do comando na mesma transação. O recibo permite repetir o pedido pendente sem duplicar a entrega. O modo local salva os dois efeitos juntos no save da demonstração. O item entra na aba Visual e pode ser equipado pelo mesmo fluxo já existente.

#### Verificação desta etapa

- PostgreSQL isolado e API HTTP reais. Passaram saldo insuficiente, mochila cheia, preço enviado indevidamente pelo cliente, falha de gravação com rollback, dois envios simultâneos do mesmo pedido, versão antiga, recarga em nova sessão, negociação permitida e equipamento no slot de Visual Completo.
- Chromium no desktop e celular. A arte ficou inteira, a posição da área de compra permaneceu proporcional, Escape e o botão de fechar funcionaram e o diálogo bloqueou movimento por clique e teclado. A compra local debitou uma vez e foi preservada no reload.
- Dois clientes Chromium independentes com o servidor e o PostgreSQL de teste no mesmo Lobby confirmaram a compra por Berry, a pilha BETA/Coby, o VIP e os saldos visíveis e o desenho de Coby equipado para o comprador e para o outro jogador.
- Os testes de assets, catálogo, consumidores, sete classes e prévia móvel foram mantidos e executados. Os checks gerais registrados no PR continuam aplicáveis.

[Botão no desktop](coby-oferta/hud-pc.webp) · [Oferta no celular](coby-oferta/oferta-celular.webp).
