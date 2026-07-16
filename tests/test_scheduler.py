import pytest
from datetime import date
from unittest.mock import patch, MagicMock

from models.tank import Tank, TankStatus, TankType
from models.pipeline import Pipeline
from models.transfer import Transfer, TransferStatus
from scheduler import Scheduler, SchedulerResult


# --- Fixtures ---

def make_tank(**kwargs):
    defaults = dict(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=3, growth_duration=7)
    defaults.update(kwargs)
    return Tank(**defaults)

def make_pipeline(**kwargs):
    defaults = dict(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=25.0)
    defaults.update(kwargs)
    return Pipeline(**defaults)

def make_transfer(**kwargs):
    defaults = dict(id=1, pipeline_id=1, transfer_percentage=25.0, scheduled_date=date(2026, 5, 1))
    defaults.update(kwargs)
    return Transfer(**defaults)


# --- execute_transfer ---

def test_execute_transfer_success():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank()

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.execute_transfer(1, executed_date=date(2026, 5, 2))

    assert result.success is True
    assert transfer.status == TransferStatus.COMPLETED
    assert transfer.executed_date == date(2026, 5, 2)


def test_execute_transfer_defaults_to_today():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank()

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.execute_transfer(1)

    assert result.success is True
    assert transfer.executed_date == date.today()


def test_execute_transfer_returns_transfer_in_data():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank()

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert result.data["transfer"] is transfer


# --- execute_transfer: capacity enforcement (transfers_used increments here, not at schedule time) ---

def test_execute_transfer_increments_tank_transfers_used():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank(transfers_used=0, max_transfers=3)

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert result.success is True
    assert tank.transfers_used == 1
    assert tank.status == TankStatus.AVAILABLE


def test_execute_transfer_flips_tank_to_cleaning_at_max():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank(transfers_used=2, max_transfers=3)

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert result.success is True
    assert tank.transfers_used == 3
    assert tank.status == TankStatus.CLEANING


def test_execute_transfer_fails_when_tank_already_at_max():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank(status=TankStatus.CLEANING, transfers_used=3, max_transfers=3)

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert result.success is False
    assert "cleaning" in result.reason.lower()
    assert transfer.status == TransferStatus.SCHEDULED


def test_execute_transfer_fails_when_tank_in_maintenance():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank(status=TankStatus.MAINTENANCE)

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert result.success is False
    assert "service" in result.reason.lower()
    assert transfer.status == TransferStatus.SCHEDULED


# --- cancel_transfer ---

def test_cancel_transfer_success():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank(transfers_used=1)

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.cancel_transfer(1)

    assert result.success is True
    assert transfer.status == TransferStatus.CANCELLED
    # cancelling a merely-scheduled transfer never touches the tank's
    # counter — it's only incremented at execution time
    assert tank.transfers_used == 1


def test_cancel_transfer_returns_transfer_and_tank_in_data():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank(transfers_used=1)

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.cancel_transfer(1)

    assert result.data["transfer"] is transfer
    assert result.data["tank"] is tank


def test_cancel_transfer_fails_when_completed():
    transfer = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 1))

    with patch.object(Transfer, "get", return_value=transfer):
        result = Scheduler.cancel_transfer(1)

    assert result.success is False
    assert result.reason is not None


def test_cancel_transfer_fails_when_already_cancelled():
    transfer = make_transfer(status=TransferStatus.CANCELLED)

    with patch.object(Transfer, "get", return_value=transfer):
        result = Scheduler.cancel_transfer(1)

    assert result.success is False


# --- schedule_transfer ---

def test_schedule_transfer_success():
    pipeline = make_pipeline()
    tank = make_tank()
    transfer = make_transfer()

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=None), \
         patch.object(Transfer, "create", return_value=transfer):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result.success is True
    # scheduling doesn't consume capacity — only execution does
    assert tank.transfers_used == 0


def test_schedule_transfer_returns_transfer_and_tank_in_data():
    pipeline = make_pipeline()
    tank = make_tank()
    transfer = make_transfer()

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=None), \
         patch.object(Transfer, "create", return_value=transfer):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result.data["transfer"] is transfer
    assert result.data["tank"] is tank


def test_schedule_transfer_fails_when_pipeline_inactive():
    pipeline = make_pipeline(active=False)

    with patch.object(Pipeline, "get", return_value=pipeline):
        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result.success is False
    assert "pipeline" in result.reason.lower()


