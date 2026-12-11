# Criaturas e Zoans: atlas WebP, carregamento e cache

Continuação do PR #526, preparada no PR #527. A otimização dos mascotes
está no PR #518, junto ao sistema que ainda não está na `main`.

## Resultado do catálogo de criaturas

O inventário executa os catálogos na ordem de dependência do cliente, incluindo
CP9, chefes, transformações e o Hurt adicionado pelo renderizador da Phoenix.
Os 1.401 spritesheets usados por 81 conjuntos de criaturas originam 82 atlas
WebP sem perdas, com dimensão máxima de 2.048 pixels. O empacotamento remove
margens transparentes e armazena uma única cópia de quadros idênticos.

| Medida | Originais | Atlas |
| --- | ---: | ---: |
| Bytes dos arquivos de imagem | 96.739.438 | 64.118.382 |
| Bytes RGBA de uma cópia das texturas | 1.117.418.496 | 385.932.664 |
| Quadros lógicos referenciados | 11.878 | 11.878 |

A redução dos arquivos é de 33,72%; a redução dos pixels das texturas é de
65,46%. A tabela não representa RAM total, memória da GPU ou FPS medidos.
O manifesto de 504.845 bytes leva atlas e mapeamento a 64.623.227 bytes,
uma redução de 33,20% em relação às imagens originais. O manifesto e o relatório
de fontes são produzidos pelo gerador junto dos atlas.
Os desenhos, tamanhos dos personagens, direções e âncoras permanecem os mesmos.

## Renderização e memória

Os recortes são decodificados com `createImageBitmap`, sem pré-multiplicar alfa
nem converter o espaço de cor, e recompostos na célula original antes da escala.
Isso evita as diferenças reais de transparência e borda encontradas no Chromium
ao desenhar diretamente o retângulo recortado. Os quadros recompostos são
reutilizados em um cache de até 16 MiB.

As imagens e os bitmaps compartilham o cache de texturas. O controle contabiliza
as duas representações e procura reduzir recursos frios para 64 MiB/128 imagens;
recursos em uso, recentes ou sendo decodificados ficam protegidos. Portanto,
64 MiB é uma meta de descarte de texturas frias, não um limite absoluto para uma
cena com muitos atores ativos. A remoção fecha o bitmap e libera seus quadros.

Downloads e decodificações concorrentes da mesma textura são compartilhados.
Falhas têm tentativas limitadas e espera progressiva; pressão de cache não
reinicia essa contagem. Uma reconexão permite recuperar recursos indisponíveis.
Retratos, inventário e perfil recebem a atualização quando o bitmap está pronto.
Navegadores sem as APIs necessárias mantêm a rota dos PNGs originais.

## Fluidez

O Albatroz passa a reproduzir as 15 poses autorais do ciclo frontal/traseiro,
em vez das 11 anteriormente usadas, mantendo aproximadamente 458 ms por ciclo.
O voo lateral mantém o intervalo autoral, sem incluir decolagem ou pouso.
Os demais clipes preservam suas poses e tempos. Quadros repetidos não são
apresentados como novos desenhos; dano, impacto, cooldown e deslocamento do
servidor não foram modificados.

## Carregamento e cache de imagens

O cliente completo gera os atlas antes da minificação e do catálogo de instalação.
O manifesto entra antes do renderizador, e os nomes WebP contêm o hash dos bytes.
As texturas geradas ficam no host do build, inclusive no modo com fontes remotas
fixadas em um commit; não são encaminhadas a caminhos inexistentes no GitHub.

As sprites originais e os atlas não entram nos pacotes compartilhados dos ícones.
O renderizador com atlas não solicita os PNGs antigos. As fontes permanecem
disponíveis para reprodução, ferramentas e compatibilidade explícita.

As variantes de outras imagens são indexadas pelo caminho lógico, incluindo PNGs
em pacotes e os recursos publicados de Alabasta. Hash, cache existente, falha de
WebP, leitura de bytes e requisições parciais preservam o comportamento do #526.
Prévias não publicadas permanecem fora desse fluxo. O conversor genérico conserva
PNG quando há animação APNG, 16 bits, perfil de cor ou transparência parcial; a
transparência das criaturas é tratada e validada pelo renderizador dos atlas.

