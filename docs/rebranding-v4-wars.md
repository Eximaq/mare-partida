# God Valley, Guerra dos Reinos e Jornal do Morgan

Este lote altera as janelas internas das guerras e do Jornal. As quatro propostas externas têm 1536 × 1024 pixels. HUD-070 e HUD-071 correspondem às propostas vigentes do lote 08 do ZIP V4, também em 1536 × 1024. As legendas editoriais das imagens ficaram fora do jogo.

| Referência | Fonte visual e componente | Conferência no Chromium e limites |
| --- | --- | --- |
| God_Valley_Guerra_Proposta_V1.png | `god-valley-war-ui.js` e CSS correspondente. Panorama original de God Valley, brasões das facções, ornamentos e placa de inscrição da referência. | Quatro facções, estado das inscrições, sala 2, ocupação 16/20 e seção de recompensas expansível. A inscrição ficou habilitada no cenário. O teste de tela não inscreve uma conta real. |
| God_Valley_Loja_Proposta_V1.png | Mesmo componente. O saldo usa a moeda da facção. Cada fragmento usa sua arte existente e o preço da oferta retornada pelo servidor. | Dois produtos, compra de Observação com comando correto, saldo simulado de 45 para 15 e nova compra desabilitada. O envio real ao Correio não foi executado nesta captura. |
| Guerra_Reinos_Mapa_Proposta_V1.png | `kingdom-war-ui.js` e CSS correspondente. A pintura original de East Blue já contém a disposição exata das nove ilhas. As nove máscaras transparentes de seleção foram extraídas da costa da pintura. | Nove alvos selecionáveis. A troca de Loguetown para Ilha Dawn atualiza o painel lateral. O halo envolve a costa. A imagem exibe os membros e uma ordem pendente. Nenhuma ordem de combate real foi enviada. |
| Guerra_Reinos_Classificacao_Proposta_V1.png | Mesmo componente. O nome, a bandeira, a facção e os territórios vêm do estado da tripulação. A Moeda do Comandante usa o registro de participação, separado do saldo da loja de God Valley. | Três tripulações, nove benefícios e prazo final derivado do horário de Brasília. Relógios sem programação esperam o dado sem derrubar outras telas. |
| HUD-070 • Jornal, Bem-vindo | `player-hub.js` e `player-hub.css`. Separação de seções, conteúdo dos detalhes e chave de preferência reaproveitados de `feature/jornal-boas-vindas`. A arte do Morgan, a coroa e o ícone do apoiador foram recortados das propostas. | Abertura manual pelo menu oficial, detalhes recolhidos e expansíveis, preço consultado no serviço já utilizado pelo BETA, dois links de voto e preferência por personagem. A navegação não adiciona abertura automática no login. Não houve voto ou envio de recompensa. |
| HUD-071 • Jornal, Atualizações | Mesmo componente. A arte editorial vem da proposta. O feed existente conserva fonte, paginação, categorias e tratamento de entradas vazias. | Troca entre seções, categoria Atualizações selecionada, notícias e categoria vazia. Cabeçalho e rodapé ficam fora da lista rolável. Textos das duas primeiras notícias do estado de referência estão apenas na massa de teste. |

## Origem dos dados e das artes

- A inscrição, os limites de vaga e o débito de God Valley seguem os comandos existentes. A apresentação não define o vencedor, a média, o preço ou a elegibilidade.
- As abas Mapa e Classificação leem os mesmos territórios e benefícios de `kingdom-war.js` e do estado do servidor. A interface usa as bandeiras desenhadas pelas tripulações quando disponíveis.
- O Jornal utiliza o correio e o fluxo de votação já anunciado nos perfis oficiais. Os botões abrem a página externa para o jogador confirmar seu voto. O site externo recebe apenas o identificador do personagem ao abrir o link. Consulte [documentação TopIdle](https://topidle.com/integracao.html), [página do jogo no TopIdle](https://topidle.com/jogo/kaizoku-idle-2d-18a28a), [documentação IdleScore](https://idlescore.com/docs/api) e [página verificada do jogo no IdleScore](https://idlescore.com/jogos/kaizoku-idle-2d). Esta alteração não cria um serviço de recompensa e não credita itens ao clicar.
- Os recortes aprovados estão em `assets/ui/war-v4/` e `assets/ui/journal-v4/`. As notícias, nomes, preços, saldos, horários e botões são elementos reais e acessíveis da página.

## Como reproduzir

Na raiz do projeto, execute:

```sh
node --test tests/god-valley-war-ui.test.cjs kingdom-war.test.cjs tests/journal-welcome-v4.test.cjs tests/player-hub.test.cjs
python tests/run_honors_hd_browser.py tests/war-huds-v4-browser.cjs --offline
```

O teste de navegador requer Playwright e Chromium. Aponte `NODE_PATH` e `CHROME_PATH` para sua instalação, se necessário. Defina `MARE_QA_DIR` para a pasta de saída. Ele abre o jogo num servidor HTTP local e usa respostas de sessão controladas, sem acessar contas, registrar participação ou movimentar moedas reais. Os quadros desktop e celular são identificados por `gv-war`, `gv-shop`, `war-map`, `war-ranking`, `70` e `71`, com sufixo `-mobile` quando aplicável.

## Resultado e diferenças

A interface foi exercitada em 1536 × 1024 e 390 × 844. Foram comparadas capturas lado a lado e sobreposições das seis telas na resolução de referência. A composição conserva as ilhas e suas silhuetas, o banner panorâmico, os ícones dos recursos, o Morgan e a hierarquia dos painéis. As fontes do navegador, o recorte responsivo do banner, as margens e a altura dos cartões ainda diferem da tipografia e da diagramação exatas das pranchas. O horário da guerra varia com o relógio. As bandeiras de teste reproduzem o formato editável que o jogo aceita. O jogo publicado e a entrega pelo Correio não foram verificados com uma conta real.

Os 18 testes focados passaram. Uma verificação legada adicional, `tests/captain-hd.test.cjs`, falha numa busca textual por uma chamada de retrato que já estava ausente na revisão inicial. Ela não foi removida nem incluída na contagem de testes aprovados.
