#!/bin/bash
set -e

DB_NAME=$(cat /run/secrets/db_name)
DB_USER=$(cat /run/secrets/db_user)
DB_ADMIN=$(cat /run/secrets/db_admin)

DB_ROOT_PASSWORD=$(cat /run/secrets/db_root_password)
DB_ADMIN_PASSWORD=$(cat /run/secrets/db_admin_password)
DB_PASSWORD=$(cat /run/secrets/db_password)

mkdir -p /var/lib/postgresql/data
chown -R postgres:postgres /var/lib/postgresql
rm -f /var/lib/postgresql/data/.lumio-ready

if [ ! -s /var/lib/postgresql/data/PG_VERSION ]; then
    echo "No data found, initializing database ..."

    # init creates the PG_VERSION for the above if conditon
    su postgres -c "initdb -D /var/lib/postgresql/data --encoding=UTF8 --locale=C.UTF-8"

    su postgres -c "pg_ctl -D /var/lib/postgresql/data -o '-c listen_addresses=localhost' -w start"

    echo "Creating database and users ..."

    su postgres -c "psql" <<SQL
ALTER USER postgres WITH PASSWORD '$DB_ROOT_PASSWORD';

CREATE DATABASE "$DB_NAME";

CREATE USER "$DB_USER" WITH PASSWORD '$DB_PASSWORD';
GRANT CONNECT ON DATABASE "$DB_NAME" TO "$DB_USER";

CREATE USER "$DB_ADMIN" WITH PASSWORD '$DB_ADMIN_PASSWORD' SUPERUSER;
SQL

    PGPASSWORD="$DB_ADMIN_PASSWORD" psql \
    -h localhost \
    -U "$DB_ADMIN" \
    -d "$DB_NAME" \
    -v ON_ERROR_STOP=1 \
    -f /docker-entrypoint-initdb.d/lumio.sql

    for migration in /postgresql/migrations/*.sql; do
        PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f "$migration"
    done

    echo "Granting app privileges ..."
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -v db_name="$DB_NAME" -v app_user="$DB_USER" -f /postgresql/tools/grant-app-privileges.sql

    echo "Stopping temporary PostgreSQL server ..."

    su postgres -c "pg_ctl -D /var/lib/postgresql/data -m fast -w stop"
else
    # Existing volumes also need additive migrations. Use a temporary local server.
    su postgres -c "pg_ctl -D /var/lib/postgresql/data -o '-c listen_addresses=localhost' -w start"
    for migration in /postgresql/migrations/*.sql; do
        PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f "$migration"
    done
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -v db_name="$DB_NAME" -v app_user="$DB_USER" -f /postgresql/tools/grant-app-privileges.sql
    su postgres -c "pg_ctl -D /var/lib/postgresql/data -m fast -w stop"
fi

sed -i "s/^#listen_addresses =.*/listen_addresses = '*'/" /var/lib/postgresql/data/postgresql.conf
echo "host all all 0.0.0.0/0 scram-sha-256" >> /var/lib/postgresql/data/pg_hba.conf
echo "host all all ::/0 scram-sha-256" >> /var/lib/postgresql/data/pg_hba.conf

echo "Starting PostgreSQL ..."
su postgres -c "touch /var/lib/postgresql/data/.lumio-ready"

exec su postgres -c "postgres -D /var/lib/postgresql/data"
