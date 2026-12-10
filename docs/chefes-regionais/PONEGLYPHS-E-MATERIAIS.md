# Poneglyphs regionais e materiais dos guardiões — artes aprovadas e integradas

Este pacote acrescenta **14 artes individuais** ao PR #505: sete Poneglyphs e sete materiais exclusivos. Todas têm raridade **Lendária**, fundo transparente e nenhuma moldura de inventário incorporada. O proprietário aprovou explicitamente as 14 artes e o mapa em 10/12/2026 e autorizou sua integração no mesmo PR. O sistema está implementado na branch; o PR permanece em rascunho, sem merge nem ativação no servidor de produção. Consulte [a implementação e o procedimento de atualização do servidor](CRONICAS-IMPLEMENTACAO.md).

O complemento solicitado inclui o mapa **Santuário dos Poneglyphs**, com original, WebP sem perdas e navegação compartilhada entre cliente e servidor. Consulte [a documentação da arena](SANTUARIO-DOS-PONEGLYPHS.md).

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

**Disponibilidade das fontes:** os originais HD e as pranchas completas estão no `kaizoku_poneglyphs_guardioes_e_arena.zip`, entregue ao proprietário na conversa. O PR contém os ícones de 128 px, as versões de 512 px, os prompts, os manifestos, os exportadores e prévias leves. Para reproduzir a exportação a partir dos originais, extrair somente `art-source/regional-relics/originals/` desse ZIP na raiz do checkout, preservando os exportadores e manifestos atuais da branch. O envio direto dos arquivos grandes não concluiu; nenhuma fonte foi substituída por uma imagem de resolução inferior no pacote entregue.

WebP é uma exportação adicional. O resolvedor aprovado atual espera PNG; portanto, sua implementação não foi alterada para buscar WebP automaticamente.

## Referências verificadas

- [PR #498 — substituição do catálogo aprovado](https://github.com/Eximaq/mare-partida/pull/498).
- [PR #505 — chefes regionais e Dachshund HD](https://github.com/Eximaq/mare-partida/pull/505).
- Commit de referência: `1ca2b7f3a09a51a9ce14e2b4751429134b0981b3`.
- `docs/APPROVED-ITEM-ICONS.md`, `item-art.js` e `assets/ui/items-approved/manifest.json`.
- Inspeção visual dos ícones aprovados 14, 32, 100, 102, 108, 180, 207 e 229 e da prancha de Benn Beckman do #505.

A geração utilizou a ferramenta de imagens integrada, individualmente para cada item. As pedras preservam perspectiva 3/4, massa de monólito, inscrições fictícias e a família de cores azul/acinzentada. Areia, correntes, luz espectral e reflexos regionais distinguem os sete itens. Não há Road Poneglyphs vermelhos.

## Estado da integração

O manifesto registra `approved: true`, `productionEnabled: true`, `runtimeRegistered: true` e `status: approved-integrated`. Esses campos permitem o uso dos recursos pelo código desta branch; não significam que o PR tenha sido mesclado ou que o servidor online já tenha sido atualizado.

Os índices são aditivos: **262–268** para os Poneglyphs e **269–275** para os materiais, na ordem da tabela acima. As definições anteriores **0–261** permanecem intactas. O Fragmento de Arma Lendária continua usando a definição existente **229**.

`MareItemArt` resolve diretamente os PNGs em `assets/ui/regional-relics/`. Não há uma segunda cópia dos ícones em `items-approved/`. O registro contém 300 identidades: os 286 ícones anteriores e as 14 artes aprovadas. Molduras, cores de raridade, quantidades e etiquetas continuam sob responsabilidade da interface.

Poneglyphs e materiais são negociáveis, aceitos no Mercado dos Mares e no armazém e empilháveis até 9.999. O classificador de equipamentos não os inclui em venda ou desmontagem automática. Os originais e as prévias de 512 px ficam fora do carregamento normal do jogo. Não foram criadas receitas para esses materiais.

O exportador conserva a aprovação somente quando a identidade e o SHA-256 do original continuam iguais. Uma fonte modificada perde a aprovação visual automaticamente; os índices de catálogo já atribuídos não são renumerados.

## Reprodução e verificação

```bash
# Extrair apenas art-source/regional-relics/originals/ do pacote HD.
python tools/export_regional_relics.py
python tools/preview_regional_relics.py
```

O exportador verifica os 14 originais, o alfa real, as dimensões dos ícones, a margem da silhueta, a preservação dos originais e a igualdade de pixels entre PNG/WebP. O manifesto contém os tamanhos exatos e os hashes resultantes. A validação da prévia cobre desktop, viewport estreita, filtros e ampliação. As simulações do sistema integrado estão documentadas em [CHRONICLES-BALANCE.md](CHRONICLES-BALANCE.md); a validação de arte e o teste de combate são evidências distintas.