def test_schedule_transfer_fails_when_tank_cleaning():
    pipeline = make_pipeline()
    tank = make_tank(status=TankStatus.CLEANING, transfers_used=3)

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result.success is False
    assert "cleaning" in result.reason.lower()


def test_schedule_transfer_fails_when_tank_maintenance():
    pipeline = make_pipeline()
    tank = make_tank(status=TankStatus.MAINTENANCE)

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result.success is False
    assert "service" in result.reason.lower()


def test_schedule_transfer_cleaning_and_maintenance_reasons_differ():
    pipeline = make_pipeline()
    tank_cleaning = make_tank(status=TankStatus.CLEANING, transfers_used=3)
    tank_maintenance = make_tank(status=TankStatus.MAINTENANCE)

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank_cleaning):
        result_cleaning = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank_maintenance):
        result_maintenance = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result_cleaning.reason != result_maintenance.reason


def test_schedule_transfer_does_not_create_transfer_when_blocked():
    pipeline = make_pipeline()
    tank = make_tank(status=TankStatus.CLEANING, transfers_used=3)

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "create") as mock_create:

        Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    mock_create.assert_not_called()


# --- discard_tank ---

def test_discard_tank_sets_tank_maintenance():
    tank = make_tank()
    pipeline = make_pipeline(source_tank_id=1)

    with patch.object(Tank, "get", return_value=tank), \
         patch.object(Pipeline, "get_by_tank", return_value=[pipeline]), \
         patch.object(Transfer, "get_scheduled_by_pipeline_ids", return_value=[]):

        Scheduler.discard_tank(1)

    assert tank.status == TankStatus.MAINTENANCE


def test_discard_tank_resets_transfers_used():
    tank = make_tank(transfers_used=2)
    pipeline = make_pipeline(source_tank_id=1)

    with patch.object(Tank, "get", return_value=tank), \
         patch.object(Pipeline, "get_by_tank", return_value=[pipeline]), \
         patch.object(Transfer, "get_scheduled_by_pipeline_ids", return_value=[]):

        Scheduler.discard_tank(1)

    assert tank.transfers_used == 0


def test_discard_tank_deactivates_pipelines():
    tank = make_tank()
    p1 = make_pipeline(id=1, source_tank_id=1)
    p2 = make_pipeline(id=2, target_tank_id=1, source_tank_id=3)

    with patch.object(Tank, "get", return_value=tank), \
         patch.object(Pipeline, "get_by_tank", return_value=[p1, p2]), \
         patch.object(Transfer, "get_scheduled_by_pipeline_ids", return_value=[]):

        Scheduler.discard_tank(1)

    assert p1.active is False
    assert p2.active is False


def test_discard_tank_returns_deactivated_pipelines_in_data():
    tank = make_tank()
    pipeline = make_pipeline(source_tank_id=1)

    with patch.object(Tank, "get", return_value=tank), \
         patch.object(Pipeline, "get_by_tank", return_value=[pipeline]), \
         patch.object(Transfer, "get_scheduled_by_pipeline_ids", return_value=[]):

        result = Scheduler.discard_tank(1)

    assert result.success is True
    assert pipeline in result.data["deactivated_pipelines"]


def test_discard_tank_surfaces_pending_transfers_by_default():
    tank = make_tank()
    pipeline = make_pipeline(source_tank_id=1)
    transfer = make_transfer()

    with patch.object(Tank, "get", return_value=tank), \
         patch.object(Pipeline, "get_by_tank", return_value=[pipeline]), \
         patch.object(Transfer, "get_scheduled_by_pipeline_ids", return_value=[transfer]):

        result = Scheduler.discard_tank(1)

    assert transfer in result.data["pending_transfers"]
    assert result.data["cancelled_transfers"] == []
    assert transfer.status == TransferStatus.SCHEDULED


def test_discard_tank_auto_cancels_transfers_when_flagged():
    tank = make_tank()
    pipeline = make_pipeline(source_tank_id=1)
    transfer = make_transfer()

    with patch.object(Tank, "get", return_value=tank), \
         patch.object(Pipeline, "get_by_tank", return_value=[pipeline]), \
         patch.object(Transfer, "get_scheduled_by_pipeline_ids", return_value=[transfer]):

        result = Scheduler.discard_tank(1, auto_cancel_transfers=True)

    assert transfer in result.data["cancelled_transfers"]
    assert result.data["pending_transfers"] == []
    assert transfer.status == TransferStatus.CANCELLED


