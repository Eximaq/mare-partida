# Atualização conjunta da beta pelo PR #536

A entrega reúne cliente, API e migrações. A publicação estática do site sozinha deixaria comandos e dados incompatíveis. Use o procedimento de ativação conjunta do operador e preserve a versão anterior da API, o cliente, as montagens e a configuração.

## Conferência do banco

**Primeiro identifique a sequência usada pela instalação.** Há pacotes históricos separados com `0163_character_rename.sql` e `0164_prison_daily_reference.sql`. Se esses nomes existirem na instalação, a pasta de migrações do Git não é a pasta da beta. Nunca renumere os recibos gravados. O operador pode conferir os nomes e SHA-256 com a consulta de leitura abaixo, dentro do fluxo de manutenção já autorizado.

```sql
BEGIN READ ONLY;
SELECT name, checksum FROM mare_meta.schema_migrations ORDER BY name;
ROLLBACK;
```

Em uma sequência própria, preserve a pasta SQL original e compare cada arquivo com o respectivo recibo. Use a ordem da instalação somente após verificar a última migração. O ensaio local com histórico até 0164 simulou três adições em 0165 a 0167. A numeração intermediária foi reconstruída e carece de confirmação na origem. A assinatura de mapas da cópia da beta difere da assinatura de destino de 0139. Antes de usar o ajuste do retorno semanal, verifique a regra carregada pela API candidata e o retorno de uma partida de teste. Mantenha a troca bloqueada se houver divergência.

Com a API candidata compilada e a configuração de migração já disponível ao operador, execute a consulta abaixo no ambiente da versão candidata. A consulta exige um histórico existente. Ela abre uma transação somente leitura e retorna apenas nomes e SHA-256 das migrações aplicadas e pendentes.

```sh
node apps/game-server/dist/migrate-cli.js --check
```

Verifique o evento `migration_plan`. A ausência de um histórico de mascotes na beta exige investigação antes da troca. A tabela cobre as duas alternativas na numeração do repositório.

| Histórico encontrado | Pendências esperadas a partir da respectiva versão original |
| --- | --- |
| `0135_pets.sql` | Renomear personagem, referência diária da prisão, Despertar, níveis do Códice e retorno do chefe semanal |
| `0137_pets.sql` | Despertar, níveis do Códice e retorno do chefe semanal |

Em ambos os casos, o duelo manual 0120 aparece se ainda estiver pendente. Uma atualização parcial já registrada reduz a lista. O histórico original deve permanecer intacto. O programa recusa assinaturas divergentes, lacunas de pré-requisitos, os dois registros de mascote juntos ou a ausência de uma das seis tabelas de mascotes.

## Ensaio e ativação

1. Confira os testes e a revisão aprovada. Compare os arquivos em uso com os hashes da base da receita. Confirme que a API candidata preserva os módulos e os comandos de mascotes, e que o cliente preserva a interface de mascotes e a entrada da beta.
2. Faça uma cópia consistente e restaure em ambiente isolado. Confira o plano, aplique as migrações pelo processo existente nesse ambiente e repita a conferência. A segunda consulta deve retornar uma lista vazia de pendências.
3. Compare os inventários, equipamentos, saldos, progresso, mascotes e vínculos antes e depois. Confirme os seis fragmentos nas posições 276 a 281 e a Essência do Despertar em 282. Use uma conta de ensaio para validar o carregamento, a troca de mascote e o Despertar.
4. Na janela de manutenção, suspenda gravações, confira a cópia final restaurável e repita a conferência da origem e do banco. Ative as migrações e a mesma revisão da API e do cliente pelo fluxo autorizado. Se houver falha, mantenha as gravações suspensas até verificar o histórico e restaurar a versão compatível. Evite restaurar uma cópia por cima de gravações mais recentes.
5. Antes de reabrir, confira a revisão da API e a prontidão do banco. Confira também o HTML de `/game` e o catálogo pelo gateway e pelo endereço público. Guarde a versão anterior para recuperação e só então limpe os arquivos de teste da revisão no PC.

O arquivo `tests/fixtures/0135_pets.sql` reproduz o histórico antigo em bancos de teste. Não o execute no banco da VPS.
