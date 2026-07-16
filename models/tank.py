from datetime import date
from enum import Enum
from typing import Optional
from sqlalchemy import Column, Integer, String, Float, Date, Enum as SAEnum
from models.base import Base


class TankStatus(Enum):
    AVAILABLE = "available"
    CLEANING = "cleaning"
    MAINTENANCE = "maintenance"


class TankType(Enum):
    TWENTY_L = "20L"
    PBR = "PBR"
    A = "A"
    B = "B"
    C = "C"


def _tank_status_values(enum_class):
    return [e.value for e in enum_class]


def _tank_type_values(enum_class):
    return [e.value for e in enum_class]


class Tank(Base):
    __tablename__ = "tanks"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    tank_type = Column(
        SAEnum(TankType, values_callable=_tank_type_values, name="tank_type"),
        nullable=False,
    )
    capacity = Column(Float, nullable=False)
    max_transfers = Column(Integer, nullable=False)
    growth_duration = Column(Integer, nullable=False)
    inter_transfer_wait = Column(Integer, nullable=False, default=0)
    last_transfer_date = Column(Date, nullable=True)
    transfers_used = Column(Integer, default=0, nullable=False)
    status = Column(
        SAEnum(TankStatus, values_callable=_tank_status_values, name="tank_status"),
        default=TankStatus.AVAILABLE,
        nullable=False,
    )

    def __init__(
        self,
        id: int,
        name: str,
        tank_type: TankType,
        capacity: float,
        max_transfers: int,
        growth_duration: int,
        inter_transfer_wait: int = 0,
        last_transfer_date: Optional[date] = None,
        transfers_used: int = 0,
        status: TankStatus = TankStatus.AVAILABLE,
    ):
        self.id = id
        self.name = name
        self.tank_type = tank_type
        self.capacity = capacity
        self.max_transfers = max_transfers
        self.growth_duration = growth_duration
        self.inter_transfer_wait = inter_transfer_wait
        self.last_transfer_date = last_transfer_date
        self.transfers_used = transfers_used
        self.status = status

    def can_transfer(self) -> bool:
        return (
            self.status == TankStatus.AVAILABLE
            and self.transfers_used < self.max_transfers
        )

    def is_wait_elapsed(self, as_of_date: date) -> bool:
        if self.last_transfer_date is None:
            return True
        return (as_of_date - self.last_transfer_date).days >= self.inter_transfer_wait

    def ready_in_days(self, as_of_date: date) -> int:
        """Days until inter_transfer_wait elapses; 0 if already elapsed or never donated."""
        if self.last_transfer_date is None:
            return 0
        elapsed = (as_of_date - self.last_transfer_date).days
        return max(0, self.inter_transfer_wait - elapsed)

    def is_growth_complete(self, inoculated_date: Optional[date], as_of_date: date) -> bool:
        """True if growth_duration has elapsed since inoculated_date. A tank
        with no tracked inoculation (inoculated_date=None — an origin tank
        filled from outside the system, e.g. 20L) has no growth gate."""
        if inoculated_date is None:
            return True
        return (as_of_date - inoculated_date).days >= self.growth_duration

    def increment_transfers(self) -> None:
        if self.status != TankStatus.AVAILABLE:
            raise ValueError(
                f"Tank '{self.name}' cannot transfer: status is {self.status.value}"
            )
        self.transfers_used += 1
        if self.transfers_used >= self.max_transfers:
            self.status = TankStatus.CLEANING

    def decrement_transfers(self) -> None:
        if self.transfers_used <= 0:
            raise ValueError(
                f"Tank '{self.name}' has no transfers to decrement."
            )
        was_at_max = self.transfers_used >= self.max_transfers
        self.transfers_used -= 1
        if was_at_max and self.status == TankStatus.CLEANING:
            self.status = TankStatus.AVAILABLE

    def reset_transfers(self) -> None:
        self.transfers_used = 0
        self.status = TankStatus.AVAILABLE

    def set_maintenance(self) -> None:
        self.status = TankStatus.MAINTENANCE

    def discard(self) -> None:
        self.transfers_used = 0
        self.status = TankStatus.MAINTENANCE

    @classmethod
    def get(cls, tank_id: int) -> "Tank":
        from db import db_session
        tank = db_session.get(cls, tank_id)
        if tank is None:
            raise ValueError(f"Tank {tank_id} not found")
        return tank

    def __repr__(self) -> str:
        return (
            f"Tank(id={self.id}, name='{self.name}', type={self.tank_type.value}, "
            f"status={self.status.value}, transfers={self.transfers_used}/{self.max_transfers})"
        )
