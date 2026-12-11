# Retomada atual — criaturas WebP / PR #527

Referência desta passagem: 11/12/2026. Confirmar a cabeça atual do PR antes de agir.

- PR aberto: https://github.com/Eximaq/mare-partida/pull/527
- Branch: `feature/creature-webp-fluidity`; checkpoint anterior `0d521c4b1021d8786001ac3d775cf836897d14ed`.
- Código de runtime validado: `356a9aab8f1aed38d25d388640d8053c2d91da47`, sobre a base `0603c31254dbf5bace9635706a8b0269584abe3a`.
- Pedido atual do proprietário: retomar o ponto salvo; se não for possível concluir aqui, deixar o PR aberto para o Codex da VPS localizar/corrigir o que falta e publicar. Continuar salvando o progresso em commits no mesmo PR.
- Nesta retomada, 165 fontes originais / 112.364.464 bytes foram recuperados e verificados. O comando completo `npm run build:client` (equivalente ao comando Python executado) concluiu com exit 0, gerando 82 atlas e 3.192 variantes WebP. Nenhuma mudança nos exportadores foi necessária.
- O teste Chromium foi repetido sobre os atlas desse build: 47.512 desenhos, zero diferenças RGBA e zero solicitações de PNGs antigos pelo renderizador com atlas.
- A cópia de trabalho ainda era parcial: 2.876 entradas do inventário de assets ausentes, incluindo 211 recursos usados por CSS. Um build sem erro não comprova a completude da release; não publicar o `dist` desta cópia parcial.
- CI sem aprovação: jobs amostrados encerraram sem etapas registradas e sem runner atribuído. Consultar as anotações dos checks com `gh` na VPS; o conector desta sessão não disponibilizou essa rota.
- Próximo passo: usar checkout Git completo e isolado da cabeça revisada; conferir os blobs contra a árvore; executar build, regressões e suíte geral; corrigir o que falhar; ativar o pacote completo pelo fluxo de release existente da VPS.
- [Procedimento e comandos](CREATURE-WEBP-OPTIMIZATION.md#retomada-pelo-codex-da-vps). [Resultados e inventário exato dos recursos CSS ausentes](validation/creature-webp-validation.json).
- Preservar a otimização dos mascotes no PR #518 (`d828a88`). Regras e requisitos dos mascotes não foram alterados por esta entrega.
- Situação desta passagem: PR #527 aberto e em rascunho; sem merge ou deploy. Caminhos e gestor de serviços reais da VPS ainda precisam ser identificados no ambiente existente.

---

## Registro histórico de outra entrega

O registro abaixo pertence ao PR #160 e à fase de 30/10/2026. Foi preservado como
histórico; a retomada atual de artes deve seguir o checkpoint #527 acima.

# Phase 1 checkpoint — 2026-10-30

- Active checkout: `mare-partida-authoritative`; branch `refactor/authoritative-server`.
- Base main: `7b14fa74dabd51d2efd51021dc6304e3f9bdfa9b`.
- Core implementation commit: `16c18e0d9e586fcfb3a90962db948598df8f8629`.
- Infrastructure: `d8710ba`; review fixes: `34dbc05` (COMMIT outcome/Compose CI),
  `b3cbadb` (role-specific env files and four regression tests).
- Draft PR: https://github.com/Eximaq/mare-partida/pull/160. Main advanced independently
  to `c4b7cf6` during review; not merged/rebased into this branch. Check current CI.
- Local infrastructure/documentation accompany this checkpoint. Confirm HEAD/status on resume.
- The final Phase 1 review now authorizes branch publication and a remote Draft PR.
  No merge, production deployment or DNS change. Present the review and pending
  architectural decisions before any Phase 2 implementation.
- Previous checkout `mare-partida-v12` is read-only and preserved, including its working
  changes and ignored/untracked files. A sibling preservation directory holds the ZIP,
  hashes, patches and review inventory; nothing was imported into this branch.
- Delivered: strict TypeScript workspaces, shared v1 validation, health-only HTTP server,
  PostgreSQL migrations/initial identity schema, isolated local DB and separate roles.
- Executed: build/typecheck; 21 foundation tests; 122 legacy Node test files; 5 real-PostgreSQL
  tests including concurrent migration, rollback and network recovery; 73 Python tests;
  4 static-build tests, both builds, native96 release check and isolated browser smoke.
- Runtime role denied player-table access and schema creation. Static outputs exclude
  backend, packages, infra, environment files and Git metadata. No game source/assets changed.
- Linux CI ran Docker Compose build/migrations/health/runtime isolation successfully.
  No Docker engine is installed on this Windows host. Automated approval previously
  blocked the combined PostgreSQL stop/start helper exercise. Status worked; network-failure
  recovery was verified through a disposable TCP proxy without stopping PostgreSQL.
- Phase 2 (identity/session/authorization), online gameplay and 600-CCU testing remain pending.
  Do not advertise the foundation as an authenticated or authoritative playable server.
- Runtime commands load only `.env.server.local`, migrations `.env.migration.local`,
  integration `.env.test.local`. Original mixed `.env` preserved but no longer loaded.
- Start with `docs/architecture/PHASE-1-FINAL-REVIEW.md`,
  `docs/architecture/PHASE-2-AUTH-SESSIONS-PLAN.md` and `docs/operations/LOCAL-SERVER.md`.
