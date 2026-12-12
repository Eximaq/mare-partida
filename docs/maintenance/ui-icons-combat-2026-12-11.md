# Títulos, ícones e feedback de combate — 11/12/2026

## Objetivo e escopo aprovado

Padronizar os títulos e ícones do Kaizoku Idle segundo o formato de uso, procurar referências ausentes e renovar a apresentação de dano, crítico, esquiva, cura e demais avisos de combate. Organizar o dano recebido e o HP no Coliseu. O usuário também aprovou expressamente recuperar os dois ícones invisíveis de XP e drop da Guerra dos Reinos com as artes já aprovadas desses benefícios.

## Entrega das imagens

- **641 WebP sem perda**, registrados em `assets/ui/icon-formats/manifest.json`: itens aprovados, atributos, talentos, profissões, menus detalhados, facções, elos, placas e insígnias de hierarquia, habilidades de frutas, Haki e ícones de itens cosméticos.
- **31 SVG simples** em `assets/ui/interface-icons`: mesma família de traços dourados, fundo transparente e leitura verificada em 24/32 px. Os controles mantêm seus nomes acessíveis.
- Os 641 mestres PNG permanecem intactos no repositório. O build normal publica os WebP e exclui esses mestres do pacote entregue ao jogador. `--include-reviews` preserva os arquivos de edição quando necessário.
- Comparação RGBA exata, inclusive os canais RGB em pixels completamente transparentes. Todos os WebP são menores; nenhuma exceção PNG foi necessária.
- Total dos mestres: **30.877.197 bytes**. Total entregue: **18.545.040 bytes**. Economia: **12.332.157 bytes (39,94%)**.

Não foram redesenhados mapas, fundos, personagens ou sprites de habilidades. Os sprites e VFX já aprovados continuam com sua identidade, coordenadas e quantidade de quadros. As novas artes vetoriais são os símbolos simples de interface e os símbolos desenhados pelo componente de avisos de combate. As artes detalhadas mantêm os pixels aprovados.

O formato AVIF continua reservado a uma eventual revisão dos fundos grandes, fora desta alteração. Os títulos permanecem texto real no DOM, com a fonte local aprovada; as placas e insígnias detalhadas são WebP.

## Faltas encontradas e corrigidas

- Ações da Forja construíam URLs inexistentes `inventory-final/icons/bag.webp` e `down.webp`. Agora utilizam `interface-icons/inventory.svg` e `down.svg`. A regressão executa o renderizador real com peça e pérola instaladas.
- A validação do inventário aceitava somente o prefixo `items-approved/`, ocultando os itens regionais aprovados, incluindo o Poneglyph. O registro agora valida os caminhos exatos aprovados, inclusive os 14 regionais já disponíveis em WebP. URLs inventadas continuam rejeitadas.
- Os benefícios de XP e drop da Guerra dos Reinos existiam em disco, mas eram praticamente transparentes. Orange Town usa `item-247.webp` e a Ilha dos Animais Raros usa `item-248.webp`, conforme aprovação do usuário. A ocultação dos benefícios no layout móvel preexistente foi mantida.
- Quatro cabeçalhos ausentes da padronização central foram incluídos: Coliseu, Duelo, Crônicas e recompensa diária. Foram ajustadas as áreas de título, ajuda e fechamento para telas estreitas.

## Apresentação de combate

`combat-feedback.js` é carregado antes de `coliseu-arena.js` e `game.js`. O mesmo componente apresenta dano normal/crítico, dano recebido, cura, energia, esquiva, erro, aparo, escudo e avisos de estado. O crítico recebido tem uma variação própria. Cor, símbolo, sinal e tamanho ajudam a distinguir as categorias.

Os avisos usam Canvas e a fonte local Kaizoku Inter. Há três faixas por alvo e no máximo 48 avisos ativos. Cada aviso utiliza o ciclo de animação já existente. Valores positivos menores que 1 não viram `+0`; recuperações contínuas são agrupadas e o movimento reduzido respeita a preferência do navegador.

O servidor emite recibos apenas para recuperação efetivamente aplicada. Regeneração contínua é agregada em janelas de 500 ms para proteger o histórico limitado de eventos contra excesso de recibos. O campo opcional `battle.resourceVisuals` contém somente o saldo visual já aplicado. KO, limite de recurso e fim de combate escoam o restante sem duplicação. A persistência segue o JSONB existente, sem migração SQL. Detalhes e testes estão em `docs/combat-feedback.md`.

## Coliseu

- O HP permanece nos dois medidores do painel superior; as barras repetidas sobre os sprites foram removidas.
- Nomes, quantidades de vida, K.O. e descrições acessíveis continuam disponíveis. Valores inválidos ou máximo zero não geram divisão inválida.
- Dano e recuperação ocupam faixas laterais por combatente, com limites da arena em telas móveis.
- Quando o replay fornece `damage` e o `hurt` correspondente, a apresentação usa a perda real de HP do recebimento. Isso inclui defesa e o limite do golpe final. O par deixa de gerar números duplicados. Aparo confirmado substitui o dano bruto pelo aviso correspondente.
- Pausa, velocidade, reinício, busca de instante, resultado, histórico e descarte do renderer mantêm o comportamento existente.

## Validação e reprodução

As verificações incluem os testes de ícones e registros, igualdade dos mestres, renderização real dos SVG, cabeçalhos em 320/390/1440 px, replay produzido pelo simulador real e execução no Chromium com mapa e sprites reais. O transporte de autenticação/API dos testes de navegador é uma fixture; não é uma sessão de produção.

Com o checkout completo e dependências instaladas:

```sh
python tools/export_ui_icon_webp.py --check
python tools/player_v6_release.py --check
node --test tests/ui-icon-delivery.test.cjs tests/interface-icons.test.cjs tests/combat-feedback.test.cjs
node --test tests/coliseu-arena.test.cjs tests/coliseu-ui-presentation.test.cjs
npm run typecheck
python tools/build_pages.py --optimize
```

Os testes de navegador estão em `tests/hud-additional-headings-browser.cjs`, `tests/coliseu-arena-browser.cjs` e `tests/coliseu-flow-browser.cjs`. O novo teste de persistência está em `tests/foundation/combat-feedback-storage.test.mts`.

## Integração no servidor e compatibilidade

Publicar cliente e módulos do servidor desta versão juntos. Atualizar somente as imagens/CSS não habilita os novos recibos de cura/energia no online. O build deve ser feito a partir do checkout completo; o diretório de validação local parcialmente materializado não é um pacote de deploy.

O hash exato de regras da base verificada recebe uma migração de apresentação sem resetar encontro, ações, cooldowns ou recompensas. Não foi introduzido balanceamento, custo, mudança de aquisição ou nova habilidade.

Replays antigos continuam reproduzindo os eventos que armazenaram; não se inventa cura pela diferença entre quadros. Alguns fluxos PvP ao vivo ainda transportam dano de saída anterior às defesas do oponente. O cliente prefere `actualAmount` ou o par `hpBefore`/`hpAfter` do próprio evento quando disponíveis. O pareamento completo de perda efetiva está implementado no Coliseu, onde ambos os recibos estão presentes.

Há trabalho paralelo de habilidades e Poneglyph em outros PRs. Em conflitos de arte, preservar os sprites/quadros mais recentes e aplicar a troca de extensão somente nos ícones correspondentes. Em `item-art.js`/inventário, preservar `isApprovedPath` e os caminhos WebP. Não substituir esse registro por uma validação genérica de prefixo.
