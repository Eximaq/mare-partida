# Mundo vivo e preparação gráfica otimizada

## Objetivo

Dar atividade aos mapas sem colocar efeitos decorativos no caminho crítico da entrada ou alterar simulação, navegação, combate, saves e pontos de serviço. A implementação parte de `fc203f444f940920b2b333cd1411bd588d97dfe3` e reutiliza os cenários modulares e a renderização Canvas existentes.

## Complemento: ações completas e escala humana

Esta rodada complementa o PR #495 a partir da main `1de991f42f1a0e7a2e09061b0b7b798c0da0998c`. O objetivo é substituir gestos curtos das quatro atividades principais por desenhos articulados, mantendo o carregamento opcional.

| Atividade | Sequência autoral | Consequência do contato |
| --- | --- | --- |
| Kozaburo | Inspeciona, arma o martelo, golpeia a bigorna, rebate e acomoda | Faíscas e clarão local no metal |
| Pescador | Observa, percebe a mordida, fisga, recolhe, ergue a captura e lança | Linha ligada à vara, peixe e ondas em água validada |
| Cozinheira | Prepara a panela, lança, acompanha, recebe, mexe e prova | Alimento em arco, vapor e brilho breve |
| Carregador | Firma os pés, agacha, apoia, solta, agarra e levanta a caixa | Contato no chão; a rota fica parada durante a ação |

São **32 poses desenhadas**, oito por ação, com tempos diferentes para antecipação, contato e recuperação. O repouso de 2–4 segundos varia entre personagens. A aproximação aguarda a conclusão de uma ação ativa antes de passar ao atendimento.

Trabalhadores e serviços têm referência de **105 unidades de altura corporal**, a mesma do jogador humano padrão e do Luffy jogável. Antes, os trabalhadores mediam aproximadamente 68–74 unidades. A altura neutra de cada identidade determina a escala para o clipe inteiro; agachar não redimensiona o corpo. Pés e ferramentas usam registros próprios por pose. Posições dos serviços e colisões permanecem iguais; seus limites visuais e de seleção acompanham a nova altura.

### Orçamento e integração

- `world-ambient-actions-data.js`: retângulos, pés, contatos, duração e eventos de cada pose.
- `world-ambient-actions.js`: relógio individual, repouso, eventos únicos, cache compartilhado e descarte seguro.
- `world-reactions.js`: consequências dos contatos em três passes — chão, profundidade e luz — antes dos nomes/HUD.
- `world-detail-loader.js`: solicita os módulos depois da primeira cena utilizável e preserva a ordem dos consumidores. O atlas só começa com atividade visível; falha mantém a arte anterior.

O atlas novo, `occupational-actions-v2.webp`, tem **520.682 bytes**, 1536×1024 pixels e **6 MiB RGBA** decodificados. O carregamento padrão compartilha a imagem por URL e retém no máximo duas revisões. A proveniência e os prompts ficam em `assets/world-living/actions-provenance-v2.json`; `tools/pack_world_actions.py` reproduz o empacotamento com redução uniforme de 2:1.

As reações não baixam imagens. Há até **24 efeitos compostos**, com teto reduzido para **8** em combate, cenas cheias ou quadros lentos. A máscara opcional reutilizada tem 192×64 pixels (**48 KiB RGBA**). Eventos fora da câmera são descartados; pausa, aba oculta e movimento reduzido suspendem a apresentação. A pesca mantém somente uma etapa ativa por fonte e valida o ponto de água e sua vizinhança.

Os arquivos `assets/world-living/` continuam no catálogo para cache offline, mas ficam fora dos packs compartilhados da entrada. Isso impede que solicitar um ícone pequeno também transfira a animação opcional. Não há alteração de estado do servidor, combate, loot ou saves.

### Validação desta rodada

- **152 testes focados**, incluindo atores, ações, efeitos, mapas, profundidade, carregamento, áudio e consumidores PvP: zero falhas.
- **14 testes do catálogo**: zero falhas; inclui isolamento dos bytes opcionais nos modos normal e compacto.
- Build estático completo com `python tools/build_pages.py --static-demo`: aprovado. Neste ambiente, o build permaneceu legível porque esbuild/acorn não estão instalados; a minificação obrigatória continua no workflow de Pages.
- Smoke Chromium usando **o diretório publicado `dist`**, Dawn e Baratie em 1366×768 e 390×844: novo atlas carregado após o primeiro quadro, pausa/movimento reduzido estáveis, zero erros de script ou arquivos ausentes.
- HTML independente: sete mapas, quatro ações completas e comparação com uma pose original do avatar Luffy. Verificado em `file://`, rede offline, 1366×900, 390×844 e 844×390; todas as oito poses de cada ação apareceram, sem pedidos HTTP externos, rolagem lateral ou sobreposição dos rótulos. O arquivo incorpora as mesmas rotinas, com posições de bancada claramente separadas dos spawns dos mapas.

