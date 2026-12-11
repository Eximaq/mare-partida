# Validação do build e integração com o personagem V6

## Estado atual — execução final de 11/12/2026

O build do conjunto **#528 + #531** foi concluído com `npm run build:client`, que executa `python3 tools/build_pages.py --optimize --lossless-images`. O log final registra a criação de `dist/` com o personagem V6 e 70 variantes WebP lossless. A saída ainda **não está liberada para publicação**, pois a cobertura geral de recursos permanece incompleta nesta cópia local.

| Verificação | Resultado final |
| --- | --- |
| Arquivos encontrados em `dist/` | 1.992 arquivos; 361.306.985 bytes |
| Pares de consumidor/referência não resolvidos estaticamente | 4.384 |
| Caminhos distintos da main não encontrados em `dist/` | 2.308; 348.921.987 bytes nas fontes originais |
| Assets VFX enumerados para esta tarefa | 189 presentes; zero ausentes; zero diferenças SHA-256 entre fonte e build |
| Colisões de caminhos por maiúsculas/minúsculas em `dist/` | Zero |

**Como interpretar os ausentes:** a auditoria reutiliza `index_references` de `tools/audit_game_resources.py`, que procura referências literais por expressão regular nos arquivos textuais da saída. Um mesmo caminho pode aparecer em vários consumidores, compondo vários dos 4.384 pares. O cruzamento com o inventário da main `b406c6091ab19e72723b6ddcfbc235df4b54003f` deduplica esses caminhos e chega aos 2.308. Portanto, **não são 2.308 assets novos deste PR**: todos esses caminhos já constam na main de referência. A soma de bytes usa os tamanhos das fontes dessa main; não mede transferência de rede nem tamanho incremental do remake.

O índice não avalia se um trecho é executado, se um recurso é solicitado em gameplay ou se uma referência é legada, opcional ou de fallback. Também não resolve caminhos construídos dinamicamente. Assim, **não comprova que todos os 2.308 recursos sejam usados durante uma partida**, nem oferece cobertura completa das dependências. A ausência é em `dist/`: uma conferência adicional encontrou 27 desses caminhos presentes nas fontes locais e 2.281 ausentes também nelas. O relatório, sozinho, não classifica a causa de cada ausência.

O script `audit_final_build.py` registra `publicDeployReady: false` explicitamente; sua reprovação explícita cobre somente VFX enumerados ausentes ou diferentes da fonte. Seu código de saída não funciona como gate geral de referências. Os campos `publishedFiles` e `publishedBytes` do JSON são o inventário da pasta local, **não evidência de deploy**.

As evidências complementares consultadas registram **215/215 testes de cliente aprovados** e fixture Chromium aprovado em larguras de 1.280 e 390 pixels, com 16 armas, 12 extras e nove talentos públicos em cada viewport, sem falhas. Esses fixtures não comprovam combate autenticado completo nem desempenho em aparelho real. Fontes desta atualização: `final-build-client.log`, `final-build-reference-summary.json`, `final-build-referenced-missing.json`, `final-client-tests.tap` e `final-public-browser.log`, produzidos na validação local final.

A consolidação persistida desses resultados está em [checkpoint-12-validation.json](checkpoint-12-validation.json), com as regressões e os hashes das fontes em [public-talents-validation.json](../weapon-projectiles-v1/public-talents-validation.json). Os logs brutos e a auditoria auxiliar citados acima são registros locais de verificação.

## Histórico anterior preservado

Os registros abaixo descrevem as etapas anteriores da retomada. As afirmações de build pendente ou navegador bloqueado nessas etapas foram superadas pelos resultados da seção atual; as limitações de checkout completo e validação online continuam distintas.

> **Atualização de 11/12/2026:** o Chromium foi recuperado e os dois fixtures passaram no conjunto #528 + #531. O bloqueio de navegador descrito abaixo é histórico. O build integral permanece pendente; veja [CONTINUATION-2026-12-11.md](CONTINUATION-2026-12-11.md).

