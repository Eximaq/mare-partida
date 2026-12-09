# Mundo vivo e preparação gráfica otimizada

## Objetivo

Dar atividade aos mapas sem colocar efeitos decorativos no caminho crítico da entrada ou alterar simulação, navegação, combate, saves e pontos de serviço. A implementação parte de `fc203f444f940920b2b333cd1411bd588d97dfe3` e reutiliza os cenários modulares e a renderização Canvas existentes.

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
