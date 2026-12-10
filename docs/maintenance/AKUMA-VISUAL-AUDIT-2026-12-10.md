# Akuma no Mi — investigação das animações de 10 de dezembro de 2026

## Escopo e resultado

Revisão sobre a `main` de referência `2b64069a86d46f2535c0bbb08efa83d9d88b6177`. Foram conferidas as **30 frutas e as 65 habilidades do catálogo**. O trabalho corrigiu falhas de carregamento e de apresentação online e substituiu quatro quadros danificados de uma animação da Bari por quadros vizinhos da própria folha aprovada. Não foram criadas novas artes nem alteradas as regras de dano, alcance, duração ou recarga por estas mudanças visuais.

O ensaio final usou **Chromium 158.0.8127.0**, os renderizadores de produção, os arquivos de imagem reais e históricos produzidos por casts do motor. As 65 habilidades produziram pixels; os retângulos efetivamente enviados a `drawImage` ficaram dentro das imagens. Também foram conferidas 2.501 descrições de quadros visuais, incluindo referências repetidas pelos módulos, sobre 73 folhas de efeitos decodificadas. O preparo das dez formas/invocações nativas cobriu 201 folhas. A imagem abaixo mostra uma fase representativa de cada fruta; as 65 verificações individuais estão no JSON.

- [Registro do ensaio e hashes das fontes](assets/akuma-visual-audit-2026-12-10.json)
- [Prancha das 30 frutas](assets/akuma-visual-audit-2026-12-10.png)

![Uma fase de cada fruta, desenhada pelo renderizador real](assets/akuma-visual-audit-2026-12-10.png)

## Causas confirmadas e correções

### 1. Um erro temporário ao carregar a folha era permanente na sessão

Os módulos A/S mantinham uma promessa de carga malsucedida; outros módulos retinham o objeto `Image` quebrado. Desenhar novamente ou chamar o preload reutilizava esse resultado. Isso fazia uma fruta continuar sem efeito mesmo depois de a conexão se recuperar.

`fruit-art-cache.js` passa a compartilhar a folha carregada e permite nova tentativa após 1, 2, 4 e até 8 segundos entre falhas. Quadros de renderização não disparam uma tempestade de requisições. Foram integrados os caminhos A, S, B, C, expansão C, Doru, Jiki, Hoya, Lobo, VFX Zoan e o carregador de efeitos locais do jogo. As folhas prontas continuam sendo reutilizadas. O helper foi incluído no HTML, build estático e conjunto explícito de arquivos Docker.

Dez regressões de renderizadores reais, com falha simulada apenas na fronteira de imagem, falharam antes e passaram depois. No Chromium, a primeira carga de ROOM recebeu um HTTP 503 intencional. Quarenta chamadas de desenho não repetiram o pedido; a segunda tentativa, após o intervalo, carregou e desenhou a folha. Não houve outros erros de recurso nesse ensaio.

### 2. O dono perdia efeitos A/S que terminavam entre snapshots

O cliente do dono usava o estado avançado vivo, enquanto os observadores já podiam consumir o histórico visual limitado do servidor. Um projétil rápido podia começar e terminar antes da consulta seguinte. A ação e o dano existiam, mas o efeito já havia saído da lista consultada pelo dono.

`advancedFruitHistory` organiza o mesmo histórico confirmado para a apresentação do dono. O `game.js` o apresenta no buffer existente, sem alimentar esse histórico ao simulador. A ausência do campo continua permitindo compatibilidade com servidores anteriores; um histórico explicitamente vazio significa que não há efeito a recuperar. Morte, reaparecimento e cancelamento encerram a apresentação. ROOM/Shambles continuam consultando o estado vivo para decidir a ação.

A regressão usa um Punho de Fogo real já encerrado no servidor quando chega a consulta: o histórico o mostra na fase correta e depois o encerra, sem repetir dano nem estender o estado de combate.

### 3. Tempo Gélido comparava relógios diferentes

O renderer de Hie comparava o prazo do alvo convertido para `world.time` com o relógio em segundos de época usado pelo histórico. Essa comparação podia ocultar o gelo tanto no dono quanto em um observador.

Um job com identidade visual confirmada usa agora seu próprio período de apresentação. O servidor já encerra esse histórico quando o congelamento quebra ou o alvo morre. Jobs locais continuam consultando o status imediato do alvo. A regressão comprova o desenho entre relógios diferentes, a quebra antecipada e a preservação dos status do alvo; as caudas visuais da Fênix continuam com sua identidade e seus limites anteriores.

