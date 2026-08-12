#!/usr/bin/env bash
#
# Create the PostgreSQL role and database for the Insurance Management Platform.
#
#   ./setup_postgres.sh              # uses the defaults below
#   DB_PASS=my-secret ./setup_postgres.sh
#
# Needs sudo because the postgres superuser is reachable only via peer
# authentication on a default Ubuntu/Debian install.

set -euo pipefail

DB_NAME="${DB_NAME:-insurance_db}"
DB_USER="${DB_USER:-insurance_user}"
DB_PASS="${DB_PASS:-insurance_pass}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"

echo "Setting up PostgreSQL"
echo "  database : $DB_NAME"
echo "  role     : $DB_USER"
echo

if ! command -v psql >/dev/null 2>&1; then
  echo "psql not found. Install PostgreSQL first:" >&2
  echo "  sudo apt install postgresql postgresql-contrib" >&2
  exit 1
fi

if ! pg_isready -q; then
  echo "PostgreSQL is not accepting connections. Start it with:" >&2
  echo "  sudo systemctl start postgresql" >&2
  exit 1
fi

# Create the role if it does not exist, then (re)set its password.
sudo -u postgres psql -v ON_ERROR_STOP=1 <<SQL
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${DB_USER}') THEN
    CREATE ROLE ${DB_USER} LOGIN PASSWORD '${DB_PASS}';
    RAISE NOTICE 'Created role ${DB_USER}';
  ELSE
    ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}';
    RAISE NOTICE 'Role ${DB_USER} already existed; password updated';
  END IF;
END
\$\$;
SQL

# CREATE DATABASE cannot run inside a DO block, so check separately.
if sudo -u postgres psql -tAc \
    "SELECT 1 FROM pg_database WHERE datname = '${DB_NAME}'" | grep -q 1; then
  echo "Database ${DB_NAME} already exists."
else
  sudo -u postgres createdb -O "${DB_USER}" "${DB_NAME}"
  echo "Created database ${DB_NAME}."
fi

sudo -u postgres psql -v ON_ERROR_STOP=1 -d "${DB_NAME}" <<SQL
GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};
GRANT ALL ON SCHEMA public TO ${DB_USER};
SQL

URL="postgresql://${DB_USER}:${DB_PASS}@${DB_HOST}:${DB_PORT}/${DB_NAME}"

echo
echo "Done. Add this line to backend/.env:"
echo
echo "  DATABASE_URL=${URL}"
echo
echo "Then create the tables and demo data:"
echo
echo "  flask --app app db upgrade"
echo "  python seed.py"
