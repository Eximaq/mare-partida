# Santuário dos Poneglyphs — arena das Crônicas

Mapa solicitado como complemento às 14 artes do PR #505. Trata-se de uma **arena compartilhada de guardiões**, preparada para a avaliação visual, com sete Poneglyphs no terraço norte, grande piso central desimpedido e uma ponte de entrada pelo sul.

![Prévia de escala com sprites existentes](poneglyphs/santuario-escala-thumb.webp)

A imagem acima é uma simulação de escala. Usa Benn Beckman do atlas do próprio PR #505, com altura de 112 px e âncora nos pés, e quatro personagens Luffy HD de referência com corpo de 96 px. Não é uma captura do evento funcionando.

## Direção artística

Referências examinadas no commit `1ca2b7f3a09a51a9ce14e2b4751429134b0981b3`:

- Arena atual das Sete Lâminas: materiais de piso, pedra, ruínas e detalhes de bronze.
- Coliseu de Dressrosa: câmera aérea inclinada, profundidade das paredes e área de combate livre.
- Poneglyphs e ícones deste pacote: pedra azul-acinzentada, inscrições fictícias, dourado controlado e contornos definidos.

O mapa usa água turquesa, pedra azul/jade, ruínas e musgo periférico. Não há personagens, HUD, textos ou marcadores gravados na arte limpa. As estruturas ficam nas bordas, deixando o centro legível para ataques e sinalizações.

## Arquivos

| Recurso | Caminho |
|---|---|
| Original final, PNG RGB, 1448 × 1086, no ZIP | `art-source/regional-guardians-arena/santuario-dos-poneglyphs-original.png` |
| Imagem inteira WebP sem perdas, no ZIP | `art-source/regional-guardians-arena/santuario-dos-poneglyphs-lossless.webp` |
| 12 blocos WebP sem perdas, no PR e no ZIP | `assets/regional-guardians-arena/floor-<linha>-<coluna>.webp` |
| Manifesto, hashes e proposta de posicionamento | `assets/regional-guardians-arena/manifest.json` |
| Prompts e referências | `art-source/regional-guardians-arena/art-direction.json` |
| Prévia leve de escala, no PR | `docs/chefes-regionais/poneglyphs/santuario-escala-thumb.webp` |
| Prévia de escala completa, no ZIP | `docs/chefes-regionais/poneglyphs/santuario-escala.png` |
| Exportador reproduzível | `tools/export_regional_guardian_arena.py` |

O WebP preserva exatamente os pixels RGB do original. Os 12 blocos de **362 × 362 px**, em quatro colunas e três linhas, recompõem a imagem inteira sem alterar nenhum pixel. Cada bloco ocupa **384 × 384 unidades** no mundo proposto; os alinhamentos coincidem com a navegação de 16 unidades. Não houve ampliação artificial da resolução dos arquivos. A resolução visual nativa e as dimensões propostas do mundo são campos separados.

Os originais e a imagem inteira estão no `kaizoku_poneglyphs_guardioes_e_arena.zip`, entregue ao proprietário na conversa. A divisão em blocos permite incluir a arte integral no PR e carregar texturas compactas. O envio direto dos arquivos maiores não concluiu; a imagem entregue permanece completa e sem redução de qualidade.

## Proposta espacial

**Mundo proposto: 1536 × 1152 unidades**, proporção 4:3, com navegação de 16 unidades, seguindo a granularidade das arenas atuais. A arte tem a mesma proporção e pode ser desenhada nessa área sem deformação.

| Ponto | Coordenadas propostas |
|---|---|
| Guardião | (768, 480) |
| Jogador 1 | (640, 832) |
| Jogador 2 | (736, 832) |
| Jogador 3 | (832, 832) |
| Jogador 4 | (928, 832) |
| Retorno/saída sul | (768, 1072) |

O manifesto inclui um polígono de piso central e um retângulo da ponte, medidos sobre a composição. **São dados de desenho para a integração futura**, não colisões já instaladas no cliente ou servidor. A máscara navegável final, o alcance das habilidades e o movimento precisam ser validados durante a implementação do evento.

## Integração posterior

O mapa permanece com `approved: false`, `productionEnabled: false` e `runtimeRegistered: false`. Não foi adicionado ao catálogo de viagens e não ativa encontros.

As arenas atuais têm renderização de piso, objetos ordenados pelos pés e primeiro plano. Este arquivo é a arte completa da arena; não é apresentado como um módulo de terreno já implementado. As estruturas periféricas estão fora da área proposta de movimento, facilitando a adaptação ao renderer existente. Caso a integração separe elementos de primeiro plano, manter os mesmos pontos de apoio e a área de piso.

Carregar os blocos necessários sob demanda ao entrar na instância e reutilizar suas texturas. Os originais são distribuídos no ZIP e ficam fora de `assets/`. Não incorporar chefes, jogadores, indicadores de dano ou efeitos de habilidade ao bitmap de fundo.

## Verificação

- Sete monólitos azuis visíveis; sem pedras vermelhas.
- Centro livre e entrada sul identificável.
- Canto superior esquerdo revisado, sem marca-d'água.
- Original preservado e igualdade de pixels PNG/WebP e reconstrução dos 12 blocos verificadas pelo exportador.
- Composição com sprites reais para conferir a escala visual.
- Nenhuma afirmação de combate, navegação autoritativa ou carregamento online testado.

```bash
# Extrair primeiro o pacote de fontes HD na raiz do checkout.
python tools/export_regional_guardian_arena.py
```
