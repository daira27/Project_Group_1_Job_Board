# CS312 Job Board

The local app uses React and Vite on port **5173**, Express on **3000**, and Homebrew PostgreSQL 17 on **5433**. Use Node.js 22.12 or newer.

## Start the local app

Start the existing PostgreSQL 17 service and check its listener. This project uses port 5433 because PostgreSQL 18 previously occupied port 5432 on the development machine.

```sh
brew services start postgresql@17
pg_isready -h localhost -p 5433
```

If your PostgreSQL 17 installation still uses 5432, confirm its active configuration and set `port = 5433` in the PostgreSQL 17 data directory’s `postgresql.conf`. Then run `brew services restart postgresql@17` and repeat the readiness check. The default Homebrew data directory is `$(brew --prefix)/var/postgresql@17`.

In a backend terminal, run the following from the repository root.

```sh
cd backend
npm ci
cp -n .env.example .env
openssl rand -hex 32
```

Set the generated value as `JWT_SECRET` in `backend/.env`. Configure the existing local PostgreSQL credentials and use `PGHOST=localhost`, `PGPORT=5433`, `PGDATABASE=job_board`, and `PORT=3000`. With `DATABASE_URL`, include port 5433 in the URL. For a fresh setup or a database that still needs the Phase 2 migration, follow the backup and migration instructions in the [backend README](backend/README.md).

```sh
npm start
```

In a second terminal, run the following from the repository root.

```sh
cd frontend
npm ci
npm run dev -- --host localhost --port 5173 --strictPort
```

Open [the job board](http://localhost:5173). To check PostgreSQL through Express and Vite, run `curl --fail-with-body http://localhost:5173/api/health`. The frontend uses the Vite proxy by default. In a deployment, route `/api` to Express or set `VITE_API_BASE_URL` at build time.

## Run tests and build

```sh
cd backend
npm test
createdb -h localhost -p 5433 -U postgres job_board_test
TEST_DATABASE_URL='postgresql://postgres@localhost:5433/job_board_test' npm test
cd ../frontend
npm run build
```

Replace `postgres` with your local PostgreSQL username. The optional integration suite uses a dedicated `_test` database. The frontend has no configured automated test command.

- [Phase 2 API and demo credentials](backend/docs/phase2-api.md)
- [Phase 2 completion and screenshot checklist](backend/docs/phase2-report.md)
- [Phase 2 development log](backend/docs/phase2-development-log.md)
