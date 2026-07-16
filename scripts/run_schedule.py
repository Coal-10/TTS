"""
Demo schedule: two 20L tanks feed a PBR, which feeds an A tank, which feeds
a B tank, which makes three partial harvests into a C tank. Covers the full
lifecycle including wait enforcement, CLEANING state, and resets.
"""
import sys
if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

from datetime import date
from db import db_session, init_db
from models.tank import Tank, TankType, TankStatus
from models.pipeline import Pipeline
from models.transfer import Transfer, TransferStatus
from scheduler import Scheduler


def sep(title=""):
    if title:
        print(f"\n{'='*60}")
        print(f"  {title}")
        print(f"{'='*60}")
    else:
        print(f"\n{'='*60}")


def show(label, result):
    icon = "✓" if result.success else "✗"
    msg = result.reason if not result.success else ""
    print(f"  {icon} {label}{': ' + msg if msg else ''}")


def show_tanks(*tanks):
    for t in tanks:
        wait_info = f"  last_donated={t.last_transfer_date}" if t.last_transfer_date else ""
        print(f"    {t}{wait_info}")


# ── Setup ─────────────────────────────────────────────────────────────────────

init_db()

db_session.query(Transfer).delete()
db_session.query(Pipeline).delete()
db_session.query(Tank).delete()
db_session.commit()

sep("FACILITY SETUP")

print("\nCreating tanks...")
t20_1 = Tank(id=1, name="20L-1",  tank_type=TankType.TWENTY_L, capacity=20.0,
             max_transfers=4, growth_duration=7,  inter_transfer_wait=7)
t20_2 = Tank(id=2, name="20L-2",  tank_type=TankType.TWENTY_L, capacity=20.0,
             max_transfers=4, growth_duration=7,  inter_transfer_wait=7)
pbr   = Tank(id=3, name="PBR-1",  tank_type=TankType.PBR,      capacity=200.0,
             max_transfers=4, growth_duration=28, inter_transfer_wait=7)
a1    = Tank(id=4, name="A-1",    tank_type=TankType.A,         capacity=2000.0,
             max_transfers=1, growth_duration=10, inter_transfer_wait=0)
b1    = Tank(id=5, name="B-1",    tank_type=TankType.B,         capacity=5000.0,
             max_transfers=3, growth_duration=7,  inter_transfer_wait=4)
c1    = Tank(id=6, name="C-1",    tank_type=TankType.C,         capacity=40000.0,
             max_transfers=99, growth_duration=0, inter_transfer_wait=0)

db_session.add_all([t20_1, t20_2, pbr, a1, b1, c1])
db_session.flush()

for t in [t20_1, t20_2, pbr, a1, b1, c1]:
    print(f"  {t}")

print("\nCreating pipelines (with routing validation)...")
p_20_1_pbr = Pipeline.create(t20_1, pbr, 95.0)
p_20_2_pbr = Pipeline.create(t20_2, pbr, 95.0)
p_pbr_a    = Pipeline.create(pbr,   a1,  90.0)
p_a_b      = Pipeline.create(a1,    b1,  100.0)
p_b_c      = Pipeline.create(b1,    c1,  80.0)
db_session.commit()

for p in [p_20_1_pbr, p_20_2_pbr, p_pbr_a, p_a_b, p_b_c]:
    print(f"  {p}")

print("\nTesting invalid route rejection (B → A)...")
try:
    Pipeline.create(b1, a1, 50.0)
except ValueError as e:
    print(f"  Correctly rejected: {e}")


# ── Day 1: baseline ───────────────────────────────────────────────────────────

sep("DAY 1 — 20L tanks inoculated, growing for 7 days")
show_tanks(t20_1, t20_2)


# ── Day 7: 20L → PBR ─────────────────────────────────────────────────────────

sep("DAY 7 — Schedule 20L transfers to PBR (2 tanks required)")
day7 = date(2026, 5, 8)

r1 = Scheduler.schedule_transfer(p_20_1_pbr.id, 95.0, day7)
r2 = Scheduler.schedule_transfer(p_20_2_pbr.id, 95.0, day7)
db_session.commit()
show("20L-1 → PBR-1 scheduled", r1)
show("20L-2 → PBR-1 scheduled", r2)

Scheduler.execute_transfer(r1.data["transfer"].id, day7)
Scheduler.execute_transfer(r2.data["transfer"].id, day7)
db_session.commit()
print(f"\n  Transfers executed on {day7}")
show_tanks(t20_1, t20_2, pbr)

