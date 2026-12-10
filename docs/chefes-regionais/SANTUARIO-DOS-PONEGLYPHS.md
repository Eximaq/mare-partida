# Santuário dos Poneglyphs — arena das Crônicas

Mapa solicitado como complemento às 14 artes do PR #505. Trata-se de uma **arena compartilhada de guardiões**, aprovada e integrada à branch do PR #505, com sete Poneglyphs no terraço norte, grande piso central desimpedido e uma ponte de entrada pelo sul.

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
| Manifesto, hashes e posicionamento de runtime | `assets/regional-guardians-arena/manifest.json` |
| Prompts e referências | `art-source/regional-guardians-arena/art-direction.json` |
| Prévia leve de escala, no PR | `docs/chefes-regionais/poneglyphs/santuario-escala-thumb.webp` |
| Prévia de escala completa, no ZIP | `docs/chefes-regionais/poneglyphs/santuario-escala.png` |
| Exportador reproduzível | `tools/export_regional_guardian_arena.py` |

O WebP preserva exatamente os pixels RGB do original. Os 12 blocos de **362 × 362 px**, em quatro colunas e três linhas, recompõem a imagem inteira sem alterar nenhum pixel. Cada bloco ocupa **384 × 384 unidades** no mundo do evento; os alinhamentos coincidem com a navegação de 16 unidades. Não houve ampliação artificial da resolução dos arquivos. A resolução visual nativa e as dimensões do mundo são campos separados.

Os originais e a imagem inteira estão no `kaizoku_poneglyphs_guardioes_e_arena.zip`, entregue ao proprietário na conversa. A divisão em blocos permite incluir a arte integral no PR e carregar texturas compactas. O envio direto dos arquivos maiores não concluiu; a imagem entregue permanece completa e sem redução de qualidade.

## Geometria e navegação integradas

**Mundo: 1536 × 1152 unidades**, proporção 4:3, com navegação de 16 unidades, seguindo a granularidade das arenas atuais. A arte tem a mesma proporção e pode ser desenhada nessa área sem deformação.

| Ponto | Coordenadas no mundo |
|---|---|
| Guardião | (768, 480) |
| Jogador 1 | (640, 832) |
| Jogador 2 | (736, 832) |
| Jogador 3 | (832, 832) |
| Jogador 4 | (928, 832) |
| Retorno/saída sul | (768, 1072) |

O módulo `chronicles-world.js` usa o polígono de piso central e o retângulo da ponte registrados no manifesto. A navegação de 16 unidades é compartilhada com `world-catalog.cjs`, `server-navigation.cjs` e o renderer existente. Entrada, quatro posições iniciais, conexão ao centro, limites e linha de visão foram verificados com a navegação real.

## Integração do evento

O mapa está registrado como `santuario-poneglyphs`, com `approved: true`, `productionEnabled: true` e `runtimeRegistered: true`. O acesso ocorre pela instância autorizada das Crônicas; o mapa não é um destino de viagem comum e não mistura monstros ou jogadores de outros encontros.

A arena é a mesma arte aprovada para os sete guardiões. As diferenças regionais são representadas pelos Poneglyphs, pelo guardião selecionado e pelas respectivas habilidades. As estruturas periféricas permanecem fora do piso navegável. Chefes, jogadores, avisos de área, dano e efeitos são desenhados pelo jogo, separados da imagem de fundo.

Os 12 blocos somam **1.852.974 bytes** e são carregados durante a preparação. O cliente aguarda mapa e atlas do guardião antes de emitir o comando de início; falha no carregamento impede esse comando. O consumo efetivo da chave continua sendo uma operação atômica do servidor. Texturas preparadas são reutilizadas nas tentativas seguintes.

O PR permanece em rascunho. A integração está pronta para revisão na branch; a atualização do backend e sua migração são descritas no [guia de implementação](CRONICAS-IMPLEMENTACAO.md).

## Verificação

- Sete monólitos azuis visíveis; sem pedras vermelhas.
- Centro livre e entrada sul identificável.
- Canto superior esquerdo revisado, sem marca-d'água.
- Original preservado e igualdade de pixels PNG/WebP e reconstrução dos 12 blocos verificadas pelo exportador.
- Composição com sprites reais para conferir a escala visual.
- Navegação real, deslocamentos de habilidades e limites verificados por testes.
- Renderização real no Chromium e HUD em desktop, celular retrato e paisagem.
- Combate e transações verificados separadamente no motor e em PostgreSQL; as capturas do componente não representam uma sessão autenticada no servidor de produção.

```bash
# Extrair apenas art-source/regional-guardians-arena/ do pacote HD.
python tools/export_regional_guardian_arena.py
```
