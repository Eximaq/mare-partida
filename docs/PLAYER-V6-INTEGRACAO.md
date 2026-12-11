# Personagem V6 — integração e publicação

O personagem modular aprovado usa `player-visual.js` como interface comum para
mapa, personagens remotos, retratos, inventário, personalização e arenas. O
runtime articulado está em `player-v6-runtime.js` e `player-v6/`; as imagens e o
manifesto estão em `assets/player-v6/`.

## Recursos preservados

As skins Visual Completo, sprites de monstros, NPCs e mapas mantêm seus módulos
e suas imagens. A substituição remove o antigo compositor modular e seus atlas
do carregamento e da publicação. Os saves, IDs de itens e regras de combate
continuam pertencendo aos sistemas existentes.

O manifesto contém sete classes, quatro direções e 42 armas equipáveis. A
entrada adicional `reference` é interna ao manifesto e não representa outra
arma equipável. O estado sem arma é resolvido pelo compositor.

Os estilos femininos existentes continuam disponíveis. O rabo de cavalo e a
trança receberam correções de pivô nas mechas frontais para deixar os olhos
visíveis; os pixels das imagens aprovadas foram preservados. Os três novos
penteados propostos (coques duplos, cachos longos e longo com franja) foram
retirados desta entrega por orientação do proprietário.

Esquiva e recarga usam temporariamente a pose parada, conforme autorizado.
Morte tem queda própria e mantém o quadro final até o retorno do ator. Essa
apresentação não altera os relógios de dano, ataque, recarga ou ressurreição.

Uma falha inicial no manifesto permite nova tentativa explícita sem recarregar
a página ou alterar o save. Pedidos rejeitados saem do cache compartilhado;
desenhar novamente, por si só, não dispara uma sequência de novas consultas.
Duelo e retratos do Coliseu preparam as skins pela mesma fila da fachada,
mantendo recursos pendentes em carregamento até a conclusão. A derrota na
reprodução do Coliseu usa o início da derrota registrado nos quadros da luta,
inclusive ao avançar, voltar ou chegar ao fim da reprodução.

## Publicar uma revisão coerente

Depois de modificar o manifesto, as imagens, os módulos do personagem ou sua
identidade visual, gere novamente a assinatura:

```sh
python3 tools/player_v6_release.py --write
python3 tools/player_v6_release.py --check
node --test tests/player-v6-publication.test.cjs tests/player-v6-release.test.cjs
python3 tools/build_pages.py --optimize
```

`--check` verifica todas as fontes nos perfis desktop, mobile e economy, seus
hashes e dimensões WebP, os seis movimentos básicos por classe e a cobertura
das 42 armas. O build recusa uma assinatura desatualizada antes de publicar.
Os scripts publicados recebem hashes na URL; o manifesto recebe sua própria
revisão. O catálogo de instalação inclui o conjunto V6 e não percorre mais os
diretórios do compositor anterior.

As antigas bancadas do personagem ficam disponíveis no histórico Git. A opção
`--include-reviews` preserva apenas prévias independentes ainda presentes no
repositório; ela não reativa o antigo pipeline do personagem.

## Validação e limites

Os resultados desta integração, a classificação da suíte global no checkout
parcial e os limites de ambiente estão em [PLAYER-V6-VALIDACAO.md](PLAYER-V6-VALIDACAO.md).

`npm run test:player-v6` verifica o compositor e os consumidores com as imagens
V6 reais. A cobertura inclui os 92 equipamentos visuais do catálogo: 42 armas
e 50 peças de peitoral, calça, botas, luvas e chapéus. Cada peça de roupa foi
preparada e pintada nos dois corpos e nas quatro direções, confirmando que
produz pixels diferentes do personagem sem a peça. A matriz de classes cobre
idle, caminhada, corrida, ataque, cast, ferimento e morte; testes específicos
confirmam que recarga e esquiva usam exatamente o idle autorizado.

Também são verificados os IDs persistidos e a imutabilidade do save, as
paletas de pele/cabelo/olhos, os cosméticos, o cache e a preparação assíncrona.
Os testes das skins Luffy, Coby e Zoro usam seus manifestos e seletores reais
com a fronteira de carregamento de imagens controlada; o recorte e ajuste de
Zoro no inventário usam o PNG aprovado. Eles cobrem identidade, classes,
direções, armas funcionais, carregamento pendente, falha real e manutenção de
uma pose da mesma skin já carregada. Essa verificação não constitui aprovação
visual de todas as combinações possíveis de equipamentos e aparência.

O teste `tests/player-v6-browser.cjs` executa a entrada publicada e otimizada
em Chromium, em desktop e celular. Ele percorre a criação e os consumidores
reais de HUD, atributos, inventário e retrato social, e amostra `drawPaperDoll`
com o personagem criado. A fixture local contém apenas parte dos recursos
gerais do jogo; o conjunto V6 está completo e seus 204 WebP são verificados
por hash e dimensões. Requisições 404 externas a esse conjunto são registradas
no relatório. O gate exige ausência de erros JavaScript, de falhas de recursos
V6 e de requisições ao compositor antigo.

Essa execução não valida terreno completo, combate em sessão online,
autorização VIP ou estado de uma conta de produção. Os contratos de combate,
NPCs, Zoan e efeitos mantêm suas próprias suítes e gates de integração.
