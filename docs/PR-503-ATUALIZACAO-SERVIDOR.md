# PR #503 — orientação para o Codex do servidor

## Pedido e estado da entrega

O proprietário pediu para **subir tudo no PR #503 e deixá-lo pendente**, para atualizar o servidor depois. Este documento acompanha esse pedido. Não foi feito merge, deploy no servidor, alteração de DNS, de visibilidade do repositório ou de hospedagem.

- PR: https://github.com/Eximaq/mare-partida/pull/503
- Branch: `feature/class-balance-proposal`.
- Revisão de implementação e medições: `42dd291ad7b7401b721f88b4a5da031916beaeca`. O commit deste documento acrescenta somente a orientação e evidências; conferir sempre o head atual do PR.
- Produção informada pelo proprietário: `https://kaizokuidle2d.com.br`.
- Objetivo: aplicar o equilíbrio de up/PvP, preservar especialidades das classes e concluir as verificações operacionais abaixo. Não recalibrar coeficientes para forçar todas as classes a 50%.

O jogo e seu servidor já existem. Documentos antigos que dizem que a VPS ainda não foi implantada não descrevem necessariamente a operação atual. Inspecionar o ambiente existente antes de escolher comandos de reinício ou caminhos de publicação.

## 1. Conferir a revisão que será instalada

Verificar o estado do checkout, o commit atualmente em produção e o head do PR. Registrar qual revisão será instalada. Um `git pull` da `main` não traz este trabalho enquanto o PR continuar sem merge; não declarar a atualização feita sem conferir a presença das alterações. A instrução atual é deixar o PR aberto: não mesclar automaticamente apenas por ler este documento.

Preservar as configurações existentes, o banco e as alterações locais da operação. Usar o fluxo de release já empregado no servidor. Identificar se o processo é administrado por systemd, PM2, Docker ou outro mecanismo; não presumir nome de serviço, porta, diretório de instalação ou arquivo de ambiente a partir dos exemplos do repositório.

Arquivos que precisam estar presentes na release: `combat-balance.js`, as alterações de `attribute-rules.js`, `character-system.js`, `world-battle.cjs`, `fruit-runtime.cjs`, `world-system.js`, `server-navigation.cjs`, os adaptadores de Coliseu/Guerra dos Reinos/God Valley e os módulos compilados de `apps/game-server`.

## 2. Compilar e aplicar a migração pelo fluxo normal

Usar a versão de Node indicada por `.node-version` e pelo `package.json` da revisão. Com dependências da release instaladas, os comandos oficiais são:

```sh
npm ci --ignore-scripts
npm run build
npm run typecheck
```

Antes de alterar o banco, obter o backup operacional já adotado e usar a identidade de migração configurada no servidor. O comando existente é:

```sh
npm run db:migrate
```

Ele executa `apps/game-server/dist/migrate-cli.js`, usando `MIGRATION_DATABASE_URL` do ambiente protegido existente, e registra o histórico em `mare_meta.schema_migrations`. Não criar um banco novo nem reexecutar scripts de inicialização de uma instalação vazia sobre o banco atual.

A nova migração é **`0125_navigation_origin_escape.sql`**. Ela promove somente a assinatura conhecida de navegação, tanto em `mare_game.character_world` quanto no `return_world` do boss semanal. Preserva posições, rotas, tempos, controle e recursos. Não editar migrações já aplicadas e não fazer UPDATE global dos hashes desconhecidos.

Depois da execução, confirmar a entrada no histórico:

```sql
SELECT name, checksum
FROM mare_meta.schema_migrations
WHERE name = '0125_navigation_origin_escape.sql';
```

O migrador é idempotente. Se houver falha de conexão durante o commit, consultar o histórico antes de decidir repetir. A atualização não exige redefinir atributos, equipamentos, moedas ou saves dos jogadores.

Identificadores da implementação medida, para detectar mistura de versões:

| Componente | Valor de referência |
| --- | --- |
| `combat-balance.js` / `version` | `class-balance-v1` |
| Motor `world-battle.cjs` / `rulesHash` | `778bb6aea40d37b9cd3740786fa3f64701ee1a757f676adbb04683486c1362eb` |
| Navegação anterior conhecida | `6101ad3f21b66e11a5240d321dbe23502fccf46375c0422d0e80c88477393958` |
| Navegação nova | `297a22af6b9ac7cb1295798d9f8a590a4c228f5016bf4cc35a1408010984022a` |

Se outros PRs posteriores alterarem essas fontes, comparar com o código efetivamente instalado; não forçar os valores desta tabela no banco.

## 3. Publicar cliente e artes no servidor existente

A falha observada no Pages é específica do pacote compacto: `--pages-asset-ref` remove parte das artes de `dist` e gera um `assetBase` em `raw.githubusercontent.com/Eximaq/mare-partida/<SHA>/`. O repositório está privado e as consultas anônimas a esses recursos retornaram 404, inclusive no ref da base. O worker não envia autenticação do GitHub.

**As artes não foram criadas nem alteradas pelo PR #503.** São recursos existentes. Em 10/12/2026, dois GETs públicos da produção retornaram os bytes exatos esperados:

| Caminho no servidor | HTTP | Bytes | SHA-256 |
| --- | ---: | ---: | --- |
| `assets/skins/visual-completo/luffy/atlases/attack_brawler_bare/east.png` | 200 | 922640 | `395472df82fd272ab293c7dab9b30d342dd2dbe00942e3004d283f476c630ec9` |
| `tools/rework-base-hd/archives/male-idle-south-0.zip` | 200 | 337223 | `98ac7ba20bbd17a8ec6120bde2fbf5b4626ebdf769973942135142d240c863e2` |