print(f"\n  Attempting second 20L-1 transfer too soon ({day7})...")
r_too_soon = Scheduler.schedule_transfer(p_20_1_pbr.id, 95.0, day7)
show("20L-1 → PBR (same day, wait=7d)", r_too_soon)


# ── Day 14: 20L second cycle ──────────────────────────────────────────────────

sep("DAY 14 — 20L tanks ready again (7-day wait elapsed)")
day14 = date(2026, 5, 15)

r3 = Scheduler.schedule_transfer(p_20_1_pbr.id, 95.0, day14)
r4 = Scheduler.schedule_transfer(p_20_2_pbr.id, 95.0, day14)
db_session.commit()
show("20L-1 → PBR-1 scheduled (2nd donation)", r3)
show("20L-2 → PBR-1 scheduled (2nd donation)", r4)
show_tanks(t20_1, t20_2)


# ── Day 35: PBR → A ──────────────────────────────────────────────────────────

sep("DAY 35 — PBR ready (28-day growth), schedule to A-1")
day35 = date(2026, 6, 5)

r5 = Scheduler.schedule_transfer(p_pbr_a.id, 90.0, day35)
db_session.commit()
show("PBR-1 → A-1 scheduled", r5)

Scheduler.execute_transfer(r5.data["transfer"].id, day35)
db_session.commit()
print(f"\n  Transfer executed on {day35}")
show_tanks(pbr, a1)


# ── Day 45: A → B ─────────────────────────────────────────────────────────────

sep("DAY 45 — A-1 ready (10-day growth), schedule to B-1")
day45 = date(2026, 6, 15)

r6 = Scheduler.schedule_transfer(p_a_b.id, 100.0, day45)
db_session.commit()
show("A-1 → B-1 scheduled", r6)
show_tanks(a1)

Scheduler.execute_transfer(r6.data["transfer"].id, day45)
db_session.commit()
print(f"\n  Transfer executed — A-1 hit max_transfers (1), now CLEANING")
show_tanks(a1, b1)

print(f"\n  Resetting A-1 (cleaning cycle complete)...")
Scheduler.reset_tank(a1.id)
db_session.commit()
show_tanks(a1)


# ── Day 52–60: B → C (3 harvests) ────────────────────────────────────────────

sep("DAY 52–60 — B-1 harvests into C-1 (2 partial + 1 full)")

day52 = date(2026, 6, 22)
day56 = date(2026, 6, 26)
day60 = date(2026, 6, 30)

print(f"\n  [{day52}] First harvest (80%)...")
r7 = Scheduler.schedule_transfer(p_b_c.id, 80.0, day52)
db_session.commit()
show("B-1 → C-1 (80%)", r7)
Scheduler.execute_transfer(r7.data["transfer"].id, day52)
db_session.commit()
show_tanks(b1)

print(f"\n  Attempting transfer too soon ({date(2026, 6, 24)}, only 2 days after last)...")
r_wait = Scheduler.schedule_transfer(p_b_c.id, 80.0, date(2026, 6, 24))
show("B-1 → C-1 too soon", r_wait)

print(f"\n  [{day56}] Second harvest (80%, 4-day wait elapsed)...")
r8 = Scheduler.schedule_transfer(p_b_c.id, 80.0, day56)
db_session.commit()
show("B-1 → C-1 (80%)", r8)
Scheduler.execute_transfer(r8.data["transfer"].id, day56)
db_session.commit()
show_tanks(b1)

print(f"\n  [{day60}] Final full harvest (100%)...")
r9 = Scheduler.schedule_transfer(p_b_c.id, 100.0, day60)
db_session.commit()
show("B-1 → C-1 (100%)", r9)
Scheduler.execute_transfer(r9.data["transfer"].id, day60)
db_session.commit()
print(f"  B-1 hit max_transfers (3) — now CLEANING")
show_tanks(b1)


# ── Final state ───────────────────────────────────────────────────────────────

sep("FINAL STATE")

all_tanks = db_session.query(Tank).order_by(Tank.id).all()
print("\nTanks:")
for t in all_tanks:
    print(f"  {t}")

total    = db_session.query(Transfer).count()
done     = db_session.query(Transfer).filter_by(status=TransferStatus.COMPLETED).count()
pending  = db_session.query(Transfer).filter_by(status=TransferStatus.SCHEDULED).count()

print(f"\nTransfers: {total} total — {done} completed, {pending} pending")

db_session.remove()
