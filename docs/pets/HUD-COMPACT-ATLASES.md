# Atlas compactos da prévia de mascotes

Complemento visual do PR #518, preparado sobre o commit
`352b65f4dc34cde7bee2b81ba0c244ff766514fb`. Mantém as dez espécies,
os 30 clipes, as quatro direções, a resolução nativa 208×176 por quadro,
o pivô [104,150], os 24 FPS e a duração de cada ação.

## Mudança

`assets/pets/hud/` contém 30 WebP lossless com recortes e deduplicação,
mais um manifesto com o retângulo e o deslocamento de cada quadro. O perfil
HUD não redimensiona nem mistura pixels. Os originais continuam em
`prototypes/pets-hd/sprites/` como fontes reproduzíveis; o perfil mundial
existente, de escala 0,5, permanece íntegro.

`pet-renderer.js` carrega o manifesto HUD e os atlas sob demanda. Reutiliza
o cache de duas imagens prontas para a prévia selecionada. Só um manifesto
ausente (HTTP 404/410) permite usar as folhas originais de versões anteriores.
Resposta inválida, offsets fora do quadro, HTTP 503 e falha na imagem são
falhas observáveis, sem iniciar silenciosamente um download dos originais.
Uma nova solicitação de prévia permite repetir downloads que falharam;
solicitações simultâneas continuam compartilhando a mesma decodificação.
Respostas atrasadas de outros mascotes não expulsam a prévia atual do cache.
A HUD só inicia o gesto e comunica a interação depois da preparação real.

O build inclui a nova pasta pelo fluxo normal de assets e incorpora seus bytes
à revisão do renderer. O catálogo de instalação exclui as animações HUD dos
pacotes de ícones, preservando seu carregamento sob demanda.

## Medições

| Medida, conjunto completo | Antes | Depois |
| --- | ---: | ---: |
| Arquivos WebP, 30 clipes | 12.072.584 bytes | 8.743.006 bytes |
| Manifesto de recortes novo | — | 85.481 bytes |
| Memória RGBA estimada, todos os atlas | 674.758.656 bytes | 79.042.176 bytes |

A transferência dos WebP cai 27,58%; incluindo o novo manifesto, cai 26,87%.
A estimativa de RGBA cai 88,29%. Esses totais comparam todos os atlas; o jogo
mantém apenas duas prévias prontas, e não carrega os 30 ao mesmo tempo.
No percurso completo da verificação de navegador, o maior par pronto foi
13.800.576 bytes. A memória total do navegador/GPU e o FPS do jogo não foram
medidos por este complemento.

## Verificação reproduzível

```sh
python3 tools/pack_pet_world.py --profile hud
python3 tools/pack_pet_world.py --profile hud --verify
python3 tools/pack_pet_world.py --verify
node --test tests/pet-hud-atlas.test.cjs tests/pet-renderer.test.cjs tests/pet-loading-catalog.test.cjs
CHROME_PATH=/caminho/chromium node tests/pet-hud-atlas-browser.cjs
CHROME_PATH=/caminho/chromium node tests/pet-preview-retry-browser.cjs
```

A comparação Python reconstruiu 4.468/4.468 quadros nativos sem diferenças de
cor ou alfa. O Chromium conferiu novamente todos os 4.468 quadros renderizados
contra o recorte original, nas quatro direções, com a âncora nativa, além de
360 amostras na escala real da HUD de 280×240 pixels. Também
conferiu apresentação em 1280×900 e 390×844, sem transbordamento horizontal,
erros JavaScript ou recursos HTTP ausentes. A página de comparação é uma
fixture do renderer, não uma sessão de produção nem o sistema completo.

Esta etapa não acrescenta desenhos. Os clipes que possuem quatro poses
distintas continuam com quatro poses; adicionar amostras repetidas não seria
um ganho de fluidez. Nenhuma passiva, requisito, desbloqueio, recompensa,
atributo ou regra de combate mudou.
