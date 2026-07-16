from datetime import date, timedelta
from flask import Flask, render_template, redirect, url_for, request, flash
from sqlalchemy import func
from db import db_session, init_db
from models.tank import Tank, TankStatus, TankType
from models.pipeline import Pipeline, VALID_ROUTES
from models.transfer import Transfer, TransferStatus
from scheduler import Scheduler

app = Flask(__name__)
app.secret_key = "tts-dev"
app.jinja_env.globals["timedelta"] = timedelta

# Per-type defaults for the new-tank form (docs/tank_types.md) — a UI
# prefill convenience only. Every field stays editable/overridable, per
# CLAUDE.md: "They can be overridden per tank instance if the physical
# tank differs from the type default."
TANK_TYPE_DEFAULTS = {
    TankType.TWENTY_L: {"capacity": 20,    "max_transfers": 4,  "growth_duration": 7,  "inter_transfer_wait": 7},
    TankType.PBR:      {"capacity": 200,   "max_transfers": 4,  "growth_duration": 28, "inter_transfer_wait": 7},
    TankType.A:        {"capacity": 2000,  "max_transfers": 1,  "growth_duration": 10, "inter_transfer_wait": 0},
    TankType.B:        {"capacity": 5000,  "max_transfers": 3,  "growth_duration": 7,  "inter_transfer_wait": 4},
    TankType.C:        {"capacity": 40000, "max_transfers": 99, "growth_duration": 0,  "inter_transfer_wait": 0},
}


@app.teardown_appcontext
def shutdown_session(exception=None):
    db_session.remove()


# ── Availability bands ──────────────────────────────────────────────────────
# Ports computeBands() from design/wireframes/schedule-views.jsx: walks each
# day in [window_start, window_end) and marks free/growing/cooldown/cleaning/
# offline from real Transfer history + Tank.growth_duration/inter_transfer_wait,
# then compresses consecutive same-state days into bands.

def compute_availability_bands(tank, transfers, pipeline_map, window_start, window_end):
    days_count = (window_end - window_start).days
    if days_count <= 0:
        return []

    if tank.status == TankStatus.MAINTENANCE:
        return [{"start": window_start, "end": window_end, "kind": "offline"}]

    days = ["free"] * days_count

    def day_index(d):
        return (d - window_start).days

    incoming = [
        t for t in transfers
        if pipeline_map.get(t.pipeline_id)
        and pipeline_map[t.pipeline_id].target_tank_id == tank.id
    ]
    outgoing = [
        t for t in transfers
        if pipeline_map.get(t.pipeline_id)
        and pipeline_map[t.pipeline_id].source_tank_id == tank.id
    ]

    for t in incoming:
        start = day_index(t.scheduled_date)
        for i in range(0, tank.growth_duration + 1):
            d = start + i
            if 0 <= d < days_count and days[d] == "free":
                days[d] = "growing"

    for t in outgoing:
        start = day_index(t.scheduled_date)
        for i in range(1, tank.inter_transfer_wait + 1):
            d = start + i
            if 0 <= d < days_count and days[d] == "free":
                days[d] = "cooldown"

    if tank.status == TankStatus.CLEANING:
        today_idx = day_index(date.today())
        for i in range(max(0, today_idx - 4), min(days_count, today_idx + 4)):
            days[i] = "cleaning"

    bands = []
    cur_kind = days[0]
    cur_start = 0
    for i in range(1, days_count):
        if days[i] != cur_kind:
            bands.append({
                "start": window_start + timedelta(days=cur_start),
                "end": window_start + timedelta(days=i),
                "kind": cur_kind,
            })
            cur_kind = days[i]
            cur_start = i
    bands.append({
        "start": window_start + timedelta(days=cur_start),
        "end": window_end,
        "kind": cur_kind,
    })
    return bands


# ── Dashboard ─────────────────────────────────────────────────────────────────

@app.route("/")
def dashboard():
    tanks = db_session.query(Tank).order_by(Tank.tank_type, Tank.name).all()
    today = date.today()

    upcoming = (
        db_session.query(Transfer)
        .filter(Transfer.status == TransferStatus.SCHEDULED)
        .order_by(Transfer.scheduled_date)
        .all()
    )

    pipeline_map = {p.id: p for p in db_session.query(Pipeline).all()}

    return render_template(
        "dashboard.html",
        tanks=tanks,
        upcoming=upcoming,
        pipeline_map=pipeline_map,
        today=today,
        TankStatus=TankStatus,
        TransferStatus=TransferStatus,
    )


