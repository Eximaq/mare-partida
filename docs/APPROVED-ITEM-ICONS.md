# Ícones de itens aprovados — 9 de dezembro de 2026

O catálogo comparativo aprovado pelo proprietário contém **286 identidades**:
259 definições não cosméticas, 3 recursos virtuais e 24 espadas que aparecem
somente no compêndio. Os Visuais Completos de Zoro, Luffy e Coby foram excluídos
expressamente desta substituição.

## Fonte e reprodução

As 19 pranchas de arte gerada e aprovada estão no arquivo entregue ao proprietário
`kaizoku_catalogo_fontes_e_mapeamento.zip`. A comparação individual está em
`kaizoku_catalogo_comparativo_itens.pdf`. O manifesto em
`assets/ui/items-approved/manifest.json` registra a página do PDF, prancha,
retângulos de recorte, exclusões, identidade e SHA-256 de cada PNG. Não houve
nova geração artística na integração.

Para reproduzir os PNGs a partir desse ZIP, com Pillow instalado:

```bash
python tools/export_approved_item_icons.py /caminho/kaizoku_catalogo_fontes_e_mapeamento.zip --output-dir /tmp/approved-icons
python tools/build_item_art_registry.py
```

O exportador também aceita o diretório extraído do ZIP. A exportação validada
usou Pillow 13.0.0. Os PNGs são RGBA, 128 × 128, com reamostragem nearest-neighbor
e enquadramento derivado do `source_bbox` aprovado. A arte ocupa aproximadamente
90% do canvas; a interface deve apresentar esse canvas a 100% da área útil.

## Resolução de identidade

`item-art-data.js` é gerado pelo manifesto. `MareItemArt.path(key, definition)`
aceita o índice persistido, a chave canônica, uma definição ou uma instância
com `def`. `pathForLegacy(url)` cobre os caminhos antigos sem modificar os
objetos compartilhados pelo servidor. Os consumidores com caminhos antes
compartilhados passam a identidade específica:

| Identidade | Chaves |
|---|---|
| Fragmentos de Akuma E/D/C/B/A/S | `item-103` a `item-108` |
| Fragmentos de arma épica e lendária | `item-185` e `item-229` |
| Boost de XP de contrato e de loja | `item-186` e `item-247` |
| Baú épico de masmorra | `item-188` |
| Baús de equipamento do login diário | `item-259` e `item-260` |
| Recursos virtuais | `virtual-potion`, `virtual-mana-potion`, `virtual-item-fragment` |
| Espadas completas | `compendium-<id>`, inclusive aliases para as 16 espadas de inventário |

O renderer de itens consulta essa resolução em todas as telas. As quatro armas
que tinham folhas antigas para animação de slot também usam os ícones aprovados.
Os quadros do personagem, ataques, habilidades e transformações não foram
alterados. IDs, definições, atributos, receitas, preços e saves permanecem
idênticos.

## Slots e raridade

O fundo integral e a borda são derivados da raridade da instância. Supremo tem
fundo vermelho `#700b16` e borda `#ff2538`. O mesmo PNG é usado na mochila,
equipado e nos detalhes. Nome do slot fica abaixo do quadrado; quantidade,
aprimoramento e cadeado são overlays independentes.

As regras são limitadas à aba de equipamento e preservam a aba Visual. A janela
de inventário desktop pode aproveitar até 880 px de altura, limitada à viewport,
para acomodar os rótulos sem acrescentar rolagem desnecessária.

## Distribuição e fontes históricas

O build normal exclui os **376 ícones antigos e 4 sheets de slot** listados em
`retiredRuntimePaths`. Esses arquivos permanecem no repositório como fontes
históricas: 42 referências de materiais do personagem têm hashes vinculados
a eles. Nenhum desses 380 caminhos é recurso de animação native96, Visual
Completo, habilidade ou VFX. A opção explícita de revisão histórica do build
continua disponível.

Os 286 PNGs de produção somam **5.698.465 bytes**. O empacotador existente gera
os hashes de JS/CSS e o índice de conteúdo a partir dos bytes atuais, incluindo
o novo diretório. A migração visual não exige limpar saves nem alterar regras
de cache global.

## Verificação focal

```bash
node --test tests/item-art.test.cjs tests/approved-item-art.test.cjs tests/approved-item-art-consumers.test.cjs tests/icon-reused-art.test.cjs
node --import tsx --test tests/foundation/current-game-catalog.test.mts
CHROME_PATH=/caminho/chromium node tests/inventory-item-art-browser.cjs
python tools/build_pages.py --optimize
git diff --check
```

O teste de navegador usa o renderer real dos slots, todas as folhas do `index`
na ordem de produção, cinco viewports e os 286 PNGs em 32/40/56/72 px. Ele
verifica preenchimento, geometria, overlays, foco, preservação dos Visuais e
ausência de rolagem desnecessária no cenário desktop completo.

Também foi conferido o jogo local com personagem native96, sete peças do
Horizonte Final, equipagem e retirada pela interface, desktop e celular. Não
houve erro de página, PNG novo ausente ou solicitação de um dos ícones
aposentados nesse fluxo. A imagem abaixo usa um personagem de teste local.

![Inventário local com as novas artes equipadas](qa/approved-item-icons/inventory-desktop.png)
