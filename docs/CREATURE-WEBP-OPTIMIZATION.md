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

## Estado da retomada em 11/12/2026

O comando `python tools/build_pages.py --optimize --lossless-images` terminou
com **exit 0** após recuperar 165 arquivos originais, totalizando 112.364.464 bytes.
Todos foram conferidos contra seus blobs no commit de referência. O índice de
armas, os pacotes dos exportadores, os ícones e as correções de pegada que
bloqueavam a execução foram encontrados; nenhum exportador ou gate foi alterado.

O build gerou os 82 atlas previstos e 3.192 variantes WebP para entrega sob
demanda. Uma nova execução do teste Chromium sobre os atlas deste `dist` comparou
47.512 desenhos: zero diferenças RGBA e zero solicitações dos PNGs antigos pelo
contexto com atlas.

**A execução do builder passou; a completude da release ainda está pendente.**
O inventário ampliado continua com 2.876 arquivos de assets ausentes nesta cópia,
somando 932.191.839 bytes. Inclui imagens, dados, scripts, fontes e outros arquivos;
não é uma contagem de imagens obrigatórias do runtime. Dentro desse conjunto,
211 recursos referenciados em CSS, somando 31.024.970 bytes, estão ausentes.
Algumas etapas de cópia e do catálogo enumeram apenas arquivos presentes, por isso
esse `dist` parcial não deve ser usado como release completa.

A execução geral anterior de testes não ficou verde no checkout parcial:
583/583 testes de fundação e 348/630 arquivos da suíte legada passaram. As 282
falhas continuam registradas sem atribuí-las todas a problemas preexistentes.
Nos jobs de CI inspecionados da cabeça `0d521c4`, não houve etapa registrada
nem runner atribuído; a causa específica ainda não está acessível.

O PR continua aberto, em rascunho, sem merge ou deploy. O próximo passo é usar
um checkout completo na VPS, conferir as fontes contra a árvore Git, repetir
build e testes e seguir o processo de publicação já existente. A entrada para
essa retomada está em `docs/AI-HANDOFF.md`, e o procedimento segue abaixo.

## Retomada pelo Codex da VPS

Objetivo autorizado pelo proprietário: concluir a validação e as correções pendentes
neste mesmo PR #527, salvar os avanços em commits e publicar pelo fluxo existente
da VPS quando os gates estiverem resolvidos. O PR deve permanecer aberto enquanto
não estiver validado. Os mascotes seguem no PR #518.

### 1. Preparar uma release completa e isolada

Usar o clone autenticado de `Eximaq/mare-partida` na VPS, confirmar a cabeça atual
de `feature/creature-webp-fluidity` e criar um worktree de verificação fora do
diretório servido. O builder apaga e recria `dist`. Preservar alterações locais
existentes; escolher nomes livres para o diretório e a branch de continuação.

```sh
git fetch origin main feature/creature-webp-fluidity
git rev-parse origin/feature/creature-webp-fluidity
git worktree add --detach ../kaizoku-pr527-verificacao origin/feature/creature-webp-fluidity
cd ../kaizoku-pr527-verificacao
git status --short
git rev-parse HEAD
```

Registrar o SHA e conferir se coincide com o PR revisado. Para continuar com
correções, criar uma branch de trabalho nesse worktree e enviar os commits por
fast-forward à branch do #527. Reconsultar o PR antes de enviar; integrar avanços
de outros colaboradores normalmente.

### 2. Verificar as fontes contra a árvore Git

Parte do builder e do catálogo enumera somente arquivos presentes. Por isso,
`exit 0` em um checkout parcial não comprova que todas as artes foram publicadas.
Antes do build, executar a verificação abaixo em um checkout Git real, informando
o SHA completo confirmado no passo anterior. Ela verifica presença e conteúdo,
respeitando `.gitattributes`, e também detecta ausências por checkout esparso.

