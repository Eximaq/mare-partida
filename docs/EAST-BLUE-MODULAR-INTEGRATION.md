# Integração dos mapas e animações do PR #422

## Problema observado

O merge `7eca6cc` continha as novas cenas de Ilha Dawn, Cidade das Conchas,
Orange Town e Ilha dos Animais Raros em `prototypes/maps/`. As entradas do jogo
continuavam usando as pinturas antigas, e o build do Pages não exportava os
módulos e as folhas de ambiente dessas quatro cenas. Publicar apenas as páginas
de demonstração não resolveria a integração com o personagem, os encontros e a
navegação do jogo.

## Integração

| Destino | ID de mapa / área | Fonte de arte e animação |
| --- | --- | --- |
| Ilha Dawn | `dawn` / `beach` | `prototypes/maps/dawn/` |
| Cidade das Conchas | `conchas` / `swamp` | `prototypes/maps/conchas/` |
| Orange Town | `orange` / `orange` | `prototypes/maps/orange/` |
| Ilha dos Animais Raros | `rare` / `rare` | `prototypes/maps/rare/` |

`east-blue-modular-map-data.js` promove explicitamente essas fontes para o
catálogo de produção, compartilhado pelo cliente e pelo servidor. Os registros
históricos das pinturas continuam separados para migrações e regressões de
saves antigos. As marcações de prévia nos arquivos originais não controlam a
ativação: a promoção é feita pelo adaptador de produção.

`east-blue-modular-world.js` usa os estágios de terreno, objeto e primeiro plano
dos renderizadores originais. `game.js` intercala os objetos com o personagem,
outros jogadores e monstros pela posição dos pés e mantém a silhueta usada
quando uma construção ou árvore cobre o personagem. O personagem de referência,
os controles e o loop de animação das demonstrações não entram no jogo.

O ambiente recebe o relógio do jogo, mesmo quando o personagem está parado.
Reduzir movimento ou ocultar a página congela a última pose do ambiente, sem
alterar posições de colisão. Somente o destino selecionado prepara seus recursos.
As superfícies temporárias de composição são liberadas depois da preparação das
imagens usadas no jogo.

O Pages exporta os 20 módulos de cena, os dois adaptadores e 16 folhas de imagem
originais. Conchas e Orange reutilizam os mesmos endereços das folhas de Dawn,
evitando 11 cópias adicionais (20.469.437 bytes). O cache de conteúdo reconhece
esses PNGs e mantém o vínculo com a versão de recursos da página.

O contexto e o Dockerfile do servidor também incluem os quatro arquivos de dados
e o adaptador. O teste de empacotamento abre o catálogo e a batalha em um diretório
isolado com apenas os arquivos copiados, para detectar dependências ausentes no
container sem incluir nele os atlas ou os renderizadores de demonstração.

## Publicação compacta no GitHub Pages

O Pages monta a demonstração com `python tools/build_pages.py --static-demo
--pages-asset-ref <SHA completo do commit>`. As 16 folhas das quatro cenas
continuam no próprio pacote, assim como os mapas exportados anteriormente.
Os atlas completos e acervos HD selecionados são lidos sob demanda do repositório público por
commit imutável. O navegador verifica tamanho e SHA-256 e entrega os bytes
na URL original, preservando o cache. O modo compacto requer um navegador
com service worker habilitado. A abertura aguarda apenas o índice local, sem
preparar todas as animações.

A publicação falha antes do envio se os arquivos externos não corresponderem
à revisão ou se o pacote local exceder o orçamento de 950 MB. O comando
`python tools/build_pages.py` continua gerando a distribuição integral para o
servidor do jogo e para instalações locais.

## Navegação e persistência

Os pés dos objetos novos definem as colisões. O piso, os caminhos e os pontos de
chegada usam a geometria modular, em vez das máscaras das pinturas antigas.
Os IDs das áreas, setores e encontros permanecem estáveis. Os encontros são
ancorados em posições alcançáveis, fora da área de chegada.

A revisão inclui uma migração aditiva para posições persistidas e o upgrade das
batalhas dos antecessores reconhecidos. O upgrade mantém vida, energia, mortes,
prazos de reaparecimento, progresso e identidades dos encontros; trajetórias e
ações espaciais incompatíveis com o cenário anterior são encerradas. A migração
de banco acompanha o deploy do servidor, separadamente da publicação estática.

## Verificação focada

- `tests/east-blue-modular-render.test.cjs`: carrega os atlas reais sem o herói
  da demonstração; compara quadros em tempos diferentes; verifica pausa,
  desenho independente de objetos e seleção do renderizador pelo jogo.
- `tests/east-blue-modular-integration.test.cjs`: verifica sólidos novos,
  passagens, chegadas, retornos, setores, encontros e equivalência de navegação
  entre cliente e servidor.
- `tests/east-blue-modular-compat.test.cjs`: verifica upgrade idempotente de
  batalhas, preservação do progresso e rejeição de assinaturas desconhecidas.
- `tests/east-blue-modular-pages.test.cjs`: executa as rotinas de cópia do build,
  compara os bytes publicados e testa o cache de recursos do mapa.
- `tests/integration/server-east-blue-modular-migration.test.mts`: executa a
  migração em PostgreSQL, preserva posições válidas e progresso, repara posições
  incompatíveis e verifica a reaplicação sem nova alteração.

As rotinas de navegador das quatro ilhas devem verificar o cenário modular
publicado, incluindo movimento, combate, retorno e recarga em tela ampla e
estreita. As verificações de outras ilhas mantêm os contratos de navegação de
cada mapa; não congelam o hash global do catálogo quando outra ilha muda.

## Demais ambientes

A inspeção também abrangeu os módulos existentes de Lobby, Vila Syrup, Baratie,
Parque Arlong, Loguetown, Alabasta, Alubarna, Enies Lobby, Marineford, Thriller
Bark, Sabaody, Impel Down, Masmorra de Chefes e Desafio das Sete Lâminas. Esses
módulos já estavam ligados às entradas reais do jogo. Skypiea mantém o cenário
e os efeitos ambientais que já possui. Não foi necessário recriar suas artes
nem substituir módulos que já funcionavam.

O navegador remoto desta sessão não tem acesso ao servidor local. A evidência
de execução local usa os renderizadores reais em Canvas; a validação em Chromium
faz parte dos workflows do repositório, e a conferência manual deve usar o Pages
após o deploy. Resultados de CI e de publicação são registrados no PR, somente
depois de observados.
