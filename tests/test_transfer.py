import pytest
from datetime import date
from models.transfer import Transfer, TransferStatus


def make_transfer(**kwargs):
    defaults = dict(
        id=1,
        pipeline_id=1,
        transfer_percentage=25.0,
        scheduled_date=date(2026, 5, 1),
    )
    defaults.update(kwargs)
    return Transfer(**defaults)


# --- Instantiation ---

def test_transfer_instantiation():
    t = Transfer(
        id=1,
        pipeline_id=1,
        transfer_percentage=25.0,
        scheduled_date=date(2026, 5, 1),
    )
    assert t.id == 1
    assert t.pipeline_id == 1
    assert t.transfer_percentage == 25.0
    assert t.scheduled_date == date(2026, 5, 1)
    assert t.executed_date is None
    assert t.status == TransferStatus.SCHEDULED


def test_transfer_instantiation_with_executed_date():
    t = make_transfer(executed_date=date(2026, 5, 2), status=TransferStatus.COMPLETED)
    assert t.executed_date == date(2026, 5, 2)
    assert t.status == TransferStatus.COMPLETED


# --- execute ---

def test_execute_sets_status_completed():
    t = make_transfer()
    t.execute(date(2026, 5, 2))
    assert t.status == TransferStatus.COMPLETED


def test_execute_sets_executed_date():
    t = make_transfer()
    t.execute(date(2026, 5, 2))
    assert t.executed_date == date(2026, 5, 2)


def test_execute_raises_if_already_completed():
    t = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 2))
    with pytest.raises(ValueError):
        t.execute(date(2026, 5, 3))


def test_execute_raises_if_cancelled():
    t = make_transfer(status=TransferStatus.CANCELLED)
    with pytest.raises(ValueError):
        t.execute(date(2026, 5, 2))


# --- cancel ---

def test_cancel_sets_status_cancelled():
    t = make_transfer()
    t.cancel()
    assert t.status == TransferStatus.CANCELLED


def test_cancel_raises_if_already_completed():
    t = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 2))
    with pytest.raises(ValueError):
        t.cancel()


def test_cancel_raises_if_already_cancelled():
    t = make_transfer(status=TransferStatus.CANCELLED)
    with pytest.raises(ValueError):
        t.cancel()


# --- is_executed ---

def test_is_executed_false_when_scheduled():
    t = make_transfer()
    assert t.is_executed() is False


def test_is_executed_true_when_completed():
    t = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 2))
    assert t.is_executed() is True


def test_is_executed_false_when_cancelled():
    t = make_transfer(status=TransferStatus.CANCELLED)
    assert t.is_executed() is False


def test_is_executed_true_after_execute():
    t = make_transfer()
    t.execute(date(2026, 5, 2))
    assert t.is_executed() is True


# --- is_cancellable ---

def test_is_cancellable_true_when_scheduled():
    t = make_transfer()
    assert t.is_cancellable() is True


def test_is_cancellable_false_when_completed():
    t = make_transfer(status=TransferStatus.COMPLETED, executed_date=date(2026, 5, 2))
    assert t.is_cancellable() is False


def test_is_cancellable_false_when_cancelled():
    t = make_transfer(status=TransferStatus.CANCELLED)
    assert t.is_cancellable() is False


def test_is_cancellable_false_after_execute():
    t = make_transfer()
    t.execute(date(2026, 5, 2))
    assert t.is_cancellable() is False


# --- __repr__ ---

def test_repr_format():
    t = make_transfer(id=1, pipeline_id=1, transfer_percentage=25.0, scheduled_date=date(2026, 5, 1))
    result = repr(t)
    assert "1" in result
    assert "25.0" in result
    assert "scheduled" in result