Registro de 11 de dezembro de 2026, após a integração da main V6 no PR #528. O build completo do cliente permanece **bloqueado pela materialização parcial do repositório neste ambiente**. O gate de integridade do personagem V6 e as três suítes V6 menores foram executados com sucesso. Esse resultado não comprova publicação, navegador ou combate online.

## Fontes e preservação da integração

As fontes V6 foram recuperadas da main `b406c6091ab19e72723b6ddcfbc235df4b54003f`, integrada ao PR pelo merge `c3f470c6431b4021480239c37734744281f9cf51`. Os recursos recuperados foram conferidos pelo SHA do blob Git antes da instalação. Os checkpoints seguintes do remake mantêm esses mesmos arquivos V6.

A comparação das árvores Git identificou 156 caminhos presentes no checkout que a migração V6 havia excluído. Esses arquivos e diretórios foram movidos integralmente para uma pasta de preservação fora do repositório; os blobs foram reconferidos contra o SHA da base antes da movimentação. As sete fontes de interface atualizadas pela main e o `package.json` anterior também foram preservados fora do checkout antes da substituição por seus equivalentes remotos. Os arquivos do remake e os cinco arquivos combinados no merge foram mantidos.

O `package.json` local foi alinhado ao blob remoto `e81fa4cc157db2200a4f9f560b82e49a2318e927`. Ele contém `test:player-v6` e seu `pretest`, além do comando de publicação `build:client` com otimização e entrega lossless.

## Gate V6 executado

Comando executado na raiz do repositório, com código de saída zero:

```sh
python tools/player_v6_release.py --check
```

Evidência retornada pelo verificador original:

```json
{
  "renderer": "player-v6",
  "revision": "player-v6-f127ad1a096bdd979c1d",
  "manifestURL": "assets/player-v6/manifest.json?v=efc08f17fa2164afc8a6",
  "profiles": {
    "desktop": {"images": 68, "bytes": 16439300, "pixels": 27101736},
    "mobile": {"images": 68, "bytes": 8156154, "pixels": 12045216},
    "economy": {"images": 68, "bytes": 4954688, "pixels": 6775434}
  },
  "classes": 7,
  "weapons": 43,
  "weaponItems": 42
}
```

SHA-256 completo de `assets/player-v6/manifest.json`:

```text
efc08f17fa2164afc8a61bab9cd7fc797e85913ade7cf87a52340714679e4cab
```

O gate conferiu 204 arquivos WebP, suas dimensões e seus hashes, a cobertura de sete classes e 42 itens de arma equipáveis, as direções e ações declaradas e a correspondência entre manifesto, módulos de apresentação e `player-v6-release.js`. O campo `weapons` é o tamanho do catálogo; `weaponItems` é a contagem dos itens equipáveis validada pelo verificador. O gate não foi regenerado com `--write` para ocultar divergências.

## Suítes V6 executadas

Foram executadas exatamente estas três suítes:

- `character-appearance-v6.test.cjs`;
- `player-v6-runtime.test.cjs`;
- `player-visual.test.cjs`.

Comando usado neste ambiente, onde a dependência nativa de Canvas é fornecida pelo runtime compartilhado:

```sh
NODE_PATH="$CODEX_PRIMARY_RUNTIME_NODE_MODULES" node --test \
  character-appearance-v6.test.cjs \
  player-v6-runtime.test.cjs \
  player-visual.test.cjs
```

Resultado: **31 testes, 31 aprovados, zero falhas e zero ignorados**. Foram recuperados os helpers originais `tests/helpers/player-v6-fixture.cjs` e `tests/helpers/full-skin-v6-fixture.cjs`, os três metadados de atlas das skins Luffy/Coby/Zoro e os quatro PNG direcionais do chapéu usados por essas regressões. Os testes usam as imagens V6 reais onde o contrato pede pixels de produção.

Essa execução cobre aparência, preparação e compartilhamento de recursos, tentativas explícitas após falhas, retratos, poses finais, cosméticos e preparação das skins completas. Ela não equivale à suíte completa `npm run test:player-v6`, aos testes globais ou à validação do jogo autenticado. O uso de `NODE_PATH` acima é particular deste ambiente; em um checkout com `npm ci`, execute os comandos de teste normalmente.