def test_discard_tank_does_not_touch_source_tank_when_target_is_discarded():
    # Discarding tank 2 (the target). Source tank 1 had a scheduled transfer
    # pointing at tank 2 — cancelling it shouldn't touch source_tank's
    # counter, since scheduling never incremented it in the first place
    # (only execution does). transfers_used=1 here represents some other,
    # unrelated real donation this tank already made.
    discarded_tank = make_tank(id=2, name="Tank B", transfers_used=0)
    source_tank = make_tank(id=1, name="Tank A", transfers_used=1)
    pipeline = make_pipeline(id=1, source_tank_id=1, target_tank_id=2)
    transfer = make_transfer(pipeline_id=1)

    def tank_by_id(tank_id):
        return discarded_tank if tank_id == 2 else source_tank

    with patch.object(Tank, "get", side_effect=tank_by_id), \
         patch.object(Pipeline, "get_by_tank", return_value=[pipeline]), \
         patch.object(Transfer, "get_scheduled_by_pipeline_ids", return_value=[transfer]):

        Scheduler.discard_tank(2, auto_cancel_transfers=True)

    assert source_tank.transfers_used == 1


def test_discard_tank_resets_discarded_tank_as_source():
    # Discarding tank 1 (the source). discard() resets its own counter.
    discarded_tank = make_tank(id=1, name="Tank A", transfers_used=2)
    pipeline = make_pipeline(id=1, source_tank_id=1, target_tank_id=2)
    transfer = make_transfer(pipeline_id=1)

    with patch.object(Tank, "get", return_value=discarded_tank), \
         patch.object(Pipeline, "get_by_tank", return_value=[pipeline]), \
         patch.object(Transfer, "get_scheduled_by_pipeline_ids", return_value=[transfer]):

        Scheduler.discard_tank(1, auto_cancel_transfers=True)

    assert discarded_tank.transfers_used == 0


# --- execute_transfer: pipeline active check (gap 1) ---

def test_execute_transfer_fails_when_pipeline_inactive():
    transfer = make_transfer()
    pipeline = make_pipeline(active=False)
    tank = make_tank()

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert result.success is False
    assert "pipeline" in result.reason.lower()
    assert transfer.status == TransferStatus.SCHEDULED


def test_execute_transfer_fetches_tank_to_set_last_transfer_date():
    # execute_transfer fetches the source tank to record the execution date
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank()

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert tank.last_transfer_date == date(2026, 5, 2)


# --- execute_transfer: non-scheduled transfer guard (gap 2) ---

def test_execute_transfer_fails_with_structured_result_when_completed():
    transfer = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 1))

    with patch.object(Transfer, "get", return_value=transfer):
        result = Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert result.success is False
    assert result.reason is not None


def test_execute_transfer_fails_with_structured_result_when_cancelled():
    transfer = make_transfer(status=TransferStatus.CANCELLED)

    with patch.object(Transfer, "get", return_value=transfer):
        result = Scheduler.execute_transfer(1, date(2026, 5, 2))

    assert result.success is False
    assert result.reason is not None


def test_execute_transfer_does_not_fetch_pipeline_when_transfer_not_scheduled():
    # If transfer isn't scheduled, we should short-circuit before touching Pipeline or Tank
    transfer = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 1))

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get") as mock_pipeline_get, \
         patch.object(Tank, "get") as mock_tank_get:

        Scheduler.execute_transfer(1, date(2026, 5, 2))

    mock_pipeline_get.assert_not_called()
    mock_tank_get.assert_not_called()


# --- reset_tank (gap 3) ---

def test_reset_tank_from_cleaning_returns_to_available():
    tank = make_tank(status=TankStatus.CLEANING, transfers_used=3)

    with patch.object(Tank, "get", return_value=tank):
        result = Scheduler.reset_tank(1)

    assert result.success is True
    assert tank.status == TankStatus.AVAILABLE
    assert tank.transfers_used == 0


