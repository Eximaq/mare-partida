# Combate online, Akuma no Mi e HUDs

## Base e publicação

A base deste PR é a `main` no merge `f216f1436`, que incorporou o PR #449. O [domínio do jogo](https://kaizokuidle2d.com.br/game) respondeu HTTP 200 na conferência final. O JavaScript servido anuncia a versão 1.3.0. As folhas `rebrand-character.css` e `rebrand-progression.css` e o módulo `hierarchy-system.js` coincidiram com a base.

O `game.js` publicado tem SHA-256 abreviado `b43d157f6164958d`, enquanto a base tem `d9049be31867b355`. O cliente publicado em `/online/game-ui.js` tem `1178a365f8bed6ad`, contra `821d1c5e83a5ef0e` no código-fonte de conta. O GitHub Pages coincidiu com a base nos dois arquivos comparados, `game.js` e `rebrand-character.css`. O domínio principal usa uma composição própria, incluindo um agrupador de ofertas. O SHA do backend não é exposto nesses arquivos. Conservar essa composição exige integrar as mudanças à publicação online antes de substituir os arquivos servidos.

## Catálogo e cobertura

Os IDs e as teclas vieram de `MareAkuma.catalog` e `MareAkuma.activeSkills`. Os 65 comandos de habilidades das 30 frutas foram aceitos pelo motor de batalha e liberaram um evento no Chromium com estado online controlado. A coluna **Canvas** indica as verificações que também confirmaram o desenho. A liberação não mede a duração completa do efeito, o contato com o alvo, todos os quadros ou todas as direções. Os números entre parênteses são as teclas publicadas pelo catálogo.

| Rank / ID | Habilidades liberadas | Forma / recursos | Canvas |
| --- | --- | --- | --- |
| E `akuma_kuku_kuku` | Banquete Relâmpago (1) | Comida. Aura do catálogo sem desenho passivo | — |
| E `akuma_beri_beri` | Divisão Esférica (2) | Esferas. Aura do catálogo sem desenho passivo | — |
| E `akuma_tori_albatroz` | Plano de Alta Altitude (1) | Corpo Zoan e voo | — |
| E `akuma_uma_uma` | Arrancada Galopante (2) | Corpo Zoan e arrancada | 2, clip HD de perfil |
| E `akuma_inu_dachshund` | Mordida de Calcanhar (3) | Corpo Zoan e mordida | — |
| D `akuma_supa_supa` | Espiral Cortante (1) · Retaliação Metálica (2) | Corte e escudo | — |
| D `akuma_neko_leopard` | Bote Feroz (1) · Fúria Felina (2) | Corpo Zoan e garras | — |
| D `akuma_ushi_giraffe` | Chicote de Marfim (1) · Fúria Selvagem (2) | Corpo Zoan, cabeçada e aura | — |
| D `akuma_doru_doru` | Explosão de Cera (1) · Grilhões de Cera (2) | Projéteis de cera | — |
| D `akuma_inu_wolf` | Fome Incessante (1) · Aura Sanguinária (2) | Corpo Zoan, aura e sangramento | Transformação ao ativar e desativar |
| C `akuma_horu_horu` | Hormônio Masculino (1) · Hormônio de Cura (2) | Escala e anel de cura | 2, anel de cura |
| C `akuma_mato_mato` | Arremesso de Machado (1) · Arremesso Preciso (2) | Machado e marca | — |
| C `akuma_ushi_bison` | Investida Furiosa (1) · Casco Firme (2) | Corpo Zoan, investida e casco | — |
| C `akuma_bomu_bomu` | Sopro Explosivo (1) · Duplo Bombeamento (2) | Sopro e bombas | — |
| C `akuma_kobu_kobu` | Revolução (1) · Destituição Governamental (2) | Bandeiras | — |
| B `akuma_beta_beta` | Lançador Pegajoso (1) · Vareta Pegajosa (2) | Explosão, vínculo e slime | — |
| B `akuma_hana_hana` | Dos Fleur: Socos (1) · Treinta Fleur: Estrangulamento (2) | Socos e estrangulamento | 1, folha de socos |
| B `akuma_hoya_hoya` | Invocação Majin (1) · Majin Saidan (2) | Gênio invocado | — |
| B `akuma_jiki_jiki` | Grande Devorador (1) · Punho Foguete (2) | Carga e projéteis | — |
| B `akuma_ryu_ryu` | Mordida com Haki (1) · Impacto da Cauda (2) | Corpo Zoan e impactos | — |
| A `akuma_ope_ope` | ROOM (1) · Tact (2) · Gamma Knife (3) | ROOM, Tact e corte | — |
| A `akuma_mero_mero` | Mero Mero Mellow (1) · Beijo Pistola (2) · Chuva de Amor (3) | Feixe, projétil e chuva | — |
| A `akuma_bari_bari` | Impacto de Barreira (1) · Domo Defensivo (2) · Investida da Barreira (3) | Projétil, domo e investida | 1 e 3, trajeto; 2, domo |
| A `akuma_doku_doku` | Hydra (1) · Bomba de Gás Venenoso (2) · Venom Demon — Kinjite (3) | Hydra, gás e demônio | — |
| A `akuma_ito_ito` | Tamaito (1) · Parasite (2) · Overheat (3) | Projétil, controle e feixe | — |
| S `akuma_yami_yami` | Vórtice Negro (1) · Black Hole (2) · Liberation (3) | Vórtice, campo e liberação | — |
| S `akuma_mera_mera` | Punho de Fogo (1) · Chuva de Fogo (2) · Hibashira (3) | Punho, chuva e pilar | 1, pose sem arma e retorno |
| S `akuma_gura_gura` | Rachadura Espacial (1) · Quebra-Crânio (2) · Exército de um Homem Só (3) | Fissura, impacto e área | — |
| S `akuma_hie_hie` | Lanças de Gelo (1) · Pássaro Gélido (2) · Tempo Gélido (3) | Lanças, pássaro e congelamento | — |
| S `akuma_tori_phoenix` | Phoenix Flame (1) · Chamas da Restauração (2) · Energia Flamejante (3) | Corpo Zoan, chamas e restauração | — |


