from datetime import date
from enum import Enum
from typing import Optional
from sqlalchemy import Column, Integer, Float, Date, ForeignKey, Enum as SAEnum
from models.base import Base
from models.pipeline import Pipeline


class TransferStatus(Enum):
    SCHEDULED = "scheduled"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


def _transfer_status_values(enum_class):
    return [e.value for e in enum_class]


class Transfer(Base):
    __tablename__ = "transfers"

    id = Column(Integer, primary_key=True)
    pipeline_id = Column(Integer, ForeignKey("pipelines.id"), nullable=False)
    transfer_percentage = Column(Float, nullable=False)
    scheduled_date = Column(Date, nullable=False)
    executed_date = Column(Date, nullable=True)
    status = Column(
        SAEnum(TransferStatus, values_callable=_transfer_status_values, name="transfer_status"),
        default=TransferStatus.SCHEDULED,
        nullable=False,
    )

    def __init__(
        self,
        pipeline_id: int,
        transfer_percentage: float,
        scheduled_date: date,
        id: int | None = None,
        executed_date: Optional[date] = None,
        status: TransferStatus = TransferStatus.SCHEDULED,
    ):
        self.id = id
        self.pipeline_id = pipeline_id
        self.transfer_percentage = transfer_percentage
        self.scheduled_date = scheduled_date
        self.executed_date = executed_date
        self.status = status

    def execute(self, executed_date: date) -> None:
        if self.status != TransferStatus.SCHEDULED:
            raise ValueError(
                f"Transfer {self.id} cannot be executed: status is {self.status.value}"
            )
        self.executed_date = executed_date
        self.status = TransferStatus.COMPLETED

    def cancel(self) -> None:
        if self.status != TransferStatus.SCHEDULED:
            raise ValueError(
                f"Transfer {self.id} cannot be cancelled: status is {self.status.value}"
            )
        self.status = TransferStatus.CANCELLED

    def is_executed(self) -> bool:
        return self.status == TransferStatus.COMPLETED

    def is_cancellable(self) -> bool:
        return self.status == TransferStatus.SCHEDULED

    @classmethod
    def create(cls, pipeline_id: int, transfer_percentage: float, scheduled_date: date) -> "Transfer":
        from db import db_session
        transfer = cls(pipeline_id=pipeline_id, transfer_percentage=transfer_percentage, scheduled_date=scheduled_date)
        db_session.add(transfer)
        db_session.flush()
        return transfer

    @classmethod
    def get(cls, transfer_id: int) -> "Transfer":
        from db import db_session
        transfer = db_session.get(cls, transfer_id)
        if transfer is None:
            raise ValueError(f"Transfer {transfer_id} not found")
        return transfer

    @classmethod
    def get_scheduled_by_pipeline_ids(cls, pipeline_ids: list[int]) -> list["Transfer"]:
        from db import db_session
        return (
            db_session.query(cls)
            .filter(
                cls.pipeline_id.in_(pipeline_ids),
                cls.status == TransferStatus.SCHEDULED,
            )
            .all()
        )

    @classmethod
    def get_last_completed_incoming(cls, target_tank_id: int) -> Optional["Transfer"]:
        """Most recent completed transfer whose pipeline targets this tank —
        i.e. when the tank was last inoculated. None if it never has been."""
        from db import db_session
        return (
            db_session.query(cls)
            .join(Pipeline, cls.pipeline_id == Pipeline.id)
            .filter(
                Pipeline.target_tank_id == target_tank_id,
                cls.status == TransferStatus.COMPLETED,
            )
            .order_by(cls.executed_date.desc())
            .first()
        )

    def __repr__(self) -> str:
        return (
            f"Transfer(id={self.id}, pipeline={self.pipeline_id}, "
            f"{self.transfer_percentage}%, scheduled={self.scheduled_date}, "
            f"status={self.status.value})"
        )