## Build integral: comando e bloqueio observado

Comando efetivamente executado, sem desativar gates:

```sh
python tools/build_pages.py
```

O gate V6 passou. O build terminou com código de saída **1** durante a verificação dos módulos públicos obrigatórios, antes de completar a exportação e o catálogo de instalação. Saída exata:

```text
Arquivo necessário ausente: prototypes/maps/alabasta/map-data.js
```

A inspeção da lista real `web_files` identificou 23 scripts de mapas ainda ausentes:

| Diretório | Arquivos ausentes |
| --- | --- |
| `prototypes/maps/alabasta/` | `map-data.js`, `terrain.js`, `ambient.js` |
| `prototypes/maps/dawn/` | `map-data.js`, `terrain.js`, `wind.js`, `shore-motion.js`, `world.js` |
| `prototypes/maps/conchas/` | `map-data.js`, `terrain.js`, `wind.js`, `shore-motion.js`, `ambient.js`, `world.js` |
| `prototypes/maps/orange/` | `map-data.js`, `terrain.js`, `wind.js`, `shore-motion.js`, `ambient.js`, `world.js` |
| `prototypes/maps/rare/` | `map-data.js`, `terrain.js`, `world.js` |

Também faltavam os 24 PNG enumerados em `art_paths` pelo build: 20 fontes dos mapas Alabasta, Dawn, Conchas, Orange e Rare, e quatro fontes de porto em `pixellab-pip-generations/`.

A árvore recursiva de `assets/` da main foi obtida sem truncamento e contém 5.530 arquivos. A primeira conferência encontrou 5.325 ausentes, somando 1.232.583.341 bytes. Após recuperar os sete arquivos de arte/metadados usados pelas suítes V6 acima, restam **5.318 arquivos ausentes, somando 1.230.656.092 bytes, aproximadamente 1,23 GB**. Essa contagem descreve a cobertura do checkout em relação às fontes de `assets/`; não é o tamanho final de download, pois o build exclui entradas de geração e outras fontes sem consumidores de runtime. Ela não inclui os 23 scripts e 24 PNG externos a `assets/` mencionados acima.

O lote geral de 1,23 GB não foi recuperado nesta tarefa. Não foram criados substitutos, removidas verificações ou utilizados `--renderer-fixture` e catálogos reduzidos para simular um build completo. Uma eventual pasta `dist/` deixada pela tentativa interrompida é incompleta e não deve ser publicada.

## Repetição em checkout completo ou VPS de validação

Use um checkout completo da branch `feature/skills-remake-webp-v4`, incluindo seus arquivos de mapas e arte. Fixe e registre o commit que será validado. O diretório de validação deve preservar o mesmo conteúdo da árvore Git, incluindo as exclusões da migração V6; não reutilize uma cópia parcial com arquivos retirados do compositor antigo.

O projeto declara Node `>=24.15.0 <25`. Instale as dependências do lockfile com `npm ci` e disponibilize Python 3 com Pillow e suporte WebP, conforme o ambiente de build. Confirme os pré-requisitos antes de executar os gates:

```sh
git rev-parse HEAD
node --version
npm ci
python3 -c 'from PIL import features; assert features.check("webp"), "Pillow sem suporte WebP"'
python3 tools/player_v6_release.py --check
```

Execute as suítes do remake por glob para incluir novas regressões, inclusive as de relógios das fases, e execute os contratos de publicação e o empacotador:

```sh
node --test --test-concurrency=1 tests/skill-remake-*.test.cjs
python3 -m unittest discover -s tests -p '*remake*test.py'
python3 -m unittest discover -s tests -p '*lossless*test.py'
python3 -m unittest discover -s tools -p 'test_pack*_vfx.py'
node tools/check_skill_remake_coverage.cjs
npm run test:player-v6
```

