# Tank Transfer Schedule — Project Context

> This document defines the architectural decisions, data model, and scope boundaries for the Tank Transfer Schedule project. All design decisions herein are **non-negotiable axioms**. The AI assistant's role is to work within this structure — not to redesign it.

---

## Project Overview

A scheduling tool for a production algae facility to manage tank-to-tank inoculation transfers. The system tracks tank state, valid transfer routes (pipelines), and scheduled/executed transfer events.

**This system does NOT track actual algae growth.** Growth duration is metadata used by the scheduler only.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Language | Python |
| Database | PostgreSQL |
| Frontend | Simple web UI (TBD) |
| Infrastructure | Fully containerized (Docker) |

**Learning intent:** This project is being built OOP-first. Class design drives the DB schema — not the other way around. The developer is strengthening Python OOP skills. AI assistance should support implementation, not replace design decisions.

---

## Core Data Models

There are exactly **three core models**. Do not propose additional models without explicit developer approval.

### 1. `Tank`

Represents a physical tank in the facility.

**Attributes:**
- `id` — primary key
- `name` — human-readable identifier
- `capacity` — physical volume/size of the tank
- `max_transfers` — maximum number of times this tank can donate culture before requiring a full empty/reset
- `transfers_used` — current count of outgoing transfers; owned by Tank, not derived. **Resets on discard or empty event.**
- `growth_duration` — number of days culture must grow before this tank is transfer-ready (scheduler metadata only)
- `status` — enum: `available`, `cleaning`, `maintenance`

**Rules:**
- `transfers_used` is incremented on each outgoing transfer execution
- `transfers_used` is reset when a tank is discarded or emptied
- Tank does **not** own transfer percentage logic — that belongs to `Transfer`
- Tank does **not** hold a direct reference to next tanks — routing belongs to `Pipeline`

---

### 2. `Pipeline`

Represents a valid, configured transfer route between two tanks. This is a **separate join-like model**, not a self-referential field on Tank. It exists because one tank can inoculate multiple tanks of the same type, and routes may carry default behavior.

**Attributes:**
- `id` — primary key
- `source_tank_id` — FK to Tank
- `target_tank_id` — FK to Tank
- `default_transfer_percentage` — the expected percentage of source volume used in this route (overridable per Transfer)
- `active` — boolean; deactivating a route is preferred over deleting it when a tank is discarded

**Rules:**
- One source tank may have multiple Pipeline entries (one-to-many routes)
- Deactivating a Pipeline surfaces a scheduling gap for **human decision** — the system does not auto-reroute
- Pipeline defines what is *possible*; Transfer defines what *happened or is scheduled*

---

### 3. `Transfer`

Represents a single transfer event — either scheduled or executed.

**Attributes:**
- `id` — primary key
- `pipeline_id` — FK to Pipeline (defines the route taken)
- `transfer_percentage` — actual percentage transferred (may differ from Pipeline default)
- `scheduled_date` — when the transfer is planned
- `executed_date` — when the transfer actually occurred (nullable until executed)
- `status` — enum: `scheduled`, `completed`, `cancelled`

**Rules:**
- Transfer owns the percentage — Tank and Pipeline do not calculate or enforce it
- Transfer records are **historical** — they are not deleted when a tank is discarded
- `transfers_used` on Tank is the operational counter; Transfer records are the audit trail

---

## Dynamic Rescheduling Behavior

When a tank mid-pipeline is discarded:

1. Set tank `status` to `maintenance`
2. Set all associated Pipeline routes to `active = False`
3. The scheduler surfaces the broken routes as gaps requiring human intervention
4. The human creates new Pipeline entries to reroute
5. `transfers_used` on the discarded tank is reset
6. The schedule rebuilds forward from the new configuration

**The system does not auto-heal.** Human decision is required to reroute after a discard event.

---

## Scope Boundaries

### In Scope
- Tank state management
- Pipeline route configuration
- Transfer scheduling and execution tracking
- Dynamic rescheduling support after discard events
- Simple web UI for viewing and managing schedules

### Explicitly Out of Scope
- Actual algae growth tracking or biological metrics
- Automated rerouting without human approval
- Notifications or alerting system
- Mobile interface
- Multi-facility support

---

## Development Approach

- **OOP-first:** Define classes with full behavior before mapping to DB schema
- **Start with `Tank` class** — it is the foundational domain object
- PostgreSQL schema is derived from the class design, not the other way around
- Containerized from the start — no local-only dependencies
- AI assistance operates within defined model boundaries; new models or attributes require developer approval before implementation

---

## Open Questions (Developer Decides)

> These items are intentionally unresolved. Do not assume answers — surface them for developer decision.

- [ ] What triggers an "empty" event on a tank — manual action, scheduled event, or transfer count reaching `max_transfers`?
- [ ] Should `Transfer.status` of `cancelled` decrement `transfers_used` on the source tank?
- [ ] Web UI framework preference (Flask, FastAPI + HTMX, etc.)
- [ ] Authentication requirements for the web UI