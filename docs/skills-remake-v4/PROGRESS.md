# Retomada de 11/12/2026 — checkpoint 12

O complemento do **PR #531** está integrado à branch do **PR #528**, com revisão independente preservada. O conjunto continua com **189 atlas WebP, 218 vínculos e 6.648 quadros animados**, além de três ícones estáticos. As seis auras de frutas permanecem preservadas.

Esta continuação entrega os **sete gatilhos e dois campos de talentos a outros jogadores e ao replay do Coliseu**, usando posição e tempo confirmados. A revisão corrigiu o desaparecimento de campos ainda ativos após cancelamento, limpou a apresentação no reset efetivo e preservou o estado dos combates salvos nos dois caminhos de atualização.

Validação final: **215/215 testes de cliente na combinação, 92/92 na variante independente, 135/135 no bloco de servidor combinado e 1/1 no smoke de empacotamento**. Esses blocos se sobrepõem e não representam um total somado. O Chromium real passou com **171 atlas / 85 consumidores / oito ancoragens** no remake e **16 armas / 12 extras / nove talentos públicos** no complemento, em desktop e móvel.

`npm run build`, `npm run typecheck` e `npm run build:client` passaram. A auditoria encontrou os **189 atlas desta entrega no build, byte a byte iguais aos fontes**. O checkout ainda é parcial, seis arquivos de testes legados falham igualmente na main, e faltam validação autenticada entre duas contas, FPS em aparelhos reais e checks remotos aprovados. **Não houve merge na main nem deploy.**

Consulte [CONTINUATION-2026-12-11.md](CONTINUATION-2026-12-11.md), [BUILD_VALIDATION.md](BUILD_VALIDATION.md) e [checkpoint-12-validation.json](checkpoint-12-validation.json) para o estado atual. Os checkpoints abaixo registram as verificações e limitações observadas em cada etapa anterior.

---

# Remake das habilidades — progresso

PR incremental solicitado pelo usuário. A cobertura das artes está completa; os resultados atuais estão no checkpoint 12 acima.

## Checkpoint 10 — cobertura completa e relógios finais

- **171 atlas WebP / 6.072 quadros animados + três ícones estáticos / 190 de 190 vínculos.** O verificador de entrega terminou com `status: passed`, sem vínculos ausentes ou erros de integridade, recortes ou fases. Evidência: `delivery-validation.json`.
- As 28 artes das Crônicas agora estão entregues, com 896 poses novas. As últimas sete concluem Brook, Atração Magnética de Kid e Marco. Cada atlas novo tem 32 poses distintas; 28 comparações PNG↔WebP confirmaram RGBA idêntico, inclusive sob alpha zero. As 35 chamadas de geração e sete fontes substituídas estão em `chronicles-generation-provenance.json`.
- Total entregue: **215.962.605 bytes das fontes PNG → 137.380.616 bytes WebP**, redução de **36,39%**. O lote de Crônicas isolado passou de 36.861.003 para 22.859.058 bytes (37,99% menores). Isso mede arquivos, não FPS ou memória global do jogo.
- Corrigidos os relógios de Hydra, Red Poison, Parasite, Overheat e das duas barreiras de Bari. Os jobs locais não expunham `duration`, e o painter recebia um valor inválido. Agora usa os prazos existentes; a Hydra permanece até o fim e os efeitos persistentes atingem a saída antes de o controller removê-los.
- Seis regressões reproduziram as falhas com `cast` e `step` reais antes da correção. As nove suítes focadas somam **123 testes aprovados**; os testes verificam a pose final, desenho repetível e estado confirmado imutável. Também passaram três testes do empacotador e quatro contratos Python de publicação/lossless.
- O diagnóstico reprodutível `tests/skill-remake-native-canvas.cjs` executou o mesmo callback visual do fixture Chromium com **171 atlas, 85 consumidores e oito ancoragens**, sem falhas em dois orçamentos: desktop 63.080.896/67.108.864 bytes e móvel 31.618.216/33.554.432. Os JSON `native-canvas-1280.json` e `native-canvas-390.json` identificam expressamente que layout e rede não foram validados.
- Integração V6 conferida: o gate original validou sete classes, 42 itens de arma e 204 WebP; três suítes de aparência/runtime somam **31 testes aprovados**, além das suítes do remake.
- O build integral foi tentado e parou em `prototypes/maps/alabasta/map-data.js` ausente. O checkout local ainda não contém cerca de 1,23 GB de fontes gerais. Chromium e combate online continuam pendentes. Os comandos exatos para validação em checkout completo/VPS estão em `BUILD_VALIDATION.md`; nenhuma evidência parcial é apresentada como liberação do jogo.

