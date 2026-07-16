"""
End-to-end scenario tests. No mocking — real objects wired through a MockDB
that replaces the DB classmethods. Tests that the full multi-step workflows
behave correctly across model boundaries.
"""
from contextlib import ExitStack, contextmanager
from datetime import date
from unittest.mock import patch

from models.tank import Tank, TankStatus, TankType
from models.pipeline import Pipeline
from models.transfer import Transfer, TransferStatus
from scheduler import Scheduler


class MockDB:
    """In-memory stand-in for the database layer."""

    def __init__(self):
        self._tanks = {}
        self._pipelines = {}
        self._transfers = {}
        self._next_id = 100

    def add(self, *objects):
        for obj in objects:
            if isinstance(obj, Tank):
                self._tanks[obj.id] = obj
            elif isinstance(obj, Pipeline):
                self._pipelines[obj.id] = obj
            elif isinstance(obj, Transfer):
                self._transfers[obj.id] = obj
        return self

    def create_transfer(self, pipeline_id, transfer_percentage, scheduled_date):
        t = Transfer(
            id=self._next_id,
            pipeline_id=pipeline_id,
            transfer_percentage=transfer_percentage,
            scheduled_date=scheduled_date,
        )
        self._next_id += 1
        self._transfers[t.id] = t
        return t

    def get_by_tank(self, tank_id):
        return [p for p in self._pipelines.values()
                if p.source_tank_id == tank_id or p.target_tank_id == tank_id]

    def get_scheduled_by_pipeline_ids(self, pipeline_ids):
        return [t for t in self._transfers.values()
                if t.pipeline_id in pipeline_ids and t.status == TransferStatus.SCHEDULED]

    def get_last_completed_incoming(self, target_tank_id):
        completed = [
            t for t in self._transfers.values()
            if t.status == TransferStatus.COMPLETED
            and self._pipelines.get(t.pipeline_id)
            and self._pipelines[t.pipeline_id].target_tank_id == target_tank_id
        ]
        return max(completed, key=lambda t: t.executed_date) if completed else None

    @contextmanager
    def patched(self):
        with ExitStack() as stack:
            stack.enter_context(patch.object(Tank, "get", side_effect=lambda i: self._tanks[i]))
            stack.enter_context(patch.object(Pipeline, "get", side_effect=lambda i: self._pipelines[i]))
            stack.enter_context(patch.object(Transfer, "get", side_effect=lambda i: self._transfers[i]))
            stack.enter_context(patch.object(Transfer, "create", side_effect=self.create_transfer))
            stack.enter_context(patch.object(Pipeline, "get_by_tank", side_effect=self.get_by_tank))
            stack.enter_context(patch.object(Transfer, "get_scheduled_by_pipeline_ids", side_effect=self.get_scheduled_by_pipeline_ids))
            stack.enter_context(patch.object(Transfer, "get_last_completed_incoming", side_effect=self.get_last_completed_incoming))
            yield self


# ---------------------------------------------------------------------------
# Scenario 1: Full scheduling cycle — tank hits max, cleans, resets, repeats
# ---------------------------------------------------------------------------

def test_scenario_tank_reaches_max_then_resets():
    tank_a = Tank(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=2, growth_duration=7)
    pipeline = Pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=25.0)
    db = MockDB().add(tank_a, pipeline)

    with db.patched():
        r1 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 1))
        r2 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 8))

        assert r1.success is True
        assert r2.success is True
        # scheduling alone doesn't consume capacity — only execution does
        assert tank_a.transfers_used == 0
        assert tank_a.status == TankStatus.AVAILABLE

        t1_id = r1.data["transfer"].id
        t2_id = r2.data["transfer"].id

        Scheduler.execute_transfer(t1_id, date(2026, 5, 1))
        assert tank_a.transfers_used == 1
        assert tank_a.status == TankStatus.AVAILABLE

        Scheduler.execute_transfer(t2_id, date(2026, 5, 8))
        assert db._transfers[t1_id].status == TransferStatus.COMPLETED
        assert db._transfers[t2_id].status == TransferStatus.COMPLETED
        assert tank_a.transfers_used == 2
        assert tank_a.status == TankStatus.CLEANING

        r3 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 15))
        assert r3.success is False
        assert "cleaning" in r3.reason.lower()

        reset = Scheduler.reset_tank(1)
        assert reset.success is True
        assert tank_a.status == TankStatus.AVAILABLE
        assert tank_a.transfers_used == 0

        r4 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 15))
        assert r4.success is True
        Scheduler.execute_transfer(r4.data["transfer"].id, date(2026, 5, 15))
        assert tank_a.transfers_used == 1


# ---------------------------------------------------------------------------
# Scenario 1b: Over-scheduling is allowed; capacity is only enforced at
# execution time, once prior executions have actually filled the tank.
# ---------------------------------------------------------------------------

def test_scenario_over_scheduled_transfer_fails_at_execution():
    tank_a = Tank(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=2, growth_duration=7)
    pipeline = Pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=25.0)
    db = MockDB().add(tank_a, pipeline)

    with db.patched():
        r1 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 1))
        r2 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 8))
        r3 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 15))

        # all three schedule successfully — nothing blocks scheduling ahead
        assert r1.success is True
        assert r2.success is True
        assert r3.success is True

        Scheduler.execute_transfer(r1.data["transfer"].id, date(2026, 5, 1))
        Scheduler.execute_transfer(r2.data["transfer"].id, date(2026, 5, 8))
        assert tank_a.transfers_used == 2
        assert tank_a.status == TankStatus.CLEANING

        # the third, over-scheduled transfer now fails at the moment it
        # would actually execute
        exec_result = Scheduler.execute_transfer(r3.data["transfer"].id, date(2026, 5, 15))
        assert exec_result.success is False
        assert "cleaning" in exec_result.reason.lower()


