// schedule-views.jsx — 4 schedule timeline wireframes grounded in TTS schema

const DAYS_COUNT = 28; // Apr 27 → May 24
const DAY_LABELS = (() => {
  const out = [];
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  for (let i = 0; i < DAYS_COUNT; i++) {
    const d = new Date(2026, 3, 27 + i);
    out.push({
      dom: d.getDate(),
      mon: months[d.getMonth()],
      dow: ['SUN','MON','TUE','WED','THU','FRI','SAT'][d.getDay()],
      isWeekend: d.getDay() === 0 || d.getDay() === 6,
    });
  }
  return out;
})();

// "Now" = May 4 = day 7
const NOW_DAY = 7;

// Status block colors
const TRANSFER_STYLES = {
  scheduled: { fill: BLUE,  stroke: BLUE,  text: PAPER, dash: false, label: 'SCHED' },
  completed: { fill: GREEN, stroke: GREEN, text: PAPER, dash: false, label: 'DONE' },
  cancelled: { fill: '#d9d4c5', stroke: INK, text: INK, dash: true, label: 'CANC' },
  proposed:  { fill: PAPER, stroke: INK, text: INK, dash: true, label: 'PROP' },
  cleaning:  { fill: '#e8dfcc', stroke: AMBER, text: INK, dash: true, label: 'CLEAN' },
  maintenance: { fill: '#f4d4c8', stroke: RED, text: RED, dash: true, label: 'OFFLINE' },
};

// Compute cleaning/maintenance bars for tanks
function tankStatusBars() {
  const bars = [];
  FACILITY.forEach((t) => {
    if (t.status === 'cleaning') {
      // Show ~4-7 day cleaning bar around now
      bars.push({ tank: t.name, dayStart: 4, dayEnd: 9, kind: 'cleaning' });
    }
    if (t.status === 'maintenance') {
      bars.push({ tank: t.name, dayStart: 3, dayEnd: DAYS_COUNT - 1, kind: 'maintenance' });
    }
  });
  return bars;
}

// ────────────────────────────────────────────────────────────────────
// A · CLASSIC GANTT — donor tanks × days
// ────────────────────────────────────────────────────────────────────

