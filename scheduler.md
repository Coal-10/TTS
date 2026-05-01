# Tank Transfer Schedule — Scheduler Context

> This document defines the design decisions, behavioral rules, and structural boundaries for the `Scheduler` class. All decisions herein are **non-negotiable axioms**. The AI assistant's role is to implement within this structure — not to redesign it.
>
> Read `CONTEXT.md` first. This document extends it.

---

## Role of the Scheduler

The Scheduler is a **service class** — a pure coordinator. It does not hold state. It receives IDs, fetches what it needs, performs operations, commits changes, and returns structured results.

It is the **only** place in the codebase that orchestrates multi-model operations. Business logic that touches more than one model belongs here, not scattered across Tank, Pipeline, or Transfer.

---

## What Scheduler Does NOT Do

- It does not hold lists of tanks, pipelines, or transfers in memory
- It does not own domain logic that belongs to a single model (e.g. `can_transfer()` lives on Tank)
- It does not silently fail — every operation returns a structured result
- It does not auto-reroute after a discard — human decision is always required for rerouting

---

## Data Access Pattern

Scheduler accesses models via **class methods on the model itself**, not raw ORM queries.

```python
# Correct — Scheduler asks Tank to fetch itself
tank = Tank.get(tank_id)

# Incorrect — Scheduler should not own query logic
tank = db.query(Tank).filter(Tank.id == tank_id).first()
```

Each model (`Tank`, `Pipeline`, `Transfer`) is responsible for its own retrieval logic via classmethods. Scheduler stays clean of ORM syntax.

---

## Core Operations

### `execute_transfer(transfer_id, executed_date=None)`

Executes a scheduled transfer.

**Behavior:**
- Fetches Transfer by ID
- Fetches source Tank via the Transfer's Pipeline route
- Calls `tank.can_transfer()` — if False, returns structured failure result (does not raise)
- If valid: sets `Transfer.executed_date` to `executed_date` or today's date if not provided, sets `Transfer.status` to `completed`
- Increments `tank.transfers_used` on the **source tank**
- Returns a structured result

**`executed_date` rule:** Optional parameter, defaults to today. Accepts an explicit date to support logging transfers after the fact — facility staff may not log in real time.

**Guard behavior:** Scheduler checks `can_transfer()` explicitly before executing. It does not rely on an exception from the model. Failure returns a result object, not a raised exception, so the web layer can handle it cleanly.

---

### `cancel_transfer(transfer_id)`

Cancels a scheduled transfer that has not yet been executed.

**Behavior:**
- Fetches Transfer by ID
- If `Transfer.status` is `completed`, returns structured failure — cannot cancel an executed transfer
- If `Transfer.status` is `scheduled`: sets status to `cancelled`, decrements `transfers_used` on the source tank
- Returns a structured result

**Decrement rule:** `transfers_used` is only decremented if the transfer was in `scheduled` status. Completed transfers are historical and immutable.

---

### `discard_tank(tank_id, auto_cancel_transfers=False)`

Handles the full discard sequence for a tank mid-pipeline.

**Behavior:**
1. Fetches Tank by ID
2. Sets `Tank.status` to `maintenance`
3. Fetches all Pipeline records where `source_tank_id` or `target_tank_id` matches — sets each to `active = False`
4. Resets `Tank.transfers_used` to 0
5. Fetches all `scheduled` Transfers attached to the tank's pipelines
   - If `auto_cancel_transfers=True`: cancels them, populates `cancelled_transfers` in result
   - If `auto_cancel_transfers=False`: leaves them untouched, populates `pending_transfers` in result for human decision
6. Returns a structured result

**Human decision required:** Scheduler never reroutes automatically. Deactivated pipelines and pending transfers are surfaced to the caller. A human creates new Pipeline entries to restore routing.

---

## Structured Result Pattern

All Scheduler operations return a consistent result structure. Do not use raw exceptions as control flow for expected business conditions.

```python
# Example shape — exact implementation TBD by developer
{
    "success": True | False,
    "reason": str | None,          # human-readable explanation on failure
    "data": { ... }                # operation-specific payload
}
```

**`discard_tank` data payload:**
```python
{
    "deactivated_pipelines": [...],   # always populated
    "cancelled_transfers": [...],     # populated if auto_cancel_transfers=True
    "pending_transfers": [...]        # populated if auto_cancel_transfers=False
}
```

**`execute_transfer` data payload:**
```python
{
    "transfer": ...,      # the executed Transfer record
    "tank": ...,          # the updated source Tank record
}
```

---

## `can_transfer()` — Lives on Tank, Called by Scheduler

This is a Tank method, not a Scheduler method. Defined here for clarity on how Scheduler uses it.

```python
# Tank method — Scheduler calls this, does not reimplement it
tank.can_transfer()  # returns True if status is available AND transfers_used < max_transfers
```

Scheduler checks this before executing. If False, it returns a structured failure with a `reason` explaining which condition failed.

---

## Scope Boundaries

### In Scope
- Coordinating execute, cancel, and discard operations across Tank, Pipeline, Transfer
- Enforcing transfer eligibility via `can_transfer()`
- Returning structured results for all operations
- Surfacing deactivated pipelines and pending transfers after a discard

### Explicitly Out of Scope
- Automatic rerouting after discard
- Scheduling logic (deciding *when* transfers should occur — that is a future concern)
- Notification or alerting on discard events
- Bulk operations across multiple tanks simultaneously

---

## Open Questions (Developer Decides)

> Do not assume answers to these. Surface them for developer decision when relevant.

- [ ] What is the exact implementation of the structured result — a dict, a dataclass, a named tuple?
- [ ] Should `discard_tank()` also handle tanks that are `target` of a pipeline, or only `source`? Both are implemented above but confirm intent.
- [ ] If `can_transfer()` fails because status is `cleaning` vs `transfers_used` exhausted, should the failure `reason` distinguish between them?
- [ ] Should `execute_transfer()` validate that `executed_date` is not in the future?