## Checkpoint 9 — Amaru, Kid, Brook e cache do Bisão

- Cobertura entregue: 164 atlas / 5.848 quadros animados + três ícones estáticos / 183 de 190 vínculos. Entram oito sequências: Chutes e Okama Dance, Amaru, dois cortes de Brook e três efeitos de Kid. O catálogo ainda informa sete vínculos pendentes, sem erros nos arquivos entregues.
- Amaru usa fases de introdução (0–6), sustentação (6–26) e encerramento (26–32). Punho Magnético mantém o impacto junto ao chão e não recebe rotação do chefe; os demais efeitos radiais preservam o centro da área.
- Total: 207.621.378 bytes PNG → 131.866.578 bytes WebP, redução de 36,49%. Oito novos arquivos têm igualdade RGBA exata e 32 poses distintas cada.
- Corrigido o pré-carregamento do Bisão que solicitava um PNG antigo apesar das duas camadas novas estarem disponíveis. Agora carrega `zoan:bison-back` e `zoan:bison-front`, reutiliza o cache e mantém o recurso anterior se faltar uma camada ou a decodificação falhar. Quatro regressões novas reproduzem o problema e os fallbacks.
- O empacotador passa a rejeitar vínculos desconhecidos antes de gravar arquivos. A conferência detectou e corrigiu o identificador de Kid para `eustass-kid`; os bytes das imagens permaneceram iguais.
- Validação deste checkpoint: 117 testes Node focados e três testes do empacotador aprovados.
- Integração da main V6 em `c3f470c`, com a árvore reconstruída a partir de `b406c609`; todas as remoções do compositor antigo foram preservadas. GitHub confirmou o PR sem conflitos com essa main.
- A validação visual em Canvas nativo com o lote anterior completo passou: 156 atlas / 70 consumidores / oito ancoragens, sem falhas em desktop e móvel. Esta evidência não é Chromium nem combate online.
- Os checks remotos do merge encerraram com falha; os jobs foundation e rankA retornam zero etapas e o log foundation está indisponível (404). A causa específica não foi confirmada e esses checks não são apresentados como testes executados.

## Checkpoint 8 — primeiro lote recuperado das Crônicas

- Acrescenta 13 atlas originais das Crônicas: quatro de Benn Beckman, duas sequências de Bon Clay, três de Enel e quatro de Franky. São 416 novos quadros desenhados, com 32 poses distintas por sequência.
- Cobertura entregue: 156 atlas, 5.592 quadros animados e três ícones estáticos, com 175 de 190 vínculos. Restam 15 vínculos; a cobertura parcial é reportada como incompleta, sem erros nos arquivos já entregues.
- Total: 195.635.228 bytes das fontes PNG → 124.730.196 bytes WebP (36,24% menores). O lote novo soma 10.208.638 bytes WebP, com igualdade RGBA exata inclusive sob transparência total.
- Proveniência individual registra prompt, origem, hashes, retângulos, 32 hashes visíveis distintos, ausência de cortes no núcleo e pivô fixo. Efeitos verticais usam o contato real da arte com o chão, sem incluir a margem vazia da célula.
- Empacotador reproduzível `tools/pack_chronicles_vfx.py`: não redimensiona, não redesenha, não remove fundo e não interpola. Dois testes verificam a preservação RGBA e a rejeição de artes cortadas antes de publicar.
- As sete suítes Node focadas mantêm 113 testes aprovados. O relógio do fixture visual de Crônicas inicia depois da decodificação de cada recurso, para que o tempo de rede não expire artificialmente a amostra.
- A main avançou para personagens V6 no PR #529 durante a retomada. Sua integração está sendo preparada a partir da árvore nova, preservando a retirada do compositor antigo.