function ScheduleGantt({ routing, tank }) {
  // Show production donors only (exclude 20L and C). Group order: PBR, A, B
  const donors = FACILITY.filter((t) => t.type !== 'C' && t.type !== 'TWENTY_L');
  const rowH = 13;
  const labelW = 64;
  const dayW = 50;
  const totalW = DAYS_COUNT * dayW;
  const totalH = donors.length * rowH;
  const statusBars = tankStatusBars();

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 64, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* header */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${FAINT}`, background: 'rgba(0,0,0,0.02)', flexShrink: 0 }}>
          <div style={{ width: labelW, flexShrink: 0, padding: '6px 8px', fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
            DONOR
          </div>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <div style={{ width: totalW, display: 'flex' }}>
              {DAY_LABELS.map((d, di) => (
                <div key={di} style={{
                  width: dayW, padding: '4px 6px', borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none',
                  background: d.isWeekend ? 'rgba(0,0,0,0.03)' : 'transparent',
                }}>
                  <div style={{ fontFamily: handFont, fontSize: 16, color: INK, lineHeight: 1 }}>{d.dom}</div>
                  <div style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED }}>{d.mon} {d.dow}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* body */}
        <div style={{ flex: 1, display: 'flex', overflow: 'auto' }}>
          <div style={{ width: labelW, flexShrink: 0, borderRight: `1px solid ${FAINT}`, background: PAPER, position: 'sticky', left: 0, zIndex: 1 }}>
            {donors.map((t) => (
              <div key={t.name} style={{
                height: rowH, padding: '0 8px',
                fontFamily: monoFont, fontSize: 8.5, color: INK,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                borderBottom: `1px solid ${FAINT}`, gap: 4,
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATUS_COLOR[t.status], flexShrink: 0 }} />
                  {t.name}
                </span>
                <span style={{ color: MUTED, fontSize: 7.5 }}>{t.transfersUsed}/{t.maxTransfers}</span>
              </div>
            ))}
          </div>
          <div style={{ flex: 1, overflow: 'visible', position: 'relative' }}>
            <svg width={totalW} height={totalH} style={{ display: 'block' }}>
              {/* day grid */}
              {DAY_LABELS.map((d, di) => (
                <g key={di}>
                  <line x1={di * dayW} y1={0} x2={di * dayW} y2={totalH}
                    stroke={INK} strokeOpacity={d.isWeekend ? 0.12 : 0.08} />
                  {d.isWeekend && (
                    <rect x={di * dayW} y={0} width={dayW} height={totalH} fill={INK} fillOpacity={0.025} />
                  )}
                </g>
              ))}
              {/* row separators */}
              {donors.map((_, ri) => (
                <line key={ri} x1={0} y1={(ri + 1) * rowH} x2={totalW} y2={(ri + 1) * rowH}
                  stroke={INK} strokeOpacity={0.05} />
              ))}
              {/* type group separators */}
              {(() => {
                const seps = [];
                let cum = 0;
                ['PBR','A','B'].forEach((tp, idx) => {
                  cum += tanksByType(tp).length;
                  if (idx < 2) {
                    seps.push(
                      <line key={tp} x1={0} y1={cum * rowH - 0.5} x2={totalW} y2={cum * rowH - 0.5}
                        stroke={INK} strokeWidth={1.2} strokeOpacity={0.35} />
                    );
                  }
                });
                return seps;
              })()}
              {/* status bars (cleaning, maintenance) */}
              {statusBars.map((b, i) => {
                const ri = donors.findIndex((t) => t.name === b.tank);
                if (ri < 0) return null;
                const s = TRANSFER_STYLES[b.kind];
                return (
                  <rect key={i}
                    x={b.dayStart * dayW + 1} y={ri * rowH + 1.5}
                    width={(b.dayEnd - b.dayStart) * dayW - 2} height={rowH - 3}
                    fill={s.fill} stroke={s.stroke} strokeWidth={0.8}
                    strokeDasharray={s.dash ? '2 2' : 'none'} rx={1.5} />
                );
              })}
              {/* transfers */}
              {TRANSFERS.map((tr, i) => {
                const ri = donors.findIndex((t) => t.name === tr.pipelineSrc);
                if (ri < 0) return null;
                const s = TRANSFER_STYLES[tr.status];
                const x = tr.day * dayW + (tr.hour / 24) * dayW;
                const w = Math.max(8, (tr.dur / 24) * dayW);
                return (
                  <g key={i}>
                    <rect x={x} y={ri * rowH + 2} width={w} height={rowH - 4}
                      fill={s.fill} stroke={s.stroke} strokeWidth={0.8}
                      strokeDasharray={s.dash ? '2 2' : 'none'} rx={1.5}
                      opacity={tr.status === 'completed' ? 0.7 : 1} />
                    {/* mini target tag */}
                    {w > 28 && (
                      <text x={x + 3} y={ri * rowH + rowH - 4}
                        fontFamily={monoFont} fontSize={6.5} fill={s.text}>
                        →{tr.pipelineTgt}
                      </text>
                    )}
                  </g>
                );
              })}
              {/* A→A split brackets */}
              {(() => {
                const splits = TRANSFERS.filter((t) => t.split);
                const grouped = {};
                splits.forEach((t) => {
                  (grouped[t.splitId] = grouped[t.splitId] || []).push(t);
                });
                return Object.values(grouped).map((pair, i) => {
                  if (pair.length < 2) return null;
                  const x = pair[0].day * dayW + (pair[0].hour / 24) * dayW - 3;
                  const rows = pair.map((t) => donors.findIndex((dn) => dn.name === t.pipelineSrc));
                  const minR = Math.min(...rows), maxR = Math.max(...rows);
                  if (minR < 0) return null;
                  const w = Math.max(8, (pair[0].dur / 24) * dayW) + 6;
                  return (
                    <g key={`sp${i}`}>
                      <rect x={x} y={minR * rowH - 1} width={w} height={(maxR - minR + 1) * rowH + 2}
                        fill="none" stroke={BLUE} strokeDasharray="2 2" strokeWidth={1} rx={3} />
                      <text x={x + w / 2} y={minR * rowH - 3} fontFamily={monoFont} fontSize={6.5}
                        fill={BLUE} textAnchor="middle">A→A SPLIT</text>
                    </g>
                  );
                });
              })()}
              {/* "now" line */}
              <line x1={NOW_DAY * dayW} y1={0} x2={NOW_DAY * dayW} y2={totalH}
                stroke={RED} strokeWidth={1.5} />
              <text x={NOW_DAY * dayW + 3} y={9} fontFamily={monoFont} fontSize={8} fill={RED} fontWeight={600}>NOW</text>
            </svg>
          </div>
        </div>
      </div>
      {/* footer / legend */}
      <div style={{ marginTop: 8, display: 'flex', gap: 14, fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.04em', alignItems: 'center' }}>
        <LegendDot color={BLUE} label="SCHEDULED" />
        <LegendDot color={GREEN} label="COMPLETED" />
        <LegendDot color="#e8dfcc" label="CLEANING" dashed />
        <LegendDot color="#f4d4c8" label="OFFLINE" dashed />
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: INK }}>
          {TRANSFERS.length} transfers · grouped by type
        </span>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// B · PIPELINE-CENTRIC — rows = routes, not tanks
// ────────────────────────────────────────────────────────────────────

function SchedulePipelines({ routing, tank }) {
  // Show pipelines with non-20L sources only (production focus)
  const pls = PIPELINES.filter((p) => p.active && !p.source.startsWith('20L-'));
  const rowH = 22;
  const labelW = 110;
  const dayW = 50;
  const totalW = DAYS_COUNT * dayW;
  const totalH = pls.length * rowH;

  // Group pipelines by source type for header partitions
  const groups = [];
  let current = null;
  pls.forEach((p) => {
    const srcType = tankByName(p.source)?.type;
    if (!current || current.type !== srcType) {
      current = { type: srcType, items: [] };
      groups.push(current);
    }
    current.items.push(p);
  });

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 64, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
        <span style={{ fontFamily: handFont, fontSize: 22, color: INK }}>pipelines · routes carry transfers</span>
        <span style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>
          {pls.length} ACTIVE · {PIPELINES.length - pls.length} DEACTIVATED
        </span>
      </div>
      <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', borderBottom: `1px solid ${FAINT}`, background: 'rgba(0,0,0,0.02)', flexShrink: 0 }}>
          <div style={{ width: labelW, flexShrink: 0, padding: '6px 10px', fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
            ROUTE
          </div>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <div style={{ width: totalW, display: 'flex' }}>
              {DAY_LABELS.map((d, di) => (
                <div key={di} style={{
                  width: dayW, padding: '4px 6px', borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none',
                  background: d.isWeekend ? 'rgba(0,0,0,0.03)' : 'transparent',
                }}>
                  <div style={{ fontFamily: handFont, fontSize: 16, color: INK, lineHeight: 1 }}>{d.dom}</div>
                  <div style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED }}>{d.mon}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div style={{ flex: 1, display: 'flex', overflow: 'auto' }}>
          <div style={{ width: labelW, flexShrink: 0, borderRight: `1px solid ${FAINT}`, background: PAPER, position: 'sticky', left: 0, zIndex: 1 }}>
            {pls.map((p) => (
              <div key={p.id} style={{
                height: rowH, padding: '0 10px',
                fontFamily: monoFont, fontSize: 8.5, color: INK,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                borderBottom: `1px solid ${FAINT}`,
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span>{p.source}</span>
                  <span style={{ color: MUTED }}>→</span>
                  <span>{p.target}</span>
                </span>
                <span style={{ color: MUTED, fontSize: 7.5 }}>{p.defaultPct}%</span>
              </div>
            ))}
          </div>
          <div style={{ flex: 1, overflow: 'visible', position: 'relative' }}>
            <svg width={totalW} height={totalH} style={{ display: 'block' }}>
              {/* day grid */}
              {DAY_LABELS.map((d, di) => (
                <g key={di}>
                  <line x1={di * dayW} y1={0} x2={di * dayW} y2={totalH}
                    stroke={INK} strokeOpacity={d.isWeekend ? 0.12 : 0.08} />
                  {d.isWeekend && (
                    <rect x={di * dayW} y={0} width={dayW} height={totalH} fill={INK} fillOpacity={0.025} />
                  )}
                </g>
              ))}
              {pls.map((_, ri) => (
                <line key={ri} x1={0} y1={(ri + 1) * rowH} x2={totalW} y2={(ri + 1) * rowH}
                  stroke={INK} strokeOpacity={0.06} />
              ))}
              {/* transfers — locate by matching pipeline source+target */}
              {TRANSFERS.map((tr, i) => {
                const ri = pls.findIndex((p) => p.source === tr.pipelineSrc && p.target === tr.pipelineTgt);
                if (ri < 0) return null;
                const s = TRANSFER_STYLES[tr.status];
                const x = tr.day * dayW + (tr.hour / 24) * dayW;
                const w = Math.max(20, (tr.dur / 24) * dayW);
                return (
                  <g key={i}>
                    <rect x={x} y={ri * rowH + 3} width={w} height={rowH - 6}
                      fill={s.fill} stroke={s.stroke} strokeWidth={0.8}
                      strokeDasharray={s.dash ? '2 2' : 'none'} rx={2}
                      opacity={tr.status === 'completed' ? 0.7 : 1} />
                    {w > 24 && (
                      <text x={x + 4} y={ri * rowH + rowH - 7}
                        fontFamily={monoFont} fontSize={7.5} fill={s.text} fontWeight={500}>
                        {tr.pct}%
                      </text>
                    )}
                  </g>
                );
              })}
              {/* deactivated pipeline overlay (PBR-2 → A-1) */}
              {(() => {
                const inactive = PIPELINES.filter((p) => !p.active);
                return inactive.map((p) => {
                  const ri = pls.findIndex((x) => x.id === p.id);
                  if (ri < 0) return null;
                  return null;
                });
              })()}
              {/* now line */}
              <line x1={NOW_DAY * dayW} y1={0} x2={NOW_DAY * dayW} y2={totalH}
                stroke={RED} strokeWidth={1.5} />
              <text x={NOW_DAY * dayW + 3} y={11} fontFamily={monoFont} fontSize={8} fill={RED} fontWeight={600}>NOW</text>
            </svg>
          </div>
        </div>
      </div>
      <div style={{ marginTop: 8, display: 'flex', gap: 14, fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.04em', alignItems: 'center' }}>
        <LegendDot color={BLUE} label="SCHEDULED" />
        <LegendDot color={GREEN} label="COMPLETED" />
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: INK }}>
          deactivated routes hidden · toggle to surface gaps
        </span>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// C · AUTO-SCHEDULER — proposals + blockers from wait/cleaning rules
// ────────────────────────────────────────────────────────────────────

function ScheduleAuto({ routing, tank }) {
  // Production donors only — PBR, A, B (no 20L, no C)
  const shown = [
    'PBR-1','PBR-2','PBR-3','PBR-4','PBR-5','PBR-6',
    'A-1','A-2','A-3','A-4',
    'B-1','B-2','B-3','B-4',
  ].map((n) => tankByName(n)).filter(Boolean);
  const rowH = 30;
  const headerH = 24;
  const labelW = 130;
  const dayW = 50;
  const totalW = DAYS_COUNT * dayW;

  // Interleave type-group headers with tank rows (swimlanes-style)
  const groups = [
    { type: 'PBR', label: 'PBR · photobioreactors' },
    { type: 'A',   label: 'A · 2 000 L' },
    { type: 'B',   label: 'B · 5 000 L' },
  ];
  const flatRows = [];
  groups.forEach((g) => {
    const ts = shown.filter((t) => t.type === g.type);
    if (ts.length === 0) return;
    flatRows.push({ kind: 'header', type: g.type, label: g.label, count: ts.length });
    ts.forEach((t) => flatRows.push({ kind: 'tank', tank: t }));
  });

  // Precompute Y for each row
  const rowYs = [];
  let cy = 0;
  flatRows.forEach((r) => {
    rowYs.push(cy);
    cy += r.kind === 'header' ? headerH : rowH;
  });
  const totalH = cy;

  // Lookup: row Y for a given tank name
  const tankRowY = {};
  flatRows.forEach((r, ri) => {
    if (r.kind === 'tank') tankRowY[r.tank.name] = rowYs[ri];
  });
  const yOf = (name) => tankRowY[name];
  const hasRow = (name) => name in tankRowY;

  // ── State band computation ─────────────────────────────────
  // For each tank, walk the window and compute a per-day state.
  // States: 'growing' (post-inoculation), 'cooldown' (post-donation wait),
  //         'cleaning', 'offline', 'free' (ready)
  function computeBands(t) {
    const days = new Array(DAYS_COUNT).fill('free');
    if (t.status === 'maintenance') {
      return [{ start: 0, end: DAYS_COUNT, kind: 'offline' }];
    }
    const incoming = TRANSFERS.filter((tr) => tr.pipelineTgt === t.name)
      .sort((a, b) => a.day - b.day);
    const outgoing = TRANSFERS.filter((tr) => tr.pipelineSrc === t.name)
      .sort((a, b) => a.day - b.day);

    // Apply incoming → growing for growth_duration days
    incoming.forEach((tr) => {
      for (let i = 0; i <= t.growth; i++) {
        const d = tr.day + i;
        if (d >= 0 && d < DAYS_COUNT && days[d] === 'free') days[d] = 'growing';
      }
    });
    // Apply outgoing → cooldown for inter_transfer_wait days after
    outgoing.forEach((tr) => {
      for (let i = 1; i <= t.wait; i++) {
        const d = tr.day + i;
        if (d >= 0 && d < DAYS_COUNT && days[d] === 'free') days[d] = 'cooldown';
      }
    });
    // Cleaning band around NOW (5 days) if currently cleaning
    if (t.status === 'cleaning') {
      for (let i = Math.max(0, NOW_DAY - 4); i < Math.min(DAYS_COUNT, NOW_DAY + 4); i++) {
        days[i] = 'cleaning';
      }
    }
    // Compress runs into bands
    const bands = [];
    let cur = { start: 0, kind: days[0] };
    for (let i = 1; i < DAYS_COUNT; i++) {
      if (days[i] !== cur.kind) {
        bands.push({ start: cur.start, end: i, kind: cur.kind });
        cur = { start: i, kind: days[i] };
      }
    }
    bands.push({ start: cur.start, end: DAYS_COUNT, kind: cur.kind });
    return bands;
  }

  // Current state at NOW for label row
  function currentState(t) {
    const bands = computeBands(t);
    const b = bands.find((b) => NOW_DAY >= b.start && NOW_DAY < b.end);
    return b ? b.kind : 'free';
  }

  // Days until next free band (when tank becomes ready to donate)
  function readyInBands(t) {
    const bands = computeBands(t);
    const future = bands.find((b) => b.start > NOW_DAY && b.kind === 'free');
    if (!future) return null;
    return future.start - NOW_DAY;
  }

  // Proposed band computation — what bands would be created if PROPOSALS were accepted
  // Only fills days that are currently 'free' in the committed view.
  function computeProposedBands(t) {
    if (t.status === 'maintenance') return [];
    const committed = new Array(DAYS_COUNT).fill('free');
    if (t.status === 'cleaning') {
      for (let i = Math.max(0, NOW_DAY - 4); i < Math.min(DAYS_COUNT, NOW_DAY + 4); i++) committed[i] = 'cleaning';
    }
    // mark days already committed (busy) from TRANSFERS so proposals don't overlap them
    TRANSFERS.filter((tr) => tr.pipelineTgt === t.name).forEach((tr) => {
      for (let i = 0; i <= t.growth; i++) {
        const d = tr.day + i;
        if (d >= 0 && d < DAYS_COUNT && committed[d] === 'free') committed[d] = 'growing';
      }
    });
    TRANSFERS.filter((tr) => tr.pipelineSrc === t.name).forEach((tr) => {
      for (let i = 1; i <= t.wait; i++) {
        const d = tr.day + i;
        if (d >= 0 && d < DAYS_COUNT && committed[d] === 'free') committed[d] = 'cooldown';
      }
    });
    // now overlay proposals
    const proposed = new Array(DAYS_COUNT).fill(null);
    PROPOSALS.filter((p) => p.pipelineTgt === t.name).forEach((p) => {
      for (let i = 0; i <= t.growth; i++) {
        const d = p.day + i;
        if (d >= 0 && d < DAYS_COUNT && committed[d] === 'free' && proposed[d] === null) proposed[d] = 'p-growing';
      }
    });
    PROPOSALS.filter((p) => p.pipelineSrc === t.name).forEach((p) => {
      for (let i = 1; i <= t.wait; i++) {
        const d = p.day + i;
        if (d >= 0 && d < DAYS_COUNT && committed[d] === 'free' && proposed[d] === null) proposed[d] = 'p-cooldown';
      }
    });
    // Compress into bands
    const bands = [];
    let cur = null;
    for (let i = 0; i < DAYS_COUNT; i++) {
      if (proposed[i] === null) {
        if (cur) { bands.push(cur); cur = null; }
      } else if (!cur) {
        cur = { start: i, end: i + 1, kind: proposed[i] };
      } else if (proposed[i] === cur.kind) {
        cur.end = i + 1;
      } else {
        bands.push(cur);
        cur = { start: i, end: i + 1, kind: proposed[i] };
      }
    }
    if (cur) bands.push(cur);
    return bands;
  }

  const BAND_STYLES = {
    free:     { fill: 'rgba(62,107,58,0.18)',  stroke: 'rgba(62,107,58,0.45)', label: 'FREE' },
    growing:  { fill: 'rgba(163,96,41,0.32)',  stroke: 'rgba(163,96,41,0.65)', label: 'GROWING' },
    cooldown: { fill: 'rgba(41,82,163,0.25)',  stroke: 'rgba(41,82,163,0.55)', label: 'COOLDOWN' },
    cleaning: { fill: 'url(#hatch-clean)',     stroke: AMBER,                  label: 'CLEANING' },
    offline:  { fill: 'url(#hatch-off)',       stroke: RED,                    label: 'OFFLINE' },
  };

  // Proposed-state styles — hatched + same hue family as their committed counterpart
  const PROPOSED_STYLES = {
    'p-growing':  { fill: 'url(#hatch-prop-grow)',  stroke: 'rgba(163,96,41,0.7)', label: 'PROP GROW' },
    'p-cooldown': { fill: 'url(#hatch-prop-cool)',  stroke: 'rgba(41,82,163,0.7)', label: 'PROP COOL' },
  };

  const STATE_DOT = {
    free: GREEN, growing: AMBER, cooldown: BLUE, cleaning: AMBER, offline: RED,
  };

  const btnGhost = {
    padding: '4px 10px', background: 'transparent', border: `1px solid ${INK}`, borderRadius: 3,
    fontFamily: monoFont, fontSize: 9, letterSpacing: '0.06em', color: INK, cursor: 'pointer',
  };
  const btnSolid = {
    padding: '4px 10px', background: INK, border: `1px solid ${INK}`, borderRadius: 3,
    fontFamily: monoFont, fontSize: 9, letterSpacing: '0.06em', color: PAPER, cursor: 'pointer',
  };

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 64, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
        <span style={{ fontFamily: handFont, fontSize: 22, color: INK }}>auto-scheduler · tank availability</span>
        <span style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>
          {shown.length} TANKS · {DAYS_COUNT}D WINDOW · BANDS SHOW EACH TANK'S STATE
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button style={btnGhost}>REJECT</button>
          <button style={btnGhost}>REJIG</button>
          <button style={btnSolid}>ACCEPT ALL</button>
        </span>
      </div>
      <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* header row */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${FAINT}`, background: 'rgba(0,0,0,0.02)', flexShrink: 0 }}>
          <div style={{ width: labelW, flexShrink: 0, padding: '6px 8px', fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em', display: 'flex', justifyContent: 'space-between' }}>
            <span>TANK</span><span>STATUS · READY</span>
          </div>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <div style={{ width: totalW, display: 'flex' }}>
              {DAY_LABELS.map((d, di) => (
                <div key={di} style={{
                  width: dayW, padding: '4px 6px', borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none',
                  background: d.isWeekend ? 'rgba(0,0,0,0.03)' : 'transparent',
                }}>
                  <div style={{ fontFamily: handFont, fontSize: 16, color: INK, lineHeight: 1 }}>{d.dom}</div>
                  <div style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED }}>{d.mon} {d.dow}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* body */}
        <div style={{ flex: 1, display: 'flex', overflow: 'auto' }}>
          {/* left rail with type headers + status + ready-in */}
          <div style={{ width: labelW, flexShrink: 0, borderRight: `1px solid ${FAINT}`, background: PAPER, position: 'sticky', left: 0, zIndex: 1 }}>
            {flatRows.map((r, ri) => r.kind === 'header' ? (
              <div key={`h${ri}`} style={{
                height: headerH, padding: '0 8px',
                fontFamily: handFont, fontSize: 17, color: INK,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                background: 'rgba(0,0,0,0.04)', borderBottom: `1px solid ${FAINT}`,
              }}>
                <span>{TANK_TYPES[r.type].label}</span>
                <span style={{ fontFamily: monoFont, fontSize: 7, color: MUTED, letterSpacing: '0.06em' }}>{r.count}</span>
              </div>
            ) : (() => {
              const t = r.tank;
              const state = currentState(t);
              const readyIn = readyInBands(t);
              const bs = BAND_STYLES[state];
              return (
                <div key={t.name} style={{
                  height: rowH, padding: '0 8px',
                  fontFamily: monoFont, fontSize: 9, color: INK,
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  borderBottom: `1px solid ${FAINT}`, gap: 6,
                }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATE_DOT[state] }} />
                    <span style={{ fontWeight: 500 }}>{t.name}</span>
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.1 }}>
                    <span style={{ fontSize: 6.5, color: STATE_DOT[state], letterSpacing: '0.06em', fontWeight: 600 }}>
                      {bs.label}
                    </span>
                    <span style={{ fontSize: 7, color: MUTED }}>
                      {state === 'offline' ? '—' :
                       state === 'free' ? 'ready now' :
                       readyIn !== null ? `ready in ${readyIn}d` : '—'}
                    </span>
                  </span>
                </div>
              );
            })())}
          </div>
          {/* svg grid + bands */}
          <div style={{ flex: 1, overflow: 'visible', position: 'relative' }}>
            <svg width={totalW} height={totalH} style={{ display: 'block' }}>
              <defs>
                <marker id="auto-arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <polygon points="0,0 6,3 0,6" fill={BLUE} />
                </marker>
                <pattern id="hatch-clean" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="6" height="6" fill={PAPER} />
                  <line x1="0" y1="0" x2="0" y2="6" stroke={AMBER} strokeWidth="2.5" opacity="0.45" />
                </pattern>
                <pattern id="hatch-off" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                  <rect width="6" height="6" fill={PAPER} />
                  <line x1="0" y1="0" x2="0" y2="6" stroke={RED} strokeWidth="2.5" opacity="0.4" />
                </pattern>
                <pattern id="hatch-prop-grow" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="5" height="5" fill="rgba(163,96,41,0.08)" />
                  <line x1="0" y1="0" x2="0" y2="5" stroke={AMBER} strokeWidth="1.2" opacity="0.55" />
                </pattern>
                <pattern id="hatch-prop-cool" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                  <rect width="5" height="5" fill="rgba(41,82,163,0.08)" />
                  <line x1="0" y1="0" x2="0" y2="5" stroke={BLUE} strokeWidth="1.2" opacity="0.55" />
                </pattern>
              </defs>
              {/* day grid */}
              {DAY_LABELS.map((d, di) => (
                <g key={di}>
                  <line x1={di * dayW} y1={0} x2={di * dayW} y2={totalH}
                    stroke={INK} strokeOpacity={d.isWeekend ? 0.12 : 0.06} />
                  {d.isWeekend && (
                    <rect x={di * dayW} y={0} width={dayW} height={totalH} fill={INK} fillOpacity={0.025} />
                  )}
                </g>
              ))}
              {/* row separators */}
              {rowYs.map((y, ri) => (
                <line key={ri} x1={0} y1={y + (flatRows[ri].kind === 'header' ? headerH : rowH)}
                  x2={totalW} y2={y + (flatRows[ri].kind === 'header' ? headerH : rowH)}
                  stroke={INK} strokeOpacity={flatRows[ri].kind === 'header' ? 0.3 : 0.07}
                  strokeWidth={flatRows[ri].kind === 'header' ? 1 : 0.5} />
              ))}
              {/* group header bands in SVG */}
              {flatRows.map((r, ri) => r.kind === 'header' && (
                <g key={`hb${ri}`}>
                  <rect x={0} y={rowYs[ri]} width={totalW} height={headerH} fill={INK} fillOpacity={0.04} />
                  <text x={8} y={rowYs[ri] + headerH - 7} fontFamily={handFont} fontSize={15}
                    fill={MUTED} opacity={0.7}>{r.label}</text>
                </g>
              ))}
              {/* STATE BANDS — the main visual */}
              {flatRows.map((r, ri) => r.kind === 'tank' && (() => {
                const t = r.tank;
                const y = rowYs[ri];
                const bands = computeBands(t);
                const propBands = computeProposedBands(t);
                return (
                  <g key={`bands-${t.name}`}>
                    {/* committed bands */}
                    {bands.map((b, bi) => {
                      const bs = BAND_STYLES[b.kind];
                      const x = b.start * dayW + 1;
                      const w = (b.end - b.start) * dayW - 2;
                      return (
                        <g key={`c${bi}`}>
                          <rect x={x} y={y + 3}
                            width={w} height={rowH - 6}
                            fill={bs.fill} stroke={bs.stroke} strokeWidth={0.6} rx={2} />
                          {w > 60 && (b.kind === 'cleaning' || b.kind === 'offline' || b.kind === 'growing') && (
                            <text x={x + 6} y={y + rowH - 10}
                              fontFamily={monoFont} fontSize={7.5}
                              fill={b.kind === 'offline' ? RED : b.kind === 'cleaning' ? AMBER : INK}
                              opacity={0.75} fontWeight={500} letterSpacing="0.04em">
                              {bs.label} · {b.end - b.start}d
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {/* proposed bands — dashed-outline overlays */}
                    {propBands.map((b, bi) => {
                      const ps = PROPOSED_STYLES[b.kind];
                      const x = b.start * dayW + 1;
                      const w = (b.end - b.start) * dayW - 2;
                      return (
                        <g key={`p${bi}`}>
                          <rect x={x} y={y + 3}
                            width={w} height={rowH - 6}
                            fill={ps.fill}
                            stroke={ps.stroke} strokeWidth={1.2} strokeDasharray="3 2" rx={2} />
                          {w > 50 && (
                            <text x={x + 5} y={y + rowH - 10}
                              fontFamily={monoFont} fontSize={7} fontStyle="italic"
                              fill={b.kind === 'p-growing' ? AMBER : BLUE}
                              opacity={0.85} fontWeight={500} letterSpacing="0.04em">
                              ?{ps.label.replace('PROP ', '')} · {b.end - b.start}d
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })())}
              {/* TRANSFER EVENTS — small bold markers ON TOP of bands */}
              {TRANSFERS.filter((tr) => hasRow(tr.pipelineSrc)).map((tr, i) => {
                const y = yOf(tr.pipelineSrc);
                const x = tr.day * dayW + (tr.hour / 24) * dayW;
                const w = Math.max(8, (tr.dur / 24) * dayW);
                const isCompleted = tr.status === 'completed';
                return (
                  <g key={`ev${i}`}>
                    <rect x={x} y={y + 4} width={w} height={6}
                      fill={isCompleted ? GREEN : BLUE} rx={1} />
                    <line x1={x + w / 2} y1={y + 4} x2={x + w / 2} y2={y + rowH - 4}
                      stroke={isCompleted ? GREEN : BLUE} strokeWidth={1} opacity={0.5} />
                  </g>
                );
              })}
              {/* PROPOSAL EVENTS — dashed blue markers */}
              {PROPOSALS.map((p, i) => {
                if (!hasRow(p.pipelineSrc)) return null;
                const y = yOf(p.pipelineSrc);
                const x = p.day * dayW + (p.hour / 24) * dayW;
                const w = Math.max(8, (p.dur / 24) * dayW);
                return (
                  <g key={`pe${i}`}>
                    <rect x={x} y={y + 4} width={w} height={6}
                      fill={PAPER} stroke={BLUE} strokeWidth={1.2}
                      strokeDasharray="2 1.5" rx={1} />
                    <line x1={x + w / 2} y1={y + 4} x2={x + w / 2} y2={y + rowH - 4}
                      stroke={BLUE} strokeWidth={1} strokeDasharray="2 2" opacity={0.6} />
                  </g>
                );
              })}
              {/* PROPOSAL transfer arrows — curved blue dashed from src row → tgt row */}
              {PROPOSALS.map((p, i) => {
                if (!hasRow(p.pipelineSrc) || !hasRow(p.pipelineTgt)) return null;
                const ySrc = yOf(p.pipelineSrc);
                const yTgt = yOf(p.pipelineTgt);
                const x = p.day * dayW + (p.hour / 24) * dayW;
                const w = Math.max(8, (p.dur / 24) * dayW);
                const xEnd = x + w;
                const y1 = ySrc + 7;
                const y2 = yTgt + 7;
                const bend = 20;
                return (
                  <g key={`arr${i}`} opacity={0.85}>
                    <path
                      d={`M ${xEnd - 2} ${y1} C ${xEnd + bend} ${y1}, ${xEnd + bend} ${y2}, ${xEnd + 2} ${y2}`}
                      fill="none" stroke={BLUE} strokeWidth={1} strokeDasharray="3 2"
                      markerEnd="url(#auto-arrow)" />
                    <circle cx={xEnd - 2} cy={y1} r={2} fill={BLUE} />
                  </g>
                );
              })}
              {/* BLOCKERS — red exclamation markers */}
              {BLOCKERS.map((b, i) => {
                if (!hasRow(b.tank)) return null;
                const y = yOf(b.tank);
                const x = b.day * dayW + 4;
                return (
                  <g key={`b${i}`}>
                    <circle cx={x + 6} cy={y + rowH / 2} r={6} fill={RED} />
                    <text x={x + 6} y={y + rowH / 2 + 2.5}
                      fontFamily={monoFont} fontSize={8} fontWeight={700}
                      fill={PAPER} textAnchor="middle">!</text>
                  </g>
                );
              })}
              {/* now line */}
              <line x1={NOW_DAY * dayW} y1={0} x2={NOW_DAY * dayW} y2={totalH}
                stroke={RED} strokeWidth={1.5} />
              <text x={NOW_DAY * dayW + 3} y={11} fontFamily={monoFont} fontSize={8} fill={RED} fontWeight={600}>NOW</text>
            </svg>
          </div>
        </div>
      </div>
      {/* footer · band-state legend */}
      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 14, fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.05em', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600, color: INK }}>COMMITTED:</span>
        <LegendDot color="rgba(62,107,58,0.55)" label="FREE" />
        <LegendDot color="rgba(163,96,41,0.7)" label="GROWING" />
        <LegendDot color="rgba(41,82,163,0.6)" label="COOLDOWN" />
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 8, background: `repeating-linear-gradient(45deg, ${PAPER} 0 2px, ${AMBER}88 2px 3.5px)`, border: `0.5px solid ${AMBER}`, borderRadius: 2 }} />
          <span>CLEANING</span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 8, background: `repeating-linear-gradient(-45deg, ${PAPER} 0 2px, ${RED}88 2px 3.5px)`, border: `0.5px solid ${RED}`, borderRadius: 2 }} />
          <span>OFFLINE</span>
        </span>
        <span style={{ borderLeft: `1px solid ${FAINT}`, paddingLeft: 14, marginLeft: 4, fontWeight: 600, color: INK }}>PROPOSED:</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 8, background: `repeating-linear-gradient(45deg, rgba(163,96,41,0.08) 0 1px, ${AMBER}99 1px 2.2px)`, border: `1px dashed ${AMBER}`, borderRadius: 2 }} />
          <span style={{ color: AMBER }}>PROP GROW</span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 8, background: `repeating-linear-gradient(-45deg, rgba(41,82,163,0.08) 0 1px, ${BLUE}99 1px 2.2px)`, border: `1px dashed ${BLUE}`, borderRadius: 2 }} />
          <span style={{ color: BLUE }}>PROP COOL</span>
        </span>
        <span style={{ borderLeft: `1px solid ${FAINT}`, paddingLeft: 14, marginLeft: 4, fontWeight: 600, color: INK }}>EVENTS:</span>
        <LegendDot color={BLUE} label="SCHED XFER" />
        <LegendDot color={GREEN} label="DONE XFER" />
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 8, background: PAPER, border: `1.2px dashed ${BLUE}`, borderRadius: 2 }} />
          <span style={{ color: BLUE }}>PROPOSAL</span>
        </span>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────
// D · LINEAGE SWIMLANES — grouped by tank type with headers
// ────────────────────────────────────────────────────────────────────

function ScheduleSwimlanes({ routing, tank }) {
  const groups = [
    { type: 'PBR',      label: 'PBR · photobioreactors', tanks: tanksByType('PBR') },
    { type: 'A',        label: 'A · 2 000 L', tanks: tanksByType('A') },
    { type: 'B',        label: 'B · 5 000 L', tanks: tanksByType('B') },
  ];
  const rowH = 13;
  const groupHeaderH = 22;
  const labelW = 70;
  const dayW = 50;
  const totalW = DAYS_COUNT * dayW;
  // Build flat rows: header rows + tank rows
  const flat = [];
  groups.forEach((g) => {
    flat.push({ kind: 'header', label: g.label, count: g.tanks.length, type: g.type });
    g.tanks.forEach((t) => flat.push({ kind: 'tank', tank: t }));
  });
  const totalH = flat.reduce((acc, r) => acc + (r.kind === 'header' ? groupHeaderH : rowH), 0);

  // Precompute row Y
  let cy = 0;
  const rowY = flat.map((r) => {
    const y = cy;
    cy += r.kind === 'header' ? groupHeaderH : rowH;
    return y;
  });

  const statusBars = tankStatusBars();

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 64, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 8 }}>
        <span style={{ fontFamily: handFont, fontSize: 22, color: INK }}>schedule · lineage swimlanes</span>
        <span style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>
          GROUPED BY TANK TYPE · 21D WINDOW
        </span>
      </div>
      <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <div style={{ display: 'flex', borderBottom: `1px solid ${FAINT}`, background: 'rgba(0,0,0,0.02)', flexShrink: 0 }}>
          <div style={{ width: labelW, flexShrink: 0, padding: '6px 8px', fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
            TANK
          </div>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <div style={{ width: totalW, display: 'flex' }}>
              {DAY_LABELS.map((d, di) => (
                <div key={di} style={{
                  width: dayW, padding: '4px 6px', borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none',
                  background: d.isWeekend ? 'rgba(0,0,0,0.03)' : 'transparent',
                }}>
                  <div style={{ fontFamily: handFont, fontSize: 16, color: INK, lineHeight: 1 }}>{d.dom}</div>
                  <div style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED }}>{d.mon} {d.dow}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div style={{ flex: 1, display: 'flex', overflow: 'auto' }}>
          <div style={{ width: labelW, flexShrink: 0, borderRight: `1px solid ${FAINT}`, background: PAPER, position: 'sticky', left: 0, zIndex: 1 }}>
            {flat.map((r, ri) => r.kind === 'header' ? (
              <div key={`h${ri}`} style={{
                height: groupHeaderH, padding: '0 8px',
                fontFamily: handFont, fontSize: 16, color: INK,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                background: 'rgba(0,0,0,0.03)', borderBottom: `1px solid ${FAINT}`,
              }}>
                <span>{TANK_TYPES[r.type].label}</span>
                <span style={{ fontFamily: monoFont, fontSize: 7, color: MUTED }}>{r.count}</span>
              </div>
            ) : (
              <div key={r.tank.name} style={{
                height: rowH, padding: '0 8px',
                fontFamily: monoFont, fontSize: 8.5, color: INK,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                borderBottom: `1px solid ${FAINT}`,
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: STATUS_COLOR[r.tank.status] }} />
                  {r.tank.name}
                </span>
                <span style={{ color: MUTED, fontSize: 7 }}>{r.tank.transfersUsed}/{r.tank.maxTransfers}</span>
              </div>
            ))}
          </div>
          <div style={{ flex: 1, overflow: 'visible', position: 'relative' }}>
            <svg width={totalW} height={totalH} style={{ display: 'block' }}>
              {/* day grid */}
              {DAY_LABELS.map((d, di) => (
                <g key={di}>
                  <line x1={di * dayW} y1={0} x2={di * dayW} y2={totalH}
                    stroke={INK} strokeOpacity={d.isWeekend ? 0.12 : 0.08} />
                  {d.isWeekend && (
                    <rect x={di * dayW} y={0} width={dayW} height={totalH} fill={INK} fillOpacity={0.025} />
                  )}
                </g>
              ))}
              {/* group header bands */}
              {flat.map((r, ri) => r.kind === 'header' ? (
                <rect key={`hh${ri}`} x={0} y={rowY[ri]} width={totalW} height={groupHeaderH}
                  fill={INK} fillOpacity={0.03} />
              ) : null)}
              {/* status bars */}
              {statusBars.map((b, i) => {
                const ri = flat.findIndex((r) => r.kind === 'tank' && r.tank.name === b.tank);
                if (ri < 0) return null;
                const s = TRANSFER_STYLES[b.kind];
                return (
                  <rect key={`sb${i}`}
                    x={b.dayStart * dayW + 1} y={rowY[ri] + 1.5}
                    width={(b.dayEnd - b.dayStart) * dayW - 2} height={rowH - 3}
                    fill={s.fill} stroke={s.stroke} strokeWidth={0.6}
                    strokeDasharray={s.dash ? '2 2' : 'none'} rx={1.5} />
                );
              })}
              {/* transfers */}
              {TRANSFERS.map((tr, i) => {
                const ri = flat.findIndex((r) => r.kind === 'tank' && r.tank.name === tr.pipelineSrc);
                if (ri < 0) return null;
                const s = TRANSFER_STYLES[tr.status];
                const x = tr.day * dayW + (tr.hour / 24) * dayW;
                const w = Math.max(8, (tr.dur / 24) * dayW);
                return (
                  <g key={`t${i}`}>
                    <rect x={x} y={rowY[ri] + 2} width={w} height={rowH - 4}
                      fill={s.fill} stroke={s.stroke} strokeWidth={0.8}
                      strokeDasharray={s.dash ? '2 2' : 'none'} rx={1.5}
                      opacity={tr.status === 'completed' ? 0.7 : 1} />
                    {w > 28 && (
                      <text x={x + 3} y={rowY[ri] + rowH - 4}
                        fontFamily={monoFont} fontSize={6.5} fill={s.text}>
                        →{tr.pipelineTgt}
                      </text>
                    )}
                  </g>
                );
              })}
              {/* transfer-arrow overlays: link a source tank to its target tank visually */}
              {(() => {
                const arrows = [];
                TRANSFERS.filter((tr) => tr.status === 'scheduled').forEach((tr, idx) => {
                  const srcRow = flat.findIndex((r) => r.kind === 'tank' && r.tank.name === tr.pipelineSrc);
                  const tgtRow = flat.findIndex((r) => r.kind === 'tank' && r.tank.name === tr.pipelineTgt);
                  if (srcRow < 0 || tgtRow < 0) return;
                  const x = tr.day * dayW + (tr.hour / 24) * dayW;
                  const y1 = rowY[srcRow] + rowH / 2;
                  const y2 = rowY[tgtRow] + rowH / 2;
                  const xEnd = x + Math.max(8, (tr.dur / 24) * dayW);
                  arrows.push(
                    <g key={`arr${idx}`} opacity={0.5}>
                      <path d={`M ${xEnd} ${y1} C ${xEnd + 14} ${y1}, ${xEnd + 14} ${y2}, ${xEnd + 2} ${y2}`}
                        fill="none" stroke={BLUE} strokeWidth={0.8} strokeDasharray="2 2" />
                      <polygon points={`${xEnd + 2},${y2} ${xEnd + 6},${y2 - 2.5} ${xEnd + 6},${y2 + 2.5}`} fill={BLUE} />
                    </g>
                  );
                });
                return arrows;
              })()}
              {/* now line */}
              <line x1={NOW_DAY * dayW} y1={0} x2={NOW_DAY * dayW} y2={totalH}
                stroke={RED} strokeWidth={1.5} />
              <text x={NOW_DAY * dayW + 3} y={11} fontFamily={monoFont} fontSize={8} fill={RED} fontWeight={600}>NOW</text>
            </svg>
          </div>
        </div>
      </div>
      <div style={{ marginTop: 8, display: 'flex', gap: 14, fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.04em', alignItems: 'center' }}>
        <LegendDot color={BLUE} label="SCHEDULED" />
        <LegendDot color={GREEN} label="COMPLETED" />
        <LegendDot color="#e8dfcc" label="CLEANING" dashed />
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 1, borderTop: `1px dashed ${BLUE}` }} />
          <span style={{ color: BLUE }}>TRANSFER LINK (src → tgt)</span>
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: INK }}>
          dashed arrows trace transfer between tank rows
        </span>
      </div>
    </div>
  );
}

Object.assign(window, { ScheduleGantt, SchedulePipelines, ScheduleAuto, ScheduleSwimlanes, DAY_LABELS, DAYS_COUNT, NOW_DAY, TRANSFER_STYLES });
