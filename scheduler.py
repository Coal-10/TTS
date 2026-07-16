from dataclasses import dataclass, field
from datetime import date, timedelta

from models.tank import Tank, TankStatus
from models.pipeline import Pipeline
from models.transfer import Transfer


@dataclass
class SchedulerResult:
    success: bool
    reason: str | None = None
    data: dict = field(default_factory=dict)


class Scheduler:

    @staticmethod
    def schedule_transfer(
        pipeline_id: int,
        transfer_percentage: float,
        scheduled_date: date,
    ) -> SchedulerResult:
        pipeline = Pipeline.get(pipeline_id)

        if not pipeline.is_available():
            return SchedulerResult(
                success=False,
                reason=f"Pipeline {pipeline_id} is inactive",
            )

        tank = Tank.get(pipeline.source_tank_id)

        if not tank.can_transfer():
            return SchedulerResult(
                success=False,
                reason=Scheduler._transfer_blocked_reason(tank),
            )

        if not tank.is_wait_elapsed(scheduled_date):
            next_available = tank.last_transfer_date.toordinal() + tank.inter_transfer_wait
            next_date = date.fromordinal(next_available)
            return SchedulerResult(
                success=False,
                reason=f"Tank '{tank.name}' is not available until {next_date} (inter-transfer wait: {tank.inter_transfer_wait} days)",
            )

        last_inoculation = Transfer.get_last_completed_incoming(tank.id)
        inoculated_date = last_inoculation.executed_date if last_inoculation else None
        if not tank.is_growth_complete(inoculated_date, scheduled_date):
            ready_date = inoculated_date + timedelta(days=tank.growth_duration)
            return SchedulerResult(
                success=False,
                reason=f"Tank '{tank.name}' is still growing — ready {ready_date} (growth duration: {tank.growth_duration} days)",
            )

        transfer = Transfer.create(pipeline_id, transfer_percentage, scheduled_date)
        tank.increment_transfers()
        return SchedulerResult(success=True, data={"transfer": transfer, "tank": tank})

    @staticmethod
    def execute_transfer(transfer_id: int, executed_date: date | None = None) -> SchedulerResult:
        transfer = Transfer.get(transfer_id)

        if not transfer.is_cancellable():
            return SchedulerResult(
                success=False,
                reason=f"Transfer {transfer_id} cannot be executed: status is {transfer.status.value}",
            )

        pipeline = Pipeline.get(transfer.pipeline_id)

        if not pipeline.is_available():
            return SchedulerResult(
                success=False,
                reason=f"Pipeline {pipeline.id} is inactive and cannot be used for transfers",
            )

        resolved_date = executed_date or date.today()
        transfer.execute(resolved_date)

        tank = Tank.get(pipeline.source_tank_id)
        tank.last_transfer_date = resolved_date

        return SchedulerResult(success=True, data={"transfer": transfer})

    @staticmethod
    def cancel_transfer(transfer_id: int) -> SchedulerResult:
        transfer = Transfer.get(transfer_id)

        if not transfer.is_cancellable():
            return SchedulerResult(
                success=False,
                reason=f"Transfer {transfer_id} cannot be cancelled: status is {transfer.status.value}",
            )

        pipeline = Pipeline.get(transfer.pipeline_id)
        tank = Tank.get(pipeline.source_tank_id)

        transfer.cancel()
        tank.decrement_transfers()
        return SchedulerResult(success=True, data={"transfer": transfer, "tank": tank})

    @staticmethod
    def discard_tank(tank_id: int, auto_cancel_transfers: bool = False) -> SchedulerResult:
        tank = Tank.get(tank_id)
        tank.discard()

        pipelines = Pipeline.get_by_tank(tank_id)
        for pipeline in pipelines:
            pipeline.deactivate()

        pipeline_ids = [p.id for p in pipelines]
        scheduled_transfers = Transfer.get_scheduled_by_pipeline_ids(pipeline_ids)

        cancelled_transfers = []
        pending_transfers = []

        pipeline_map = {p.id: p for p in pipelines}

        if auto_cancel_transfers:
            for transfer in scheduled_transfers:
                pipeline = pipeline_map[transfer.pipeline_id]
                if pipeline.source_tank_id != tank_id:
                    source_tank = Tank.get(pipeline.source_tank_id)
                    source_tank.decrement_transfers()
                transfer.cancel()
                cancelled_transfers.append(transfer)
        else:
            pending_transfers = scheduled_transfers

        return SchedulerResult(
            success=True,
            data={
                "deactivated_pipelines": pipelines,
                "cancelled_transfers": cancelled_transfers,
                "pending_transfers": pending_transfers,
            },
        )

    @staticmethod
    def schedule_split(
        pipeline_id_1: int,
        pipeline_id_2: int,
        scheduled_date: date,
    ) -> SchedulerResult:
        pipeline_1 = Pipeline.get(pipeline_id_1)
        pipeline_2 = Pipeline.get(pipeline_id_2)

        if pipeline_1.source_tank_id != pipeline_2.source_tank_id:
            return SchedulerResult(
                success=False,
                reason="Both pipelines must share the same source tank for a split",
            )

        tank = Tank.get(pipeline_1.source_tank_id)

        if tank.transfers_used + 2 > tank.max_transfers:
            return SchedulerResult(
                success=False,
                reason=Scheduler._transfer_blocked_reason(tank),
            )

        if not tank.can_transfer():
            return SchedulerResult(
                success=False,
                reason=Scheduler._transfer_blocked_reason(tank),
            )

        last_inoculation = Transfer.get_last_completed_incoming(tank.id)
        inoculated_date = last_inoculation.executed_date if last_inoculation else None
        if not tank.is_growth_complete(inoculated_date, scheduled_date):
            ready_date = inoculated_date + timedelta(days=tank.growth_duration)
            return SchedulerResult(
                success=False,
                reason=f"Tank '{tank.name}' is still growing — ready {ready_date} (growth duration: {tank.growth_duration} days)",
            )

        transfer_1 = Transfer.create(pipeline_id_1, pipeline_1.default_transfer_percentage, scheduled_date)
        tank.increment_transfers()
        transfer_2 = Transfer.create(pipeline_id_2, pipeline_2.default_transfer_percentage, scheduled_date)
        tank.increment_transfers()

        return SchedulerResult(
            success=True,
            data={"transfers": [transfer_1, transfer_2], "tank": tank},
        )

    @staticmethod
    def reset_tank(tank_id: int) -> SchedulerResult:
        tank = Tank.get(tank_id)

        if tank.status == TankStatus.MAINTENANCE:
            return SchedulerResult(
                success=False,
                reason=f"Tank '{tank.name}' is out of service — create new pipeline routes before returning it to service",
            )

        tank.reset_transfers()
        return SchedulerResult(success=True, data={"tank": tank})

    @staticmethod
    def _transfer_blocked_reason(tank: Tank) -> str:
        if tank.status == TankStatus.CLEANING:
            return f"Tank '{tank.name}' is in cleaning cycle"
        if tank.status == TankStatus.MAINTENANCE:
            return f"Tank '{tank.name}' is out of service"
        return f"Tank '{tank.name}' has reached its maximum transfer count"
