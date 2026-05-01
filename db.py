import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, scoped_session

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://tts:tts@localhost:5432/tts")

engine = create_engine(DATABASE_URL)
session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
db_session = scoped_session(session_factory)


def init_db():
    from models.base import Base
    import models.tank      # noqa: F401 — registers Tank with Base
    import models.pipeline  # noqa: F401 — registers Pipeline with Base
    import models.transfer  # noqa: F401 — registers Transfer with Base
    Base.metadata.create_all(engine)
