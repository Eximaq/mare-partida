# Poneglyphs regionais e materiais dos guardiões — artes para aprovação

Este pacote acrescenta **14 artes individuais** ao PR #505: sete Poneglyphs e sete materiais exclusivos. Todas têm raridade prevista **Lendária**, fundo transparente e nenhuma moldura de inventário incorporada. A entrega é artística; o sistema de Crônicas do Século Perdido descrito no documento de planejamento ainda precisa de sua implementação própria.

O complemento solicitado inclui o mapa **Santuário dos Poneglyphs**, com original, WebP sem perdas e proposta espacial. Consulte [a documentação da arena](SANTUARIO-DOS-PONEGLYPHS.md).

## Prévia

- [Prancha geral com os sete pares](poneglyphs/previa-geral-thumb.webp)
- [Galeria HTML do repositório](poneglyphs/previa-repo.html)
- [Leitura dos ícones em tamanhos de inventário](poneglyphs/leitura-inventario.png)

A galeria do repositório usa arquivos locais relativos e permite filtrar as categorias, ampliar os itens e alternar entre fundos escuro, claro e quadriculado. O ZIP entregue inclui também a versão HTML autônoma, com as imagens embutidas. Os nomes e as indicações de raridade pertencem à apresentação; não fazem parte dos pixels dos itens.

## Mapeamento

| Região | Guardião | Poneglyph | Material exclusivo |
|---|---|---|---|
| East Blue | Benn Beckman | Poneglyph da Aurora | Cápsula do Haki do Ruivo |
| Alabasta | Bon Clay | Poneglyph de Pluton | Insígnia do Okama Kenpo |
| Skypiea | Enel | Poneglyph de Poseidon | Fragmento do Tambor Divino |
| Enies Lobby | Franky | Poneglyph da Justiça Silenciada | Núcleo de Energia Ciborgue |
| Thriller Bark | Brook | Poneglyph das Almas Perdidas | Essência da Alma Errante |
| Sabaody | Eustass Kid | Poneglyph das Correntes Partidas | Núcleo Magnético |
| Marineford | Marco | Poneglyph da Vontade Herdada | Pena da Fênix |

## Arquivos e contrato de exportação

- `art-source/regional-relics/originals/<id>.png`: 14 originais de **1254 × 1254 px RGBA**, preservados integralmente no ZIP entregue ao proprietário.
- `art-source/regional-relics/hd512/<id>.webp`: 14 prévias de detalhe **512 × 512 px**, WebP sem perdas.
- `assets/ui/regional-relics/<id>.png`: 14 ícones **128 × 128 px RGBA**, compatíveis com as dimensões do catálogo aprovado.
- `assets/ui/regional-relics/<id>.webp`: alternativas sem perdas, com **pixels RGBA idênticos** aos PNGs correspondentes.
- `assets/ui/regional-relics/manifest.json`: nomes, região, guardião, raridade, estado de aprovação, caminhos, dimensões, caixas visíveis, tamanhos e SHA-256.
- `art-source/regional-relics/art-direction.json`: especificações e prompts completos, uma geração independente por arte.
- `tools/export_regional_relics.py`: exportação reproduzível.
- `tools/preview_regional_relics.py`: composição reproduzível das pranchas e do HTML.

O conteúdo ocupa até **114 px** no maior eixo do ícone de 128 px, cerca de **89%**, com margem segura. O redimensionamento usa **nearest-neighbor**, como o catálogo do #498. A caixa de enquadramento considera alfa ≥ 8 para desconsiderar resíduos quase invisíveis do gerador. Essa regra determina somente o recorte; não reescreve o canal alfa do conteúdo, e os originais permanecem intactos.

**Disponibilidade das fontes:** os originais HD e as pranchas completas estão no `kaizoku_poneglyphs_guardioes_e_arena.zip`, entregue ao proprietário na conversa. O PR contém os ícones de 128 px, as versões de 512 px, os prompts, os manifestos, os exportadores e prévias leves. Para reproduzir a exportação a partir dos originais, extrair esse ZIP na raiz do checkout. O envio direto dos arquivos grandes não concluiu; nenhuma fonte foi substituída por uma imagem de resolução inferior no pacote entregue.

WebP é uma exportação adicional. O resolvedor aprovado atual espera PNG; portanto, sua implementação não foi alterada para buscar WebP automaticamente.

## Referências verificadas

- [PR #498 — substituição do catálogo aprovado](https://github.com/Eximaq/mare-partida/pull/498).
- [PR #505 — chefes regionais e Dachshund HD](https://github.com/Eximaq/mare-partida/pull/505).
- Commit de referência: `1ca2b7f3a09a51a9ce14e2b4751429134b0981b3`.
- `docs/APPROVED-ITEM-ICONS.md`, `item-art.js` e `assets/ui/items-approved/manifest.json`.
- Inspeção visual dos ícones aprovados 14, 32, 100, 102, 108, 180, 207 e 229 e da prancha de Benn Beckman do #505.

A geração utilizou a ferramenta de imagens integrada, individualmente para cada item. As pedras preservam perspectiva 3/4, massa de monólito, inscrições fictícias e a família de cores azul/acinzentada. Areia, correntes, luz espectral e reflexos regionais distinguem os sete itens. Não há Road Poneglyphs vermelhos.

## Estado da integração

O manifesto permanece com `approved: false`, `productionEnabled: false` e `status: pending-art-approval`, para a avaliação visual solicitada. As artes estão organizadas no mesmo PR #505, que continua em rascunho.

Este pacote não atribui índices de `itemDefs`, não modifica o manifesto dos 286 ícones já aprovados, não concede itens e não ativa drops ou encontros. O guia de caminhada e os sprites dos chefes e do Dachshund presentes no PR permanecem preservados.

Depois da aprovação e durante a implementação das Crônicas:

1. Usar os slugs e os vínculos deste manifesto como fonte de identidade visual.
2. Acrescentar os índices dos novos itens ao catálogo compartilhado de maneira aditiva.
3. Copiar os PNGs aprovados para o registro utilizado por `MareItemArt`, seguindo o exportador e o manifesto vigentes.
4. Manter moldura, cor de raridade, quantidade e etiquetas sob responsabilidade da interface.
5. Carregar apenas os ícones necessários ao fluxo em uso; não carregar os originais HD durante o jogo.
6. Integrar e testar as regras de servidor em sua entrega própria, conforme o documento de Crônicas.

Os originais são distribuídos no ZIP. As prévias 512 ficam fora de `assets/` para não aumentar o pacote estático normal. Apenas os ícones compactos e seu manifesto estão nessa árvore.

## Reprodução e verificação

```bash
# Extrair primeiro o pacote de fontes HD na raiz do checkout.
python tools/export_regional_relics.py
python tools/preview_regional_relics.py
```

O exportador verifica os 14 originais, o alfa real, as dimensões dos ícones, a margem da silhueta, a preservação dos originais e a igualdade de pixels entre PNG/WebP. O manifesto contém os tamanhos exatos e os hashes resultantes. A validação da prévia cobre desktop, viewport estreita, filtros e ampliação. Não há simulação de combate nesta entrega artística.
