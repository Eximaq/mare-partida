# Remake das habilidades — progresso

PR incremental solicitado pelo usuário. Não integrar este checkpoint parcial.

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

- Empacotamento dos demais ranks A/S, classes, Haki e Maré.
- Produção dos contatos básicos, status, transformações e chefes.
- Ajustes de pivôs, direção, transição entre fases e revisão em cena.
- Finalizar inventário completo e remover fontes legadas somente quando seus consumidores estiverem substituídos.

O código preserva alcance, geometria, dano, cooldown, duração de status e autoridade dos eventos de combate. A taxa de quadros das artes não modifica essas regras.
