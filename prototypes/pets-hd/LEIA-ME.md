# Kaizoku Idle: pets HD, revisão 3

> Integração no mesmo PR #518: o sistema funcional está documentado em
> [Sistema de mascotes](../../docs/pets/README.md). Os atlas deste diretório
> foram preservados. O texto abaixo registra o escopo da etapa de arte aprovada;
> regras, obtenção e IDs funcionais são definidos por `pet-rules.js`.

Catálogo visual, não um sistema de pets. Não altera o cliente principal, saves, servidor, economia nem regras de obtenção. Abra `preview.html` neste diretório após obter os arquivos.

| ID estável | Nome visível | Rank | Ação característica |
|---|---|:---:|---|
| chouchou | Chouchou | D | Trote alternado e cumprimento com a patinha |
| den-den-mushi | Den Den Mushi | D | Onda na base e telefone fora do gancho |
| gonbe | Gonbe | C | Encolhe antes de saltar e dobra uma orelha |
| hattori | Hattori | C | Voos curtos com batidas de asa e gesto de alisar as penas |
| suu | Suu | B | Passada leve e reverência brincalhona |
| karoo | Karoo | B | Passos alternados com os pés palmados; abre as asas |
| dugongo-kung-fu | Dugongo Kung-Fu | A | Passos em guarda e treino com a nadadeira |
| salome | Salome | A | Desenrola e recolhe as espiras; ergue a cabeça |
| komachiyo | Komachiyo | S | Trote pesado e abaixa as patas dianteiras em guarda |
| onimaru | Onimaru | S | Passada elegante de raposa; baixa o focinho e ergue a cauda |

O mapa `namesById` em `manifest.json` é a ligação estável de ID, nome, rank e arquivos de cada pet; aparência não é identificador. Os 10 clipes de repouso da revisão anterior foram reaproveitados sem mudar os arquivos. As passadas e os gestos têm novas poses desenhadas em Sul, Norte, Leste e Oeste, com quadros intermediários; o gesto começa e termina no repouso aprovado.

## Leitura dos atlas

- WebP RGBA sem perda, células de 208 × 176, pivô fixo (104,150), referência visual de renderização 0,5 no mapa.
- A sequência de direções é Sul, Norte, Leste, Oeste. Velocidade: 24 FPS.
- Para direção zero-based `d` e frame zero-based `f`: `x=(f%cols)*208` e `y=(d*rowsPerDirection+floor(f/cols))*176`.
- Respeite `clips[action].frames`; não reproduza as células vazias. Repouso e deslocamento fazem loop. Gesto é one-shot e retorna ao repouso.
- Use nearest-neighbor. O salto do Gonbe e as batidas do Hattori alteram a altura visual sem mexer na posição de chão. Uma integração futura deve desacoplar posição e colisão da animação e ligar a cadência da passada à velocidade real do seguidor.

## Verificação

Em ambiente com Python + Pillow: `python verify.py .` a partir deste diretório. O verificador lê as imagens em vez de confiar só nos metadados e confere nomes/IDs, recortes, pose distinta nos quadros centrais e volta ao idle.

Fan art de One Piece para avaliação de assets. Os personagens pertencem aos seus respectivos titulares.

### Correção dos quadros intermediários

- Chouchou: Leste no deslocamento e no gesto.
- Hattori, Suu, Karoo, Salome, Komachiyo e Onimaru: deslocamento e gesto em Sul, Norte, Leste e Oeste.
- Nos clipes corrigidos, mantêm-se desenhos integrais de contato, passagem, preparação, ação e recuperação. Não há mistura ou deformação entre poses. As listas `clips[action].keyPoseFrames` marcam as trocas de desenho, sem mudar os índices, a leitura do atlas ou o pivô.
- Os dez repousos, nomes, IDs, ranks e clipes não apontados foram preservados. Esta revisão continua sem integração no jogo.
