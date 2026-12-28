# AGENTS.md

Guidance for AI coding agents (and humans) working in this repo.

## What this is

eBirdCBC helps Christmas Bird Count compilers turn many small eBird checklists
into a count total without double counting. A compiler imports an eBird trip
report, sees every checklist's GPS track on a map, puts each species
observation into a "group" (observations in the same group are the same
birds), then downloads a CSV summary.

```
ebirdcbc-backend/    FastAPI + SQLModel (Postgres on Supabase), Playwright scraping
ebirdcbc-frontend/   Next.js (App Router), React, deck.gl + MapLibre, Tailwind + daisyUI
dev.sh               Starts both for local development
```

## Running locally

```sh
./dev.sh        # backend on :8000 (docs at /docs), frontend on :3000; Ctrl+C stops both
```

`dev.sh` syncs dependencies, installs Playwright's Chromium, and points the
frontend at the local backend (overriding `NEXT_PUBLIC_SERVER_URL` from
`.env.local`).

### Backend (run from `ebirdcbc-backend/`)

```sh
uv run --env-file .env fastapi dev main.py   # dev server
uv run pytest                                # tests: in-memory SQLite, no network
uv run ruff check --fix . && uv run ruff format .
uv run pyrefly check                         # type check
```

### Frontend (run from `ebirdcbc-frontend/`)

```sh
yarn dev
yarn typecheck && yarn lint && yarn build
yarn format                                  # prettier
```

Before finishing a change, run the checks for every side you touched:
backend `pytest`, `ruff check`, `ruff format --check`, `pyrefly check`;
frontend `typecheck`, `lint`, `build`.

## Environment variables

Backend, in `ebirdcbc-backend/.env`. Read in `lib/config.py`; the app refuses
to start if a required one is missing:

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` (or legacy `SUPABASE_URL`) | yes | Postgres URL. `postgresql://` uses psycopg 3 (SQLAlchemy 2.1 default). |
| `SECRET_KEY` | yes | Must be a Fernet key. It signs login JWTs **and** encrypts stored eBird passwords, so changing it logs everyone out and makes saved eBird passwords undecryptable. |
| `EBIRD_API_KEY` | yes | eBird API 2.0 key. |
| `CORS_ORIGINS` | no | Comma separated. Usually unnecessary, see below. |

Frontend, in `ebirdcbc-frontend/.env.local`: `NEXT_PUBLIC_SERVER_URL` (backend
URL) and `NEXT_PUBLIC_MAPBOX_TOKEN` (actually a **MapTiler** key; the name is
historical).

Never commit `.env` files or print their values.

## Architecture notes

- **Request path.** The browser never calls the backend directly. Client code
  calls `postServerRequest` / `getServerRequest` in
  `src/networking/server_requests.ts`, which POST to Next API routes
  (`src/app/api/*`). Those forward to the backend through
  `src/networking/proxy.ts`, keeping the backend's status code. Build query
  strings with `withQuery()` so values are URL-encoded.
- **Auth.** OAuth2 password flow → JWT (7 day expiry) stored in
  `localStorage` (`TOKEN_KEY`). `Auth.tsx` re-validates on every route change
  and redirects to `/login` or `/choose-project`. The selected project also
  lives in `localStorage`; read it reactively with `useCurrentProject()`.
- **Authorization.** Project membership is the JSON list
  `users.allowed_project_ids`. Every project-scoped endpoint takes
  `project_id: AuthorizedProjectId`. Any query that touches a row by id must
  also filter by that project (see `db.update_species_group`), or a member of
  one project can modify another.
- **Never send the eBird password to the client.** Endpoints return
  `ProjectResponse`, never the `Project` table model.