## Checkpoint 7 — posição e duração das Crônicas

- Efeitos circulares e anéis usam o centro confirmado da área e permanecem verticais; projéteis seguem a linha confirmada e os golpes ocupam o cone dianteiro. A apresentação não escreve nos dados de combate.
- Cada pulso acomoda sua animação no tempo restante da ação, inclusive a recuperação final de 300 ms, evitando cortar os últimos quadros. Amaru mantém uma única aura, com sustentação e encerramento no prazo da fase.
- A entrada do guardião aquece somente os quatro atlas correspondentes. Onze regressões adicionais aprovadas, totalizando 113 testes Node focados.
- O fixture visual ganhou oito verificações dos pés de Hoya/Kobu em 1× e 2×. Com os 143 atlas reais, o mesmo callback foi executado em Canvas nativo: 57 consumidores, oito ancoragens e nenhuma falha nas duas configurações de orçamento (desktop/móvel). A remoção das correções somente na VM de teste reproduziu 16 falhas.
- Esta retomada não executou Chromium: o binário não está instalado, o download foi recusado por HTTP 403 e o navegador remoto não alcançou o servidor local. Canvas nativo confirma os pixels e o orçamento do renderer, mas não comprova layout, rede, FPS nem combate online.
- Os 28 atlas das Crônicas continuam em geração e validação de transparência, bordas e poses distintas. Ainda não são contados como entregues neste checkpoint.

## Checkpoint 6 — retomada, ancoragem e integração com main

- Integra `main` em `0603c31254dbf5bace9635706a8b0269584abe3a`, preservando entrega lossless e os três módulos do remake no build. Os atlas opcionais continuam fora dos pacotes de ícones iniciais.
- Corrige Hoya (aura do invocador e fortalecimento do gênio) e bandeiras Kobu: os adaptadores convertem o centro legado para o pivô dos pés, inclusive em outros jogadores e com escala do gênio. O fallback e os projéteis de Bomu mantêm seu contrato.
- Dez regressões novas de pixels: sete falhas de ancoragem reproduzidas antes da correção; dez testes aprovados depois. As seis suítes do remake somam 102 testes aprovados, além de 2 contratos de publicação e 2 de entrega lossless.
- O checkpoint remoto anterior contém 143 atlas / 5.176 quadros animados / 162 vínculos. Os 28 efeitos das Crônicas mencionados na sessão interrompida não estavam no PR nem nos arquivos salvos acessíveis; estão sendo regenerados, sem contar recursos ausentes como entregues.
- Build integral, conferência visual com todos os atlas reais e combate online continuam pendentes. Este commit preserva o avanço; não constitui liberação final.

## Checkpoint 5 — Maré, Armamento e chefes

- 143 atlas WebP, 5.176 quadros animados e três ícones estáticos, com 162 de 190 vínculos entregues. Os 28 vínculos restantes pertencem às Crônicas e estão em produção.
- Maré: seis camadas/direções de 48 quadros; Armamento: três direções de 72; todas as dez fases das Sete Lâminas e sete fontes dos almirantes (o vapor atende dois vínculos). Incluído o rastro de velocidade do lobo.
- 179.101.602 bytes de fontes PNG → 114.521.558 bytes de WebP lossless, com igualdade RGBA exata.
- Maré e Haki agora aquecem somente a direção necessária. Maré aguarda somente suas duas camadas atuais, evitando exigir seis atlas simultâneos acima do orçamento móvel.
- Os efeitos dos almirantes mantêm o deslocamento vertical de origem após a rotação; a nova animação não muda o evento autoritativo.
- 93/93 testes Node focados; Chromium com 143 clips e 49 consumidores em desktop e móvel, sem erros, requisições PNG ou overflow. As 16 combinações de Maré/Armamento foram inspecionadas sobre o corpo nativo real em quatro direções.
- Limites de atlas decodificados observados: desktop 63.080.896/67.108.864 bytes; móvel 31.618.216/33.554.432. Estes números pertencem ao renderer, não à memória global ou ao FPS do jogo.
- A implantação automática do portal recebeu sucesso, mas sua URL devolve HTML de encaminhamento para caminhos do jogo; não é prova de publicação dos VFX. Build completo e combate online continuam sendo gates separados.

