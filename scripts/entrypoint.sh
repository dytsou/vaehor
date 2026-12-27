#!/bin/sh
set -e
if [ -n "$DATABASE_URL" ]; then
  echo "Checking database existence..."
  DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\).*/\1/p' | cut -d/ -f1)
  DB_USER=$(echo $DATABASE_URL | sed -n 's/.*\/\/\([^:]*\).*/\1/p')
  DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p' | rev | cut -d/ -f1 | rev)
  DB_PASS=$(echo $DATABASE_URL | sed -n 's/.*:\([^@]*\)@.*/\1/p')

  echo "Waiting for postgres to be ready..."
  until PGPASSWORD=$DB_PASS psql -h "$DB_HOST" -U "$DB_USER" -d postgres -c '\q' 2>/dev/null; do sleep 1; done

  echo "Ensuring database $DB_NAME exists..."
  DB_EXISTS=$(PGPASSWORD=$DB_PASS psql -h "$DB_HOST" -U "$DB_USER" -d postgres \
    -tAc "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'" \
    2>/dev/null || echo "0")
  if [ "$DB_EXISTS" != "1" ]; then
    echo "Creating database $DB_NAME..."
    PGPASSWORD=$DB_PASS psql -h "$DB_HOST" -U "$DB_USER" -d postgres \
      -c "CREATE DATABASE \"$DB_NAME\"" || echo "Database may already exist"
  fi
fi
# Apply committed migrations only (never `db push`/`db update` in production).
# A failed migration must stop the container: serving against an unmigrated
# schema is worse than not starting. Subshell keeps the cd local.
echo "Running database migrations..."
(cd "${MIGRATE_DIR:-/app/migrate}" && ./node_modules/.bin/prisma db migrate --no-advance-ref)
exec "$@"