# ── Pre-production ───────────────────────────────────────────────────────────

@app.route("/pre-production")
def pre_production():
    today = date.today()
    all_tanks = db_session.query(Tank).all()
    tank_by_id = {t.id: t for t in all_tanks}
    pipeline_map = {p.id: p for p in db_session.query(Pipeline).all()}

    scheduled = (
        db_session.query(Transfer)
        .filter(Transfer.status == TransferStatus.SCHEDULED)
        .order_by(Transfer.scheduled_date)
        .all()
    )
    next_by_source_tank = {}
    for t in scheduled:
        p = pipeline_map.get(t.pipeline_id)
        if p and p.source_tank_id not in next_by_source_tank:
            next_by_source_tank[p.source_tank_id] = (t, p)

    def sort_key(t):
        order = {TankStatus.AVAILABLE: 0, TankStatus.CLEANING: 2, TankStatus.MAINTENANCE: 3}
        return (order.get(t.status, 1), t.name)

    twenty_l = sorted((t for t in all_tanks if t.tank_type == TankType.TWENTY_L), key=sort_key)
    pbrs = sorted((t for t in all_tanks if t.tank_type == TankType.PBR), key=sort_key)

    return render_template(
        "pre_production.html",
        twenty_l=twenty_l,
        pbrs=pbrs,
        tank_by_id=tank_by_id,
        next_by_source_tank=next_by_source_tank,
        today=today,
        TankStatus=TankStatus,
    )


# ── Production ────────────────────────────────────────────────────────────────

@app.route("/production")
def production():
    today = date.today()
    all_tanks = db_session.query(Tank).all()
    tank_by_id = {t.id: t for t in all_tanks}
    a_tanks = sorted((t for t in all_tanks if t.tank_type == TankType.A), key=lambda t: t.name)
    b_tanks = sorted((t for t in all_tanks if t.tank_type == TankType.B), key=lambda t: t.name)
    c_tanks = sorted((t for t in all_tanks if t.tank_type == TankType.C), key=lambda t: t.name)
    a_ids = {t.id for t in a_tanks}
    b_ids = {t.id for t in b_tanks}
    c_ids = {t.id for t in c_tanks}

    all_pipelines = db_session.query(Pipeline).all()
    pipeline_map = {p.id: p for p in all_pipelines}
    active_pipelines = [p for p in all_pipelines if p.active]

    # Tree layout: A row, B row, C tanks fanned out under their feeding B.
    layout = {}
    a_y, b_y, c_y = 70, 230, 400
    for i, t in enumerate(a_tanks):
        layout[t.id] = {"x": 70 + i * 140, "y": a_y}
    for i, t in enumerate(b_tanks):
        layout[t.id] = {"x": 70 + i * 140, "y": b_y}

    c_by_b = {}
    for p in active_pipelines:
        if p.source_tank_id in b_ids and p.target_tank_id in c_ids:
            c_by_b.setdefault(p.source_tank_id, []).append(p.target_tank_id)
    for b_id, fed_c_ids in c_by_b.items():
        bx = layout[b_id]["x"]
        for ci, c_id in enumerate(fed_c_ids):
            layout[c_id] = {"x": bx - 30 + ci * 30, "y": c_y + (ci % 2) * 22}
    placed_c_ids = {cid for ids in c_by_b.values() for cid in ids}
    for i, t in enumerate(c for c in c_tanks if c.id not in placed_c_ids):
        layout[t.id] = {"x": 700 + i * 40, "y": c_y}

    lines = []
    for p in active_pipelines:
        s = layout.get(p.source_tank_id)
        tgt = layout.get(p.target_tank_id)
        if s and tgt:
            is_split = p.source_tank_id in a_ids and p.target_tank_id in a_ids
            lines.append({"x1": s["x"], "y1": s["y"] + 24, "x2": tgt["x"], "y2": tgt["y"] - 4, "split": is_split})

    # Month agenda: transfers touching A/B/C in a window around today.
    relevant_tank_ids = a_ids | b_ids | c_ids
    window_start = today - timedelta(days=4)
    window_end = today + timedelta(days=21)
    transfers = (
        db_session.query(Transfer)
        .filter(Transfer.status != TransferStatus.CANCELLED)
        .filter(Transfer.scheduled_date >= window_start, Transfer.scheduled_date <= window_end)
        .order_by(Transfer.scheduled_date)
        .all()
    )
    agenda = [
        (t, pipeline_map[t.pipeline_id])
        for t in transfers
        if pipeline_map.get(t.pipeline_id)
        and (pipeline_map[t.pipeline_id].source_tank_id in relevant_tank_ids
             or pipeline_map[t.pipeline_id].target_tank_id in relevant_tank_ids)
    ]

    return render_template(
        "production.html",
        a_tanks=a_tanks, b_tanks=b_tanks, c_tanks=c_tanks,
        layout=layout, lines=lines, agenda=agenda,
        tank_by_id=tank_by_id, today=today,
        TankStatus=TankStatus, TransferStatus=TransferStatus,
    )


