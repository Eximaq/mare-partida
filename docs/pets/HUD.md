# Mascote — HUD e evidências visuais

## Interface integrada

A entrada fica em **Personagem > Mascote**, no singular. A coleção apresenta os dez registros do catálogo compartilhado, com busca por nome, filtros de rank/estado, seleção e detalhes. Desktop mostra dez cards; celular usa páginas de quatro cards e abre os detalhes em uma área própria, com retorno à coleção.

Os detalhes mostram a prévia animada da arte aprovada, a passiva fixa, as condições de funcionamento e a ação apropriada. Objetivos gratuitos mantêm nível/poder obrigatórios e **dois de três** complementares. Fragmentos mostram a espécie, o total, a quantidade utilizável, os bloqueados e a obtenção pendente. Chouchou informa compra de VIP, permanência e acesso à loja existente. A ajuda usa a interrogação vermelha das HUDs atuais.

O estado vem de `online.pets`. O cliente não calcula elegibilidade nem concede mascotes. `pet.unlock`, `pet.equip` e `pet.unequip` aguardam a confirmação do servidor; a interface bloqueia comandos simultâneos e não antecipa o desbloqueio. Sem snapshot válido, a coleção continua consultável e as mutações ficam indisponíveis. Uma falha de transporte mantém a propriedade anterior e apresenta a mensagem.

A indicação de passiva ativa respeita o contexto confirmado. No PvP, Onimaru mostra a exceção de 10%; os demais permanecem visíveis com a passiva inativa. Na caçada, a interface explica quando é necessário pausar e encerrar o combate para trocar.

## Método das capturas

As quatro imagens desta página foram feitas em Chromium com **o controller, as folhas de estilo, os ícones e o renderer reais**. O transporte autenticado e os snapshots de personagem foram substituídos por fixtures isoladas do teste [pet-ui-browser.cjs](../../tests/pet-ui-browser.cjs). A estrutura visual usa as folhas do `index.html`, mas estas capturas não representam uma sessão autenticada nem o jogo completo carregado.

Os números de requisito são os originais do proprietário. Os valores correntes dos personagens de exemplo foram escolhidos para mostrar os estados da interface; não são resultados do simulador de balanceamento. A demonstração do `index.html` completo com projeções de dois observadores é uma evidência separada, documentada no [índice de evidências](evidence/README.md).

| Captura | Conteúdo | Viewport |
|---|---|---|
| [Coleção desktop](evidence/hud-colecao.png) | Dez cards, busca, filtros, estados e detalhes. | 1440×900 |
| [Den Den Mushi](evidence/hud-den-requisitos.png) | Nível 35, poder 10.000, cartaz 900.000, atributo 150 e alternativa de tripulação nível 2; dois de três. | 1440×900 |
| [Hattori no celular](evidence/hud-mobile-hattori.png) | Poder 30.000, cartaz 1.750.000, três alternativas e ação principal sem rolagem interna. | 320×700 |
| [Onimaru no PvP](evidence/hud-onimaru-pvp.png) | Mascote equipado e indicação de redução de 10% no modo confirmado. | 1440×900 |

![Den Den Mushi com os requisitos originais](evidence/hud-den-requisitos.png)

## Verificação executada

Os nove testes de [pet-ui.test.cjs](../../tests/pet-ui.test.cjs) verificam catálogo consultável antes do primeiro desbloqueio, autoridade do snapshot, propriedade, fragmentos utilizáveis e bloqueados, dois de três, PvP, exceção de Onimaru, filtros/paginação e Chouchou permanente sem inferência a partir de VIP ativo.

O teste de navegador cobriu desbloquear, equipar, desequipar, espera de resposta, repetição durante uma requisição, erro de transporte, bloqueio em combate, link VIP, ajuda, interação sem comando econômico, pausa de animação, busca, filtros, paginação e desmontagem. Foram executados os viewports **1440×900, 390×844 e 320×700**. As verificações confirmaram ausência de overflow horizontal, nomes sem sobreposição das imagens, os três objetivos visíveis e ação principal dentro da janela. Também foi confirmada a preservação dos mesmos elementos/canvas quando o snapshot não mudou.

A inspeção visual confirmou os requisitos originais de Den Den Mushi no desktop e de Hattori no celular. A preferência de movimento reduzido foi respeitada; as capturas registram um frame estático, enquanto o teste aciona a interação real separadamente. Cards usam ícones e só a prévia selecionada anima. O controller cancela o frame ao desmontar e suspende a prévia quando o documento está oculto.

```sh
node --test tests/pet-ui.test.cjs
CHROME_PATH=/caminho/do/chromium \
NODE_PATH=/caminho/das/dependencias \
MARE_QA_DIR=/caminho/das/capturas \
node tests/pet-ui-browser.cjs
```

`CHROME_PATH` e `NODE_PATH` são necessários somente quando Chromium/Playwright não estão instalados nos caminhos padrão. As imagens selecionadas para o PR estão em `docs/pets/evidence`; o teste pode produzir capturas adicionais em um diretório temporário, sem adicioná-las todas ao repositório.

Não houve medição de desempenho do jogo completo neste harness. Cache, custo do renderer e demonstração com dois observadores estão no [relatório visual e de desempenho](../MASCOTES-VISUAL-E-DESEMPENHO.md). As conclusões de balanceamento estão em [BALANCEAMENTO.md](BALANCEAMENTO.md).