## Reprodução

É necessário o checkout completo, Node na versão fixada pelo projeto e Pillow
com suporte a WebP. O pacote completo usa `npm run build:client`.

```sh
python tools/build_creature_atlases.py --output /tmp/kaizoku-creature-atlases
python -m unittest discover -s tests -p 'creature_atlas*_test.py'
python -m unittest discover -s tests -p 'lossless_image_delivery_test.py'
python -m unittest discover -s tests -p 'loading_catalog_test.py'
node --test tests/sprite-atlas-runtime.test.cjs tests/tori-complete-flight-loop.test.cjs tests/creature-clip-inventory.test.cjs
CHROME_PATH=/caminho/chromium node tests/sprite-atlas-browser.cjs /tmp/kaizoku-creature-atlases
npm run build:client
```

O teste de navegador executa o renderizador real e compara os 11.878 quadros em
47.512 desenhos, com alturas do jogo, âncoras fracionárias, espelhamento e perfis
de 1280×900 e 390×844. Resultado observado: zero diferenças RGBA e zero
solicitações de PNGs originais pelo contexto que usa atlas. A mesma verificação
detectou 19.556 desenhos divergentes antes da correção da decodificação/escala.

Commit publicado, testes focados, build integral, CI, merge e deploy são etapas
distintas. O estado dos gates integrais e da publicação é registrado no PR.
O relatório `docs/validation/creature-webp-validation.json` contém as contagens,
os limites da execução geral em checkout parcial e a lista das falhas observadas.

## Estado do build completo em 11/12/2026

O build integral foi executado com `python tools/build_pages.py --optimize
--lossless-images`, o mesmo comando do script `npm run build:client`. A execução
avançou pelos exportadores iniciais e parou em `export_combat_wardrobe` →
`export_male_dagger_coats`: o checkout recuperado não contém
`tools/rework-weapon-layers-hd/index.json`, nem a alternativa `.json.gz`.
O arquivo versionado é o JSON de 13.916.660 bytes, cujo blob é
`ec36d058f16d778dab82d3800b8b6a8f0a3c04bf`.

Foram identificadas 105 fontes obrigatórias ainda ausentes, somando
111.424.709 bytes, **incluindo esse índice**. Os outros arquivos são os pacotes
originais de adagas e espadas masculinas e quatro arquivos de cajados laterais.
O relatório registra seus caminhos, tamanhos e blobs no commit de referência.
Essa é a próxima dependência conhecida, sem afirmar que esgota todas as fontes
necessárias ao build. As fontes já recuperadas foram conferidas por hash;
nenhum exportador ou verificação foi desativado para contornar a ausência.

Portanto, o build completo ainda não está validado. A execução geral de testes
também não ficou verde no checkout parcial: 583/583 testes de fundação passaram,
e 348/630 arquivos da suíte legada passaram. O diagnóstico registra as 282
falhas observadas, sem atribuir todas a problemas anteriores à alteração.
Nos workflows de CI inspecionados, as falhas ocorreram antes de qualquer etapa
registrada; a causa não foi determinada. O PR permanece em rascunho, sem merge
ou deploy. A validação integral deve ser retomada em um checkout completo antes
da integração.

## Compatibilidade com entregas paralelas

Os commits auditados do #527 (`356a9aa`) e dos personagens V6/#529 (`f36842a`)
mesclam automaticamente os três arquivos compartilhados de build/catálogo;
os 15 testes do catálogo combinado passaram. A geração de criaturas continua
antes da minificação, e as raízes do V6 permanecem no catálogo. Não há ordem
obrigatória entre os dois PRs. A ativação do cliente completo continua em
`npm run build:client`; o fluxo separado de demonstração mantém suas opções.

O #528 de habilidades (`7c0e0d1`) não modifica arquivos do #527. No rascunho
auditado, sua publicação ainda precisa incluir `skill-remake-manifest.js` e
`skill-remake-runtime.js` em `web_files` antes da cópia: o HTML referencia ambos,
mas o builder não os copia. Essa pendência pertence à entrega de habilidades.