# ── Auto-scheduler review ───────────────────────────────────────────────────
# Two tabs sharing the same live-computed proposals/conflicts/blockers
# (Scheduler.propose_transfers): cards and a full-facility lineage overlay.

@app.route("/auto-scheduler")
def auto_scheduler():
    view = request.args.get("view", "cards")
    if view not in ("cards", "lineage"):
        view = "cards"

    all_tanks = db_session.query(Tank).all()
    tank_by_id = {t.id: t for t in all_tanks}
    pipeline_map = {p.id: p for p in db_session.query(Pipeline).all()}
    active_pipelines = Pipeline.get_all_active()

    proposal_set = Scheduler.propose_transfers(as_of_date=date.today())
    proposals = proposal_set.proposals
    conflicts = proposal_set.conflicts
    blockers = proposal_set.blockers

    # Column layout for the lineage overlay: PBR / A / B / C.
    cols = [
        (TankType.PBR, 100, 32), (TankType.A, 340, 44),
        (TankType.B, 580, 60), (TankType.C, 820, 78),
    ]
    layout = {}
    for tank_type, col_x, col_w in cols:
        ts = sorted((t for t in all_tanks if t.tank_type == tank_type), key=lambda t: t.name)
        top, slot = 130, (420 - 20) / max(1, len(ts))
        for i, t in enumerate(ts):
            layout[t.id] = {
                "x": col_x, "w": col_w,
                "y": top + i * slot + (slot - 50) / 2,
                "cy": top + i * slot + slot / 2,
            }

    lines = []
    for p in active_pipelines:
        s, tgt = layout.get(p.source_tank_id), layout.get(p.target_tank_id)
        if s and tgt:
            lines.append({"x1": s["x"] + s["w"] + 2, "y1": s["cy"], "x2": tgt["x"] - 2, "y2": tgt["cy"]})

    proposal_lines = []
    proposal_count_by_tank = {}
    for p in proposals:
        target_ids = [p.target_tank_id] + ([p.target_tank_id_2] if p.is_split else [])
        s = layout.get(p.source_tank_id)
        for target_id in target_ids:
            tgt = layout.get(target_id)
            if s and tgt:
                proposal_lines.append({
                    "x1": s["x"] + s["w"] + 2, "y1": s["cy"], "x2": tgt["x"] - 2, "y2": tgt["cy"],
                    "mid_x": (s["x"] + s["w"] + 2 + tgt["x"] - 2) / 2, "mid_y": s["cy"], "pct": p.percentage,
                })
            proposal_count_by_tank[target_id] = proposal_count_by_tank.get(target_id, 0) + 1
        proposal_count_by_tank[p.source_tank_id] = proposal_count_by_tank.get(p.source_tank_id, 0) + len(target_ids)

    return render_template(
        "auto_scheduler.html",
        view=view,
        proposals=proposals,
        conflicts=conflicts,
        blockers=blockers,
        tank_by_id=tank_by_id,
        pipeline_map=pipeline_map,
        layout_tanks=[t for t in all_tanks if t.id in layout],
        layout=layout,
        lines=lines,
        proposal_lines=proposal_lines,
        proposal_count_by_tank=proposal_count_by_tank,
        TankStatus=TankStatus,
    )


# ── New tank ─────────────────────────────────────────────────────────────────