O verificador de cobertura deve terminar com `status: passed`, sem vínculos ausentes ou erros de bytes/proveniência. O `pretest:player-v6` executa novamente o gate de release. Falhas devem ser investigadas no snapshot que será publicado; não atualize hashes ou expectativas apenas para produzir uma saída aprovada.

Execute também as suítes gerais exigidas pelo pipeline do repositório e o build de publicação original:

```sh
npm test
npm run typecheck
npm run build
npm run build:client
```

`npm run build` valida os pacotes compartilhados e o servidor. `npm run build:client` executa `python3 tools/build_pages.py --optimize --lossless-images`, exigindo o empacotador JavaScript e a verificação lossless. Guarde o código de saída e os logs. Somente a pasta `dist/` produzida por uma execução completa e bem-sucedida é candidata à implantação.

## Navegador e combate online

O diagnóstico adicional abaixo pode ser executado com Canvas nativo. Ele reutiliza o callback visual do fixture, carrega os atlas reais e registra explicitamente `layoutVerified: false` e `networkVerified: false`:

```sh
node tests/skill-remake-native-canvas.cjs
```

O resultado final desta retomada foi 171 atlas, 85 consumidores e oito casos de ancoragem aprovados nas duas configurações de orçamento, com zero imagens inválidas ou falhas de decodificação. Os relatórios deste snapshot estão em `native-canvas-1280.json` e `native-canvas-390.json` nesta pasta. O diagnóstico grava novas saídas em `artifacts/skill-remake-native/`; `MARE_SKILL_NATIVE_OUTPUT` permite selecionar outra pasta. Essa execução verifica pixels e o cache do renderer, e não substitui os gates a seguir.

Com o Playwright e um Chromium funcional no ambiente de QA, execute o fixture real do remake:

```sh
MARE_VFX_QA_DIR=/tmp/kaizoku-skill-remake-qa node tests/skill-remake-browser.cjs
```

Se o Chromium não estiver em uma instalação reconhecida pelo Playwright, informe seu binário por `CHROMIUM_PATH`. O fixture inicia seu próprio servidor local e grava `browser-validation.json`, imagens de desktop/móvel e comparações de Hoya/Kobu. Ele verifica decodificação WebP, consumidores reais, ancoragens, ausência de requisições PNG duplicadas, limites do cache e erros do navegador em 1280×900 e 390×844. O fixture não faz login, não percorre o combate completo e não mede o FPS em um aparelho real.

A validação autenticada deve usar o build aprovado no ambiente de teste e duas sessões controladas. Registre a URL, o commit, o navegador e o dispositivo. Confira:

- Entrada inicial e retorno ao jogo com cache aquecido, sem recursos ausentes, erros de console ou mistura de releases do personagem e das habilidades.
- Hoya invocador, fortalecimento do gênio em escalas diferentes e bandeiras Kobu no chão, tanto no ator local quanto no observado pela outra sessão.
- Habilidades locais e observadas no mundo, duelo, Coliseu, Guerra dos Reinos e Crônicas, exercitando os consumidores que usam cada relógio real de ataque.
- Introdução, sustentação e encerramento dos efeitos, além de viagem e impacto quando aplicáveis. A animação deve acompanhar os eventos confirmados, respeitar a recuperação e desaparecer no prazo da ação.
- Preservação de dano, alcance, colisões, cooldown, duração de status e autoridade do servidor. Efeitos visuais não devem escrever no estado confirmado.
- Renderização junto ao corpo V6 e às skins completas, em todas as direções relevantes, incluindo transições de forma, morte, entrada/saída de área e repetição de habilidades.
- Uso móvel e desktop durante combate sustentado. Registre medições reais de tempo de quadro/FPS e memória separadamente dos números do cache VFX; bytes do WebP e uma captura estática não demonstram desempenho.

O build integral, o fixture Chromium deste snapshot e a execução online permanecem gates separados. Os resultados correntes do remake são registrados em [PROGRESS.md](PROGRESS.md); este documento registra especificamente a materialização, o gate V6, as 31 regressões executadas e o bloqueio do build geral.
