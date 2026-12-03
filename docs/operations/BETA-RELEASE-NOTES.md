# Notas da beta no Correio

Cada versão do multiplayer leva seu histórico em `apps/account-client/server-updates.json`. O gateway serve esse arquivo em `/online/server-updates.json`. O HTML online habilita a aba com o atributo `data-server-updates` no elemento `html`.

Na pasta da **nova** versão, crie `server-update.json` com um identificador igual ao nome da pasta, a data da publicação e texto para os jogadores. Inclua somente o que estará disponível nessa versão.

```json
{"id":"beta-exemplo","date":"2026-11-28","title":"Compêndio de Espadas","changes":["As espadas podem ser consultadas por rank."]}
```

Prepare o histórico usando a versão atualmente publicada como origem.

```sh
python3 tools/beta_release_notes.py prepare "$versao_publicada" "$nova_versao"
```

Use `--first` exclusivamente ao instalar o histórico pela primeira vez. Em releases clonadas com hardlinks, substitua o arquivo de entrada por renomeação atômica. Editar o inode compartilhado também alteraria a versão anterior.

O lançador `tools/beta_gateway_with_notes.sh` instalado como `gateway` chama o validador da release antes de abrir a porta. Preserve `gateway-runtime` (lançador original), `beta_release_notes.py` e o atributo do HTML nas novas versões. Atualizações só de backend também precisam de uma nova versão do gateway e da respectiva nota. Valide a prévia, então promova a versão pelo mesmo lançador. O arquivo servido muda junto com a versão. Em um rollback, reinicie o gateway da versão anterior para restaurar o histórico correspondente.
