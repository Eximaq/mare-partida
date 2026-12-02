# Arte da Masmorra dos Chefes

Criada em 2 de dezembro de 2026 para a atualização visual do mapa `quest-dungeons` no PR #422 de Kaizoku Idle.

## Origem e direção

Os três atlases foram gerados com `image_gen.imagegen` para esta arena. Não foram copiados cenários de Dawn, Conchas ou Orange Town. O padrão compartilhado é a pintura HD de aventura, perspectiva frontal vista levemente de cima, contornos finos, luz superior esquerda e objetos separados por profundidade. A composição é uma fortaleza marítima original; não apresenta a arena como reprodução de um lugar canônico.

Paleta: calcário claro, basalto azul-acinzentado, bronze envelhecido, mar verde-petróleo e tecido vermelho. Os motivos de roda de leme, bússola, âncora e correntes unem arquitetura e pequenos objetos.

## Referências pesquisadas

- [Dressrosa — ONE PIECE.com](https://one-piece.com/story/dressrosa/index.html): contexto oficial do torneio no coliseu; referência para o caráter monumental de uma arena de combate.
- [Coliseu Corrida — One Piece Wiki](https://onepiece.fandom.com/pt/wiki/Coliseu_Corrida): disposição da arena sobre água e galeria ao redor, usada como referência espacial.
- [Coliseu Corrida — OPEX](https://opexcast.com.br/informacao/coliseu-corrida/): referências visuais de fachada e arena.
- [Impel Down — ONE PIECE.com](https://one-piece.com/story/impel_down/index.html): referência de fortaleza marítima e portões monumentais.

As páginas e imagens de referência foram consultadas para direção visual. Seus arquivos de imagem não foram incorporados ao jogo. A ilustração desta arena foi criada separadamente. One Piece e seus personagens pertencem aos respectivos titulares; este registro descreve a procedência dos arquivos e não concede licença de propriedade intelectual.

## Conteúdo dos atlases

| Arquivo | Conteúdo | Formato |
| --- | --- | --- |
| `architecture.png` | Portão, galeria, bastião, pilar, muralha, escada | 1536 × 1024, transparência |
| `props.png` | Braseiro apagado, estandarte, armas, canhão, baú, âncora com corrente | 1536 × 1024, transparência |
| `materials.png` | Calcário, ardósia, água, basalto, arenito e cascalho | 1536 × 1024, seis áreas de 512 × 512 |

Os recortes exatos constam de `boss-arena-living-data.js`; não se deve recortar os objetos automaticamente em células iguais. O fogo, a fumaça, as brasas, o vento e a espuma são desenhados pelo motor sobre estes materiais. `generation-prompts.json` guarda os prompts completos, e `manifest.json` registra os hashes dos arquivos.

O Luffy da prévia é o personagem já presente no projeto, copiado sem alterações dos sprites aprovados de Orange Town. Seu uso é restrito à navegação demonstrativa; a integração no jogo continua usando os atores reais do combate.