- **Groups.** `Species.group_number`: observations sharing a group are the same
  birds. `-1` (`DO_NOT_COUNT_GROUP`) excludes an observation. A checklist's
  observation can be **split into parts** (`/split_species`, undone with
  `/merge_species`): several `Species` rows with the same checklist and
  species code, each in its own group, e.g. 2 new kestrels + 1 also seen on
  another checklist. The summary therefore sums counts per (species, group,
  checklist), takes the max per (species, group), and sums across groups.
  `getTotalForSpecies` in `src/components/map/parts.ts` mirrors this rule;
  keep the two in sync. New checklists and new parts get
  `db.next_group_number` (one past the highest group in the project), so group
  0 and groups above 10 exist.
- **Importing a trip report** (`/add_trip_report`) runs as a FastAPI
  background task: Playwright scrapes the trip report's checklist ids, logs in
  to eBird as the project's eBird user to scrape GPS tracks (only the owner can
  see them), then fetches each checklist from the eBird API with `httpx` and
  saves it with its species in one transaction. Checklists already in the
  project are skipped. Failures are logged, not reported to the client.
- **eBird's bot protection.** ebird.org is behind Anubis, which rejects
  headless Chromium. `lib/browser.py`'s `ebird_page()` opens a real (headed)
  Chromium window, minimized, and `wait_for_bot_check()` waits for the
  challenge to pass. That needs a display: on a Linux server run the backend
  under `xvfb-run`. Don't switch back to headless, and don't fake the user
  agent or fingerprint to get around the check.
- **Taxonomy.** `data/eBird_taxonomy_v2024.csv` supplies common names and
  taxonomic order. Species codes missing from it are kept, named by their
  code and sorted last.
- **Schema.** There are no migrations: tables live in Supabase and must match
  `lib/models.py`. If you change a table model, say so explicitly, because
  someone has to alter the real database. Tests build the schema with
  `SQLModel.metadata.create_all` on SQLite.

## Conventions and gotchas

- **Backend import root is `ebirdcbc-backend/`.** Run commands from there and
  import as `from lib.x import y`; modules inside `lib/` use relative imports.
  Don't add an `__init__.py` to `ebirdcbc-backend/`: the hyphenated directory
  name can't be a package, and it breaks Pyrefly.
- Database access goes through `CBCDB` methods in `lib/db.py`, which return
  `None`/`False` for missing rows. Route handlers choose the HTTP status;
  don't raise `HTTPException` from `lib/`.
- Route handlers that only do database work are plain `def` (FastAPI runs
  them in a thread pool). Use `async def` only where you `await`, and wrap
  blocking database calls in `asyncio.to_thread` inside async code.
- The eBird scraping in `lib/get_track.py` and `lib/trip_report.py` depends on
  eBird's HTML. Trip reports are public, but tracks can't be tested without
  real eBird credentials. Change it
  carefully and say that it is untested.
- Frontend uses Next 16, React 19, Tailwind 4 (configured in
  `src/app/globals.css`, with no `tailwind.config`), daisyUI 5 (no
  `form-control`, `label-text` or `input-bordered`; use theme colors such as
  `btn-primary` and `bg-base-200`, not hardcoded grays, so dark mode stays
  readable), and deck.gl 10. The React Compiler lint rules forbid calling
  `setState` synchronously in an effect.
- **Map setup.** react-map-gl's `<Map>` owns the camera, and deck.gl draws on
  it as an overlay through `DeckGL` from `@deck.gl/react/maplibre` with
  `map={mapRef}`. deck.gl 10's `DeckGL` accepts only deck.gl elements as
  children, so keep HTML (like the popup dialogs) outside it.
- **MapLibre worker.** MapLibre 6 can't find its web worker once bundled.
  `scripts/copy-maplibre-worker.mjs` copies it to `public/` before `dev` and
  `build`, and `src/components/map/maplibre.ts` calls `setWorkerUrl`. Import
  maplibre through that module. Read Next's own notes in
  `ebirdcbc-frontend/AGENTS.md`, which `next dev` regenerates.
- Location names and comments come from eBird users: render them as text,
  never as HTML (e.g. deck.gl tooltips use `text`, not `html`).
- Prettier style for the frontend: no semicolons, single quotes, JSX single
  quotes.
