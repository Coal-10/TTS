from sqlalchemy import Column, Integer, Float, Boolean, ForeignKey
from models.base import Base
from models.tank import TankType


VALID_ROUTES: set[tuple[TankType, TankType]] = {
    (TankType.TWENTY_L, TankType.PBR),
    (TankType.TWENTY_L, TankType.A),
    (TankType.PBR,      TankType.A),
    (TankType.A,        TankType.B),
    (TankType.A,        TankType.A),
    (TankType.B,        TankType.C),
}


class Pipeline(Base):
    __tablename__ = "pipelines"

    id = Column(Integer, primary_key=True)
    source_tank_id = Column(Integer, ForeignKey("tanks.id"), nullable=False)
    target_tank_id = Column(Integer, ForeignKey("tanks.id"), nullable=False)
    default_transfer_percentage = Column(Float, nullable=False)
    active = Column(Boolean, default=True, nullable=False)

    def __init__(
        self,
        id: int,
        source_tank_id: int,
        target_tank_id: int,
        default_transfer_percentage: float,
        active: bool = True,
    ):
        self.id = id
        self.source_tank_id = source_tank_id
        self.target_tank_id = target_tank_id
        self.default_transfer_percentage = default_transfer_percentage
        self.active = active

    def deactivate(self) -> None:
        self.active = False

    def activate(self) -> None:
        self.active = True

    def is_available(self) -> bool:
        return self.active

    @classmethod
    def create(
        cls,
        source_tank: "Tank",
        target_tank: "Tank",
        default_transfer_percentage: float,
    ) -> "Pipeline":
        from db import db_session
        route = (source_tank.tank_type, target_tank.tank_type)
        if route not in VALID_ROUTES:
            raise ValueError(
                f"Invalid route: {source_tank.tank_type.value} → {target_tank.tank_type.value}"
            )
        pipeline = cls(
            id=None,
            source_tank_id=source_tank.id,
            target_tank_id=target_tank.id,
            default_transfer_percentage=default_transfer_percentage,
        )
        db_session.add(pipeline)
        db_session.flush()
        return pipeline

    @classmethod
    def get(cls, pipeline_id: int) -> "Pipeline":
        from db import db_session
        pipeline = db_session.get(cls, pipeline_id)
        if pipeline is None:
            raise ValueError(f"Pipeline {pipeline_id} not found")
        return pipeline

    @classmethod
    def get_active_by_source_tank(cls, tank_id: int) -> list["Pipeline"]:
        from db import db_session
        return (
            db_session.query(cls)
            .filter(cls.source_tank_id == tank_id, cls.active.is_(True))
            .all()
        )

    @classmethod
    def get_all_active(cls) -> list["Pipeline"]:
        from db import db_session
        return db_session.query(cls).filter(cls.active.is_(True)).all()

    @classmethod
    def get_by_tank(cls, tank_id: int) -> list["Pipeline"]:
        from db import db_session
        return (
            db_session.query(cls)
            .filter(
                (cls.source_tank_id == tank_id) | (cls.target_tank_id == tank_id)
            )
            .all()
        )

    def __repr__(self) -> str:
        state = "active" if self.active else "inactive"
        return (
            f"Pipeline(id={self.id}, source={self.source_tank_id}, "
            f"target={self.target_tank_id}, default={self.default_transfer_percentage}%, {state})"
        )
