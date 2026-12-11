# Projéteis de armas e efeitos adicionais em WebP

## Escopo

Complemento independente do remake #528, construído sobre a main `b406c6091ab19e72723b6ddcfbc235df4b54003f`. A solicitação do proprietário foi preservar as auras existentes, completar os projéteis específicos das armas e procurar efeitos ativos que ficaram fora do remake, em um novo PR.

São 16 estilos de arma, com 32 poses distintas por estilo, e 12 vínculos adicionais: sete gatilhos visuais de talentos, dois campos persistentes e três efeitos dos almirantes. Os três componentes do Cataclismo contam como três gatilhos do mesmo talento.

| Categoria | Entrega |
| --- | --- |
| Atirador | Vento Cortante, Corsário, Horizonte da Grand Line e Juízo Celestial |
| Ciborgue | Ferro Salgado, Pacifista, Colosso e Protocolo Serafim |
| Mago | Monções, Trovão de Skypiea, Tempestade Carmesim e Calamidade dos Quatro Mares |
| Curandeiro | Drum, Sakura, Marés Restauradoras e Milagre dos Mil Mares |
| Gatilhos | Cataclismo: meteoro, raio e gelo; EMP; Anjo Guardião; Imortal; Escudo de Energia |
| Campos | Singularidade e fogo residual do Canhão Orbital |
| Almirantes | Viagem da chuva de luz e saltos de Kizaru; congelamento de Aokiji |

O catálogo completo de armas e os nomes exibidos pelo jogo estão em `weapon-projectile-data.js`. Os nomes técnicos de gatilhos continuam os mesmos do motor.

## Arte e proveniência

Os 16 atlas de armas somam **512 quadros**, 11.986.338 bytes WebP, contra 17.226.038 bytes nas fontes PNG: redução de 30,42%. Os dois atlas extras dos almirantes acrescentam 64 quadros. Os 18 atlas novos em relação à main somam **576 quadros** e 13.974.744 bytes, contra 19.958.287 bytes das fontes: redução de 29,98%.

As 18 comparações diretas de RGBA e hashes passaram. As fontes PNG aceitas estão preservadas, sem redimensionamento, limpeza de alpha ou redesenho. Os arquivos `art-*.json`, os metadados dos almirantes e os inputs de geração registram prompts, fontes, recortes, pivôs e hashes. Caminhos absolutos antigos identificam a proveniência da geração; para reempacotar em outro ambiente, os inputs devem apontar para as fontes arquivadas no repositório.

Nove atlas de talentos/campos são reutilizados, byte a byte, do #528 no commit `93039d08592fe93144cd99ff0b9398192b9d7276`. O mapa está em `../extra-combat-vfx-v1/reused-atlases.json`. Não se trata de nove novas gerações. O complemento possui 27 atlas únicos e 28 vínculos, pois a textura de Kizaru é compartilhada por dois consumidores.

O brilho residual muito baixo na borda de alguns frames de Trovão/Carmesim está registrado na auditoria da fonte. Não foram alterados pixels aprovados para esconder essa característica. Todos os recortes permanecem dentro da imagem e os 32 quadros de cada arma são distintos e visíveis.

## Integração

`skill-remake-runtime.js` é o mesmo renderer compartilhado do #528. Ele pode funcionar sem o manifesto principal; os módulos de armas e extras registram seus próprios vínculos. A seleção da textura usa o estilo da arma já equipado. Raios seguem a origem e a ponta confirmadas; projéteis seguem a posição, direção, idade e fase já calculadas pelo combate. Impactos mantêm o fluxo existente.

O desenho não altera dano, alcance, colisão, velocidade de viagem, cooldown, consumo de recursos, estado de status, saves ou autoridade do servidor. Estilos de outra classe e habilidades com paleta fixa não são substituídos por uma arma incompatível.

O preload considera somente as armas atualmente equipadas pelo jogador e atores visíveis, deduplica os estilos e ignora armas ocultadas por transformação. Os oito PNG legados de Mago/Curandeiro deixaram de ser carregados ao abrir o módulo. Durante a decodificação do WebP existe um marcador imediato; o PNG só é solicitado se o WebP estiver ausente, indisponível ou impedido pelo orçamento. Não há download paralelo de PNG enquanto o WebP ainda está pendente.

O cache compartilhado aplica os limites de 64 MiB no desktop, 32 MiB no móvel e 16 MiB no econômico, com até três decodificações simultâneas. Esses valores são políticas do renderer, não medições de FPS nem da memória total do jogo. `beginSkillVfxFrame()` avança o orçamento no cliente independente; quando a cena do #528 está instalada, ela mantém a propriedade desse início de quadro.

### Correções desta retomada

- Os campos de Singularidade e Canhão Orbital passam a aparecer também no battlefield quando God Valley ou Duelo estão ativos. Lobby, battlefield sem instância e sessão ausente continuam sem esses campos.
- Um evento de talento direcionado usa a posição atual ou a última posição conhecida do alvo. Se o alvo não puder ser localizado, o efeito é ignorado; ele não é colocado indevidamente sobre o próprio herói. Gatilhos defensivos sem alvo continuam no herói.
- As regressões reproduziram as falhas antes das duas correções e conferem expiração, deduplicação por sequência e ausência de mutação dos snapshots.

As seis auras de frutas permanecem Yami, Mera, Hie, Beta, Gura e Phoenix. `fruit-body-aura.js` não faz parte do diff; Cucu/Kuku e Beryl não foram reativadas.

