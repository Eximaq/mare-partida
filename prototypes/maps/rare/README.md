# Ilha dos Animais Raros — mapa modular vivo

Prévia explorável do **Kaizoku Idle**, preparada para o [PR #422](https://github.com/Eximaq/mare-partida/pull/422). A ilha tem composição própria, com trilhas entre clareiras, vegetação tropical, criaturas híbridas, uma enseada e a rocha dos cinco baús vazios. O terreno usa materiais separados; árvores, animais e marcos são sprites independentes.

Os quatro atlas desta ilha foram criados para esta entrega. A Vila Dawn serve de referência para qualidade, perspectiva e escala visual. A reutilização se limita à infraestrutura necessária de navegação, câmera e movimento ambiental, além das seis folhas de Luffy usadas para demonstrar a escala do personagem. Essas folhas são referenciadas em `../dawn/assets/luffy/`, sem duplicação.

**A prévia pertence à revisão do PR, sem merge e sem ativação no jogo online.** Os dados mantêm `approved:false` e `productionEnabled:false`. O [contrato de integração](INTEGRACAO.md) distingue as posições desta composição dos dados autoritativos atuais.

## Abrir

Na raiz do repositório:

```bash
python -m http.server 8000
```

Abra [a prévia local](http://localhost:8000/prototypes/maps/rare/index.html). Sirva a raiz completa: o personagem e o módulo de movimento ambiental são dependências compartilhadas do repositório.

## Mundo vivo

A composição reúne **188 objetos independentes**, incluindo **36 árvores**, **132 plantas** e **12 animais de seis tipos**. São 44 bases físicas; a vegetação baixa e a fauna decorativa não bloqueiam a exploração. A costa fecha o retângulo do mundo, e as trilhas curvas usam a mesma geometria na renderização e na filtragem das plantas.

O cenário combina água e espuma junto à costa, vento na vegetação, movimento discreto da fauna e balanço da canoa. Os efeitos são visuais: não movem bases de colisão nem alteram recompensas ou combate. O terreno permanece estável, e os objetos entram na composição por sua base, permitindo a passagem do personagem atrás das copas e dos marcos.

As interações são locais à prévia. O retorno ao porto reposiciona o personagem na chegada; não executa viagem no servidor. Os baús são cenário e não concedem tesouro. A fauna decorativa não substitui os Cocox do jogo.

## Arte e procedência

| Arquivo | Conteúdo |
|---|---|
| `assets/rare-materials.png` | Gramas, solo de trilha, areia, água e calcário |
| `assets/rare-flora.png` | Árvores, palmeira, samambaia, flores e cogumelos |
| `assets/rare-landmarks.png` | Rocha, arco de raízes, guardião, baús vazios, canoa e madeira de praia |
| `assets/rare-fauna-v1.png` | Seis criaturas híbridas, desenhadas para esta ilha |
| `assets/original-atlas.json` e `assets/fauna-atlas.json` | Metadados e recortes dos sprites |
| `assets/original-prompts.json` e `assets/fauna-prompts.json` | Prompts de criação |
| `assets.manifest.json` | Dimensões, hashes, origem e dependências reutilizadas |

Os atlas foram gerados com **`image_gen.imagegen` integrado**, em 1536 × 1024 pixels cada. Flora, marcos e fauna têm canal alfa. A composição é uma adaptação autoral para o projeto; os elementos temáticos remetem a [Gaimon](https://one-piece.com/character/Gaimon/index.html) e ao [episódio 18 de ONE PIECE](https://one-piece.com/anime/18/index.html). Imagens externas de referência não são distribuídas como assets.

Os arquivos foram produzidos para este fan-game. Isso não representa autorização sobre a franquia de terceiros nem uma declaração de licença livre irrestrita. Os detalhes de procedência acompanham o manifesto.

## Verificação

```bash
npm --prefix prototypes/maps/rare test
```

O comando executa cinco verificações focadas. Os resultados observados estão em [VERIFICACAO.md](VERIFICACAO.md). A prévia não comprova funcionamento do jogo online ou publicação em produção.

Os scripts `tools/render-review.cjs`, `tools/verify-render.cjs` e `tools/render-motion.cjs` usam `@napi-rs/canvas`, já declarado na raiz do projeto. `tools/package.cjs <pasta-destino>` gera um HTML único com todas as imagens incorporadas; `tools/verify-package.cjs <arquivo.html>` carrega esse pacote fora da árvore do projeto para verificar suas dependências.

![Visão geral da ilha](preview.jpg)