@app.route("/tanks/new", methods=["GET", "POST"])
def new_tank():
    if request.method == "GET":
        selected_type = request.args.get("type")
        defaults = TANK_TYPE_DEFAULTS.get(TankType.__members__.get(selected_type))
        return render_template(
            "tank_new.html",
            TankType=TankType,
            selected_type=selected_type,
            defaults=defaults,
        )

    name = (request.form.get("name") or "").strip()
    tank_type = TankType.__members__.get(request.form.get("tank_type"))

    if not name or not tank_type:
        flash("Name and tank type are required.", "error")
        return redirect(url_for("new_tank"))

    try:
        capacity = float(request.form.get("capacity"))
        max_transfers = int(request.form.get("max_transfers"))
        growth_duration = int(request.form.get("growth_duration"))
        inter_transfer_wait = int(request.form.get("inter_transfer_wait") or 0)
    except (TypeError, ValueError):
        flash("Capacity, max transfers, growth duration, and wait must be numbers.", "error")
        return redirect(url_for("new_tank", type=tank_type.name))

    next_id = (db_session.query(func.max(Tank.id)).scalar() or 0) + 1
    tank = Tank(
        id=next_id,
        name=name,
        tank_type=tank_type,
        capacity=capacity,
        max_transfers=max_transfers,
        growth_duration=growth_duration,
        inter_transfer_wait=inter_transfer_wait,
    )
    db_session.add(tank)
    db_session.commit()
    flash(f"Tank '{tank.name}' created.", "success")
    return redirect(url_for("tank_detail", tank_id=tank.id))


# ── Tank detail ───────────────────────────────────────────────────────────────

@app.route("/tanks/<int:tank_id>")
def tank_detail(tank_id):
    tank = db_session.get(Tank, tank_id)
    if not tank:
        flash("Tank not found.", "error")
        return redirect(url_for("dashboard"))

    pipelines_out = db_session.query(Pipeline).filter_by(source_tank_id=tank_id).all()
    pipelines_in  = db_session.query(Pipeline).filter_by(target_tank_id=tank_id).all()

    # Resolve target/source tanks for display, and flag which outgoing
    # pipelines can be scheduled here. A→A split routes need
    # Scheduler.schedule_split (two pipelines at once) instead of
    # schedule_transfer, so they're excluded from the per-row form and
    # offered via the dedicated split form below instead.
    target_tanks = {}
    schedulable = {}
    split_route = {}
    for p in pipelines_out:
        t = db_session.get(Tank, p.target_tank_id)
        target_tanks[p.id] = t
        split_route[p.id] = tank.tank_type == TankType.A and t is not None and t.tank_type == TankType.A
        schedulable[p.id] = p.active and not split_route[p.id]

    # schedule_split needs two active A→A pipelines from this tank to choose from.
    split_candidates = [p for p in pipelines_out if p.active and split_route.get(p.id)]

    source_tanks = {p.id: db_session.get(Tank, p.source_tank_id) for p in pipelines_in}

    # Candidate target tanks for a new outgoing pipeline: valid route type,
    # not the tank itself.
    valid_target_types = {tgt for src, tgt in VALID_ROUTES if src == tank.tank_type}
    valid_targets = (
        db_session.query(Tank)
        .filter(Tank.tank_type.in_(valid_target_types), Tank.id != tank.id)
        .order_by(Tank.tank_type, Tank.name)
        .all()
    ) if valid_target_types else []

    pipeline_ids = [p.id for p in pipelines_out]
    transfers = (
        db_session.query(Transfer)
        .filter(Transfer.pipeline_id.in_(pipeline_ids))
        .order_by(Transfer.scheduled_date.desc())
        .all()
    ) if pipeline_ids else []

    return render_template(
        "tank_detail.html",
        tank=tank,
        pipelines_out=pipelines_out,
        pipelines_in=pipelines_in,
        target_tanks=target_tanks,
        source_tanks=source_tanks,
        schedulable=schedulable,
        split_route=split_route,
        split_candidates=split_candidates,
        valid_targets=valid_targets,
        transfers=transfers,
        today=date.today(),
        TankStatus=TankStatus,
        TransferStatus=TransferStatus,
    )


# ── Actions ───────────────────────────────────────────────────────────────────

