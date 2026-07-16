"""
Demo seed: one full pipeline from 20L → PBR → A → B → C with a mix of
completed (historical) and scheduled (upcoming) transfers. transfers_used
is incremented only for COMPLETED transfers (matching
Scheduler.execute_transfer — scheduling alone doesn't consume capacity),
so PBR-2 (manually seeded) is the sole "needs attention" (CLEANING)
example; A-1 and B-1 stay AVAILABLE with pending scheduled transfers,
which is exactly the state the auto-scheduler's duplicate-proposal check
is meant to see.

Timeline anchored to today (2026-05-01):
  Apr 10 — 20L-1 + 20L-2 first donation to PBR-1  [COMPLETED]
  Apr 17 — 20L-1 + 20L-2 second donation to PBR-1 [COMPLETED]
  May 08 — 20L-1 + 20L-2 third donation to PBR-1  [SCHEDULED]
  May 08 — PBR-1 first donation to A-1             [SCHEDULED]
  May 18 — A-1 → B-1                               [SCHEDULED]
  May 25 — B-1 first harvest → C-1  (80%)          [SCHEDULED]
  May 29 — B-1 second harvest → C-1 (80%)          [SCHEDULED]
  Jun 02 — B-1 final harvest → C-1  (100%)         [SCHEDULED]
"""
from datetime import date
from db import db_session, init_db
from models.tank import Tank, TankType, TankStatus
from models.pipeline import Pipeline
from models.transfer import Transfer, TransferStatus

init_db()

# Clear
db_session.query(Transfer).delete()
db_session.query(Pipeline).delete()
db_session.query(Tank).delete()
db_session.commit()

# ── Tanks ─────────────────────────���────────────────────────────��──────────────

twenty_l_1 = Tank(
    id=1, name="20L-1", tank_type=TankType.TWENTY_L,
    capacity=20.0, max_transfers=4, growth_duration=7, inter_transfer_wait=7,
)
twenty_l_2 = Tank(
    id=2, name="20L-2", tank_type=TankType.TWENTY_L,
    capacity=20.0, max_transfers=4, growth_duration=7, inter_transfer_wait=7,
)
pbr_1 = Tank(
    id=3, name="PBR-1", tank_type=TankType.PBR,
    capacity=200.0, max_transfers=4, growth_duration=28, inter_transfer_wait=7,
    transfers_used=0, status=TankStatus.AVAILABLE,
)
# Second PBR that has finished its cycle — shows "Needs Attention"
pbr_2 = Tank(
    id=4, name="PBR-2", tank_type=TankType.PBR,
    capacity=200.0, max_transfers=4, growth_duration=28, inter_transfer_wait=7,
    transfers_used=4, status=TankStatus.CLEANING,
    last_transfer_date=date(2026, 4, 28),
)
a_1 = Tank(
    id=5, name="A-1", tank_type=TankType.A,
    capacity=2000.0, max_transfers=1, growth_duration=10, inter_transfer_wait=0,
    transfers_used=0,
)
b_1 = Tank(
    id=6, name="B-1", tank_type=TankType.B,
    capacity=5000.0, max_transfers=3, growth_duration=7, inter_transfer_wait=4,
    transfers_used=0,
)
c_1 = Tank(
    id=7, name="C-1", tank_type=TankType.C,
    capacity=40000.0, max_transfers=99, growth_duration=0, inter_transfer_wait=0,
)

db_session.add_all([twenty_l_1, twenty_l_2, pbr_1, pbr_2, a_1, b_1, c_1])
db_session.flush()

# ── Pipelines ─────────────────────────────────────────────────────────────────

p_20l1_pbr1 = Pipeline.create(twenty_l_1, pbr_1, 95.0)
p_20l2_pbr1 = Pipeline.create(twenty_l_2, pbr_1, 95.0)
p_pbr1_a1   = Pipeline.create(pbr_1, a_1, 90.0)
p_a1_b1     = Pipeline.create(a_1, b_1, 100.0)
p_b1_c1     = Pipeline.create(b_1, c_1, 80.0)
db_session.flush()

# ── Transfers ───────────────────────��─────────────────────────────���───────────

# Mirrors Scheduler.execute_transfer's side effects: transfers_used only
# increments (and last_transfer_date only updates) for COMPLETED transfers
# — scheduling alone doesn't consume capacity or affect tank status.
def make_transfer(source_tank, pipeline_id, pct, sched, executed=None,
                  status=TransferStatus.SCHEDULED, tid=None):
    t = Transfer(
        id=tid,
        pipeline_id=pipeline_id,
        transfer_percentage=pct,
        scheduled_date=sched,
        executed_date=executed,
        status=status,
    )
    db_session.add(t)
    if status == TransferStatus.COMPLETED:
        source_tank.increment_transfers()
        source_tank.last_transfer_date = executed
    return t

# Apr 10 — first 20L donations (completed)
make_transfer(twenty_l_1, p_20l1_pbr1.id, 95.0, date(2026, 4, 10),
              executed=date(2026, 4, 10), status=TransferStatus.COMPLETED)
make_transfer(twenty_l_2, p_20l2_pbr1.id, 95.0, date(2026, 4, 10),
              executed=date(2026, 4, 10), status=TransferStatus.COMPLETED)

# Apr 17 — second 20L donations (completed)
make_transfer(twenty_l_1, p_20l1_pbr1.id, 95.0, date(2026, 4, 17),
              executed=date(2026, 4, 17), status=TransferStatus.COMPLETED)
make_transfer(twenty_l_2, p_20l2_pbr1.id, 95.0, date(2026, 4, 17),
              executed=date(2026, 4, 17), status=TransferStatus.COMPLETED)

# May 08 — third 20L donations (scheduled)
make_transfer(twenty_l_1, p_20l1_pbr1.id, 95.0, date(2026, 5, 8))
make_transfer(twenty_l_2, p_20l2_pbr1.id, 95.0, date(2026, 5, 8))

# May 08 — PBR-1 first donation to A-1 (scheduled, PBR ready 28d after Apr 10)
make_transfer(pbr_1, p_pbr1_a1.id, 90.0, date(2026, 5, 8))

# May 18 — A-1 → B-1 (scheduled, A ready 10d after May 8; stays AVAILABLE
# until this actually executes)
make_transfer(a_1, p_a1_b1.id, 100.0, date(2026, 5, 18))

# May 25–Jun 02 — B-1 three harvests → C-1 (stays AVAILABLE until executed)
make_transfer(b_1, p_b1_c1.id, 80.0,  date(2026, 5, 25))
make_transfer(b_1, p_b1_c1.id, 80.0,  date(2026, 5, 29))
make_transfer(b_1, p_b1_c1.id, 100.0, date(2026, 6, 2))

db_session.commit()
print("Demo seed complete.")
print(f"  Tanks:     {db_session.query(Tank).count()}")
print(f"  Pipelines: {db_session.query(Pipeline).count()}")
print(f"  Transfers: {db_session.query(Transfer).count()}")
db_session.remove()
