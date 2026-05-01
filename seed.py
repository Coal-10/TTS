from datetime import date
from db import init_db, db_session
from models.tank import Tank, TankStatus
from models.pipeline import Pipeline
from models.transfer import Transfer, TransferStatus

init_db()

# Clear existing data in reverse dependency order
db_session.query(Transfer).delete()
db_session.query(Pipeline).delete()
db_session.query(Tank).delete()
db_session.commit()

# Tanks
tank_a = Tank(id=1, name="Tank A", capacity=1000.0, max_transfers=3, growth_duration=7)
tank_b = Tank(id=2, name="Tank B", capacity=500.0, max_transfers=5, growth_duration=5)
tank_c = Tank(id=3, name="Tank C", capacity=500.0, max_transfers=5, growth_duration=5)

# Pipelines
pipeline_ab = Pipeline(id=1, source_tank_id=1, target_tank_id=2, default_transfer_percentage=25.0)
pipeline_ac = Pipeline(id=2, source_tank_id=1, target_tank_id=3, default_transfer_percentage=25.0)

# Scheduled transfers
transfer_1 = Transfer(id=1, pipeline_id=1, transfer_percentage=25.0, scheduled_date=date(2026, 5, 5))
transfer_2 = Transfer(id=2, pipeline_id=2, transfer_percentage=25.0, scheduled_date=date(2026, 5, 6))

db_session.add_all([tank_a, tank_b, tank_c])
db_session.flush()  # tanks must exist before pipelines reference them

db_session.add_all([pipeline_ab, pipeline_ac])
db_session.flush()  # pipelines must exist before transfers reference them

db_session.add_all([transfer_1, transfer_2])
db_session.commit()

print("Seeded: 3 tanks, 2 pipelines, 2 transfers")
