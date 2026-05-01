from datetime import date, timedelta
from flask import Flask, render_template, redirect, url_for, request, flash
from db import db_session, init_db
from models.tank import Tank, TankStatus, TankType
from models.pipeline import Pipeline
from models.transfer import Transfer, TransferStatus
from scheduler import Scheduler

app = Flask(__name__)
app.secret_key = "tts-dev"
app.jinja_env.globals["timedelta"] = timedelta


@app.teardown_appcontext
def shutdown_session(exception=None):
    db_session.remove()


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


# ── Tank detail ───────────────────────────────────────────────────────────────

@app.route("/tanks/<int:tank_id>")
def tank_detail(tank_id):
    tank = db_session.get(Tank, tank_id)
    if not tank:
        flash("Tank not found.", "error")
        return redirect(url_for("dashboard"))

    pipelines_out = db_session.query(Pipeline).filter_by(source_tank_id=tank_id).all()
    pipelines_in  = db_session.query(Pipeline).filter_by(target_tank_id=tank_id).all()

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
        transfers=transfers,
        today=date.today(),
        TankStatus=TankStatus,
        TransferStatus=TransferStatus,
    )


# ── Actions ───────────────────────────────────────────────────────────────────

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


# ── Schedule / Gantt ─────────────────────────────────────────────────────────

@app.route("/schedule")
def schedule():
    from datetime import timedelta
    from collections import defaultdict

    transfers = (
        db_session.query(Transfer)
        .filter(Transfer.status != TransferStatus.CANCELLED)
        .order_by(Transfer.scheduled_date)
        .all()
    )

    tanks = db_session.query(Tank).order_by(Tank.tank_type, Tank.name).all()
    pipeline_map = {p.id: p for p in db_session.query(Pipeline).all()}
    today = date.today()

    if transfers:
        min_date = min(t.scheduled_date for t in transfers)
        max_date = max(t.scheduled_date for t in transfers)
    else:
        min_date = max_date = today

    # Align to Monday
    start = min_date - timedelta(days=min_date.weekday())
    end   = max_date + timedelta(days=(6 - max_date.weekday()) + 7)

    weeks = []
    cur = start
    while cur <= end:
        weeks.append(cur)
        cur += timedelta(weeks=1)

    # gantt[tank_id][week_start] = [transfers]
    gantt = defaultdict(lambda: defaultdict(list))
    for t in transfers:
        p = pipeline_map.get(t.pipeline_id)
        if p:
            week_start = t.scheduled_date - timedelta(days=t.scheduled_date.weekday())
            gantt[p.source_tank_id][week_start].append(t)

    # Convert to plain dicts for Jinja
    gantt_plain = {
        tank_id: dict(week_map)
        for tank_id, week_map in gantt.items()
    }

    return render_template(
        "schedule.html",
        tanks=tanks,
        weeks=weeks,
        gantt=gantt_plain,
        pipeline_map=pipeline_map,
        today=today,
        TankStatus=TankStatus,
        TransferStatus=TransferStatus,
    )


if __name__ == "__main__":
    init_db()
    app.run(debug=True, port=5000)