As fichas, descrições e bônus básicos ficam em [akuma-system.js](../akuma-system.js). Efeitos passivos de ataque, defesa e sustentação são calculados em [akuma-passives.js](../akuma-passives.js), [fruit-runtime.cjs](../fruit-runtime.cjs) e no runtime de cada família. Entre os efeitos exercitados pelo Node estão a cura passiva da Phoenix, a resistência da Beta, a reação da Supa, bônus da Ushi e do Lobo e o ataque básico físico durante a transformação. As 117 referências diretas de ícone, aura e folha de habilidade do catálogo foram localizadas no checkout. Os testes de transição cobriram as nove Zoans e os testes de básicos verificaram os multiplicadores de cada rank. As teclas ausentes da tabela são indisponíveis no catálogo atual e ficam fora da contagem.

## Problemas isolados

| Evidência | Causa | Ajuste |
| --- | --- | --- |
| Golpe básico e resultado chegavam juntos após uma consulta mais lenta | O ataque já podia ter expirado no relógio do cliente | O servidor aponta para a sequência do ataque e registra a hora da confirmação, o alvo, o HP anterior, o HP final e o crítico. O cliente pode recuperar brevemente o último golpe e apresentar impacto, barra e número no mesmo relógio. |
| Um projétil podia mostrar contato antes de o servidor confirmá-lo | A colisão visual estimada encerrava o efeito local | O projétil identificado espera o resultado correspondente. Erro ou expiração encerra sua apresentação. Um projétil sem confirmação não mexe no dano. |
| Golpe remoto curto podia terminar entre quadros de rede | As amostras de pose e os efeitos de dano não compartilhavam a mesma reprodução | O cliente usa o relógio da pose remota para apresentar o resultado confirmado. A entrada no grupo e o retorno de conexão estabelecem um limite para o histórico. |
| Início da pose de controle da Hana calculado em outra origem de tempo | O fim era projetado para o relógio do mapa, mas o início mantinha os segundos do servidor | Ambos passam por projeção idêntica. |
| Primeiro efeito podia expirar em parte enquanto a textura ainda carregava | Todos os atlas de impacto eram solicitados ao iniciar, e a duração começava antes de existir imagem pronta | A fila aquece os atlas da classe, da fruta equipada e de personagens visíveis. Há três decodificações antecipadas em paralelo, cache por URL e espera visual limitada a 600 ms para impactos genéricos. |
| Bari 1 e 3 seguiam o eixo inicial | A trajetória era frontal e não mantinha a identidade do alvo adquirido | Requerem alvo vivo e linha de visão a até 256 unidades de mundo. Seguem o mesmo alvo por até 0,7 s, sem trocar para o alvo selecionado posteriormente. Obstáculos, troca de instância e remoção encerram o trajeto. Domo continua independente. |

O inventário e as verificações direcionadas não identificaram uma folha ausente como causa dos casos corrigidos. Outros caminhos de arte, recorte e transição ainda precisam de prova visual específica antes que se possa classificá-los como aprovados. As animações HD, atlas e regras de dano existentes foram reaproveitados.

## Demonstrações

- Bari no mapa com alvo em movimento e uma segunda seleção no mesmo cenário. [Impacto de Barreira](evidencias-combate-hud/bari-1-trajetoria.webp) · [Investida da Barreira](evidencias-combate-hud/bari-3-trajetoria.webp)
- Menus compactos. [Social no desktop](evidencias-combate-hud/atalhos-social-1366.webp) · [Modos no celular](evidencias-combate-hud/atalhos-modos-390.webp)
- Jornal no mesmo componente, inclusive com a preferência de abertura preservada. [Ao entrar](evidencias-combate-hud/jornal-entrada-1366.webp) · [Pelo menu](evidencias-combate-hud/jornal-menu-1366.webp)
- Checkout Pix com resposta controlada, em celular. [Pix de teste](evidencias-combate-hud/beta-pix-simulado-390.webp)
- Hierarquia com requisitos, moedas disponíveis e bloqueadas, patente atual, próximo bônus e rankings. [Desktop](evidencias-hierarquia/desktop.webp) · [Celular](evidencias-hierarquia/celular.webp)

