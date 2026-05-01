# Tank Transfer Schedule — Tank Types & Routing Rules

> This document defines the tank type system, per-type defaults, and routing rules for the TTS scheduling tool. All decisions herein are **non-negotiable axioms**. The AI assistant's role is to implement within this structure — not to redesign it.
>
> Read `CLAUDE.md` first. This document extends it.

---

## Tank Types

There are exactly **five tank types**. A `TankType` enum is added to the `Tank` model.

| Type | Capacity | max_transfers | Initial growth | Inter-transfer wait |
|---|---|---|---|---|
| `TWENTY_L` | 20L | 4 (3 partial + 1 full) | 7 days | 7 days |
| `PBR` | 200L | 4 (3 partial + 1 full) | 28 days | 7 days |
| `A` | 2,000L | 1 then reset | 10 days | — |
| `B` | 5,000L | 3 (2 partial + 1 full) | 7 days | 4 days |
| `C` | 40,000L | — (terminal) | — | — |

**Transfer percentages by route:**

| Source type | Target type | Transfer % |
|---|---|---|
| 20L | PBR | 95% (19L) — final transfer 100% |
| 20L | A | 95% (19L) — final transfer 100% |
| PBR | A | 90% — final transfer 100% |
| A | B | 100% (full transfer, source resets) |
| A | A | 50% per target (split into 2 new A tanks) |
| B | C | 80% — final transfer 100% |

---

## Routing Rules

Valid source → target type connections. The system **enforces** these — a Pipeline with an invalid type pairing is rejected at creation time.

```
20L  →  PBR
20L  →  A
PBR  →  A
A    →  B
A    →  A
B    →  C
C    →  (terminal — never a source)
```

Any other pairing (e.g. B→A, PBR→B, C→anything) is invalid and must be rejected.

---

## Special Routing Requirements

### 20L → PBR
A PBR requires **2 × 20L tanks** to inoculate. This is modeled as:
- 2 separate Pipelines (one per 20L tank → same PBR)
- 2 separate scheduled Transfers
- No new model concept required — standard Pipeline/Transfer records

### 20L → A (bank)
A bank of **17 × 20L tanks** can inoculate one A tank directly. Same modeling approach:
- 17 separate Pipelines (one per 20L → same A tank)
- 17 scheduled Transfers

### A → A (split)
An A tank can inoculate **2 new A tanks simultaneously**, transferring 50% to each. The source A tank is **not consumed** — it stays active and resets after the split.

- Requires a dedicated Scheduler operation: `schedule_split(source_pipeline_id_1, source_pipeline_id_2, scheduled_date)`
- Both transfers are scheduled atomically — either both succeed or neither does
- Each transfer is 50% of the source A tank
- Source A tank has `max_transfers = 2` when configured for a split
- Source A tank has `max_transfers = 1` when configured for a standard A→B transfer
- `max_transfers` is set per tank instance, not enforced per type
- `schedule_transfer` cannot be used for A→A transfers — use `schedule_split`

---

## Inter-Transfer Wait

**Definition:** time a source tank must wait after donating before it can donate again.

This is a **new concept** separate from `growth_duration`:
- `growth_duration` — days after being *inoculated* before the tank can donate
- `inter_transfer_wait` — days after *donating* before the tank can donate again

| Type | inter_transfer_wait |
|---|---|
| 20L | 7 days |
| PBR | 7 days |
| A | — (single transfer, then reset) |
| B | 4 days |
| C | — (terminal) |

**Enforcement:** Hard-enforced. `schedule_transfer` checks that enough days have passed since the tank's last donation. If the wait has not elapsed, a structured failure is returned with the next available date. Requires a `last_transfer_date` field on Tank.

---

## New Model Attributes Required

| Attribute | Added to | Purpose |
|---|---|---|
| `tank_type` | `Tank` | Enum: `TWENTY_L`, `PBR`, `A`, `B`, `C` |
| `inter_transfer_wait` | `Tank` | Days between consecutive donations (enforced by Scheduler) |
| `last_transfer_date` | `Tank` | Date of most recent outgoing transfer; set by Scheduler on execution |

`growth_duration` already exists on `Tank` and maps directly to the per-type defaults above.

`capacity` already exists on `Tank` and maps to the per-type values above.

Per-type defaults for `max_transfers`, `growth_duration`, `capacity`, and `inter_transfer_wait` are set when a tank is created. They can be overridden per tank instance if the physical tank differs from the type default.

---

## Routing Enforcement Implementation

Routing validation belongs on `Pipeline` — at creation time, the system checks that the source tank's type is a valid donor to the target tank's type.

```python
# Pipeline classmethod (sketch — not final)
Pipeline.create(source_tank, target_tank, ...)
# → validates source_tank.tank_type → target_tank.tank_type is a valid pairing
# → raises ValueError (or returns SchedulerResult failure) if invalid
```

The Scheduler's `schedule_transfer()` does not re-check type routing — that is Pipeline's responsibility at creation time.

---

## Resolved Decisions

- `inter_transfer_wait` is **hard-enforced** — `schedule_transfer` blocks if wait has not elapsed
- A→A split transfers must be **scheduled together** via `schedule_split` — cannot be scheduled independently via `schedule_transfer`
- C tanks as source are blocked by **routing enforcement alone** — no separate explicit check needed