@app.route("/tanks/<int:tank_id>/pipelines", methods=["POST"])
def create_pipeline(tank_id):
    source = db_session.get(Tank, tank_id)
    if not source:
        flash("Tank not found.", "error")
        return redirect(url_for("dashboard"))

    try:
        target_id = int(request.form.get("target_tank_id"))
        default_pct = float(request.form.get("default_transfer_percentage"))
    except (TypeError, ValueError):
        flash("Select a target tank and enter a valid percentage.", "error")
        return redirect(url_for("tank_detail", tank_id=tank_id))

    target = db_session.get(Tank, target_id)
    if not target:
        flash("Target tank not found.", "error")
        return redirect(url_for("tank_detail", tank_id=tank_id))

    try:
        pipeline = Pipeline.create(source, target, default_pct)
        db_session.commit()
        flash(f"Pipeline created: {source.name} → {target.name} ({default_pct}%).", "success")
    except ValueError as e:
        flash(f"Could not create pipeline: {e}", "error")

    return redirect(url_for("tank_detail", tank_id=tank_id))


@app.route("/pipelines/<int:pipeline_id>/schedule", methods=["POST"])
def schedule_transfer(pipeline_id):
    scheduled_date_raw = request.form.get("scheduled_date")
    pct_raw = request.form.get("transfer_percentage")

    try:
        scheduled_date = date.fromisoformat(scheduled_date_raw)
        transfer_percentage = float(pct_raw)
    except (TypeError, ValueError):
        flash("Enter a valid date and percentage.", "error")
        return redirect(request.referrer or url_for("dashboard"))

    result = Scheduler.schedule_transfer(pipeline_id, transfer_percentage, scheduled_date)
    if result.success:
        db_session.commit()
        flash(f"Transfer scheduled for {scheduled_date}.", "success")
    else:
        flash(f"Could not schedule: {result.reason}", "error")

    return redirect(request.referrer or url_for("dashboard"))


@app.route("/schedule-split", methods=["POST"])
def schedule_split():
    try:
        pipeline_id_1 = int(request.form.get("pipeline_id_1"))
        pipeline_id_2 = int(request.form.get("pipeline_id_2"))
        scheduled_date = date.fromisoformat(request.form.get("scheduled_date"))
    except (TypeError, ValueError):
        flash("Select two pipelines and a valid date.", "error")
        return redirect(request.referrer or url_for("dashboard"))

    if pipeline_id_1 == pipeline_id_2:
        flash("Pick two different pipelines for a split.", "error")
        return redirect(request.referrer or url_for("dashboard"))

    result = Scheduler.schedule_split(pipeline_id_1, pipeline_id_2, scheduled_date)
    if result.success:
        db_session.commit()
        flash(f"Split scheduled for {scheduled_date}.", "success")
    else:
        flash(f"Could not schedule split: {result.reason}", "error")

    return redirect(request.referrer or url_for("dashboard"))


@app.route("/proposals/accept-all", methods=["POST"])
def accept_all_proposals():
    # Recomputed fresh server-side rather than trusting anything the client
    # submitted — proposals are never persisted, so "accept all" means
    # "accept whatever's actually still proposed right now".
    proposal_set = Scheduler.propose_transfers(as_of_date=date.today())

    accepted, failed = 0, 0
    for p in proposal_set.proposals:
        if p.is_split:
            result = Scheduler.schedule_split(p.pipeline_id, p.pipeline_id_2, p.suggested_date)
        else:
            result = Scheduler.schedule_transfer(p.pipeline_id, p.percentage, p.suggested_date)
        if result.success:
            accepted += 1
        else:
            failed += 1

    if accepted:
        db_session.commit()
    if accepted and not failed:
        flash(f"Accepted {accepted} proposal(s).", "success")
    elif accepted:
        flash(f"Accepted {accepted} proposal(s); {failed} could not be scheduled.", "warning")
    else:
        flash("No proposals could be accepted.", "error")

    return redirect(request.referrer or url_for("dashboard"))


@app.route("/transfers/<int:transfer_id>/execute", methods=["POST"])
def execute_transfer(transfer_id):
    executed_date = request.form.get("executed_date")
    as_of = date.fromisoformat(executed_date) if executed_date else date.today()

    result = Scheduler.execute_transfer(transfer_id, executed_date=as_of)
    if result.success:
        db_session.commit()
        flash(f"Transfer #{transfer_id} executed on {as_of}.", "success")
    else:
        flash(f"Could not execute: {result.reason}", "error")

    return redirect(request.referrer or url_for("dashboard"))


