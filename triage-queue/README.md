# Triage Queue

Node.js 22+ / Express 5 / Homebrew MySQL backend for the attached HLD.

## Local setup

```sh
npm install
# On a fresh checkout only, copy .env.example to .env.
npm run start:dev
```

Open http://localhost:5000, sign in, and select **Live API** to use MySQL.

With `MYSQL_LOCAL=1` (configured in `.env`), `start:dev` automatically starts the installed Homebrew MySQL binary, creates `triage_queue`, initializes the schema, seeds a developer and sprint, and runs the UI/API with nodemon. Verified with Homebrew MySQL **26.7.0**. No Docker or MySQL download is needed.

Project database files persist in `.local-mysql/data` (ignored by Git). The old Homebrew data directory `/opt/homebrew/var/mysql` is left untouched. This avoids asking the new server to open incompatible 9.4.0 files. It does not migrate the old databases. Initialization follows [MySQL's data directory instructions](https://dev.mysql.com/doc/refman/26.7/en/data-directory-initialization.html).

Local MySQL listens on `127.0.0.1:3306`; the API listens on `127.0.0.1:5000`. The project instance uses the local root account with an empty password, matching `.env`, and binds only to loopback. It is a development setup. Do not start the Homebrew service against its incompatible old data directory.

```sh
npm run db:start # start/check project MySQL and initialize schema/seed
npm run db:stop  # stop only the project instance; preserve all data
npm start        # UI/API without nodemon; database must already be running
```

MySQL stays running when you stop nodemon. A later `start:dev` reuses it. After a reboot, `start:dev` starts it again. The launcher checks the server's data directory and refuses to modify a different instance on the configured port. If necessary, change `DB_PORT` to a free port. `MYSQLD_PATH` optionally overrides the binary located through `brew --prefix mysql`.

For a separately managed MySQL server, set `MYSQL_LOCAL=0` and configure the `DB_*` settings. Create the database and run `npm run db:setup` and `npm run db:seed` yourself. The schema script is repeatable but does not migrate existing table definitions.

## API

| Method | Path                                    | Purpose                                        |
| ------ | --------------------------------------- | ---------------------------------------------- |
| POST   | `/issues`                               | Report a bug                                   |
| GET    | `/issues?status=open&limit=50&offset=0` | Triage queue; status can also be `triaged`     |
| GET    | `/sprints/:id/issues`                   | Sprint issues including assignee names         |
| PATCH  | `/issues/:id/triage`                    | Assign an active developer and existing sprint |
| GET    | `/team-members`                         | Active developer options                       |
| GET    | `/sprints`                              | Sprint options                                 |
| GET    | `/api/health`                           | Database readiness (200 or 503)                |

```sh
curl -X POST http://localhost:5000/issues \
  -H 'Content-Type: application/json' \
  -d '{"title":"Login fails","description":"Submit valid credentials; an error appears.","priority":"high"}'

curl http://localhost:5000/team-members
curl http://localhost:5000/sprints

# Replace these IDs with the IDs returned by your API.
curl -X PATCH http://localhost:5000/issues/1/triage \
  -H 'Content-Type: application/json' \
  -d '{"assignee_id":1,"sprint_id":1}'

curl http://localhost:5000/sprints/1/issues
```

Issue priorities: `low`, `medium` (default), `high`, `critical`. New issues start `open`; triaging atomically sets both IDs and status `triaged`. Reassignment is allowed. Invalid input returns 400, missing issue/sprint resources return 404. Lists return JSON arrays; issue lists support `limit` (1–100) and `offset` (default 0).

`team_members`, `sprints`, and `issues` use InnoDB foreign keys and indexed issue filters. Assignment runs in a transaction with row locks. SQL values are parameterized. Seed data includes a demo developer and a 14-day sprint and is intended for local development.

## Verification

```sh
npm test
npm run test:integration # requires schema and demo seed; cleans up its temporary issue
curl http://localhost:5000/api/health
```

Automated tests exercise validation, parameterized issue creation, rollback/release on invalid assignment, and health-check failure handling using a database test double. They require permission to bind a local HTTP port. A running MySQL server is required for actual schema/API integration verification.

The UI is served at `/` by the main API. Static role authentication is provided for local demonstrations.

## Demo UI

Run `npm run demo` and open http://localhost:5173. No database is required. The UI provides issue reporting, a searchable triage queue, assignment dialogs, and a sprint board grouped by priority. Demo changes persist in browser localStorage; **Reset demo** restores the sample data.

For real data, start the main API with `npm start`, open http://localhost:5000, and select **Live API**. The standalone demo server does not provide live API access. Demo mode is clearly labeled and never writes to MySQL. The UI uses the existing issue, member, and sprint endpoints.

## Sign-in and roles

| Role      | Default static password | Access                                         |
| --------- | ----------------------- | ---------------------------------------------- |
| QA        | `QaDemo123!`            | Report bugs and read the queue / board         |
| Lead      | `LeadDemo123!`          | Review, assign and reassign bugs (no creation) |
| Developer | `DevDemo123!`           | Read their assigned issues                     |

Select the role on the login page. Both servers use server-validated passwords and an eight-hour HttpOnly, SameSite=Strict session cookie. Signing out invalidates the session; restarting the server signs everyone out. Passwords can be overridden with `QA_PASSWORD`, `LEAD_PASSWORD`, and `DEVELOPER_PASSWORD` in `.env`. Login is limited to ten failed attempts per minute per IP.

Live API permissions are enforced on the server. Developer queries resolve the active team member using `DEVELOPER_EMAIL` (default: the seeded `developer@example.test`). In the demo, the developer is Alex Kim (member 1). Demo records remain editable browser-local sample data; they are not a secure shared database. All three roles share that browser's demo dataset so you can switch roles to demonstrate the workflow.

API clients must POST `{ "role": "lead", "password": "LeadDemo123!" }` to `/auth/login` and retain the returned cookie for subsequent requests. Use `/auth/me` for session status and POST `/auth/logout` to sign out. Existing curl examples require that cookie (`-b cookies.txt` after login with `-c cookies.txt`).

## Code formatting

```sh
npm run format       # format supported source and documentation files
npm run format:check # check formatting without writing files
```

Prettier uses two-space indentation, single quotes in JavaScript, semicolons, and a 100-character print width. Local database files, environment files, dependencies, logs, coverage, and the generated lockfile are excluded. SQL files are not formatted by core Prettier.
