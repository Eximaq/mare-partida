# Personagem V7 — integração e publicação

O personagem modular aprovado usa `player-visual.js` como interface comum para
mapa, personagens remotos, retratos, inventário, personalização e arenas. O
runtime articulado está em `player-v6-runtime.js` e `player-v6/`; as imagens e o
manifesto estão em `assets/player-v6/`.

Os nomes públicos `player-v6`, os caminhos e `manifest.version: 6` continuam
sendo o contrato de compatibilidade. Esta entrega é identificada por
`visualRevision: "v7"`, `anatomyRevision: "v7"` e `production.revision: 7`.
O arquivo de release também informa `visualRevision: "v7"`.

## Refinamento aprovado

A origem visual é `kaizoku_v7_animacoes_completas.html`, refinamento 4, com
SHA-256 `86a8abc2f78ed404175cb207e5798b749c585156f35746e07f33d8cfdea581ae`.
O manifesto registra essa referência para permitir revisão sem publicar a
bancada HTML, seus dados embutidos ou as capturas de trabalho no jogo.

O refinamento acrescenta 14 habilidades autorais, duas por classe, e sete
esquivas próprias. A articulação dos braços usa arcos contínuos, alcance
limitado e encaixes de empunhadura compartilhados com as armas. A adaga
mantém a orientação anterior em norte, leste e oeste; a inversão aprovada
se aplica somente a `south`. A recarga tem sequência própria disponível
para preparação pelo runtime.

Os corpos base masculino e feminino usam os dois atlas aprovados, com
registro no sistema de coordenadas existente. Peitoral, calça, luvas ou
botas ativam a composição equipada original. As proporções V7 encurtam as
pernas e afinam as panturrilhas também com equipamento; os encaixes dos pés
e das peças acompanham os mesmos pivôs. As mãos abertas, o encaixe lateral
do rosto, a junção da cintura, o apoio do pescoço com equipamento parcial
e o recorte isolado da bota 8 recebem correções no compositor.

Os 204 WebP existentes permanecem intactos. As duas bases acrescentam seis
WebP: um atlas de cada corpo em desktop, mobile e economy. A publicação
contém 70 fontes em cada perfil, totalizando 210 imagens. As novas imagens
são derivações sem perdas por amostragem nearest dos atlas aprovados de
888 × 444; os registros são convertidos para as coordenadas de origem de
1776 × 888. As correções de articulação e recorte não redesenham os atlas.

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

Morte usa uma sequência articulada de 1.440 ms e 72 quadros: perda de força,
joelhos cedendo, queda, acomodação e permanência no quadro final até o
retorno do ator. A apresentação das habilidades, esquivas, recarga e morte
não altera os relógios de dano, ataque ou ressurreição.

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
npm run test:player-v7
python3 tests/player_v6_pages_test.py
python3 tools/build_pages.py --optimize
```

`--check` verifica todas as fontes nos perfis desktop, mobile e economy, seus
hashes e dimensões WebP, os seis movimentos básicos por classe e a cobertura
das 42 armas. Para V7, exige também os dois corpos base aprovados e seus
registros nas três direções de origem; oeste usa o espelhamento do perfil.
O build recusa uma assinatura desatualizada antes de publicar.
Os scripts publicados recebem hashes na URL; o manifesto recebe sua própria
revisão. O catálogo de instalação inclui o conjunto V6 e não percorre mais os
diretórios do compositor anterior.

A lista assinada e publicada inclui, depois de `lod.js`,
`motion-expansion.js`, `base-body-refinement.js`, `v7-arm-motion.js`,
`v7-body-proportions.js` e `v7-lifecycle.js`. `index.html` e `ui-preview.html`
carregam esses módulos nessa ordem antes do runtime. O runtime aplica os
decoradores de ajuste, base, proporções e morte tanto em Node quanto no
navegador. Uma alteração em qualquer módulo invalida a assinatura da release.

As antigas bancadas do personagem ficam disponíveis no histórico Git. A opção
`--include-reviews` preserva apenas prévias independentes ainda presentes no
repositório; ela não reativa o antigo pipeline do personagem.

## Validação e limites

O histórico da integração anterior e seus limites de ambiente estão em
[PLAYER-V6-VALIDACAO.md](PLAYER-V6-VALIDACAO.md). A validação desta revisão
é executada pelos comandos acima e pelo workflow de aparência do personagem.

`npm run test:player-v7` executa o gate compatível `test:player-v6`, com os
novos testes V7. Ele verifica o compositor e os consumidores com as imagens
reais. A cobertura inclui os 92 equipamentos visuais do catálogo: 42 armas
e 50 peças de peitoral, calça, botas, luvas e chapéus. Cada peça de roupa foi
preparada e pintada nos dois corpos e nas quatro direções, confirmando que
produz pixels diferentes do personagem sem a peça. A matriz de classes cobre
idle, caminhada, corrida, ataque, cast, ferimento e morte. Os testes V7
acrescentam o roteamento das habilidades, esquivas e recarga, continuidade
dos encaixes, a restrição direcional da adaga, proporções com equipamento,
corpos base, registro facial e o fim da sequência de morte. O teste de
publicação avalia os scripts reais das duas entradas antes de iniciar
`game.js`, verificando a disponibilidade das 14 habilidades, sete esquivas
e metadados da morte. Os testes de assinatura alteram cada novo módulo em
uma cópia temporária e exigem uma nova revisão de release.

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
gerais do jogo; o conjunto modular está completo e seus 210 WebP são verificados
por hash e dimensões. Requisições 404 externas a esse conjunto são registradas
no relatório. O gate exige ausência de erros JavaScript, de falhas de recursos
V6 e de requisições ao compositor antigo.

Em cada uma das duas superfícies, desktop e celular, a matriz do navegador
exercita 108 quadros V7: 84 de habilidades e esquivas, cobrindo sete classes
e quatro direções, e 24 de morte, combinando início, meio e fim da queda com
corpo base ou equipado nas quatro direções. Esses quadros complementam as
32 amostras do mundo e 12 da criação. A contagem descreve a cobertura do
teste; o resultado da execução pertence ao relatório do gate.

Reino em Guerra mantém seu contrato atual: remove os atores derrotados e
não recebe eventos de esquiva. A nova morte é apresentada nos consumidores
em que o ator derrotado permanece disponível para desenho. A sequência de
recarga está disponível e pode ser preparada pelo runtime, mas o jogo atual
não tem uma mecânica nem um relógio de recarga para dispará-la.

Essa execução não valida terreno completo, combate em sessão online,
autorização VIP ou estado de uma conta de produção. Os contratos de combate,
NPCs, Zoan e efeitos mantêm suas próprias suítes e gates de integração.
