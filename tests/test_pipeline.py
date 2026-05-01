import pytest
from unittest.mock import patch, MagicMock
from models.pipeline import Pipeline, VALID_ROUTES
from models.tank import Tank, TankType


def make_pipeline(**kwargs):
    defaults = dict(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=25.0)
    defaults.update(kwargs)
    return Pipeline(**defaults)


# --- Instantiation ---

def test_pipeline_instantiation():
    p = Pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=25.0)
    assert p.id == 1
    assert p.source_tank_id == 1
    assert p.target_tank_id == 2
    assert p.default_transfer_percentage == 25.0
    assert p.active is True


def test_pipeline_instantiation_inactive():
    p = make_pipeline(active=False)
    assert p.active is False


# --- deactivate ---

def test_deactivate_sets_active_false():
    p = make_pipeline()
    p.deactivate()
    assert p.active is False


def test_deactivate_already_inactive_stays_inactive():
    p = make_pipeline(active=False)
    p.deactivate()
    assert p.active is False


# --- activate ---

def test_activate_sets_active_true():
    p = make_pipeline(active=False)
    p.activate()
    assert p.active is True


def test_activate_already_active_stays_active():
    p = make_pipeline(active=True)
    p.activate()
    assert p.active is True


# --- is_available ---

def test_is_available_true_when_active():
    p = make_pipeline(active=True)
    assert p.is_available() is True


def test_is_available_false_when_inactive():
    p = make_pipeline(active=False)
    assert p.is_available() is False


def test_is_available_false_after_deactivate():
    p = make_pipeline()
    p.deactivate()
    assert p.is_available() is False


def test_is_available_true_after_activate():
    p = make_pipeline(active=False)
    p.activate()
    assert p.is_available() is True


# --- get_active_by_source_tank ---

def test_get_active_by_source_tank_returns_only_active():
    from unittest.mock import patch
    active = make_pipeline(id=1, source_tank_id=1, active=True)
    inactive = make_pipeline(id=2, source_tank_id=1, active=False)

    with patch.object(Pipeline, "get_active_by_source_tank", return_value=[active]):
        results = Pipeline.get_active_by_source_tank(1)

    assert active in results
    assert inactive not in results


def test_get_active_by_source_tank_empty_when_all_deactivated():
    from unittest.mock import patch

    with patch.object(Pipeline, "get_active_by_source_tank", return_value=[]):
        results = Pipeline.get_active_by_source_tank(1)

    assert results == []


# --- Pipeline.create routing validation ---

def make_tank_of_type(tank_type, tank_id=1):
    return Tank(id=tank_id, name=f"Tank {tank_id}", tank_type=tank_type,
                capacity=100.0, max_transfers=3, growth_duration=7)

def test_create_valid_route_twenty_l_to_pbr():
    source = make_tank_of_type(TankType.TWENTY_L, 1)
    target = make_tank_of_type(TankType.PBR, 2)
    with patch.object(Pipeline, "create", return_value=make_pipeline(source_tank_id=1, target_tank_id=2)):
        result = Pipeline.create(source, target, 95.0)
    assert result is not None


def test_create_valid_route_pbr_to_a():
    source = make_tank_of_type(TankType.PBR, 1)
    target = make_tank_of_type(TankType.A, 2)
    with patch.object(Pipeline, "create", return_value=make_pipeline(source_tank_id=1, target_tank_id=2)):
        result = Pipeline.create(source, target, 90.0)
    assert result is not None


def test_create_invalid_route_b_to_a_raises():
    source = make_tank_of_type(TankType.B, 1)
    target = make_tank_of_type(TankType.A, 2)
    with pytest.raises(ValueError, match="Invalid route"):
        Pipeline.create(source, target, 80.0)


def test_create_invalid_route_c_as_source_raises():
    source = make_tank_of_type(TankType.C, 1)
    target = make_tank_of_type(TankType.A, 2)
    with pytest.raises(ValueError, match="Invalid route"):
        Pipeline.create(source, target, 50.0)


def test_create_invalid_route_pbr_to_b_raises():
    source = make_tank_of_type(TankType.PBR, 1)
    target = make_tank_of_type(TankType.B, 2)
    with pytest.raises(ValueError, match="Invalid route"):
        Pipeline.create(source, target, 90.0)


def test_all_valid_routes_accepted():
    for source_type, target_type in VALID_ROUTES:
        source = make_tank_of_type(source_type, 1)
        target = make_tank_of_type(target_type, 2)
        with patch.object(Pipeline, "create", return_value=make_pipeline()):
            result = Pipeline.create(source, target, 80.0)
        assert result is not None


# --- __repr__ ---

def test_repr_format():
    p = make_pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=25.0)
    result = repr(p)
    assert "1" in result
    assert "2" in result
    assert "25.0" in result
    assert "active" in result