def test_reset_tank_manual_empty_from_available():
    # Human empties a tank before it hits max_transfers
    tank = make_tank(status=TankStatus.AVAILABLE, transfers_used=1)

    with patch.object(Tank, "get", return_value=tank):
        result = Scheduler.reset_tank(1)

    assert result.success is True
    assert tank.transfers_used == 0


def test_reset_tank_returns_to_service_from_maintenance():
    # MAINTENANCE is downtime, not permanent — once repaired, a tank
    # returns to service via the same reset operation as any other. Its
    # old pipelines stay deactivated (a separate, human-driven decision).
    tank = make_tank(status=TankStatus.MAINTENANCE, transfers_used=0)

    with patch.object(Tank, "get", return_value=tank):
        result = Scheduler.reset_tank(1)

    assert result.success is True
    assert tank.status == TankStatus.AVAILABLE


def test_reset_tank_returns_tank_in_data():
    tank = make_tank(status=TankStatus.CLEANING, transfers_used=3)

    with patch.object(Tank, "get", return_value=tank):
        result = Scheduler.reset_tank(1)

    assert result.data["tank"] is tank


# --- schedule_transfer: inter-transfer wait enforcement ---

def test_schedule_transfer_fails_when_wait_not_elapsed():
    pipeline = make_pipeline()
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=date(2026, 5, 1))

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 4))

    assert result.success is False
    assert "wait" in result.reason.lower() or "available" in result.reason.lower()


def test_schedule_transfer_succeeds_when_wait_elapsed():
    pipeline = make_pipeline()
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=date(2026, 5, 1))
    transfer = make_transfer()

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=None), \
         patch.object(Transfer, "create", return_value=transfer):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result.success is True


def test_schedule_transfer_succeeds_when_no_previous_transfer():
    pipeline = make_pipeline()
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=None)
    transfer = make_transfer()

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=None), \
         patch.object(Transfer, "create", return_value=transfer):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result.success is True


# --- schedule_transfer: growth_duration enforcement ---

def test_schedule_transfer_fails_when_still_growing():
    pipeline = make_pipeline()
    tank = make_tank(growth_duration=10)
    inoculation = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 1))

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=inoculation):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    assert result.success is False
    assert "growing" in result.reason.lower()


def test_schedule_transfer_succeeds_when_growth_complete():
    pipeline = make_pipeline()
    tank = make_tank(growth_duration=10)
    inoculation = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 1))
    transfer = make_transfer()

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=inoculation), \
         patch.object(Transfer, "create", return_value=transfer):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 11))

    assert result.success is True


def test_schedule_transfer_succeeds_when_never_inoculated():
    pipeline = make_pipeline()
    tank = make_tank(growth_duration=10)
    transfer = make_transfer()

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=None), \
         patch.object(Transfer, "create", return_value=transfer):

        result = Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 1))

    assert result.success is True


def test_schedule_transfer_does_not_create_transfer_when_still_growing():
    pipeline = make_pipeline()
    tank = make_tank(growth_duration=10)
    inoculation = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 1))

    with patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=inoculation), \
         patch.object(Transfer, "create") as mock_create:

        Scheduler.schedule_transfer(1, 25.0, date(2026, 5, 5))

    mock_create.assert_not_called()


def test_execute_transfer_sets_last_transfer_date():
    transfer = make_transfer()
    pipeline = make_pipeline()
    tank = make_tank()

    with patch.object(Transfer, "get", return_value=transfer), \
         patch.object(Pipeline, "get", return_value=pipeline), \
         patch.object(Tank, "get", return_value=tank):

        Scheduler.execute_transfer(1, executed_date=date(2026, 5, 5))

    assert tank.last_transfer_date == date(2026, 5, 5)


# --- schedule_split ---

def test_schedule_split_success():
    source = make_tank(id=1, tank_type=TankType.A, max_transfers=2, inter_transfer_wait=0)
    pipeline_1 = make_pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=50.0)
    pipeline_2 = make_pipeline(id=2, source_tank_id=1, target_tank_id=3, default_transfer_percentage=50.0)

    def get_pipeline(pid):
        return pipeline_1 if pid == 1 else pipeline_2

    create_calls = []
    def create_transfer(pipeline_id, pct, sched_date):
        t = make_transfer(id=len(create_calls) + 1, pipeline_id=pipeline_id)
        create_calls.append(t)
        return t

    with patch.object(Pipeline, "get", side_effect=get_pipeline), \
         patch.object(Tank, "get", return_value=source), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=None), \
         patch.object(Transfer, "create", side_effect=create_transfer):

        result = Scheduler.schedule_split(1, 2, date(2026, 5, 10))

    assert result.success is True
    # scheduling both halves of a split doesn't consume capacity —
    # only executing them does
    assert source.transfers_used == 0
    assert len(create_calls) == 2


