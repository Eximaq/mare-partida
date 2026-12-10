# Validação da implementação

## Verificações locais

- `npm run build`: aprovado após as alterações de combate, apresentação e navegação.
- TypeScript: aprovado após a integração dos adaptadores e dos testes de migração.
- Suíte focada de equilíbrio: 70 testes aprovados, incluindo separação PvE/PvP, progressão, classes, frutas, cadência e reprodução do benchmark.
- Fixtures do benchmark: 11/11 aprovados novamente após remover somente uma linha vazia no final de `fixtures.cjs`. Essa limpeza ocorreu depois das medições e altera o hash de arquivo do harness, sem mudar o seu comportamento.
- God Valley: seis testes da projeção pura de HP/energia e 42 testes consumidores aprovados. Os cenários autenticados com PostgreSQL têm etapa própria na CI.
- Navegação: 19/19 testes consumidores aprovados, incluindo os três casos que falharam antes da correção. A prova separada confirma 45 mapas e 93 rotas válidas preservadas.
- Migrações: dez testes de contrato aprovados; os testes reais em PostgreSQL e o Docker smoke são executados pela CI.

A execução completa de `npm test` também foi realizada. A etapa foundation terminou com **465/465** testes aprovados. Na suíte legada, 106 dos 572 arquivos passaram e 466 falharam neste checkout parcial, que não contém todos os recursos de arte. Há também expectativas antigas que já falhavam na base.

A mesma suíte legada foi executada sobre a base `0e9b392248d12b307ca9c8a11aca6a4d70f45638`, materializada com os mesmos arquivos: 98 dos 565 arquivos passaram, com 467 falhas. A [comparação por arquivo](legacy-baseline-comparison.json) não encontrou regressão de arquivo anteriormente aprovado; sete arquivos novos passaram e um caso antigo de atributos passou a ser aprovado. Isso **não equivale a dizer que a suíte completa está verde**.

Essa execução ampla antecede a pequena correção final de navegação e a projeção de HP de God Valley; essas mudanças receberam os testes focados descritos acima. Nenhuma falha foi ocultada por exclusão de teste ou alteração de gate.

## Integração contínua e publicação

Os resultados dos jobs no commit publicado são consultáveis no [PR de implementação](https://github.com/Eximaq/mare-partida/pull/503). As etapas novas de projeção autenticada e migração de navegação vêm antes das etapas legadas, para que seu resultado seja observável mesmo se um problema anterior interromper o restante da suíte.

A main usada como base já apresentava falhas em checks gerais. Exemplos registrados antes deste PR: [foundation](https://github.com/Eximaq/mare-partida/actions/runs/48438694465), [fluidez online](https://github.com/Eximaq/mare-partida/actions/runs/48438694012) e [testes essenciais](https://github.com/Eximaq/mare-partida/actions/runs/48438694135). A comparação deve usar o nome e a mensagem da falha; a simples existência de um job vermelho na base não prova que toda falha posterior seja preexistente.

As alterações do servidor exigem atualizar o código do backend e executar o fluxo normal de migrações. Publicar o cliente ou mesclar o PR não demonstra, por si só, atualização da VPS. Nenhuma implantação no servidor de produção foi executada nesta etapa.
