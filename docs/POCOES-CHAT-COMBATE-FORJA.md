# Poções, chat, combate e desmontagem

Base `ebd793cd5`, de 01/12/2026. A branch parte da HUD de vidro preto com a adaptação mobile do PR #413.

## Poções e chat

- A engrenagem à direita de Q/E abre os limites de Vida e Energia. Cada valor aceita de 1 a 100. **Concluir** confirma e fecha. Sair do menu antes de confirmar descarta o rascunho.
- O automatismo fica desligado em personagens sem configuração. Quando os dois recursos precisam de poção e há estoque, Vida tem prioridade. O servidor valida a mesma recarga de 3 segundos no manual e no automático, incluindo o consumo em grupo.
- Respostas mantêm o canal e a identificação da mensagem e do autor. As menções sugerem até três personagens por vez. Uma resposta que também menciona o autor gera um aviso para ele. O aviso abre o trecho que contém a mensagem antes de confirmar a leitura.
- O Geral mantém a janela de memória da sessão. O canal da Tripulação e as mensagens privadas continuam seguindo as regras de acesso, bloqueio e histórico dos respectivos canais. A migração `0093` acrescenta metadados a esses canais persistentes.

## Forja

A grade à direita usa a raridade, o ícone, o aprimoramento e o retorno real de fragmentos de cada peça. Detalhes são acessíveis por ponteiro, foco ou toque. O botão sob cada quadradinho retira a peça. A paginação mantém os totais da seleção inteira.

**Selecionar todos** usa a raridade escolhida e os filtros atuais de busca, categoria e nível. Inclui todas as páginas e se soma à seleção atual. A operação explícita de desmontar continua sujeita à validação do servidor. Depois de uma recusa definitiva, a Forja volta a consultar o inventário e retira da seleção as peças inelegíveis.

## Combate medido

O ataque básico padrão passou a 1,10/s, com intervalo de 909,09 ms. O cálculo de dano usa o ataque de referência da criatura vezes 0,80 uma vez. Janela de impacto, preparação das habilidades especiais e controle continuam definidos pelos respectivos encontros. A curva de ataque dos monstros comuns foi suavizada na transição da Orange Town para Cocox e nas faixas seguintes. A revisão dos perfis mantém os combates existentes e atualiza a referência antes do próximo passo. As duas variantes de César mantêm 100 HP.

| Inimigo | HP do Espadachim | Ataque de cadastro antes → depois | Dano efetivo antes → depois | Golpes completos suportados antes → depois |
|---|---:|---:|---:|---:|
| César nv. 5 | 315 | 11,5 → 11,5 | 4 → 3 | 78 → 104 |
| Cocox nv. 18 | 501 | 527 → 142 | 263 → 56 | 1 → 8 |
| Buchi nv. 23 | 546 | 2.644 → 169 | Letal → 63 | 0 → 8 |
| Pearl nv. 28 | 645 | 3.229 → 216 | Letal → 73 | 0 → 8 |
| Puppu nv. 53 | 1.044 | 9.332 → 391 | Letal → 121 | 0 → 8 |
| Satori nv. 77 | 1.381 | 22.894 → 691 | Letal → 177 | 0 → 7 |
| Kalifa nv. 101 | 1.749 | 43.507 → 1.053 | Letal → 229 | 0 → 7 |
| Jozu nv. 176 | 2.965 | 133.065 → 2.569 | Letal → 376 | 0 → 7 |

Amostras executadas no motor autoritativo, com mapa e navegação reais, em passos de 50 ms e rolagem fixa no centro da variação de dano. O Espadachim Pirata usou arma, peitoral, calça, bota e luva comuns do nível da faixa, sem refinamento. A distribuição colocou 65% dos pontos na primária e o restante na secundária da classe. As amostras omitem bônus de Talentos, poções e dano do jogador para isolar o primeiro acerto básico. Os níveis do Espadachim foram 5, 18, 21, 28, 55, 77, 101 e 176. O número de golpes suportados é uma estimativa a partir da perda efetiva registrada e da vida cheia, arredondada para exibição.

Em Cocox, a troca do equipamento comum de nível 16 para o de nível 18 reduziu o dano de 57 para 56, com 8 golpes suportados em ambos. Equipamento de nível 20 com refinamento +2 recebeu 48 por acerto e suportou 12 golpes.

A simulação prolongada no mapa de Cocox executou 20 abates. Com equipamento comum nv. 18, automação de Vida a 65% e estoque inicial de 20 poções, levou 678 s, usou 20 poções e registrou 37 mortes. Com arma +2, habilidades automáticas, limite de 80% e 120 poções, levou 523 s e registrou 12 mortes, consumindo o estoque. O duelo isolado ganhou margem para reagir, e a caçada prolongada com esse equipamento continua exigindo recursos. Esse ensaio também revelou e corrigiu o temporizador residual que mantinha o automatismo bloqueado após renascer.

## Verificação e compatibilidade

- Três testes focados cobrem a prioridade das poções, a fronteira da recarga, o renascimento, a cadência e a grade além da primeira página. `node --test tests/potions-monster-dismantle.test.cjs`.
- Os testes de integração usam PostgreSQL isolado. Exercitam consumo manual e concorrência com os workers, respostas e menções, persistência e validação final da desmontagem.
- No Chromium, a HUD real foi aberta com dados de teste do protocolo online. Os controles persistiram ao recarregar. A notificação localizou uma mensagem fora da lista recente. Na Forja, 22 itens elegíveis ocuparam duas páginas, um item bloqueado ficou de fora e a remoção atualizou o total de 286 para 273 fragmentos. Nenhum equipamento foi destruído durante o ensaio visual.
- A suíte de fundação também foi executada em `ebd793cd5`. Foram 239 de 269 aprovações nesta revisão e 235 de 269 na base. Todas as 30 falhas da branch também foram reproduzidas na base, incluindo navegação, Haki, Visual Completo e outros contratos antigos. A fusão de pérolas devolveu HTTP 400 tanto na referência quanto na branch, em teste separado da desmontagem.
- As preferências novas são opcionais. A migração é aditiva e preserva mensagens e saves existentes. Em uma reversão de código, as colunas novas podem permanecer no banco.