## Checkpoint 4 — continuação após o limite

- 121 atlas WebP lossless, 4.256 quadros animados e três ícones estáticos preservados, com 139 vínculos.
- Entram explosão de contato, nuvem da transformação Zoan, vento do Albatroz, pressão do Conquistador e cinco fases das Sete Lâminas (Mihawk, Shanks, Ryuma e Oden).
- Fontes PNG: 149.602.216 bytes; arquivos WebP: 96.634.080 bytes; igualdade RGBA exata no empacotamento. Os ícones de defesa/buff mantêm o quadro estático aprovado conforme o contrato.
- Calibração mantém o vento atrás da ave e a nuvem acima dos pés; âncoras conferidas em quatro direções no navegador.
- Corrigido descarte de atlas que não cabem quando a qualidade muda durante a decodificação; a seleção de quadros estáticos respeita o índice solicitado.
- Build inclui os três módulos do remake e separa atlas de habilidades dos pacotes de ícones carregados no início.
- Validação: 88/88 testes Node focados; 2/2 contratos de publicação e 2/2 de entrega lossless. Chromium: todos os 121 clips e 26 consumidores em 1280×900 e 390×844; sem erro, PNG duplicado ou overflow.
- Limite: fixture real do renderer/consumidores, sem login ou combate online completo. O checkout parcial não contém build_portal.py nem todas as dependências dos testes globais; build integral e integração na main atual seguem pendentes.

## Checkpoint 3 — retomada

- 109 atlas WebP lossless, 3.968 poses desenhadas e 127 vínculos de apresentação.
- Acrescentadas 54 fontes já geradas: frutas A/S restantes deste lote, 13 habilidades de classe, sete sequências de Observação e 12 fontes recuperadas do lote interrompido, incluindo a Hydra corrigida.
- Arquivos WebP: 89.841.120 bytes (fontes PNG: 138.295.597 bytes). A comparação direta de todos os 109 pares PNG/WebP confirmou igualdade RGBA; retângulos e dimensões também foram conferidos.
- Os 12 arquivos recuperados foram identificados visualmente pelas formas e fases dos pedidos salvos. Seus pixels foram preservados e essa recuperação está registrada na proveniência; os recibos individuais das chamadas não estavam disponíveis.
- 81 testes passaram nas quatro suítes de runtime, cena, adaptadores e chefes, sem falhas. As 54 adições também passaram por inspeção visual amostral.
- Maré, Armamento, ícones de status, explosão básica, cobertura Zoan e artes próprias dos chefes ainda estão em produção. Validação completa de reprodução no jogo e transições continua pendente.

## Checkpoint 2

- 55 atlas WebP lossless, 2.064 poses desenhadas e 60 vínculos de apresentação.
- Mera, Hie, Fênix, Gura e 36 sequências das frutas inferiores convertidas sem mudança em qualquer pixel RGBA.
- Arquivos WebP: 52.692.892 bytes (originais PNG: 78.736.918 bytes). Todos são carregados sob demanda; tamanho de arquivo não é medida de FPS.
- Integração da luz de chão e sombras de contato nas cenas locais, Coliseu e Guerra dos Reinos; orçamento de memória e quantidade de luzes controlado no renderer.
- Adaptadores dos chefes diários, almirantes e Crônicas usam relógios visuais derivados dos eventos já confirmados.
- Buffs persistentes usam sustentação visual sem alterar o prazo mecânico.
- 77 testes novos passaram na revisão deste checkpoint. Validação de jogo real/browser e cobertura completa ainda pendentes.

## Em andamento

- Repetir o build em checkout integral e verificar os recursos gerais do jogo, conforme `BUILD_VALIDATION.md`.
- Validar os consumidores no combate autenticado com duas contas e o corpo V6.
- Observar tempo de quadro, rede e memória do jogo nos dispositivos reais e obter checks remotos aprovados antes da integração final.

O código preserva alcance, geometria, dano, cooldown, duração de status e autoridade dos eventos de combate. A taxa de quadros das artes não modifica essas regras.