Medição isolada em Chromium 158 headless, DPR 1, com as quatro ações a 105 px e suas reações: após 120 quadros de aquecimento e 480 amostras por viewport, a mediana de atualização mais submissão de desenho foi **0,115 ms**. O P95 foi **0,260 ms** em 1366×768 e **0,280 ms** em 390×844. Foram 13 contatos únicos, 13 aceitos e nenhuma duplicação em 10 segundos por viewport. O cronômetro exclui mapa, HUD, personagem do jogador e conclusão do compositor/GPU; não é o FPS total do jogo.

Esses ensaios verificam a apresentação local. Um viewport de 390 px não equivale a medir o hardware de um celular, e não demonstra tempo de login/rede de produção.

### Referências aplicadas

[Mariel Cartwright — GDC, Fluid and Powerful Animation within Frame Restrictions](https://media.gdcvault.com/GDC2014/Presentations/Cartwright_Muriel_Animation_Bootcamp_Fluid.pdf) fundamentou a seleção de poses legíveis, antecipação, follow-through e tempos desiguais. [Jonathan Cooper — The 12 Principles of Animation in Video Games](https://www.gameanim.com/2019/05/15/the-12-principles-of-animation-in-video-games/) orientou transferência de peso e movimento articulado. A [sequência de pesca documentada pela Nintendo](https://play.nintendo.com/news-tips/tips-tricks/fishing-new-horizons-tips-and-tricks/) inspirou a relação entre gesto, linha, peixe e contato com a água. A estratégia de cache e superfícies pequenas segue as [recomendações de Canvas da MDN](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Optimizing_canvas).

As seções seguintes registram a implementação e as medições da primeira rodada, preservadas como histórico de comparação.

## Apresentação

- Luz diurna, variação gradual de horário e clima, sombras de nuvens em coordenadas do mundo e luzes locais. Perfis próprios para os destinos atuais; Enies mantém luz permanente e interiores não recebem clima externo. Cozinha e salão do Baratie usam seus polígonos reais de cobertura.
- Vento compartilhado nas copas, tecidos, fumaça e areia, preservando os pontos de fixação.
- Luffy mexe no chapéu; Kozaburo usa o martelo; Nami consulta um mapa; Donquixote apresenta poções. A proximidade do jogador ativa poses de atendimento. As posições e os bounds de interação existentes continuam válidos.
- Carregadores, vendedores, cozinheira, garçom e pescadores em pontos e rotas curtas do cenário. A colocação respeita piso, colisores, áreas de combate, entrada, saída e NPCs de serviço.
- Peixes com ondulação, salto, mergulho e respingo somente onde a geometria confirma água. Aves pousadas reagem ao jogador e respeitam as coberturas. Fauna da Ilha dos Animais Raros interrompe a alimentação e observa o jogador.
- Expressões discretas dos monstros neutros com âncora nos pés. Ataque, movimento, dano e controle retiram a transformação imediatamente. O objeto original continua sendo passado ao Sprite Combat V2, preservando os WeakMaps de Hurt/CP9.
- Áudio ambiente discreto, sintetizado em uma única reserva curta de ruído, integrado às configurações de efeitos existentes e ao desbloqueio por interação. Sem downloads de som.

Nomes, barras e avisos de combate são desenhados acima da iluminação. Os viewers da Liga do Coliseu e Guerra dos Reinos usam o ambiente em intensidade baixa, sem figurantes ou áudio adicional e sem alterar os snapshots de combate.

## Fluxo de carregamento

`world-detail-loader.js` expõe `MareWorldDetailLoader.createScene()`. A integração chama `presented()` somente depois de desenhar uma cena utilizável. O loader cede uma pintura e uma janela ociosa antes das solicitações; a cena nunca aguarda seu resultado para liberar entrada ou personagem.

As bibliotecas de ambiente, atores, expressões e áudio chegam depois. Dados de ambiente precedem seu consumidor; os módulos independentes são solicitados juntos. URLs já carregadas são compartilhadas. Uma falha opcional mantém os renderizadores existentes e pode ser tentada novamente quando a conexão retorna.

Os atlas dos personagens ambientais só são solicitados quando seu consumidor aparece. Os dois arquivos WebP somam **351.890 bytes**, têm alpha e herdam a versão do loader. O build inclui os módulos e os atlas no hash do loader, impedindo combinações de versões antigas e novas. A proveniência da arte está em `assets/world-living/provenance.json`.

Os efeitos de luz não baixam imagens: usam três máscaras de 192×128 e uma de 128×128, criadas após o primeiro desenho e reutilizadas entre mapas, com **352 KiB** de pixels RGBA. A quantidade de elementos visíveis é limitada; densidade cai em cenas cheias ou com frames sustentadamente lentos. Pausa, aba oculta e movimento reduzido interrompem o trabalho decorativo.

## Correção do custo inicial dos mapas

O cache de Dawn, Conchas, Orange e Rare não transforma mais canvases em PNG para decodificá-los em seguida. Usa ImageBitmap quando disponível e mantém o Canvas imutável quando a API falta ou falha. Fontes só são liberadas depois de existir um drawable substituto válido. Solicitações de atlas iguais compartilham a decodificação; o pool retido tem teto de **32 MiB**, sem invalidar imagens ainda usadas por um cenário preparado.

No Chromium, o gargalo principal encontrado estava no blur das sombras: cada objeto podia provocar uma filtragem da superfície inteira de 3072×2304. Em Dawn, Conchas e Orange, um recorte local agora limita o filtro à projeção da sombra, com margem para sua borda suave. Rare não tinha esse caminho de blur.

Manter o Canvas sem materializá-lo parecia diminuir o init, mas transferia aproximadamente 9,6 segundos para o primeiro desenho. Essa alternativa foi descartada. A correção adotada reduz a rasterização real.

## Medições locais em 09/12/2026

Comparação pareada no mesmo Chromium headless, por HTTP local, com os mesmos atlas:

| Rodada de Dawn | Antes | Depois |
| --- | ---: | ---: |
| 1 | 13.929 ms | 604 ms |
| 2 | 12.430 ms | 678 ms |
| 3 | 12.950 ms | 736 ms |
| Mediana | **12.950 ms** | **678 ms** |

Redução observada: **94,8%**. O primeiro desenho com leitura completa dos pixels custou 33–40 ms depois da preparação.

No smoke integrado posterior, com as camadas e os assets novos, Dawn preparou em **1.230,5 ms** na primeira execução e **615,4 ms** na segunda; Baratie, em **108,7 ms** e **136,3 ms**. O smoke verifica que os downloads opcionais começam depois do primeiro frame utilizável. Seu teto conservador de 5 segundos para Dawn detecta o retorno do gargalo, sem prometer um segundo em qualquer aparelho.

Esses valores medem preparação gráfica local. Não incluem internet, autenticação, servidor nem todos os equipamentos do personagem. Viewport de 390 px confirma composição e comportamento em tela estreita; não equivale a um benchmark de celular físico.

Uma medição anterior em Canvas software encontrou 5.208 → 372 ms e 31 → 0 codificações PNG. É uma medição separada, que não deve substituir os números do Chromium.

Na comparação isolada do recorte de sombra, 18 de 1.049.088 pixels mudaram em um nível de canal; nenhum variou mais que isso. A troca global de PNG por ImageBitmap tem diferenças próprias de rasterização. Não se declara identidade binária de toda a imagem.

## Verificação

- Execução local consolidada: **126 testes aprovados, zero falhas**, cobrindo ambiente, geometria, água, sombra, vento, fauna, NPCs, cache, fallback, carregamento, áudio, expressões, rótulos, PvP e consumidores Sprite V2.
- Chromium: Dawn e Baratie em **1366×768 e 390×844**, com animação, pausa, movimento reduzido, decodificação dos atlas e ausência de erros de script/recursos faltantes na fixture.
- PvP: UI/presenter reais em **1280 px e 390 px**, com arte explícita de fixture; ordem dos passes, rótulos, pausa, fechamento e reabertura, sem erros de script.
- O bootstrap do jogo completo chegou ao porto e criou um personagem sem erro de JavaScript no ensaio local. A suíte completa de Dawn parou na conferência de arte histórica ausente no checkout esparso; não se declara esse E2E aprovado.
- `python tools/build_pages.py --static-demo` encontrou o asset original `tools/paper-doll-96-v3/assets/appearance3-face-almond-feminino-east.png` ausente no checkout esparso, antes do empacotamento. O workflow executa o build em checkout completo; seu resultado remoto deve ser consultado no PR.

Para repetir o smoke: instalar as dependências de teste do projeto/Playwright e executar `node tools/world-living-browser-smoke.cjs`. O script aceita `PLAYWRIGHT_CHROMIUM_EXECUTABLE`, usa somente servidor loopback e grava a evidência em `artifacts/world-living/`. Não usa conta real, VPS ou banco de produção.

## Arquivos e limites de responsabilidade

`world-environment-data.js` e `world-environment.js` definem perfis e camadas. `world-ambient-actors.js` e `world-wildlife.js` apresentam habitantes/fauna. `world-actor-expression.js` envolve somente o desenho dos monstros. `world-ambient-audio.js` respeita os controles existentes. `world-surface-cache.js` compartilha recursos imutáveis. `map-player-hud.js` permite a passagem final dos rótulos.

Nenhum desses módulos é proprietário de posição autoritativa, dano, loot, experiência, inventário ou serviço de NPC. Figurantes não colidem nem bloqueiam projéteis. Peixes e aves não são monstros ou recompensas.
