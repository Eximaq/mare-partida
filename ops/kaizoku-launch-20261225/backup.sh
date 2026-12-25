#!/usr/bin/env bash
# Arquivo novo em volume privado. O destino da restauração deve ser vazio e isolado.
set -euo pipefail
umask 077
: "${PGDATABASE:?}" "${KZ_RESTORE_DB:?}" "${KZ_ARCHIVE:?}"
[[ "$KZ_RESTORE_DB" =~ ^kz25_restauro_[0-9]+$ && "$PGDATABASE" =~ ^[A-Za-z0-9_-]+$ && "$PGDATABASE" != "$KZ_RESTORE_DB" ]]
[[ "$KZ_ARCHIVE" = /* && ! -e "$KZ_ARCHIVE" ]]
mkdir -m700 "$KZ_ARCHIVE"
cd "$KZ_ARCHIVE"
exec > >(tee -a etapas.log) 2>&1
echo "$(date -u) Conferência"
origem(){
 PGOPTIONS='-c default_transaction_read_only=on' psql -XqAtw -v ON_ERROR_STOP=1 "$@"
}
destino(){
 PGDATABASE="$KZ_RESTORE_DB" PGHOST="${KZ_RESTORE_HOST:-$PGHOST}" PGPORT="${KZ_RESTORE_PORT:-${PGPORT:-5432}}" "$@"
}
[[ "$(origem -c 'select current_database()')" = "$PGDATABASE" ]]
[[ "$(destino psql -XqAtw -v ON_ERROR_STOP=1 -c "select current_database() where not exists(select from pg_namespace where nspname not in ('information_schema','public') and nspname not like 'pg_%') and not exists(select from pg_class where relnamespace='public'::regnamespace)")" = "$KZ_RESTORE_DB" ]]
size=$(origem -c 'select pg_database_size(current_database())')
free=$(df -Pk . | awk 'NR==2 {print $4}')
(( free > size / 1024 + 1048576 )) || { echo 'Espaço insuficiente no volume de cópia'; exit 2; }
echo "$(date -u) Cópia integral"
PGOPTIONS='-c default_transaction_read_only=on' pg_dump -w -Fc --lock-wait-timeout=5s -f beta.dump
sha256sum beta.dump > beta.sha256
pg_restore --list beta.dump > objetos.txt
sha256sum -c beta.sha256
echo "$(date -u) Restauração"
destino pg_restore -w -d "$KZ_RESTORE_DB" --exit-on-error --single-transaction beta.dump
sql="SELECT format('select %L,count(*) from %I.%I',tablename,schemaname,tablename) FROM pg_tables WHERE schemaname='mare_game' ORDER BY tablename"
origem -c "$sql" | sed 's/$/;/' > contagens.sql
test -s contagens.sql
origem -f contagens.sql > original
destino psql -XqAtw -v ON_ERROR_STOP=1 -f contagens.sql > copia
cmp original copia
sha256sum -c beta.sha256
echo "$(date -u) Cópia restaurada e contagens conferidas"