### 4. Neko tinha pose corporal, mas faltavam as garras nos impactos online

O contato visual aprovado `zoan/reworks/leopard.png` não tinha um evento de apresentação correspondente no fluxo online. O renderer dos observadores conhecia as ações do Leopardo, mas não desenhava suas garras; a recuperação do dono também não as recebia quando a ação corporal já havia terminado.

O histórico inferior agora deriva `neko-slash` do **evento de dano que o servidor já confirmou**, limitado a dano positivo da própria fruta. Não cria eventos de combate adicionais, não deduz acertos da pose e não modifica `fruit-lower-runtime.cjs`. Cada contato usa os 150 ms da animação aprovada. Dono e observador consomem esse mesmo burst. Misses, ataques básicos e danos de outra fruta não geram garras.

O motor confirmou um contato no Bote Feroz e quatro na Fúria Felina; a projeção preservou exatamente um e quatro clips após o fim das respectivas ações. Reload, identidade estável, expiração local, cancelamento e ausência de alteração do combate foram verificados. Canvas e Chromium desenharam a folha de garras aprovada.

### 5. Quatro quadros da Bari continham manchas opacas no arquivo de origem

A inspeção da folha original `assets/akuma/bari/power-aura-take-2.png`, verificada contra o blob remoto, encontrou máscaras sólidas RGB `(129,125,129)` nos índices de quadro 5, 10, 14 e 18, contados a partir de zero. O quadro 14 incluía um retângulo especialmente visível. Não era um erro de relógio nem um fundo introduzido pelo Canvas.

Somente a seleção visual de `bariPush` foi alterada: **5 → 4, 10 → 9, 14 → 13 e 18 → 17**. Cada quadro danificado usa o vizinho limpo da mesma barreira verde. A folha original, o número de quadros lógicos, a duração da habilidade, a colisão e os acertos permanecem iguais. O domo e a investida usam suas próprias folhas e não receberam esse remapeamento.

O teste de raster reproduziu a máscara antes da correção. Depois, percorreu todos os 29 índices lógicos, conferiu os recortes realmente desenhados, a presença da barreira nas fases ativas, a ausência das máscaras e a imutabilidade dos dados. O Chromium repetiu a verificação de pixels durante o ensaio das 65 habilidades.

## Matriz de poderes, estilo e tratamento

Os caminhos abaixo são relativos a `assets/akuma/`, salvo indicação. “Recuperação de carga” se refere à correção do cache descrita acima, sem troca da identidade visual. “Histórico do dono” se refere à apresentação A/S confirmada entre consultas. O inventário de recursos e os nomes das habilidades vêm do catálogo e dos módulos da revisão indicada.

