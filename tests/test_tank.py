import pytest
from datetime import date
from models.tank import Tank, TankStatus, TankType


def make_tank(**kwargs):
    defaults = dict(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=3, growth_duration=7)
    defaults.update(kwargs)
    return Tank(**defaults)


# --- Instantiation ---

def test_tank_instantiation():
    tank = Tank(id=1, name="Tank A", tank_type=TankType.A, capacity=2000.0, max_transfers=5, growth_duration=7)
    assert tank.id == 1
    assert tank.name == "Tank A"
    assert tank.tank_type == TankType.A
    assert tank.capacity == 2000.0
    assert tank.max_transfers == 5
    assert tank.growth_duration == 7
    assert tank.transfers_used == 0
    assert tank.inter_transfer_wait == 0
    assert tank.last_transfer_date is None
    assert tank.status == TankStatus.AVAILABLE


def test_tank_custom_initial_status():
    tank = make_tank(status=TankStatus.CLEANING, transfers_used=2)
    assert tank.status == TankStatus.CLEANING
    assert tank.transfers_used == 2


# --- can_transfer ---

def test_can_transfer_available_under_max():
    tank = make_tank(max_transfers=3, transfers_used=0)
    assert tank.can_transfer() is True


def test_can_transfer_false_when_cleaning():
    tank = make_tank(status=TankStatus.CLEANING, transfers_used=3)
    assert tank.can_transfer() is False


def test_can_transfer_false_when_maintenance():
    tank = make_tank(status=TankStatus.MAINTENANCE)
    assert tank.can_transfer() is False


def test_can_transfer_false_when_transfers_used_equals_max():
    # Edge case: transfers_used at max but status somehow still AVAILABLE
    tank = make_tank(max_transfers=3, transfers_used=3)
    assert tank.can_transfer() is False


# --- increment_transfers ---

def test_increment_transfers_increases_count():
    tank = make_tank(max_transfers=3)
    tank.increment_transfers()
    assert tank.transfers_used == 1
    assert tank.status == TankStatus.AVAILABLE


def test_increment_transfers_flips_to_cleaning_at_max():
    tank = make_tank(max_transfers=2, transfers_used=1)
    tank.increment_transfers()
    assert tank.transfers_used == 2
    assert tank.status == TankStatus.CLEANING


def test_increment_transfers_raises_when_cleaning():
    tank = make_tank(status=TankStatus.CLEANING, transfers_used=3)
    with pytest.raises(ValueError):
        tank.increment_transfers()


def test_increment_transfers_raises_when_maintenance():
    tank = make_tank(status=TankStatus.MAINTENANCE)
    with pytest.raises(ValueError):
        tank.increment_transfers()


# --- decrement_transfers ---

def test_decrement_transfers_decreases_count():
    tank = make_tank(transfers_used=2)
    tank.decrement_transfers()
    assert tank.transfers_used == 1


def test_decrement_transfers_restores_available_from_cleaning():
    # Cancelling a transfer that pushed the tank into CLEANING should restore AVAILABLE
    tank = make_tank(max_transfers=3, transfers_used=3, status=TankStatus.CLEANING)
    tank.decrement_transfers()
    assert tank.transfers_used == 2
    assert tank.status == TankStatus.AVAILABLE


def test_decrement_transfers_does_not_restore_maintenance():
    # A MAINTENANCE tank should not be restored to AVAILABLE by a cancellation
    tank = make_tank(max_transfers=3, transfers_used=3, status=TankStatus.MAINTENANCE)
    tank.decrement_transfers()
    assert tank.transfers_used == 2
    assert tank.status == TankStatus.MAINTENANCE


def test_decrement_transfers_raises_at_zero():
    tank = make_tank(transfers_used=0)
    with pytest.raises(ValueError):
        tank.decrement_transfers()


# --- reset_transfers ---

def test_reset_transfers_clears_count():
    tank = make_tank(transfers_used=3, status=TankStatus.CLEANING)
    tank.reset_transfers()
    assert tank.transfers_used == 0


def test_reset_transfers_restores_available():
    tank = make_tank(transfers_used=3, status=TankStatus.CLEANING)
    tank.reset_transfers()
    assert tank.status == TankStatus.AVAILABLE