O [registro das duas consultas](class-balance-evidence/production-assets-check.json) conserva a evidência. Isso confirma esses dois arquivos; não certifica o catálogo inteiro nem configuração de CORS entre domínios.

Para a produção existente, conferir o caminho de publicação já utilizado e **manter as artes na mesma origem do jogo**. O comando oficial do pacote completo é:

```sh
npm run build:client
```

Ele chama `python3 tools/build_pages.py --optimize`, sem `--pages-asset-ref`. Esse modo mantém os recursos no pacote e não cria a dependência remota do Pages. Compilar em uma release completa, com as artes do repositório disponíveis, e publicar o `dist` pelo mecanismo já usado na operação. O builder recria a pasta `dist`; não executá-lo diretamente sobre o diretório que está sendo servido sem o mecanismo habitual de troca de release.

Conferir o HTML e o `game-content-*.json` gerados: os recursos da produção devem resolver para arquivos efetivamente servidos nessa mesma release. Preservar a validação de tamanho/hash do worker e atualizar o manifesto/cache pelo fluxo do gerador. Não colocar token do GitHub no frontend, não tornar o código público e não mudar DNS ou criar hospedagem nova como parte desta atualização.

Se o ambiente atual usa outro fluxo de empacotamento, adaptar a entrega à estrutura real mantendo essas invariantes. Não copiar o pacote compacto do Pages, com artes removidas, para o servidor e esperar que o GitHub privado entregue os arquivos. A publicação independente do GitHub Pages continua uma pendência separada; sua falha não demonstra ausência dessas duas artes na produção.

## 4. Concluir as verificações pendentes

Reconsultar os checks do head atual do PR antes de declarar a entrega validada. Na última observação da revisão `42dd291`, passaram na CI: build, TypeScript, a nova etapa de equilíbrio/progressão/PvE-PvP e o gate de forja/continuidade dos saves. A Liga do Coliseu já havia passado por regras, PostgreSQL e empacotamento, e ainda executava o navegador. Isso é um retrato parcial, não aprovação integral dos workflows.

As duas novas integrações PostgreSQL ainda não tinham executado quando o acompanhamento foi encerrado a pedido do proprietário. Em ambiente de teste descartável, com `TEST_DATABASE_URL` configurada para testes, executar:

```sh
node --import tsx --test --test-concurrency=1 \
  tests/foundation/god-valley-presentation.test.mts \
  tests/integration/server-god-valley-presentation.test.mts

node --import tsx --test --test-concurrency=1 \
  tests/foundation/enies-lobby-migration.test.mts \
  tests/integration/server-navigation-origin-escape-migration.test.mts \
  tests/integration/server-good-valley-migration.test.mts
```

Esses testes usam bancos de teste, não o banco dos jogadores. O workflow `.github/workflows/online-combat-fluency.yml` contém as mesmas etapas. Conferir também Docker smoke e os consumidores de navegação/combate no workflow de foundation.

Há dois timeouts adicionais de VM na amostra de CI cuja relação com o diff ainda não foi determinada: `tests/boss-arena-layout.test.cjs` e `tests/alubarna.test.cjs`, em `world-catalog.cjs`, durante carregamento com limite de 3000 ms. Na comparação observada, esses casos passaram na base. Reproduzir e diagnosticar no checkout completo antes de classificá-los como oscilação do runner ou regressão; não aumentar limites ou remover asserts apenas para obter verde.

Os detalhes das medições, das falhas legadas já comparadas e dos limites estão em [evidências](class-balance-evidence/README.md), [sensibilidade](class-balance-evidence/sensitivity.md) e [validação](class-balance-evidence/validation.md). Não é necessário repetir milhares de duelos se o runtime não mudou; priorizar as integrações ainda pendentes e o ambiente instalado.

## 5. Ativar e conferir o resultado observado

Depois de compilar, migrar e publicar os arquivos da mesma release, reiniciar o backend pelo gestor existente. Conferir readiness e logs locais pelos endpoints já configurados; não abrir uma porta pública nova para isso.

Na versão instalada, verificar:

1. Login, estado salvo, inventário e atributos preservados após recarregar.
2. Caçada ligada continua buscando alvos e consegue sair da posição livre junto à borda de obstáculos; a correção não permite atravessar paredes.
3. Dano e recuperação usam o contexto correto no up e no PvP. Ciborgue usa seu HP contextual no PvP, com HUD, alvo, replay e retorno coerentes; fora do PvP mantém o HP canônico.
4. Coliseu, God Valley e Guerra dos Reinos carregam o combate e encerram/retornam normalmente. Conferir o cenário autenticado de HP/energia de God Valley e o retorno salvo do boss semanal.
5. Em carregamento novo e após recarregar, as artes necessárias chegam pelo servidor com conteúdo correto, sem depender de acesso anônimo ao repositório privado. Conferir um viewport de computador e um de celular.

A entrega deve informar commit instalado, migrações aplicadas, testes efetivamente executados, estado do backend/cliente e pendências. Pull, build, migração, reinício e publicação são etapas diferentes: registrar cada uma que realmente foi concluída. Manter o PR sem merge até uma instrução posterior do proprietário autorizar essa etapa.