Os gatilhos e campos de talentos deste complemento são consumidos pelo estado do próprio jogador. O contrato público atual não transmite todos eles para observadores e replays; este PR não altera esse contrato nem declara cobertura desses nove vínculos em todos os peers.

## Validação executada

| Verificação | Resultado |
| --- | --- |
| Seis suítes do complemento e renderer compartilhado | **62/62** |
| Rodada com consumidores, auras e talentos | **99/100**; `talent-system.test.cjs` também falha na main, 16 versus 15 |
| Foundation materializada no checkout parcial | **197/197**, em 22 arquivos; não representa todos os arquivos upstream |
| Legacy materializado pelo `npm test` | **61/75 arquivos**; as 14 falhas foram reproduzidas na main equivalente |
| `npm run typecheck` | Passou |
| `npm run build` de shared/servidor | Passou |
| `node --check` e `git diff --check` | Passaram |
| Chromium real, 1280×900 e 390×844 | **16 armas + 12 extras por viewport, zero falhas** |
| PNG → WebP, hashes e RGBA das 18 fontes | **18/18** |

O fixture do navegador cobre quadros diferentes, quatro direções, geometria de raios, espera/fim, expiração, snapshots congelados, ausência de PNG no caminho normal, reaproveitamento de imagens, troca de armas e limite econômico. Com transporte suspenso, o efeito continua visível; com HTTP 503 deliberado, o PNG da arma é solicitado uma vez. A mutação de QA que desliga somente o painter na página produziu as falhas esperadas; os arquivos de produção permaneceram intactos.

Ao final da sequência econômica, o cache observado tinha **12.584.264 / 16.777.216 bytes**, duas imagens e nenhuma decodificação pendente. O fogo residual usou cinco instâncias. O relatório completo está em `browser-validation.json`; a integridade das fontes está em `delivery-validation.json`.

Comandos principais:

```sh
node --test --test-concurrency=1 tests/weapon-projectile-art.test.cjs tests/weapon-projectile-assets.test.cjs tests/extra-combat-vfx.test.cjs tests/extra-weekly-vfx.test.cjs tests/extra-vfx-integration.test.cjs tests/skill-remake-runtime.test.cjs
CHROMIUM_PATH=/caminho/do/chromium node tests/weapon-extra-vfx-browser.cjs
npm test
npm run typecheck
npm run build
python3 tools/build_pages.py
```

### Falhas da main reproduzidas, sem afrouxar asserções

Os testes abaixo falham do mesmo modo no snapshot parcial da main e no complemento. A comparação manteve os mesmos assets e fixtures materializados, com os arquivos de produção modificados restaurados à base.

| Arquivo | Evidência principal |
| --- | --- |
| `approved-item-art.test.cjs` | Ícone aprovado de Poneglyph, item 262 |
| `icon-identity.test.cjs` | Catálogo atual contém 106 identidades; teste espera 105 |
| `online-fruit-effects-presentation.test.cjs` | Pixels PNG de Bari/Phoenix indisponíveis no checkout parcial |
| `online-lower-fruit-art.test.cjs` | Fontes Doru/Beri/Hoya ausentes |
| `rank-a-system.test.cjs` | `power-aura-take-12.json` ausente |
| `rank-b-system.test.cjs` | `rank-b-manifest.json` ausente |
| `rank-c-art.test.cjs` | `rank-c-manifest.json` ausente |
| `rank-c-expansion.test.cjs` | `rank-c-expansion-manifest.json` ausente |
| `rank-c-system.test.cjs` | `rank-c-rules.json` ausente |
| `rank-s-browser-fixture.test.cjs` | `tests/rank_s_browser.cjs` ausente |
| `rank-s-three.test.cjs` | Fontes gráficas de frutas/Phoenix ausentes |
| `talent-canvas.test.cjs` | 22 versus 21 entradas |
| `talent-hd.test.cjs` | 22 versus 21 entradas |
| `talent-system.test.cjs` | 16 versus 15 entradas |

## Build e integração com outros PRs

O build integral foi executado sem remover gates. O gate V6 passou; a exportação parou em `Pasta necessária ausente: icones_menu_pirata`. Foram recuperados por hash os scripts de mapas antes ausentes, mas ainda faltam aproximadamente 1,195 GB das fontes gerais de `assets/`, além de outros inputs externos ao diretório. A pasta interrompida de `dist/` não deve ser publicada. O build completo precisa ser repetido em checkout integral/VPS.

A combinação local com #530 `c2334b4` não apresentou conflitos nos arquivos compartilhados. A integração com #528 `d47e88b` exige resoluções explícitas em `game.js`, `class-weapon-vfx.js`, `weekly-admiral-art.js` e build, além de remover a segunda inclusão de runtime que o merge textual criaria no HTML. A resolução preparada preserva o relógio protegido, iluminação, quadros tintados, preloads, os novos projéteis e os efeitos adicionais.

O conjunto resolvido foi validado localmente: **164/164 testes**, fixture original com **171 atlas / 85 consumidores / 8 ancoragens** por viewport e fixture adicional com **16 armas / 12 efeitos** por viewport. A união contém **189 atlas, 218 vínculos e 6.648 quadros animados**, além dos três ícones estáticos. Os nove atlas reaproveitados mantêm metadados completos idênticos e uma só entrada de cache por caminho.

Esses testes não representam login, combate autenticado entre duas contas nem FPS medido em aparelho real. Commit, PR, integração de branch, merge na main e implantação são estados distintos; o estado remoto deve ser conferido antes de publicar.
