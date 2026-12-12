# Projéteis de armas e efeitos adicionais em WebP

> **Preparação atual para merge:** a main `ada5b32` foi integrada ao #531 a pedido do proprietário. Consulte [MERGE-READINESS.md](MERGE-READINESS.md) e [merge-readiness-validation.json](merge-readiness-validation.json) para os conflitos resolvidos, a migração da main atual e as verificações novas. Os resultados abaixo registram a etapa anterior, na base `b406c609`, e não substituem a conferência do head atual.

## Escopo

Complemento independente #531, também validado em conjunto com o remake #528. A base original foi a main `b406c6091ab19e72723b6ddcfbc235df4b54003f`. A solicitação do proprietário foi preservar as auras existentes, completar os projéteis específicos das armas e procurar efeitos ativos que ficaram fora do remake, em um novo PR.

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
- Os sete gatilhos e os dois campos de talentos agora chegam aos peers em instâncias compartilhadas, Duelo e Guerra, e ao replay do Coliseu. A projeção pública `talentVisual` usa o relógio confirmado do servidor; o replay normaliza os tempos para seu próprio início. Pausar, repetir ou retroceder o replay não reinicia a duração dos efeitos.
- O próprio jogador também usa a posição e a idade confirmadas do evento. Um alvo que mudou de lugar ou desapareceu não desloca o efeito; eventos expirados não reaparecem ao chegar. Servidores antigos sem esses metadados mantêm o fallback para a posição atual ou anterior do alvo, ou para o herói em gatilhos defensivos. As durações offline permanecem preservadas.
- Cancelar um ataque conserva os campos cujo trabalho continua ativo, com o mesmo identificador e intervalo. Pausa com reset do runtime, morte ou mudança de escopo limpam o histórico correspondente. A projeção não prolonga campos nem altera seus trabalhos de combate.
- O histórico visual sanitizado limita-se a **16 eventos + 16 campos e 8 KiB**. Apenas tipos, posições, sequências e tempos permitidos são expostos; dados privados de combate ficam fora do contrato. A retenção de até dois segundos permite a amostragem pelo buffer, mas o desenho continua limitado ao intervalo confirmado de cada efeito.
- As regressões reproduziram as falhas antes das correções e conferem posição, idade, expiração, deduplicação, snapshots congelados, cancelamento, reconexão e ausência de mutação do combate ou de consumo adicional de RNG.

As seis auras de frutas permanecem Yami, Mera, Hie, Beta, Gura e Phoenix. `fruit-body-aura.js` não faz parte do diff; Cucu/Kuku e Beryl não foram reativadas.

`talent-visuals.cjs` está incluído no contexto e no estágio de runtime do Docker. O teste de empacotamento carrega o motor e produz uma projeção usando somente os arquivos que o Dockerfile envia ao runtime.

A migração de `rulesHash` reconhece os predecessores exatos verificados e preserva recursos, cooldowns, trabalhos ativos, RNG e recibos da batalha existente. A integração combinada também reconhece o predecessor independente `a6eabdef3f934bc7cbca12a8517a25c4d245cfe1a5f9bf078d0a1b550094611c`; o upgrade não reinicia a luta nem repete recompensas.

## Validação executada

Resultados atuais da retomada; os totais abaixo têm escopos diferentes e não devem ser somados.

| Verificação | Resultado |
| --- | --- |
| Cliente combinado com #528: renderer, efeitos e consumidores | **215/215** |
| Cliente independente #531: efeitos e consumidores | **92/92** |
| Bloco de servidor | **134/134 independente; 135/135 combinado** |
| Regressões específicas de projeção e migração | **17/17 independente; 18/18 combinado**, incluídas nos respectivos blocos de servidor |
| Empacotamento do runtime Docker | **1/1** |
| Foundation materializada no checkout parcial | **245/245**; não representa arquivos upstream ausentes |
| Legacy materializado pelo `npm test` | **82/88 arquivos**; somente as seis falhas reproduzidas na main equivalente, listadas abaixo |
| `npm run typecheck` | Passou |
| `npm run build` de shared/servidor | Passou |
| `npm run build:client` | Passou no checkout parcial |
| `node --check` e `git diff --check` | Passaram |
| Chromium real, 1280×900 e 390×844, nas duas variantes | **16 armas + 12 extras + 9 talentos públicos por viewport, zero falhas** |
| PNG → WebP, hashes e RGBA das 18 fontes | **18/18** |