```sh
python3 - 'SHA_COMPLETO_REVISADO' <<'PY'
import os
import subprocess
import sys
from pathlib import Path

def git(*args, **kwargs):
    return subprocess.check_output(['git', *args], **kwargs)

root = Path(git('rev-parse', '--show-toplevel').decode().strip())
os.chdir(root)
head = git('rev-parse', 'HEAD').decode().strip()
if head != sys.argv[1]:
    raise SystemExit(f'HEAD inesperado: {head}')
problems = []
checked = 0
for entry in git('ls-tree', '-r', '-z', '--full-tree', 'HEAD').split(b'\0'):
    if not entry:
        continue
    metadata, raw_path = entry.split(b'\t', 1)
    mode, kind, expected = metadata.split()
    name = os.fsdecode(raw_path)
    path = root / name
    if kind != b'blob':
        problems.append((name, 'entrada exige verificação própria'))
        continue
    if mode == b'120000':
        if not path.is_symlink():
            problems.append((name, 'link ausente ou substituído'))
            continue
        actual = git('hash-object', '--stdin', input=os.readlink(os.fsencode(path))).strip()
    else:
        if path.is_symlink() or not path.is_file():
            problems.append((name, 'arquivo ausente ou tipo incorreto'))
            continue
        actual = git('hash-object', '--path=' + name, '--', name).strip()
    checked += 1
    if actual != expected:
        problems.append((name, 'conteúdo diferente do commit'))
print(f'HEAD={head}; blobs verificados={checked}; problemas={len(problems)}')
for name, reason in problems[:30]:
    print(f'{reason}: {name}')
raise SystemExit(bool(problems))
PY
```

Se houver problemas, recuperar as fontes da árvore do commit correspondente e
repetir a conferência antes do build. Não substituir artes, criar arquivos vazios
ou retirar verificações para fazer o comando avançar. Os arquivos recuperados
aqui já existem no Git; não são novos assets a serem adicionados ao PR.

### 3. Gerar e validar o cliente completo

Usar Node conforme `.node-version` (24.15.0 na revisão auditada), dependências do
lockfile e Pillow com suporte a WebP. O workflow consultado fixa Pillow 11.3.0.

```sh
node --version
python3 --version
npm ci --ignore-scripts
python3 -c 'from PIL import features; assert features.check("webp"), "Pillow sem WebP"'
python3 -m unittest discover -s tests -p 'creature_atlas*_test.py'
python3 -m unittest discover -s tests -p 'lossless_image_delivery_test.py'
python3 -m unittest discover -s tests -p 'loading_catalog_test.py'
node --test tests/sprite-atlas-runtime.test.cjs tests/tori-complete-flight-loop.test.cjs tests/creature-clip-inventory.test.cjs tests/sprite-combat-v2.test.cjs
npm run build:client
npm test
```

`build:client` já executa `python3 tools/build_pages.py --optimize --lossless-images`.
As opções `--static-demo`, `--pages-asset-ref` e `--renderer-fixture` pertencem
a outros fluxos e não devem ser adicionadas ao pacote completo da VPS.

Disponibilizar Playwright e Chrome/Chromium no ambiente de testes e executar:

```sh
CHROME_PATH=/caminho/do/chromium node tests/sprite-atlas-browser.cjs dist
CHROME_PATH=/caminho/do/chromium node tests/lossless-image-browser.cjs
CHROME_PATH=/caminho/do/chromium node tests/lossless-path-images-browser.cjs
```

Exigir ausência de diferenças RGBA e de downloads dos PNGs antigos no contexto
com atlas. Conferir os atlas, o mapeamento e o catálogo gerados na mesma execução,
sem misturar o `dist` antigo com os novos arquivos. Se um teste falhar, identificar
a causa e comparar com a base atual antes de classificá-lo como preexistente.

### 4. Resolver os checks e concluir a publicação

Na cabeça `0d521c4`, os jobs inspecionados terminaram sem etapas registradas e
sem runner atribuído. Os logs retornaram `BlobNotFound`; o conector desta sessão
não expõe as anotações que contêm o diagnóstico. Na VPS, com `gh` autenticado,
consultar os checks do SHA atual e suas anotações:

```sh
gh api --paginate repos/Eximaq/mare-partida/commits/SHA_COMPLETO_REVISADO/check-runs --jq '.check_runs[] | select(.conclusion == "failure") | {id, name, html_url}'
gh api repos/Eximaq/mare-partida/check-runs/ID_DO_CHECK/annotations --jq '.[].message'
```

Corrigir a causa comprovada e conferir novamente o commit exato. A aprovação do
preview Cloudflare do portal não demonstra a publicação do cliente na VPS.

Identificar na VPS o diretório realmente servido, o mecanismo de release e o
gestor de processos/configuração já usados. Os caminhos de `infra/hosting/`
são exemplos; esta sessão não confirmou os caminhos reais de produção.
Usar o fluxo de ativação existente para publicar o `dist` completo validado.
Não reaplicar migrações ou reconfigurar o backend apenas por esta otimização
de artes. `npm run build` compila o backend/shared, e `sync_runtime_cache.py`
isoladamente não gera os atlas nem as variantes por caminho.

Antes da integração, registrar no #527 o SHA, as correções realizadas e os
resultados do build e dos testes. Após a ativação, conferir no domínio real
o cliente, os recursos WebP, o catálogo/cache e as animações em desktop e celular.
Manter separados os estados de commit enviado, PR integrado e versão publicada.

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
