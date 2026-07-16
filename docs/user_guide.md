# TTS — Operator's Guide

This is for facility staff using the Tank Transfer Schedule tool day to
day. It doesn't assume any technical background. If you're looking for
setup instructions or how the code works, see the main [README](../README.md)
instead.

---

## What this tool does

TTS keeps track of every tank in the facility, the routes algae can travel
between them, and every transfer — planned or already done. It does **not**
know anything about how the algae is actually growing; growth timing is
just a number you set per tank so the tool can tell you when a tank
*should* be ready. You're always the one who confirms what actually
happened.

---

## Getting around

The top navigation bar has five pages:

- **dashboard** — the home screen. What's ready to go, what's coming up,
  and what needs your attention right now.
- **pre-production** — a status board for every 20L and PBR tank, sorted
  by how close each one is to being ready.
- **production** — a diagram of the A → B → C stages, with a list of
  everything happening this month.
- **schedule** — a calendar-style view of donor tanks over the next few
  weeks.
- **auto-scheduler** — suggested next transfers, computed automatically
  (see [Using the auto-scheduler](#using-the-auto-scheduler) below).

Click any tank's name, anywhere in the app, to open its own page — that's
where you'll do most of your actual work.

---

## Understanding tank status

Every tank is in one of three states, shown as a colored badge:

| Status | Color | Meaning |
|---|---|---|
| **available** | green | Ready for normal use — may still need to finish growing or its rest period, but nothing is stopping it. |
| **cleaning** | amber | It's donated the maximum number of times it can before it needs a full clean. Won't accept new transfers until someone resets it. |
| **maintenance** | red | Taken out of service — broken, contaminated, or otherwise down. Won't accept new transfers or appear as a route target until it's brought back. |

On the pre-production board specifically, a tank's readiness is broken
down further: **READY**, **WAIT `N`D** (still in its rest period),
**CLEANING**, **OFFLINE**, or **AT MAX**.

---

## Daily tasks

### Checking what's ready today

Start at the **dashboard**. The top row shows total tanks and how many
are available / cleaning / maintenance at a glance. Below that:

- **Ready to Transfer** — tanks that can donate right now.
- **Needs Attention** — anything cleaning or in maintenance, with a
  button to act on it directly from here.
- **Upcoming Transfers** — everything scheduled, soonest first. Anything
  past its date is marked **overdue** — that just means it's waiting on
  you to log it, not that anything is wrong.

### Logging a transfer that actually happened

Find the transfer — on the dashboard's Upcoming Transfers list, on the
tank's own page, or on the schedule page — and click **execute**. By
default it logs today's date; if you're catching up on something that
happened earlier, open the tank's page and use the date field next to
**execute** to enter the real date.

This is the moment the system actually counts the donation. A tank only
moves to **cleaning** once you execute a transfer that hits its limit —
not when it's merely scheduled.

### Scheduling a future transfer

Open the source tank's page. Under **Outgoing Pipelines**, any route that
can be scheduled has a small form: a date, a percentage (pre-filled with
the usual amount for that route, but you can change it), and a
**schedule** button. Click it and the transfer appears on that tank's
history and on the dashboard.

If a tank isn't ready yet (still growing, still resting, cleaning, or in
maintenance), scheduling will fail and tell you exactly why and — for
growth/rest — the date it'll actually be ready.

### Cancelling a scheduled transfer

Find it (tank page, dashboard, or schedule page) and click **cancel**.
Only transfers that haven't been executed yet can be cancelled — once
something's logged as done, it's part of the permanent record and stays
there.

---

## Splitting an A tank

Some A tanks are set up to split into two new A tanks at once instead of
feeding a single B tank. If a tank has two active routes set up this way,
its page shows an extra **schedule split** section below the normal
outgoing pipelines: pick the two destination routes and a date, and both
halves (50/50) get scheduled together — either both succeed or neither
does.

---

## Setting up new equipment

### Adding a new tank

Click **+ new tank** on the dashboard (next to the All Tanks list). Pick
a type — the capacity, max transfers, growth duration, and rest period
all prefill with the normal values for that type, but you can adjust any
of them if this particular tank is different. Give it a name and click
**create tank**.

### Connecting tanks with a pipeline

A pipeline is just a defined route between two tanks. On the source
tank's page, scroll to the bottom of **Outgoing Pipelines** — there's a
small form there too: pick a destination tank (only valid destinations
for this tank's type are offered) and a default percentage, then click
**new pipeline**.

---

## When a tank goes down

### Taking a tank offline

On the tank's page, click **discard**. You'll be asked to confirm — this
deactivates every route in and out of that tank and puts it into
**maintenance**. Any transfers that were scheduled through it get
flagged so you can deal with them (cancel or reroute), rather than
silently disappearing.

### Bringing it back into service

Once it's repaired, go to its page (or find it under Needs Attention on
the dashboard) and click **return to service**. This clears its counters
and marks it **available** again — but its old routes stay deactivated
on purpose. You'll need to set up new pipelines for it (see above) before
it can actually be scheduled again. That's deliberate: the tool won't
guess whether the same routing still makes sense.

### Resetting after cleaning

Once a tank's physical cleaning cycle is done, open its page and click
**reset tank**. This clears its transfer count and brings it back to
**available**.

### Emergency early reset

If something's wrong with a tank before it's hit its normal limit —
contamination, for example — its page has a **reset early** button
(shown for any available tank). It asks you to confirm since it clears
progress that hasn't actually finished its cycle.

---

## Using the auto-scheduler

The **auto-scheduler** page suggests transfers the tool thinks are ready,
based on the same rules it uses everywhere else (growth time, rest
period, and remaining capacity). It never schedules anything on its own
— it only ever suggests, and everything below requires you to click.

- **CARDS** view — one card per suggestion, with the reasoning and a
  quick pass/fail check on each condition. Click **ACCEPT** to schedule
  it exactly as shown.
- **LINEAGE OVERLAY** view — the same suggestions drawn over a diagram of
  the whole facility, useful for seeing everything at once.
- **conflicts** — shown when a tank has more ready routes than it has
  capacity for. The tool won't pick one for you; you decide which route
  actually gets used.
- **blockers** — tanks that have routes but can't be scheduled at all
  right now (cleaning or maintenance) — a reminder of what's tying up
  the schedule.

If a suggestion isn't right, just don't accept it — nothing is saved
anywhere until you click. Suggestions are recalculated fresh every time
you load the page, so there's no separate "reject" step to worry about.

On the **schedule** page, any suggestions that fall in the visible date
range show up as a small blue mark on the relevant tank's row — hover
over one to see what it's proposing. If there are any, an **ACCEPT ALL**
button appears above the calendar to take every current suggestion at
once.

---

## Quick reference

**Tank types** (smallest to largest): 20L → PBR → A → B → C. Each type
has its own capacity, growth time, and rest period — see the type
picker on the new-tank page for the current defaults.

**Tank status:** available (green) · cleaning (amber) · maintenance (red)

**Transfer status:** scheduled (blue) · completed (green) · cancelled
(gray) · overdue (past its date, still scheduled)