@app.route("/transfers/<int:transfer_id>/cancel", methods=["POST"])
def cancel_transfer(transfer_id):
    result = Scheduler.cancel_transfer(transfer_id)
    if result.success:
        db_session.commit()
        flash(f"Transfer #{transfer_id} cancelled.", "success")
    else:
        flash(f"Could not cancel: {result.reason}", "error")

    return redirect(request.referrer or url_for("dashboard"))


@app.route("/tanks/<int:tank_id>/reset", methods=["POST"])
def reset_tank(tank_id):
    result = Scheduler.reset_tank(tank_id)
    if result.success:
        db_session.commit()
        flash(f"Tank reset — back in service.", "success")
    else:
        flash(f"Could not reset: {result.reason}", "error")

    return redirect(request.referrer or url_for("dashboard"))


@app.route("/tanks/<int:tank_id>/discard", methods=["POST"])
def discard_tank(tank_id):
    auto = request.form.get("auto_cancel") == "true"
    result = Scheduler.discard_tank(tank_id, auto_cancel_transfers=auto)
    if result.success:
        db_session.commit()
        deactivated = len(result.data.get("deactivated_pipelines", []))
        pending = len(result.data.get("pending_transfers", []))
        flash(
            f"Tank discarded. {deactivated} pipeline(s) deactivated. "
            f"{pending} transfer(s) need rerouting.",
            "warning",
        )
    else:
        flash(f"Could not discard: {result.reason}", "error")

    return redirect(url_for("dashboard"))


# ── Schedule / auto-scheduler overlay ───────────────────────────────────────
# Production donors only (PBR, A, B — no 20L, no C), a rolling day window
# with real per-tank availability bands (compute_availability_bands), and
# a mocked proposal overlay (proposals.py). Ports ScheduleAuto from
# design/wireframes/schedule-views.jsx.

@app.route("/schedule")
def schedule():
    today = date.today()
    window_start = today - timedelta(days=7)
    window_end = window_start + timedelta(days=28)
    days = [window_start + timedelta(days=i) for i in range((window_end - window_start).days)]

    all_tanks = db_session.query(Tank).all()
    tank_by_id = {t.id: t for t in all_tanks}
    donor_type_order = {TankType.PBR: 0, TankType.A: 1, TankType.B: 2}
    donors = sorted(
        (t for t in all_tanks if t.tank_type in donor_type_order),
        key=lambda t: (donor_type_order[t.tank_type], t.name),
    )
    donor_ids = {t.id for t in donors}

    all_pipelines = db_session.query(Pipeline).all()
    pipeline_map = {p.id: p for p in all_pipelines}
    transfers = (
        db_session.query(Transfer)
        .filter(Transfer.status != TransferStatus.CANCELLED)
        .all()
    )

    rows = []
    current_type = None
    type_labels = {TankType.PBR: "PBR · photobioreactors", TankType.A: "A · 2 000 L", TankType.B: "B · 5 000 L"}
    for t in donors:
        if t.tank_type != current_type:
            current_type = t.tank_type
            rows.append({"kind": "header", "label": type_labels[t.tank_type]})
        rows.append({
            "kind": "tank",
            "tank": t,
            "bands": compute_availability_bands(t, transfers, pipeline_map, window_start, window_end),
        })

    proposal_set = Scheduler.propose_transfers(as_of_date=today)
    proposal_markers = [
        p for p in proposal_set.proposals
        if p.source_tank_id in donor_ids and window_start <= p.suggested_date < window_end
    ]

    scheduled_transfers = (
        db_session.query(Transfer)
        .filter(Transfer.status == TransferStatus.SCHEDULED)
        .order_by(Transfer.scheduled_date)
        .all()
    )

    return render_template(
        "schedule.html",
        rows=rows,
        days=days,
        today=today,
        window_start=window_start,
        window_end=window_end,
        proposal_markers=proposal_markers,
        scheduled_transfers=scheduled_transfers,
        pipeline_map=pipeline_map,
        tank_by_id=tank_by_id,
        TankStatus=TankStatus,
        TransferStatus=TransferStatus,
    )


if __name__ == "__main__":
    init_db()
    app.run(debug=True, port=5000)
