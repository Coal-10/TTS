# Tank Transfer Schedule (TTS)

A scheduling tool for a production algae facility to manage tank-to-tank
inoculation transfers. It tracks tank state, valid transfer routes
(pipelines), and scheduled/executed transfer events.

This system does **not** track actual algae growth — `growth_duration` is
scheduler metadata only.

**Using the app day to day, not developing it?** See the
[Operator's Guide](docs/user_guide.md) instead — this README is for
setting up and running the project.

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
scheduler.py            Scheduler service class — coordinates Tank/Pipeline/Transfer,
                          including the auto-scheduler proposal engine
db.py                    SQLAlchemy engine/session, init_db()
models/
  base.py                Declarative Base
  tank.py                Tank model + TankStatus/TankType enums
  pipeline.py             Pipeline model + routing rules
  transfer.py             Transfer model + TransferStatus enum
templates/
  base.html                Shared layout, nav, design tokens (fonts/colors)
  _macros.html             Shared SVG components (tank icon, pipe) used across pages
  dashboard.html           Facility overview
  pre_production.html      20L/PBR status board
  production.html          A→B→C lineage tree + month agenda
  schedule.html            Auto-scheduler overlay Gantt
  auto_scheduler.html      Proposal review (cards + lineage overlay tabs)
  tank_detail.html         Per-tank actions: schedule/split/reset/discard, pipeline creation
  tank_new.html            Tank creation form
tests/                   pytest suite (model + scheduler logic, no DB required)
scripts/
  demo_seed.py            Realistic seed data: full 20L→PBR→A→B→C pipeline
  run_schedule.py          Scripted walkthrough of a full scheduling lifecycle
docs/
  tank_types.md            Tank type table, routing rules, transfer percentages
  scheduler.md              Scheduler class contract
design/wireframes/        Source wireframes (Claude Design) the current UI implements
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
(historical) and scheduled (upcoming) transfers, plus one tank already in
`CLEANING` to exercise the "needs attention" UI.

Run it again any time to reset to a clean demo state — it clears all
existing Tank/Pipeline/Transfer rows first.

### 5. Run the app

```
python app.py
```

Visit `http://127.0.0.1:5000`.

---

## Pages

| Route | Purpose |
|---|---|
| `/` | Dashboard — tank status summary, upcoming transfers, needs-attention tanks |
| `/pre-production` | 20L + PBR status board, sorted by readiness |
| `/production` | A→B→C lineage tree with a month agenda alongside it |
| `/schedule` | Auto-scheduler overlay: donor tanks × a rolling day window, with real per-tank availability bands and proposed transfers overlaid |
| `/auto-scheduler` | Proposal review — card queue or full-facility lineage overlay, with a conflicts/blockers rail |
| `/tanks/<id>` | Tank detail — pipelines in/out, transfer history, and every per-tank action below |
| `/tanks/new` | Create a tank, prefilled with per-type defaults from `docs/tank_types.md` |

---

## Features

The facility can now be built up and operated entirely through the browser
— nothing requires editing `scripts/demo_seed.py` or a Python shell:

- **Tank creation** (`/tanks/new`) — pick a type, its documented defaults
  (capacity, `max_transfers`, `growth_duration`, `inter_transfer_wait`)
  prefill the form; every field stays overridable.
- **Pipeline creation** (tank detail page) — the target-tank dropdown is
  pre-filtered to valid routes for the source tank's type; `Pipeline.create`'s
  own routing validation is still the backstop if that's ever bypassed.
- **Schedule a transfer** (tank detail page) — per schedulable outgoing
  pipeline, calls `Scheduler.schedule_transfer` directly.
- **A→A split scheduling** (tank detail page) — appears once a tank has two
  active A→A pipelines; picks both target pipelines and a date, schedules
  both 50/50 transfers atomically via `Scheduler.schedule_split`.
- **Tank lifecycle actions** — reset works from any status: routine
  end-of-cycle (`CLEANING`), returning to service after a repair
  (`MAINTENANCE`, with a confirmation-free "return to service" button),
  or an early/emergency empty (`AVAILABLE`, with a confirm prompt). A
  discarded tank's pipelines stay deactivated on return — rerouting is
  still a separate, deliberate human decision.
- **Auto-scheduler engine** (`Scheduler.propose_transfers`) — for every
  active pipeline without an already-pending scheduled transfer, computes
  the earliest date its source tank's `inter_transfer_wait` and
  `growth_duration` actually allow, using the same checks
  `schedule_transfer` runs. Nothing is persisted; proposals are
  recomputed fresh on every visit. A tank with more ready routes than
  remaining capacity — or an A→A route with no pair to split with — is
  surfaced as a conflict for a human to resolve, never auto-picked.
  Accepting a proposal (individually or via "accept all") just posts to
  the same `schedule_transfer`/`schedule_split` routes a human would use
  manually.

Two real business rules are enforced in `Scheduler`, not just documented:
`growth_duration` (a tank can't donate until it's actually grown since its
last inoculation) and capacity (`transfers_used` increments — and a tank
enters `CLEANING` — only when a transfer actually **executes**, not when
it's merely scheduled; scheduling ahead of remaining capacity is allowed
and fails cleanly at execution time instead of being blocked upfront).

---

## Running tests

```
python -m pytest
```

The test suite (137 tests) exercises `Tank`, `Pipeline`, `Transfer`, and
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

Resolved since the original design docs were written — an "empty" event on
a tank is manual only (the reset action, from any status), never automatic
or time-based; that's a deliberate choice to keep a human in the loop
rather than let the system infer reality on its own.

Still open — the developer's call, not something to assume:

- Whether cancelling a transfer should be blocked once `executed_date` is close
- Web UI auth requirements (currently none)
- `Scheduler.schedule_split` doesn't check `is_wait_elapsed` the way
  `schedule_transfer` does — a pre-existing gap, not yet addressed