O fixture usa WebP real e cobre quadros diferentes, quatro direções, geometria de raios, espera/fim, expiração, snapshots congelados, ausência de PNG no caminho normal, reaproveitamento de imagens, troca de armas e limite econômico. Os nove vínculos públicos conferem igualdade de pixels entre relógio ao vivo e replay, pausa, retrocesso, expiração e camada de desenho. Com transporte suspenso, o efeito continua visível; com HTTP 503 deliberado, o PNG da arma é solicitado uma vez. A mutação de QA que desliga somente o painter na página produziu as falhas esperadas; os arquivos de produção permaneceram intactos.

O relatório atual do navegador é `public-talents-browser-validation.json`; `browser-validation.json` registra a rodada anterior. A integridade das fontes está em `delivery-validation.json`. As cotas de cache são verificadas pelo fixture e não representam uma medição da memória total ou do FPS do jogo.

Comandos principais:

```sh
node --test --test-concurrency=1 tests/extra-*.test.cjs tests/weapon-projectile*.test.cjs tests/skill-remake-*.test.cjs tests/duel-peer-combat.test.cjs tests/coliseu-arena.test.cjs
node --test tests/talent-visuals-packaging.test.cjs
CHROMIUM_PATH=/caminho/do/chromium node tests/weapon-extra-vfx-browser.cjs
npm test
npm run typecheck
npm run build
npm run build:client
```

### Falhas da main reproduzidas, sem afrouxar asserções

Os testes abaixo falham do mesmo modo no snapshot parcial da main e no complemento. A comparação manteve os mesmos assets e fixtures materializados, com os arquivos de produção modificados restaurados à base.

| Arquivo | Evidência principal |
| --- | --- |
| `approved-item-art.test.cjs` | Ícone aprovado de Poneglyph, item 262 |
| `icon-identity.test.cjs` | Catálogo atual contém 106 identidades; teste espera 105 |
| `rank-c-art.test.cjs` | Busca literal obsoleta por `ctx.save();if(rt.hidden)` após V6; as 14 verificações de assets passaram |
| `talent-canvas.test.cjs` | 22 versus 21 entradas |
| `talent-hd.test.cjs` | 22 versus 21 entradas |
| `talent-system.test.cjs` | 16 versus 15 entradas |

## Build e integração com outros PRs

Os builds e o typecheck listados passaram com os arquivos materializados neste checkout parcial. Isso não valida um pacote completo de publicação: o ambiente integral, seus assets e os gates de CI ainda precisam ser verificados no commit exato antes de merge e implantação.

A integração preparada com #528 preserva o relógio protegido, iluminação, quadros tintados, preloads, os novos projéteis e os efeitos adicionais, com um único runtime no HTML e no build. A variante independente mantém seu próprio início de quadro sem depender da cena do remake.

A união contém **189 atlas, 218 vínculos e 6.648 quadros animados**, além dos três ícones estáticos. Os nove atlas reaproveitados mantêm metadados completos idênticos e uma só entrada de cache por caminho.

Continuam pendentes a validação no ambiente completo, o combate autenticado entre duas contas, a medição de FPS em aparelho real e os checks de CI do commit exato. Os fixtures locais não demonstram essas condições nem liberam deploy. Commit, PR, integração de branch, merge na main e implantação são estados distintos; o estado remoto deve ser conferido antes de publicar.
