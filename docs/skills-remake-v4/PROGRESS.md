# Remake das habilidades — progresso

Este PR preserva o trabalho em andamento aprovado pelo usuário. Ainda é rascunho: não integrar antes de concluir a cobertura e as validações abaixo.

## Problema e objetivo

As habilidades precisam de animações mais fluidas e leves, mantendo a identidade de cada poder. Hibashira deve ser um furacão de fogo. O formato de entrega ao jogo é WebP.

## Checkpoint 1

- Catálogo de 83 ações e 105 efeitos associados, com formas, sequências e vínculos de renderer explícitos.
- Runtime de atlas WebP com tempo contínuo, recortes e pivôs explícitos, fases, limite de memória e três decodificações concorrentes.
- Adapters iniciais das frutas, classes, Haki e camadas corporais. Binding ainda ausente mantém a arte existente.
- Preload sob demanda e prevenção de download simultâneo da versão antiga quando existe binding novo.
- 12 atlas: Mera (Punho, Chuva, Hibashira e queimadura), Hie (lança, prisão e pássaro E/N/S) e Fênix (chama, totem, energia). São 448 quadros desenhados; Mera tem 48 por sequência, demais 32.
- WebP lossless conferido por roundtrip RGBA exato: 20.472.141 bytes de fontes PNG → 14.734.050 bytes de WebP neste lote. Esses arquivos são carregados por necessidade; isso não mede FPS nem tempo de rede.

## Validação deste checkpoint

- 39 testes novos passaram no runtime/adapters antes da cópia deste checkpoint.
- Sintaxe dos JS modificados e diff sem erros de espaços.
- Recortes de Mera/Hie/Fênix medidos: nenhum núcleo com alpha >16 atravessa as bordas.
- A suíte completa, reprodução no navegador e cenas reais ainda estão pendentes. O checkout parcial local revelou dependências de teste ausentes; serão obtidas para separar isso de regressões.

## Trabalho em andamento

- Finalizar todos os atlas e bindings, inclusive ranks inferiores, Rank A, Yami/Gura, classes, Haki, transições, estados e chefes.
- Integrar iluminação de chão e sombras de contato antes do desenho dos personagens, com orçamento por qualidade.
- Validar todas as direções, camadas, fases, escala e ancoragem; medir download, memória e cenas de combate.
- Revisar as diferenças contra main atual e executar CI/browser antes de retirar o rascunho.

Dano, cooldown, alcance, alvos, geometria autoritativa e dados salvos pertencem aos sistemas atuais. O remake muda a apresentação. Os próximos lotes serão enviados como commits neste mesmo PR.

