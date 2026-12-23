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
GRANT ALL PRIVILEGES ON DATABASE "$DB_NAME" TO "$DB_USER";

CREATE USER "$DB_ADMIN" WITH PASSWORD '$DB_ADMIN_PASSWORD' SUPERUSER;
SQL

    PGPASSWORD="$DB_ADMIN_PASSWORD" psql \
    -h localhost \
    -U "$DB_ADMIN" \
    -d "$DB_NAME" \
    -v ON_ERROR_STOP=1 \
    -f /docker-entrypoint-initdb.d/lumio.sql

    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/001_assistant.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/002_fitness_nutrition.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/003_fitness_food_library.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/004_food_provider_sources.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/005_workout_tracking.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/006_fitness_profile.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/007_workout_templates.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/008_meal_planning.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/009_training_programs.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/010_calendar_training_links.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/011_calendar_workout_history.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/012_nutrition_shopping_lists.sql

    echo "Granting privileges to app user ..."
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql \
    -h localhost \
    -U "$DB_ADMIN" \
    -d "$DB_NAME" \
    -v ON_ERROR_STOP=1 <<SQL
GRANT USAGE ON SCHEMA public TO "$DB_USER";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "$DB_USER";
GRANT EXECUTE ON FUNCTION lumio_login(TEXT, TEXT) TO "$DB_USER";
GRANT EXECUTE ON FUNCTION lumio_get_credentials(TEXT) TO "$DB_USER";
GRANT EXECUTE ON FUNCTION lumio_set_password(TEXT, TEXT) TO "$DB_USER";
GRANT EXECUTE ON FUNCTION lumio_register(TEXT, TEXT, TEXT) TO "$DB_USER";
SQL

    echo "Stopping temporary PostgreSQL server ..."

    su postgres -c "pg_ctl -D /var/lib/postgresql/data -m fast -w stop"
else
    # Existing volumes also need additive migrations. Use a temporary local server.
    su postgres -c "pg_ctl -D /var/lib/postgresql/data -o '-c listen_addresses=localhost' -w start"
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/001_assistant.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/002_fitness_nutrition.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/003_fitness_food_library.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/004_food_provider_sources.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/005_workout_tracking.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/006_fitness_profile.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/007_workout_templates.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/008_meal_planning.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/009_training_programs.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/010_calendar_training_links.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/011_calendar_workout_history.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 -f /postgresql/migrations/012_nutrition_shopping_lists.sql
    PGPASSWORD="$DB_ADMIN_PASSWORD" psql -h localhost -U "$DB_ADMIN" -d "$DB_NAME" -v ON_ERROR_STOP=1 <<SQL
GRANT SELECT, INSERT, UPDATE, DELETE ON agent_plans TO "$DB_USER";
GRANT SELECT, INSERT, UPDATE, DELETE ON nutrition_goals, meal_entries, workout_sessions TO "$DB_USER";
GRANT SELECT, INSERT, UPDATE, DELETE ON fitness_foods TO "$DB_USER";
GRANT SELECT, INSERT, UPDATE, DELETE ON exercises, workout_exercises, workout_sets TO "$DB_USER";
GRANT SELECT, INSERT, UPDATE, DELETE ON fitness_profiles TO "$DB_USER";
SQL
    su postgres -c "pg_ctl -D /var/lib/postgresql/data -m fast -w stop"
fi

sed -i "s/^#listen_addresses =.*/listen_addresses = '*'/" /var/lib/postgresql/data/postgresql.conf
echo "host all all 0.0.0.0/0 scram-sha-256" >> /var/lib/postgresql/data/pg_hba.conf
echo "host all all ::/0 scram-sha-256" >> /var/lib/postgresql/data/pg_hba.conf

echo "Starting PostgreSQL ..."

exec su postgres -c "postgres -D /var/lib/postgresql/data"