| Rank | Fruta e habilidades | Estilo do poder preservado | Recursos principais | Tratamento nesta revisão |
| --- | --- | --- | --- | --- |
| E | **Kuku** — Banquete Relâmpago | Alimento pequeno no chão, criado a partir do cadáver; sem aura nova | `kuku/`, catálogo da fruta | Recuperação de carga local; comida desenhada no ensaio |
| E | **Beri** — Divisão Esférica | Esferas orbitais durante a separação do corpo | Folha de habilidade indicada pelo catálogo Beri | Recuperação de carga local; corpo preservado durante carga e restaurado no fim |
| E | **Tori: Albatroz** — Plano de Alta Altitude | Forma de ave com filetes de vento direcionais | Forma nativa `tori`; vento procedural em `zoan-art.js` | Conferida; vento e forma mantidos |
| E | **Uma** — Arrancada Galopante | Investida de cavalo com poeira baixa e direcional | Forma nativa `uma`; `zoan/reworks/poeira.png` | Recuperação de carga do VFX |
| E | **Inu: Dachshund** — Mordida de Calcanhar | Mordida focal curta, junto ao alvo | Forma nativa `inu`; `zoan/reworks/mordida-focal.png` | Recuperação de carga do VFX |
| D | **Supa** — Espiral Cortante; Retaliação Metálica | Lâminas metálicas em espiral e proteção de aço | `reworks/supa/slash.png`, `shield.png` | Recuperação de carga local; folhas aprovadas preservadas |
| D | **Neko: Leopardo** — Bote Feroz; Fúria Felina | Avanço predatório e golpes sucessivos de garras | Forma nativa `neko`; `zoan/reworks/leopard.png` | Garras online recuperadas por dano confirmado; recuperação de carga |
| D | **Ushi: Girafa** — Chicote de Marfim; Fúria Selvagem | Arco de ataque e fúria em camadas atrás/à frente do corpo | Forma nativa `ushi`; `zoan/reworks/chicote-arco.png`, `furia-*.png` | Recuperação de carga do VFX; camadas preservadas |
| D | **Doru** — Explosão de Cera; Grilhões de Cera | Projétil de cera clara, explosão, aprisionamento e liberação | `reworks/doru/skill-1.png`, `skill-2.png` | Recuperação de carga; fases de voo e prisão conferidas |
| D | **Inu: Lobo** — Fome Incessante; Aura Sanguinária | Investida com rastro curto, aura de garras e sangramento | Forma nativa `wolf`; `wolf/aura-garras-v2.png`; rastro procedural | Recuperação da aura; rastro e forma mantidos |
| C | **Horu** — Hormônio Masculino; Hormônio de Cura | Mutação corporal com aura magenta; cura com anel e partículas | `reworks/horu/mutation.png`, `heal.png` | Recuperação de carga; ordem de camadas mantida |
| C | **Mato** — Arremesso de Machado; Arremesso Preciso | Machado giratório e marca de mira com cargas | `reworks/mato/axe.png`, `mark-*.png` | Recuperação de carga; indicação de cargas preservada |
| C | **Ushi: Bisão** — Investida Furiosa; Casco Firme | Impacto pesado com poeira e defesa em duas camadas | Forma nativa `bison`; `zoan/reworks/investida-poeira.png`, `casco-*.png` | Recuperação de carga do VFX |
| C | **Bomu** — Sopro Explosivo; Duplo Bombeamento | Projéteis explosivos e explosões de contato distintas | `reworks/bomu/breath.png`, `bomb.png` | Recuperação de carga; voo e impactos confirmados |
| C | **Kobu** — Revolução; Destituição Governamental | Bandeiras, onda dourada de apoio e feedback de deposição | `reworks/kobu/`; `flagFeedback` | Recuperação de carga; estilos das duas bandeiras preservados |
| B | **Beta** — Lançador Pegajoso; Vareta Pegajosa | Substância verde/azulada, explosão pegajosa, vínculo e prisão nas pernas | `reworks/beta/` | Recuperação de carga; burst, vínculo e prisão conferidos |
| B | **Hana** — Dos Fleur: Socos; Treinta Fleur: Estrangulamento | Braços/mãos surgindo no alvo para golpes e imobilização | `reworks/hana/` | Recuperação de carga; ritmos de socos/estrangulamento preservados |
| B | **Hoya** — Invocação Majin; Majin Saidan | Gênio com golpes próprios, aura do invocador e fortalecimento | Forma nativa `hoya`; `reworks/hoya/` | Recuperação de carga; invocação e fortalecimento desenhados |
| B | **Jiki** — Grande Devorador; Punho Foguete | Sucata metálica montando uma massa; foguete e impacto mecânico | `jiki-assembly-art.js`; `reworks/jiki/` | Recuperação de carga; montagem, projétil e impacto mantidos |
| B | **Ryu** — Mordida com Haki; Impacto da Cauda | Ações corporais próprias do dinossauro: mordida e cauda | `assets/sprites-combat-v2/ryu/` | Conferida; clips nativos próprios mantidos |
| A | **Ope** — ROOM; Tact; Gamma Knife; Shambles dentro de ROOM | Campo cirúrgico, elevação de rocha, golpe energético e rastro de troca | `reworks/ope/` | Recuperação de carga e histórico do dono; remapeamento de atlas existente preservado |
| A | **Mero** — Mero Mero Mellow; Beijo Pistola; Chuva de Amor | Corações, beijo em projétil e chuva rosada de petrificação | `reworks/mero/` | Recuperação de carga e histórico do dono |
| A | **Bari** — Impacto de Barreira; Domo Defensivo; Investida da Barreira | Barreira verde translúcida e domo com trama hexagonal | `bari/power-aura-take-2.png`, `power-aura-take-1.png`, `impact-burst-take-1.png` | Quatro quadros danificados substituídos; recuperação de carga e histórico do dono |
| A | **Doku** — Hydra; Bomba de Gás Venenoso; Venom Demon — Kinjite | Hidra violeta, nuvem de veneno e manifestação tóxica vermelha | `reworks/doku/` | Recuperação de carga e histórico do dono; campos/status preservados |
| A | **Ito** — Tamaito; Parasite; Overheat | Fios em projéteis, controle por linhas e chicote aquecido | `reworks/ito/` | Recuperação de carga e histórico do dono; camadas do Parasite preservadas |
| S | **Yami** — Vórtice Negro; Black Hole; Liberation | Escuridão violeta/preta, redemoinho, campo no chão e erupção | `reworks/rank-s/vortex.png`, `blackHole.png`, `liberation.png` | Recuperação de carga e histórico do dono |
| S | **Mera** — Punho de Fogo; Chuva de Fogo; Hibashira | Fogo laranja, punho em trajetória, quedas e pilar perseguidor | `reworks/rank-s/fireFist.png`, `fireRain.png`, `pillar.png` | Recuperação de carga e histórico do dono; cast curto usado na regressão real |
| S | **Gura** — Rachadura Espacial; Quebra-Crânio; Exército de um Homem Só | Fratura clara, choque no chão, poeira e aura física | `gura/dust*.png`; `reworks/rank-s/crack.png`, `skull.png`, `aura.png`, `guraDust*.png` | Recuperação de carga e histórico do dono; ordem do chão preservada |
| S | **Hie** — Lanças de Gelo; Pássaro Gélido; Tempo Gélido | Lanças azuis, ave direcional e congelamento junto ao alvo | `reworks/rank-s/hie*` | Recuperação de carga, histórico do dono e correção dos relógios do gelo |
| S | **Phoenix** — Phoenix Flame; Chamas da Restauração; Energia Flamejante | Chamas azuis, cura por totem e projétil de energia | Forma nativa `phoenix`; `reworks/rank-s/flame.png`, `restoration.png`, `energy.png` | Recuperação de carga e histórico do dono; finais de impacto/cura preservados |

