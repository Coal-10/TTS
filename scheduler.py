from dataclasses import dataclass, field
from datetime import date, timedelta

from models.tank import Tank, TankStatus, TankType
from models.pipeline import Pipeline
from models.transfer import Transfer


@dataclass
class SchedulerResult:
    success: bool
    reason: str | None = None
    data: dict = field(default_factory=dict)


@dataclass
class TransferProposal:
    """A suggested next transfer for an active pipeline, computed live from
    current Tank/Pipeline/Transfer state — never persisted. Accepting one
    means calling schedule_transfer (or schedule_split, when pipeline_id_2
    is set) with exactly these values."""
    pipeline_id: int
    source_tank_id: int
    target_tank_id: int
    suggested_date: date
    percentage: float
    reason: str
    pipeline_id_2: int | None = None
    target_tank_id_2: int | None = None

    @property
    def is_split(self) -> bool:
        return self.pipeline_id_2 is not None


@dataclass
class ProposalConflict:
    """More ready routes than a tank has remaining capacity for — the
    engine does not pick one; a human decides."""
    tank_id: int
    reason: str
    candidate_pipeline_ids: list[int]


@dataclass
class ProposalBlocker:
    """A tank with active outgoing pipelines that currently can't be
    scheduled at all (cleaning, maintenance, or already at capacity)."""
    tank_id: int
    reason: str


@dataclass
class ProposalSet:
    proposals: list[TransferProposal] = field(default_factory=list)
    conflicts: list[ProposalConflict] = field(default_factory=list)
    blockers: list[ProposalBlocker] = field(default_factory=list)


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

        tank = Tank.get(pipeline.source_tank_id)

        if not tank.can_transfer():
            return SchedulerResult(
                success=False,
                reason=Scheduler._transfer_blocked_reason(tank),
            )

        resolved_date = executed_date or date.today()
        transfer.execute(resolved_date)

        tank.last_transfer_date = resolved_date
        tank.increment_transfers()

        return SchedulerResult(success=True, data={"transfer": transfer, "tank": tank})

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

        if auto_cancel_transfers:
            for transfer in scheduled_transfers:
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
        transfer_2 = Transfer.create(pipeline_id_2, pipeline_2.default_transfer_percentage, scheduled_date)

        return SchedulerResult(
            success=True,
            data={"transfers": [transfer_1, transfer_2], "tank": tank},
        )

    @staticmethod
    def reset_tank(tank_id: int) -> SchedulerResult:
        """Empties a tank and returns it to service, from any status —
        routine end-of-cycle reset (CLEANING), returning from downtime
        once repaired (MAINTENANCE), or an early/emergency empty
        (AVAILABLE, e.g. contamination discovered mid-cycle)."""
        tank = Tank.get(tank_id)
        tank.reset_transfers()
        return SchedulerResult(success=True, data={"tank": tank})

    @staticmethod
    def propose_transfers(as_of_date: date | None = None) -> ProposalSet:
        """Computes what a human could reasonably schedule right now, live
        from current state — nothing here is persisted. For each active
        pipeline without an already-pending scheduled transfer, proposes
        the earliest date its source tank's wait/growth constraints allow.
        A→A split-eligible tanks are proposed as one atomic pair. A tank
        with more ready routes than remaining capacity is a conflict, not
        an auto-pick — matches how discard_tank never auto-reroutes."""
        as_of_date = as_of_date or date.today()
        result = ProposalSet()

        pipelines_by_source: dict[int, list[Pipeline]] = {}
        for p in Pipeline.get_all_active():
            pipelines_by_source.setdefault(p.source_tank_id, []).append(p)

        for tank_id, pipelines in pipelines_by_source.items():
            tank = Tank.get(tank_id)

            if tank.status != TankStatus.AVAILABLE:
                result.blockers.append(ProposalBlocker(
                    tank_id=tank.id, reason=Scheduler._transfer_blocked_reason(tank),
                ))
                continue

            remaining = tank.max_transfers - tank.transfers_used
            if remaining <= 0:
                result.blockers.append(ProposalBlocker(
                    tank_id=tank.id, reason=Scheduler._transfer_blocked_reason(tank),
                ))
                continue

            already_pending = {
                t.pipeline_id for t in Transfer.get_scheduled_by_pipeline_ids([p.id for p in pipelines])
            }
            candidates = [p for p in pipelines if p.id not in already_pending]
            if not candidates:
                continue

            wait_ready = (
                tank.last_transfer_date + timedelta(days=tank.inter_transfer_wait)
                if tank.last_transfer_date else as_of_date
            )
            last_inoculation = Transfer.get_last_completed_incoming(tank.id)
            growth_ready = (
                last_inoculation.executed_date + timedelta(days=tank.growth_duration)
                if last_inoculation else as_of_date
            )
            suggested_date = max(as_of_date, wait_ready, growth_ready)

            reasons = []
            if wait_ready > as_of_date:
                reasons.append(f"inter-transfer wait until {wait_ready}")
            if growth_ready > as_of_date:
                reasons.append(f"growing until {growth_ready}")
            reason = " · ".join(reasons) if reasons else "ready now"

            a_to_a, others = [], []
            for p in candidates:
                target = Tank.get(p.target_tank_id)
                (a_to_a if tank.tank_type == TankType.A and target.tank_type == TankType.A else others).append(p)

            remaining_slots = remaining
            unpaired_split = []
            if len(a_to_a) >= 2 and remaining_slots >= 2:
                p1, p2 = sorted(a_to_a, key=lambda p: p.id)[:2]
                result.proposals.append(TransferProposal(
                    pipeline_id=p1.id, pipeline_id_2=p2.id,
                    source_tank_id=tank.id,
                    target_tank_id=p1.target_tank_id, target_tank_id_2=p2.target_tank_id,
                    suggested_date=suggested_date, percentage=p1.default_transfer_percentage,
                    reason=reason,
                ))
                remaining_slots -= 2
                unpaired_split = sorted(a_to_a, key=lambda p: p.id)[2:]
            else:
                unpaired_split = a_to_a

            if unpaired_split:
                result.conflicts.append(ProposalConflict(
                    tank_id=tank.id,
                    reason="unpaired A→A route(s) — needs a second target to split",
                    candidate_pipeline_ids=[p.id for p in unpaired_split],
                ))

            if len(others) <= remaining_slots:
                for p in others:
                    result.proposals.append(TransferProposal(
                        pipeline_id=p.id, source_tank_id=tank.id, target_tank_id=p.target_tank_id,
                        suggested_date=suggested_date, percentage=p.default_transfer_percentage,
                        reason=reason,
                    ))
            elif others:
                result.conflicts.append(ProposalConflict(
                    tank_id=tank.id,
                    reason=f"{len(others)} ready routes but only {remaining_slots} slot(s) left",
                    candidate_pipeline_ids=[p.id for p in others],
                ))

        return result

    @staticmethod
    def _transfer_blocked_reason(tank: Tank) -> str:
        if tank.status == TankStatus.CLEANING:
            return f"Tank '{tank.name}' is in cleaning cycle"
        if tank.status == TankStatus.MAINTENANCE:
            return f"Tank '{tank.name}' is out of service"
        return f"Tank '{tank.name}' has reached its maximum transfer count"