# ---------------------------------------------------------------------------
# Scenario 2: Cancelling a scheduled transfer prevents its execution, but
# doesn't touch the tank's counter — it was never counted in the first place
# ---------------------------------------------------------------------------

def test_scenario_cancel_prevents_execution_without_affecting_counter():
    tank_a = Tank(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=2, growth_duration=7)
    pipeline = Pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=25.0)
    db = MockDB().add(tank_a, pipeline)

    with db.patched():
        r1 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 1))
        r2 = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 8))

        assert tank_a.transfers_used == 0
        assert tank_a.status == TankStatus.AVAILABLE

        t2_id = r2.data["transfer"].id
        cancel = Scheduler.cancel_transfer(t2_id)
        assert cancel.success is True
        assert tank_a.transfers_used == 0

        cancelled_exec = Scheduler.execute_transfer(t2_id, date(2026, 5, 8))
        assert cancelled_exec.success is False

        t1_id = r1.data["transfer"].id
        still_scheduled_exec = Scheduler.execute_transfer(t1_id, date(2026, 5, 1))
        assert still_scheduled_exec.success is True
        assert tank_a.transfers_used == 1


# ---------------------------------------------------------------------------
# Scenario 3: Tank discarded mid-pipeline — pending transfers surfaced
# ---------------------------------------------------------------------------

def test_scenario_discard_tank_surfaces_pending_transfers():
    tank_a = Tank(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=3, growth_duration=7)
    tank_b = Tank(id=2, name="Tank B", tank_type=TankType.B, capacity=5000.0, max_transfers=3, growth_duration=7)
    tank_c = Tank(id=3, name="Tank C", tank_type=TankType.C, capacity=40000.0, max_transfers=3, growth_duration=5)
    pipe_ab = Pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=100.0)
    pipe_bc = Pipeline(id=2, source_tank_id=2, target_tank_id=3, default_transfer_percentage=80.0)
    db = MockDB().add(tank_a, tank_b, tank_c, pipe_ab, pipe_bc)

    with db.patched():
        r_ab = Scheduler.schedule_transfer(1, 100.0, date(2026, 5, 5))
        r_bc = Scheduler.schedule_transfer(2, 80.0, date(2026, 5, 6))

        assert tank_a.transfers_used == 0
        assert tank_b.transfers_used == 0

        discard = Scheduler.discard_tank(2)
        assert discard.success is True
        assert tank_b.status == TankStatus.MAINTENANCE
        assert tank_b.transfers_used == 0
        assert pipe_ab.active is False
        assert pipe_bc.active is False

        t_ab = r_ab.data["transfer"]
        t_bc = r_bc.data["transfer"]
        assert t_ab in discard.data["pending_transfers"]
        assert t_bc in discard.data["pending_transfers"]

        exec_result = Scheduler.execute_transfer(t_ab.id, date(2026, 5, 5))
        assert exec_result.success is False
        assert "pipeline" in exec_result.reason.lower()


# ---------------------------------------------------------------------------
# Scenario 4: Discard with auto-cancel — pending transfers into the
# discarded tank are cancelled, and since scheduling never consumed the
# source tank's capacity, there's nothing to undo on its counter
# ---------------------------------------------------------------------------

def test_scenario_discard_auto_cancel_does_not_affect_source_tank_counter():
    tank_a = Tank(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=3, growth_duration=7)
    tank_b = Tank(id=2, name="Tank B", tank_type=TankType.B, capacity=5000.0, max_transfers=3, growth_duration=7)
    pipe_ab = Pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=100.0)
    db = MockDB().add(tank_a, tank_b, pipe_ab)

    with db.patched():
        r = Scheduler.schedule_transfer(1, 100.0, date(2026, 5, 5))
        assert r.success is True
        assert tank_a.transfers_used == 0

        discard = Scheduler.discard_tank(2, auto_cancel_transfers=True)

        assert tank_b.status == TankStatus.MAINTENANCE
        assert tank_b.transfers_used == 0
        assert tank_a.transfers_used == 0
        assert discard.data["cancelled_transfers"][0].status == TransferStatus.CANCELLED


# ---------------------------------------------------------------------------
# Scenario 5: A discarded tank returns to service once repaired
# ---------------------------------------------------------------------------

def test_scenario_maintenance_tank_returns_to_service():
    tank_a = Tank(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=1, growth_duration=7)
    pipeline = Pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=100.0)
    db = MockDB().add(tank_a, pipeline)

    with db.patched():
        discard = Scheduler.discard_tank(1)
        assert discard.success is True
        assert tank_a.status == TankStatus.MAINTENANCE

        # repaired — brought back into service
        returned = Scheduler.reset_tank(1)
        assert returned.success is True
        assert tank_a.status == TankStatus.AVAILABLE
        assert tank_a.transfers_used == 0

        # note: discard_tank deactivated pipe_ab, so a new route is needed
        # before this tank can actually schedule again — matching
        # CLAUDE.md's "the human creates new Pipeline entries to reroute"
        still_blocked = Scheduler.schedule_transfer(1, 100.0, date(2026, 5, 5))
        assert still_blocked.success is False
        assert "inactive" in still_blocked.reason.lower()