## Verificação e limites

O teste `tests/fruit-visual-render-browser.cjs` é reproduzível com `CHROME_PATH` e `MARE_QA_DIR`. Ele prepara recursos, executa casts no motor, projeta seus históricos, desenha com os módulos do jogo, verifica os recortes reais e captura a prancha. As duas habilidades Ryu usam também seus clips corporais próprios no renderer nativo; não se inventa um efeito separado para um poder cuja apresentação é a ação do corpo.

As regressões específicas incluem `fruit-art-recovery`, `owner-fruit-history`, `neko-online-art`, `bari-visual-frames`, `online-lower-fruit-art`, `online-fruit-effects-presentation`, os controladores A/S, Coliseu e compatibilidade da release. O gate final desse conjunto passou em **121/121**, sem skips. O contexto Docker passou em **2/2** e a projeção inferior em **45/45** antes da seleção pontual de quadros Bari. A seleção Bari é restrita ao desenho; o gate específico posterior e o Chromium exercitaram seu resultado final. Os números da suíte geral do projeto pertencem ao relatório de integração principal, com seus próprios horários e hashes.

Foram materializadas somente cópias exatas de recursos existentes no remoto, verificadas por hash, para permitir os ensaios locais. Um recurso ausente desse checkout de trabalho não foi tratado como prova de arquivo ausente em produção. A reação `phoenix/hurt-south.png`, adicionada em tempo de instalação do adapter, também existe no remoto e foi conferida.

O ensaio desta auditoria é de motor/projeção/renderer em Chromium local. Ele não equivale a uma sessão autenticada no domínio de produção, uma medição de FPS, uma garantia para todos os dispositivos ou um aceite de todas as combinações de roupas e mapas. Atrasos de rede maiores que a retenção do histórico continuam podendo perder apresentações antigas. Esta revisão não aumentou o orçamento do histórico nem tentou redesenhar globalmente o catálogo.

Uma suspeita inicial sobre os recortes de Gamma Knife foi descartada: os quadros lógicos antigos são remapeados por `MareParameciaReworks.frame` antes do desenho. A validação passou a conferir o manifesto visual e os argumentos reais de `drawImage`; nenhum atlas de Ope foi alterado por essa hipótese.