def test_schedule_split_fails_when_pipelines_not_same_source():
    pipeline_1 = make_pipeline(id=1, source_tank_id=1, target_tank_id=2)
    pipeline_2 = make_pipeline(id=2, source_tank_id=3, target_tank_id=4)

    def get_pipeline(pid):
        return pipeline_1 if pid == 1 else pipeline_2

    with patch.object(Pipeline, "get", side_effect=get_pipeline):
        result = Scheduler.schedule_split(1, 2, date(2026, 5, 10))

    assert result.success is False
    assert "same source" in result.reason.lower()


def test_schedule_split_fails_when_source_cannot_transfer():
    source = make_tank(id=1, tank_type=TankType.A, status=TankStatus.CLEANING, transfers_used=2)
    pipeline_1 = make_pipeline(id=1, source_tank_id=1, target_tank_id=2)
    pipeline_2 = make_pipeline(id=2, source_tank_id=1, target_tank_id=3)

    def get_pipeline(pid):
        return pipeline_1 if pid == 1 else pipeline_2

    with patch.object(Pipeline, "get", side_effect=get_pipeline), \
         patch.object(Tank, "get", return_value=source):

        result = Scheduler.schedule_split(1, 2, date(2026, 5, 10))

    assert result.success is False


def test_schedule_split_over_scheduled_second_half_fails_at_execution():
    # A split can be scheduled even against a tank whose max_transfers
    # can't fit both halves — that's only enforced when each half is
    # actually executed, same as regular over-scheduling.
    source = make_tank(id=1, tank_type=TankType.A, max_transfers=1, inter_transfer_wait=0)
    pipeline_1 = make_pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=50.0)
    pipeline_2 = make_pipeline(id=2, source_tank_id=1, target_tank_id=3, default_transfer_percentage=50.0)
    pipelines = {1: pipeline_1, 2: pipeline_2}

    transfers = {}
    def create_transfer(pipeline_id, pct, sched_date):
        t = make_transfer(id=len(transfers) + 1, pipeline_id=pipeline_id)
        transfers[t.id] = t
        return t

    with patch.object(Pipeline, "get", side_effect=lambda pid: pipelines[pid]), \
         patch.object(Tank, "get", return_value=source), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=None), \
         patch.object(Transfer, "create", side_effect=create_transfer):

        result = Scheduler.schedule_split(1, 2, date(2026, 5, 10))

    assert result.success is True
    assert source.transfers_used == 0
    t1, t2 = result.data["transfers"]

    with patch.object(Transfer, "get", side_effect=lambda tid: transfers[tid]), \
         patch.object(Pipeline, "get", side_effect=lambda pid: pipelines[pid]), \
         patch.object(Tank, "get", return_value=source):

        exec_1 = Scheduler.execute_transfer(t1.id, date(2026, 5, 10))
        assert exec_1.success is True
        assert source.transfers_used == 1
        assert source.status == TankStatus.CLEANING

        exec_2 = Scheduler.execute_transfer(t2.id, date(2026, 5, 10))
        assert exec_2.success is False
        assert "cleaning" in exec_2.reason.lower()


def test_schedule_split_fails_when_still_growing():
    source = make_tank(id=1, tank_type=TankType.A, max_transfers=2, growth_duration=10)
    pipeline_1 = make_pipeline(id=1, source_tank_id=1, target_tank_id=2)
    pipeline_2 = make_pipeline(id=2, source_tank_id=1, target_tank_id=3)
    inoculation = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 1))

    def get_pipeline(pid):
        return pipeline_1 if pid == 1 else pipeline_2

    with patch.object(Pipeline, "get", side_effect=get_pipeline), \
         patch.object(Tank, "get", return_value=source), \
         patch.object(Transfer, "get_last_completed_incoming", return_value=inoculation):

        result = Scheduler.schedule_split(1, 2, date(2026, 5, 5))

    assert result.success is False
    assert "growing" in result.reason.lower()
    assert source.transfers_used == 0
