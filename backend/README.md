# Job Board backend

Requires Node.js 22 or newer, npm, PostgreSQL, and the `psql` and `createdb` command-line tools. Run the commands below from `backend/`.

## Configure the backend

The local project uses Homebrew PostgreSQL 17 on port 5433 and Express on port 3000. PostgreSQL 18 previously occupied port 5432 on the development machine. See the [project README](../README.md) for database service and Vite startup.

```sh
cd backend
npm ci
cp -n .env.example .env
openssl rand -hex 32
```

Save the generated value as `JWT_SECRET` in `.env`. Configure the PostgreSQL connection for your local database.

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port, defaults to `3000`. |
| `DATABASE_URL` | PostgreSQL connection URL. |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Individual connection settings when using discrete fields. |
| `PGSSL` | Defaults to local non-SSL operation. Set to `true` if required by your PostgreSQL provider. |
| `JWT_SECRET` | Server-only signing key. Generate a unique random value for each environment. |
| `JWT_EXPIRES_IN` | Token lifetime, defaults to `1h`. Include an explicit unit, such as `30m`. |
| `TEST_DATABASE_URL` | Dedicated PostgreSQL test database URL. The database name must end in `_test`. |

## Initialize or upgrade PostgreSQL

For a fresh local database, substitute your PostgreSQL username and password in the example URL. PostgreSQL may prompt for a password if required. Use the same target in `.env`.

```sh
export JOB_BOARD_DB_URL='postgresql://postgres@localhost:5433/job_board'
createdb -h localhost -p 5433 -U postgres job_board
psql "$JOB_BOARD_DB_URL" -v ON_ERROR_STOP=1 -f database/schema.sql
psql "$JOB_BOARD_DB_URL" -v ON_ERROR_STOP=1 -f database/migrations/001_phase2.sql
# Optional Phase 1 sample listings on a fresh local database
psql "$JOB_BOARD_DB_URL" -v ON_ERROR_STOP=1 -f database/seed.sql
```

For an existing Phase 1 database, pause API writes, create a backup outside the repository, verify its table-of-contents listing, and apply only the migration. It is transactional and can be rerun. It preserves IDs, foreign keys, and rows, and maps the four legacy statuses to the three Phase 2 values.

```sh
JOB_BOARD_BACKUP_DIR=$(mktemp -d)
pg_dump --format=custom --file="$JOB_BOARD_BACKUP_DIR/job_board.dump" "$JOB_BOARD_DB_URL"
pg_restore --list "$JOB_BOARD_BACKUP_DIR/job_board.dump"
```

Confirm the backup listing includes the expected tables and table data, then run the migration.

```sh
psql "$JOB_BOARD_DB_URL" -v ON_ERROR_STOP=1 -f database/migrations/001_phase2.sql
```

If the case-insensitive email index fails, the transaction rolls back. Identify the conflicting addresses with this query and resolve them with the account owners before retrying.

```sql
SELECT lower(email), array_agg(id ORDER BY id)
FROM users GROUP BY lower(email) HAVING count(*) > 1;
```

## Run locally

```sh
NODE_ENV=development npm run seed:demo
npm start
curl --fail-with-body http://localhost:3000/api/health
```

Use `npm run dev` to restart on code changes. Demo seeding is optional and intended for local development or test environments. It hashes passwords at runtime and leaves existing email matches intact. See the [API guide](docs/phase2-api.md) for demonstration credentials.

## Test

```sh
npm test
createdb -h localhost -p 5433 -U postgres job_board_test
TEST_DATABASE_URL='postgresql://postgres@localhost:5433/job_board_test' npm test
```

The mock HTTP tests need loopback access and run without PostgreSQL. The PostgreSQL suite skips when `TEST_DATABASE_URL` is unset. It requires permission to create a schema and runs the Phase 1 schema, seed, and Phase 2 migration in a randomly named schema inside the dedicated test database. Cleanup drops only that generated schema. Use a separate test database and account for integration testing.

[Phase 2 API guide](docs/phase2-api.md) · [Development log](docs/phase2-development-log.md)
