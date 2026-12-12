# Resultados visuais de PvP

`pvp-result.js` apresenta o encerramento confirmado de uma disputa em um dialog
próprio, acima da arena e dos painéis. A tela escurece; vitória tem arte verde,
brilhos e partículas ascendentes; derrota tem arte rubi, luz contida e cinzas.
Os GIFs duram três segundos, tocam uma vez e mantêm o título no último quadro.
O botão **Continuar** ou Esc fecha imediatamente; o efeito também se encerra
automaticamente. A informação textual original permanece na interface do modo.

## Origem do resultado

- **Liga do Coliseu:** apenas ao terminar a reprodução de uma partida retornada
  pelo servidor. Abrir a partida não antecipa o resultado. **Rever** permite uma
  nova execução do efeito sem conceder pontos ou recompensas.
- **God Valley:** transição de sala ativa observada para encerrada, com inscrição
  do personagem e placar final válido. Morte com respawn não encerra a disputa.
  As facções empatadas no maior placar positivo vencem conforme a regra atual;
  uma sala sem pontuação usa o título neutro **EMPATE**.
- **Guerra dos Reinos:** nota final vinculada ao ID do confronto observado e ao
  lado do personagem, incluindo apoio aliado. Anulação técnica e ausência de
  atacantes não são convertidas em derrota.

As decisões de transição ficam em `pvp-result-events.js`. Resultados já vistos
ficam em uma lista limitada a 64 chaves na sessão do navegador; cada chave inclui
modo, personagem e batalha/edição. Consultar histórico antigo não dispara as
animações das guerras. Nenhum desses módulos altera combate, saves ou economia.

## Interface e recursos

A câmera do Coliseu acompanha os dois combatentes desde o primeiro quadro,
sem introdução panorâmica nem controle de zoom out. A HUD reúne retratos, nomes,
vida e cronômetro no topo; os controles locais ficam em uma faixa curta no rodapé.

Os recursos de `assets/ui/pvp-results/` são carregados sob demanda e ficam fora
do pacote inicial de instalação. Os dois GIFs baixados podem ser reutilizados;
cada execução usa um novo Object URL para reiniciar a decodificação e o revoga
ao fechar. A versão do módulo inclui os hashes das artes no build de publicação.
Falha na imagem mantém um título textual legível, com saída disponível.

No build compacto do Pages, os dois GIFs animados e dois WebPs estáticos são
servidos diretamente pela
revisão Git imutável indicada em `data-pvp-result-assets`, sem entrar na instalação
inicial. O build completo mantém as mesmas artes locais. O limite de tamanho da
publicação permanece inalterado. Os PNGs originais permanecem no repositório
como fontes e não são publicados como imagens de runtime. Os GIFs permanecem
como exceção: as versões WebP animadas avaliadas ficaram maiores. A troca por
um atlas exigiria outro renderer, sem ganho de transferência que justificasse
essa alteração nesta etapa.

`prefers-reduced-motion` usa os WebPs estáticos e desliga as transições. O dialog
protege o foco, limpa teclas de movimento e impede que clique/atalhos disparem
controles do jogo atrás dele. Fechamento, troca de atividade e callbacks atrasados
não deixam bloqueios de entrada ativos.

As artes são originais, geradas com `image_gen.imagegen`. Prompts, hashes,
procedência e parâmetros estão no manifest do pacote; fontes e exportador ficam
em `source/`, excluído da publicação. Nenhuma arte dos jogos de referência foi
incorporada. Referências de hierarquia, leitura e movimento:

- [VALORANT: revisão de interface](https://playvalorant.com/en-gb/news/game-updates/preview-the-future-of-valorant-s-interface/)
- [LoL Esports: HUD de transmissão](https://lolesports.com/en-US/news/summer-broadcast-updates-the-hud)
- [League of Legends: clareza visual](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/)

## Validação

`tests/pvp-result-events.test.cjs` verifica transições autoritativas e ausência de
resultados falsos; `tests/pvp-result-assets.test.cjs` confere GIFs e WebPs estáticos, transparência, quadros e duração.
`tests/pvp-result.dom.cjs` e `tests/pvp-result-hooks.dom.cjs` exercitam o DOM real,
timers, repetição, controles e integração das guerras com JSDOM de QA externo.
`tests/pvp-result-browser.cjs` valida quadros renderizados em Chromium, camada
modal, teclado, clique, movimento reduzido e layout desktop/celular. A suíte do
Coliseu cobre câmera, sprites, HP, apresentação, histórico e controles.