Na main, uma flag local desativava a geração mesmo com o atalho disponível. Na versão servida pelo domínio principal, o renderizador do BETA ainda referencia `billingEnabled` sem declarar essa variável, na condição exibida antes do preço chegar. Esse caminho pode interromper a renderização já na abertura. Agora, a oferta devolvida pelo serviço decide se o jogador pode gerar ou recuperar a cobrança. O clique usa o POST já integrado e, se a resposta se perder, a consulta GET recupera a cobrança antes de nova tentativa. O fluxo do Chromium testou pedido em processamento, QR Code, valor, código copia e cola e estado. Foi testado em 1366, 844, 390 e 320 px. Em produção, a consulta sem sessão retornou HTTP 401, coerente com a rota autenticada. O envio ao provedor, o QR Code real e a confirmação do pagamento permanecem fora dessa verificação.

Os custos anteriores eram 3 e 6. Agora a promoção 5→6 custa 15, e a 6→7 custa 30. O patamar 8 segue a tabela vigente. A Guerra dos Reinos entrega uma moeda negociável pelo correio por edição semanal e participação efetiva. Partindo do zero, resgatando uma moeda por semana e sem negociação, são 15 edições para o patamar 6 e mais 30 para o 7. O teste com PostgreSQL validou os dois débitos e a proteção de moedas bloqueadas.


## Desempenho

A comparação local executou quatro amostras por versão no Chromium, em contextos novos. O mesmo canvas desenhou 100 quadros com impactos repetidos de cinco tipos, usando os atlas reais do jogo sem o custo do mapa e do servidor. O primeiro impacto foi solicitado no 13º quadro, depois do início do aquecimento. O cenário pode ser repetido com [combat-vfx-benchmark.cjs](../tests/combat-vfx-benchmark.cjs), com Playwright disponível, a raiz do jogo servida por HTTP e `MARE_TEST_URL` apontando para ela. `MARE_BASE_REF=f216f1436` seleciona a versão de referência. Use `CHROME_PATH` se o Chromium do Playwright não estiver instalado.

| Medida | Base #449 | Branch |
| --- | ---: | ---: |
| Recursos de impacto solicitados | 29 | 11 |
| Primeiro impacto desenhado após a solicitação | Mesmo quadro | Mesmo quadro |
| Intervalo mediano entre quadros | 16,7 ms | 16,7 ms |
| Maior intervalo observado | 17,0 ms | 16,9 ms |
| Quadros acima de 34 ms | 0 | 0 |
| Heap JS retido após coleta, mediana | 1.544 KiB | 1.557 KiB |
| Efeitos ainda ativos ao fim da sequência | 0 | 0 |

O ganho medido foi a redução de arquivos solicitados. O heap JS não inclui a memória das texturas ou da GPU. A medição não determina o FPS, o tempo até a primeira skill com cache vazio ou o uso de memória na produção.

## Verificações e pendências

- Chromium com respostas controladas do jogo nos roteiros `fruit-online-browser.cjs`, `rank_a_expansion_browser.cjs`, `beta-announcement-browser.cjs` e `hierarchy-online-browser.cjs`. Rank A também rodou com API de demonstração Python e SQLite local.
- Unitários cobriram a correlação do golpe à confirmação, a deduplicação, a restauração da barra, os relógios de 30, 60 e 120 FPS e os limites de Bari. O cenário determinístico de impacto permitiu atraso inferior a um quadro entre o horário agendado e sua apresentação. No mapa com servidor controlado, entregamos ataque e impacto juntos 250 ms após o impacto. O canvas primeiro desenhou 100.000 HP e depois 99.912, refletindo 88 de dano confirmado. O impacto original ocorreu 300 ms após o início do ataque. Latência real depende da rede e não foi medida.
- PostgreSQL local executou o serviço real com sessões distintas. A caçada compartilhada aplicou uma morte única, distribuiu XP, expôs a pose e o resultado confirmado e isolou grupos no mesmo mapa. A dungeon passou em execução isolada após uma falha intermitente na bateria. A reprodução do resultado remoto no canvas foi coberta pelo relógio em teste dirigido. Falta comparar os dois clientes no mesmo servidor online, em caçada e dungeon, com latência real.
- As baterias de integração também encontraram duas falhas reproduzidas na base #449. A função com permissão restrita recebe `permission denied for table god_valley_members` e um teste histórico espera uma lista antiga de migrações. Os testes e as permissões permaneceram ativos.
- Restam auditorias quadro a quadro nas habilidades sem marcação Canvas na tabela, nos ciclos de repouso, caminhada e ataque básico de cada transformação e nos efeitos especializados ainda não replicados visualmente para todos os colegas. A animação remota da Bari e os resultados da caçada foram validados no protocolo local. A emissão e confirmação de um Pix pelo provedor de produção dependem do ambiente oficial.
