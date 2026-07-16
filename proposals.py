"""Static stand-in for a future auto-scheduling algorithm.

docs/scheduler.md explicitly lists "scheduling logic (deciding *when*
transfers should occur)" as out of scope for now. These functions do not
implement that — they pick a few real, active pipelines/tanks from the
database and fabricate plausible dates so the auto-scheduler UI has
something real to render against, not hardcoded fake IDs. Replace with a
real proposal engine when that scope is taken on.
"""
from datetime import date, timedelta

REASONS = [
    "next in rotation",
    "growth window complete",
    "source ready to donate",
    "capacity available downstream",
    "inter-transfer wait satisfied",
]


def get_mock_proposals(pipelines, tanks_by_id, count=5):
    candidates = [
        p for p in pipelines
        if p.active and tanks_by_id.get(p.source_tank_id, None)
        and tanks_by_id[p.source_tank_id].status.value == "available"
    ]
    proposals = []
    for i, p in enumerate(candidates[:count]):
        proposals.append({
            "pipeline": p,
            "source": tanks_by_id[p.source_tank_id],
            "target": tanks_by_id.get(p.target_tank_id),
            "suggested_date": date.today() + timedelta(days=3 + i * 2),
            "pct": p.default_transfer_percentage,
            "reason": REASONS[i % len(REASONS)],
        })
    return proposals


def get_mock_blockers(tanks):
    blockers = []
    for t in tanks:
        if t.status.value == "cleaning":
            blockers.append({"tank": t, "reason": "cleaning cycle in progress"})
        elif t.status.value == "maintenance":
            blockers.append({"tank": t, "reason": "offline — pipelines need rerouting"})
    return blockers