def test_reset_transfers_from_maintenance_restores_available():
    tank = make_tank(status=TankStatus.MAINTENANCE)
    tank.reset_transfers()
    assert tank.status == TankStatus.AVAILABLE


# --- set_maintenance ---

def test_set_maintenance_sets_status():
    tank = make_tank()
    tank.set_maintenance()
    assert tank.status == TankStatus.MAINTENANCE


def test_set_maintenance_blocks_can_transfer():
    tank = make_tank()
    tank.set_maintenance()
    assert tank.can_transfer() is False


# --- discard ---

def test_discard_sets_maintenance():
    tank = make_tank(transfers_used=2)
    tank.discard()
    assert tank.status == TankStatus.MAINTENANCE


def test_discard_resets_transfers_used():
    tank = make_tank(transfers_used=2)
    tank.discard()
    assert tank.transfers_used == 0


def test_discard_does_not_restore_available():
    tank = make_tank(transfers_used=2)
    tank.discard()
    assert tank.status != TankStatus.AVAILABLE


# --- is_wait_elapsed ---

def test_is_wait_elapsed_true_when_no_previous_transfer():
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=None)
    assert tank.is_wait_elapsed(date(2026, 5, 10)) is True


def test_is_wait_elapsed_true_when_enough_days_passed():
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=date(2026, 5, 1))
    assert tank.is_wait_elapsed(date(2026, 5, 5)) is True


def test_is_wait_elapsed_true_on_exact_day():
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=date(2026, 5, 1))
    assert tank.is_wait_elapsed(date(2026, 5, 5)) is True


def test_is_wait_elapsed_false_when_too_soon():
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=date(2026, 5, 1))
    assert tank.is_wait_elapsed(date(2026, 5, 4)) is False


def test_is_wait_elapsed_false_one_day_short():
    tank = make_tank(inter_transfer_wait=7, last_transfer_date=date(2026, 5, 1))
    assert tank.is_wait_elapsed(date(2026, 5, 7)) is False


def test_is_wait_elapsed_true_when_wait_is_zero():
    tank = make_tank(inter_transfer_wait=0, last_transfer_date=date(2026, 5, 1))
    assert tank.is_wait_elapsed(date(2026, 5, 1)) is True


# --- ready_in_days ---

def test_ready_in_days_zero_when_no_previous_transfer():
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=None)
    assert tank.ready_in_days(date(2026, 5, 10)) == 0


def test_ready_in_days_zero_when_wait_elapsed():
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=date(2026, 5, 1))
    assert tank.ready_in_days(date(2026, 5, 5)) == 0


def test_ready_in_days_counts_remaining_days():
    tank = make_tank(inter_transfer_wait=7, last_transfer_date=date(2026, 5, 1))
    assert tank.ready_in_days(date(2026, 5, 4)) == 4


def test_ready_in_days_never_negative():
    tank = make_tank(inter_transfer_wait=4, last_transfer_date=date(2026, 5, 1))
    assert tank.ready_in_days(date(2026, 5, 20)) == 0


# --- is_growth_complete ---

def test_is_growth_complete_true_when_never_inoculated():
    tank = make_tank(growth_duration=10)
    assert tank.is_growth_complete(None, date(2026, 5, 1)) is True


def test_is_growth_complete_true_when_enough_days_passed():
    tank = make_tank(growth_duration=10)
    assert tank.is_growth_complete(date(2026, 5, 1), date(2026, 5, 11)) is True


def test_is_growth_complete_true_on_exact_day():
    tank = make_tank(growth_duration=10)
    assert tank.is_growth_complete(date(2026, 5, 1), date(2026, 5, 11)) is True


def test_is_growth_complete_false_when_still_growing():
    tank = make_tank(growth_duration=10)
    assert tank.is_growth_complete(date(2026, 5, 1), date(2026, 5, 5)) is False


def test_is_growth_complete_true_when_growth_duration_is_zero():
    tank = make_tank(growth_duration=0)
    assert tank.is_growth_complete(date(2026, 5, 1), date(2026, 5, 1)) is True


# --- __repr__ ---

def test_repr_format():
    tank = make_tank(id=1, name="Tank A", max_transfers=3, transfers_used=1)
    result = repr(tank)
    assert "Tank A" in result
    assert "1/3" in result
    assert "available" in result
