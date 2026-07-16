# Tank Transfer Schedule (TTS)

A scheduling tool for a production algae facility to manage tank-to-tank
inoculation transfers. It tracks tank state, valid transfer routes
(pipelines), and scheduled/executed transfer events.

This system does **not** track actual algae growth — `growth_duration` is
scheduler metadata only.

For the full domain model and design rules, read, in order:

1. [`CLAUDE.md`](CLAUDE.md) — core data model (`Tank`, `Pipeline`, `Transfer`), scope boundaries
2. [`docs/tank_types.md`](docs/tank_types.md) — tank types, routing rules, transfer percentages
3. [`docs/scheduler.md`](docs/scheduler.md) — `Scheduler` service class contract

These documents are the source of truth for behavior. This README only
covers how to get the project running.

---

## Tech stack

| Layer | Technology |
|---|---|
| Language | Python 3.12 |
| Database | PostgreSQL 16 (via Docker) |
| ORM | SQLAlchemy 2.x |
| Web UI | Flask + Jinja |
| Tests | pytest |

---

## Project layout

```
app.py                 Flask web UI (routes, views)
scheduler.py            Scheduler service class — coordinates Tank/Pipeline/Transfer
db.py                    SQLAlchemy engine/session, init_db()
models/
  base.py                Declarative Base
  tank.py                Tank model + TankStatus/TankType enums
  pipeline.py             Pipeline model + routing rules
  transfer.py             Transfer model + TransferStatus enum
templates/               Jinja templates for the dashboard/schedule/tank views
tests/                   pytest suite (model + scheduler logic, no DB required)
scripts/
  demo_seed.py            Realistic seed data: full 20L→PBR→A→B→C pipeline
  run_schedule.py          Scripted walkthrough of a full scheduling lifecycle
docs/
  tank_types.md            Tank type table, routing rules, transfer percentages
  scheduler.md              Scheduler class contract
docker-compose.yml        Postgres 16 service
```

---

## Setup

### 1. Start Postgres

```
docker compose up -d db
```

This starts Postgres 16 on `localhost:5432` with credentials `tts`/`tts`,
database `tts` (see `docker-compose.yml`). Data persists in the
`tts_postgres_data` Docker volume across restarts.

### 2. Create a virtual environment and install dependencies

```
python -m venv .venv
```

Windows (PowerShell):
```
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

macOS/Linux:
```
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. Configure environment variables (optional)

`db.py` reads `DATABASE_URL` from the environment and falls back to
`postgresql://tts:tts@localhost:5432/tts`, which matches the default
`docker-compose.yml` credentials — so for local dev with the bundled
Postgres container, no `.env` setup is required. See
[`.env.example`](.env.example) if you need to point at a different database.

### 4. Create the schema and load demo data

```
python -m scripts.demo_seed
```

This creates all tables (via `init_db()`) and loads a realistic demo
dataset: a full `20L → PBR → A → B → C` pipeline with a mix of completed
(historical) and scheduled (upcoming) transfers, plus a couple of tanks
already in `CLEANING` to exercise the "needs attention" UI.

Run it again any time to reset to a clean demo state — it clears all
existing Tank/Pipeline/Transfer rows first.

### 5. Run the app

```
python app.py
```

Visit `http://127.0.0.1:5000`.

- `/` — dashboard: tank status summary, upcoming transfers, needs-attention tanks
- `/schedule` — Gantt-style weekly schedule view
- `/tanks/<id>` — tank detail: pipelines in/out, transfer history, execute/cancel/discard actions

---

## Running tests

```
python -m pytest
```

The test suite (109 tests) exercises `Tank`, `Pipeline`, `Transfer`, and
`Scheduler` logic directly against mocked/in-memory objects — it does
**not** require Postgres to be running.

---

## Other dev scripts

```
python -m scripts.run_schedule
```

A scripted, narrated walkthrough of a full tank lifecycle — inoculation,
inter-transfer wait enforcement, `CLEANING` transitions, resets, and an
invalid-route rejection — printed to stdout. Useful for sanity-checking
`Scheduler` behavior end-to-end without the web UI. It resets and reseeds
the database each time it's run.

---

## Known open decisions

These are intentionally unresolved — see the "Open Questions" sections in
[`CLAUDE.md`](CLAUDE.md) and [`docs/scheduler.md`](docs/scheduler.md) for
the full list. They're the developer's call, not something to assume:

- What triggers an "empty" event on a tank
- Whether cancelling a transfer should be blocked once `executed_date` is close
- Web UI auth requirements (currently none)
