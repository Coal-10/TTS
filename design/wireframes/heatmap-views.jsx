// heatmap-views.jsx — schedule heatmap variants with tank-to-tank flow visualization

// ───────────────────────────────────────────────────────────────
// Shared: per-day state computation (committed + optionally proposed)
// ───────────────────────────────────────────────────────────────

function dayStateOf(t, d, opts = {}) {
  // returns: 'free' | 'growing' | 'cooldown' | 'cleaning' | 'offline'
  //        | 'p-growing' | 'p-cooldown'   (only if opts.includeProposals)
  if (t.status === 'maintenance') return 'offline';
  const incoming = TRANSFERS.filter((tr) => tr.pipelineTgt === t.name);
  const outgoing = TRANSFERS.filter((tr) => tr.pipelineSrc === t.name);
  // Growing windows (post-inoculation)
  for (const tr of incoming) {
    if (d >= tr.day && d <= tr.day + t.growth) return 'growing';
  }
  // Cooldown windows (post-donation)
  for (const tr of outgoing) {
    if (d > tr.day && d <= tr.day + t.wait) return 'cooldown';
  }
  // Cleaning around now if status is cleaning
  if (t.status === 'cleaning' && Math.abs(d - NOW_DAY) <= 4) return 'cleaning';

  // Proposed overlay
  if (opts.includeProposals) {
    const pIncoming = PROPOSALS.filter((p) => p.pipelineTgt === t.name);
    const pOutgoing = PROPOSALS.filter((p) => p.pipelineSrc === t.name);
    for (const p of pIncoming) {
      if (d >= p.day && d <= p.day + t.growth) return 'p-growing';
    }
    for (const p of pOutgoing) {
      if (d > p.day && d <= p.day + t.wait) return 'p-cooldown';
    }
  }
  return 'free';
}

const HEATMAP_FILL = {
  free:        'rgba(62,107,58,0.14)',
  growing:     'rgba(163,96,41,0.5)',
  cooldown:    'rgba(41,82,163,0.42)',
  cleaning:    '#e8c896',
  offline:     '#e8b8b0',
  'p-growing': 'rgba(163,96,41,0.18)',
  'p-cooldown':'rgba(41,82,163,0.18)',
};

// Build flat row list with type-group headers
function buildProdRows() {
  const groups = [
    { type: 'PBR', tanks: tanksByType('PBR') },
    { type: 'A',   tanks: tanksByType('A') },
    { type: 'B',   tanks: tanksByType('B') },
    { type: 'C',   tanks: tanksByType('C') },
  ];
  const flat = [];
  groups.forEach((g) => {
    flat.push({ kind: 'header', type: g.type, count: g.tanks.length });
    g.tanks.forEach((t) => flat.push({ kind: 'tank', tank: t }));
  });
  return flat;
}

// ───────────────────────────────────────────────────────────────
// HEAT-A · STATE HEATMAP + TRANSFER ARCS
//   compact cells + curved arcs connecting src→tgt rows
// ───────────────────────────────────────────────────────────────

function HeatmapArcs() {
  const flat = buildProdRows();
  const cellW = 32, cellH = 14, headerH = 18, labelW = 78, dayHeaderH = 24;
  const totalW = DAYS_COUNT * cellW;
  // Y position per row
  const rowYs = [];
  let cy = 0;
  flat.forEach((r) => { rowYs.push(cy); cy += r.kind === 'header' ? headerH : cellH; });
  const totalH = cy;
  const yOf = {};
  flat.forEach((r, ri) => { if (r.kind === 'tank') yOf[r.tank.name] = rowYs[ri]; });
  const hasRow = (n) => n in yOf;

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 56, paddingLeft: 14, paddingRight: 14, paddingBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontFamily: handFont, fontSize: 20, color: INK }}>heatmap · transfer arcs</span>
        <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
          STATE PER CELL · ARCS LINK SRC ↦ TGT
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: monoFont, fontSize: 8, color: MUTED }}>
          {TRANSFERS.length} TRANSFERS · {PROPOSALS.length} PROPOSED
        </span>
      </div>
      <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
        {/* day header */}
        <div style={{ display: 'flex', position: 'sticky', top: 0, background: PAPER, borderBottom: `1px solid ${FAINT}`, zIndex: 2 }}>
          <div style={{ width: labelW, flexShrink: 0, padding: '4px 6px', fontFamily: monoFont, fontSize: 7, color: MUTED, letterSpacing: '0.06em' }}>TANK</div>
          {DAY_LABELS.map((d, di) => (
            <div key={di} style={{
              width: cellW, padding: '3px 0', textAlign: 'center',
              borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none',
              background: d.isWeekend ? 'rgba(0,0,0,0.03)' : 'transparent',
              fontFamily: monoFont, fontSize: 7, color: di === NOW_DAY ? RED : INK,
              fontWeight: di === NOW_DAY ? 600 : 400,
            }}>
              {d.dom}<div style={{ fontSize: 6, color: MUTED, fontWeight: 400 }}>{d.dow[0]}</div>
            </div>
          ))}
        </div>
        {/* body: side-by-side label column + grid */}
        <div style={{ display: 'flex', position: 'relative' }}>
          {/* label rail */}
          <div style={{ width: labelW, flexShrink: 0, borderRight: `1px solid ${FAINT}`, background: PAPER, position: 'sticky', left: 0, zIndex: 1 }}>
            {flat.map((r, ri) => r.kind === 'header' ? (
              <div key={`h${ri}`} style={{
                height: headerH, padding: '0 6px',
                fontFamily: handFont, fontSize: 14, color: INK,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                background: 'rgba(0,0,0,0.04)', borderBottom: `1px solid ${FAINT}`,
              }}>
                <span>{TANK_TYPES[r.type].label}</span>
                <span style={{ fontFamily: monoFont, fontSize: 6.5, color: MUTED }}>{r.count}</span>
              </div>
            ) : (
              <div key={r.tank.name} style={{
                height: cellH, padding: '0 6px',
                fontFamily: monoFont, fontSize: 8, color: INK,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                borderBottom: `1px solid ${FAINT}`,
              }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: STATUS_COLOR[r.tank.status] }} />
                  {r.tank.name}
                </span>
              </div>
            ))}
          </div>
          {/* grid + arcs */}
          <div style={{ flex: 1, position: 'relative' }}>
            <svg width={totalW} height={totalH} style={{ display: 'block' }}>
              <defs>
                <marker id="hm-arr" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <polygon points="0,0 6,3 0,6" fill={BLUE} />
                </marker>
                <marker id="hm-arr-prop" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <polygon points="0,0 6,3 0,6" fill={BLUE} opacity="0.65" />
                </marker>
                <marker id="hm-arr-done" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <polygon points="0,0 6,3 0,6" fill={GREEN} />
                </marker>
              </defs>
              {/* weekend stripes */}
              {DAY_LABELS.map((d, di) => d.isWeekend && (
                <rect key={di} x={di * cellW} y={0} width={cellW} height={totalH} fill={INK} fillOpacity={0.03} />
              ))}
              {/* group header bands */}
              {flat.map((r, ri) => r.kind === 'header' && (
                <rect key={`gb${ri}`} x={0} y={rowYs[ri]} width={totalW} height={headerH}
                  fill={INK} fillOpacity={0.04} />
              ))}
              {/* state cells */}
              {flat.map((r, ri) => r.kind === 'tank' && (
                DAY_LABELS.map((_, di) => {
                  const st = dayStateOf(r.tank, di);
                  if (st === 'free') return null;
                  return (
                    <rect key={`c${ri}-${di}`} x={di * cellW + 1} y={rowYs[ri] + 1}
                      width={cellW - 2} height={cellH - 2}
                      fill={HEATMAP_FILL[st]}
                      stroke={st === 'cleaning' ? AMBER : st === 'offline' ? RED : 'none'}
                      strokeWidth={0.5} rx={1} />
                  );
                })
              ))}
              {/* proposed state overlays (dashed border) */}
              {flat.map((r, ri) => r.kind === 'tank' && (
                DAY_LABELS.map((_, di) => {
                  const stP = dayStateOf(r.tank, di, { includeProposals: true });
                  if (stP !== 'p-growing' && stP !== 'p-cooldown') return null;
                  return (
                    <rect key={`pc${ri}-${di}`} x={di * cellW + 1} y={rowYs[ri] + 1}
                      width={cellW - 2} height={cellH - 2}
                      fill={HEATMAP_FILL[stP]}
                      stroke={stP === 'p-growing' ? AMBER : BLUE}
                      strokeWidth={0.8} strokeDasharray="2 1.5" rx={1} />
                  );
                })
              ))}
              {/* NOW vertical line */}
              <line x1={NOW_DAY * cellW + cellW / 2} y1={0} x2={NOW_DAY * cellW + cellW / 2} y2={totalH}
                stroke={RED} strokeWidth={1.2} strokeDasharray="3 2" />
              {/* TRANSFER ARCS — curved bezier between src/tgt cells */}
              {TRANSFERS.filter((tr) => hasRow(tr.pipelineSrc) && hasRow(tr.pipelineTgt)).map((tr, i) => {
                const ySrc = yOf[tr.pipelineSrc] + cellH / 2;
                const yTgt = yOf[tr.pipelineTgt] + cellH / 2;
                const x = tr.day * cellW + cellW / 2;
                const bend = Math.max(12, Math.abs(yTgt - ySrc) * 0.25);
                const isCompleted = tr.status === 'completed';
                const stroke = isCompleted ? GREEN : BLUE;
                return (
                  <g key={`a${i}`} opacity={isCompleted ? 0.7 : 1}>
                    <circle cx={x} cy={ySrc} r={2.4} fill={stroke} />
                    <path
                      d={`M ${x} ${ySrc} C ${x + bend} ${ySrc}, ${x + bend} ${yTgt}, ${x + 2} ${yTgt}`}
                      fill="none" stroke={stroke} strokeWidth={1.2}
                      markerEnd={`url(#${isCompleted ? 'hm-arr-done' : 'hm-arr'})`} />
                  </g>
                );
              })}
              {/* PROPOSAL ARCS — dashed */}
              {PROPOSALS.filter((p) => hasRow(p.pipelineSrc) && hasRow(p.pipelineTgt)).map((p, i) => {
                const ySrc = yOf[p.pipelineSrc] + cellH / 2;
                const yTgt = yOf[p.pipelineTgt] + cellH / 2;
                const x = p.day * cellW + cellW / 2;
                const bend = Math.max(12, Math.abs(yTgt - ySrc) * 0.25);
                return (
                  <g key={`pa${i}`} opacity={0.9}>
                    <circle cx={x} cy={ySrc} r={2} fill={PAPER} stroke={BLUE} strokeWidth={1} />
                    <path
                      d={`M ${x} ${ySrc} C ${x + bend} ${ySrc}, ${x + bend} ${yTgt}, ${x + 2} ${yTgt}`}
                      fill="none" stroke={BLUE} strokeWidth={1} strokeDasharray="3 2"
                      markerEnd="url(#hm-arr-prop)" />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
      <Legend />
    </div>
  );
}

// ───────────────────────────────────────────────────────────────
// HEAT-B · COMMITTED vs PROPOSED — side-by-side diff heatmaps
// ───────────────────────────────────────────────────────────────

function HeatmapDiff() {
  const flat = buildProdRows();
  const cellW = 22, cellH = 12, headerH = 16, labelW = 64;
  const totalW = DAYS_COUNT * cellW;
  const rowYs = [];
  let cy = 0;
  flat.forEach((r) => { rowYs.push(cy); cy += r.kind === 'header' ? headerH : cellH; });
  const totalH = cy;

  function Grid({ title, sub, includeProposals }) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: handFont, fontSize: 18, color: INK }}>{title}</span>
          <span style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED, letterSpacing: '0.06em' }}>{sub}</span>
        </div>
        <div style={{ border: `1px solid ${FAINT}`, borderRadius: 4, overflow: 'auto', flex: 1 }}>
          {/* day header */}
          <div style={{ display: 'flex', position: 'sticky', top: 0, background: PAPER, borderBottom: `1px solid ${FAINT}`, zIndex: 2 }}>
            <div style={{ width: labelW, flexShrink: 0, padding: '3px 4px', fontFamily: monoFont, fontSize: 7, color: MUTED }}>TANK</div>
            {DAY_LABELS.map((d, di) => (
              <div key={di} style={{
                width: cellW, padding: '2px 0', textAlign: 'center',
                borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none',
                background: d.isWeekend ? 'rgba(0,0,0,0.03)' : 'transparent',
                fontFamily: monoFont, fontSize: 6.5,
                color: di === NOW_DAY ? RED : INK,
                fontWeight: di === NOW_DAY ? 600 : 400,
              }}>{d.dom}</div>
            ))}
          </div>
          {/* body */}
          <div style={{ display: 'flex' }}>
            <div style={{ width: labelW, flexShrink: 0, borderRight: `1px solid ${FAINT}` }}>
              {flat.map((r, ri) => r.kind === 'header' ? (
                <div key={`h${ri}`} style={{
                  height: headerH, padding: '0 4px',
                  fontFamily: handFont, fontSize: 12, color: INK,
                  display: 'flex', alignItems: 'center',
                  background: 'rgba(0,0,0,0.04)', borderBottom: `1px solid ${FAINT}`,
                }}>{TANK_TYPES[r.type].label}</div>
              ) : (
                <div key={r.tank.name} style={{
                  height: cellH, padding: '0 4px',
                  fontFamily: monoFont, fontSize: 7, color: INK,
                  display: 'flex', alignItems: 'center',
                  borderBottom: `1px solid ${FAINT}`,
                }}>{r.tank.name}</div>
              ))}
            </div>
            <div style={{ position: 'relative' }}>
              <svg width={totalW} height={totalH} style={{ display: 'block' }}>
                {DAY_LABELS.map((d, di) => d.isWeekend && (
                  <rect key={di} x={di * cellW} y={0} width={cellW} height={totalH} fill={INK} fillOpacity={0.03} />
                ))}
                {flat.map((r, ri) => r.kind === 'header' && (
                  <rect key={`hb${ri}`} x={0} y={rowYs[ri]} width={totalW} height={headerH} fill={INK} fillOpacity={0.04} />
                ))}
                {/* cells */}
                {flat.map((r, ri) => r.kind === 'tank' && (
                  DAY_LABELS.map((_, di) => {
                    const st = dayStateOf(r.tank, di, { includeProposals });
                    if (st === 'free') return null;
                    return (
                      <rect key={`c${ri}-${di}`} x={di * cellW + 0.5} y={rowYs[ri] + 0.5}
                        width={cellW - 1} height={cellH - 1}
                        fill={HEATMAP_FILL[st]}
                        stroke={st === 'cleaning' ? AMBER : st === 'offline' ? RED :
                          st === 'p-growing' || st === 'p-cooldown' ? (st === 'p-growing' ? AMBER : BLUE) : 'none'}
                        strokeWidth={(st === 'p-growing' || st === 'p-cooldown') ? 0.8 : 0.4}
                        strokeDasharray={(st === 'p-growing' || st === 'p-cooldown') ? '1.5 1.2' : 'none'} />
                    );
                  })
                ))}
                {/* now line */}
                <line x1={NOW_DAY * cellW + cellW / 2} y1={0} x2={NOW_DAY * cellW + cellW / 2} y2={totalH}
                  stroke={RED} strokeWidth={1} strokeDasharray="2 2" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 56, paddingLeft: 14, paddingRight: 14, paddingBottom: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontFamily: handFont, fontSize: 20, color: INK }}>heatmap · current vs proposed</span>
        <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
          DIFF VIEW · WHAT CHANGES IF PROPOSALS ARE ACCEPTED
        </span>
      </div>
      <div style={{ flex: 1, display: 'flex', gap: 14, minHeight: 0 }}>
        <Grid title="committed · today" sub="CURRENT SCHEDULE STATE" includeProposals={false} />
        <Grid title="if accepted ↦" sub="WITH PROPOSALS APPLIED" includeProposals={true} />
      </div>
      <Legend includeProposed />
    </div>
  );
}

// ───────────────────────────────────────────────────────────────
// HEAT-C · DAY-CENTRIC CALENDAR · "what's happening today"
// ───────────────────────────────────────────────────────────────

function HeatmapCalendar() {
  // Display ~4 weeks (28 days) as a 4×7 calendar grid
  // Each day cell shows the events on that day, with src→tgt mini arrows
  function eventsOnDay(d, status) {
    return TRANSFERS.filter((tr) => tr.day === d && tr.status === status);
  }
  function proposalsOnDay(d) {
    return PROPOSALS.filter((p) => p.day === d);
  }

  // Compute aggregate activity level for color intensity
  function activityLevel(d) {
    return TRANSFERS.filter((tr) => tr.day === d).length + PROPOSALS.filter((p) => p.day === d).length;
  }

  const cellW = 'minmax(0, 1fr)';

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 56, paddingLeft: 14, paddingRight: 14, paddingBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontFamily: handFont, fontSize: 20, color: INK }}>heatmap · day-centric calendar</span>
        <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
          4 WEEKS · TRANSFER FLOW PER DAY · INTENSITY ∝ ACTIVITY
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: monoFont, fontSize: 8, color: MUTED }}>
          {TRANSFERS.length} TRANSFERS · {PROPOSALS.length} PROPOSED
        </span>
      </div>
      {/* weekday header */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
        {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d) => (
          <div key={d} style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em', padding: '2px 6px' }}>{d}</div>
        ))}
      </div>
      {/* calendar grid (4 rows × 7 cols = 28 days) */}
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gridTemplateRows: 'repeat(4, 1fr)', gap: 4, minHeight: 0 }}>
        {DAY_LABELS.map((d, di) => {
          const events = TRANSFERS.filter((tr) => tr.day === di);
          const proposals = proposalsOnDay(di);
          const activity = activityLevel(di);
          const isPast = di < NOW_DAY;
          const isNow = di === NOW_DAY;
          const intensity = Math.min(1, activity / 5);
          return (
            <div key={di} style={{
              border: isNow ? `1.5px solid ${RED}` : `1px solid ${FAINT}`,
              borderRadius: 4,
              padding: '5px 6px',
              background: isPast
                ? `rgba(62,107,58,${0.04 + intensity * 0.08})`
                : `rgba(41,82,163,${0.04 + intensity * 0.12})`,
              display: 'flex', flexDirection: 'column', gap: 3,
              opacity: isPast ? 0.75 : 1, minHeight: 0,
            }}>
              {/* day header */}
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <span style={{ fontFamily: handFont, fontSize: 16, color: INK, lineHeight: 1 }}>{d.dom}</span>
                <span style={{ fontFamily: monoFont, fontSize: 6.5, color: MUTED, letterSpacing: '0.06em' }}>
                  {d.mon} · {events.length + proposals.length} EVT
                </span>
              </div>
              {isNow && <div style={{ fontFamily: handFont, fontSize: 11, color: RED, lineHeight: 1 }}>NOW</div>}
              {/* events list */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, overflow: 'hidden', flex: 1 }}>
                {events.slice(0, 4).map((tr, i) => (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', gap: 3,
                    fontFamily: monoFont, fontSize: 7,
                    color: tr.status === 'completed' ? GREEN : BLUE,
                    fontWeight: 500,
                  }}>
                    <span>{tr.pipelineSrc}</span>
                    <svg width={12} height={6} style={{ flexShrink: 0 }}>
                      <line x1={0} y1={3} x2={9} y2={3}
                        stroke={tr.status === 'completed' ? GREEN : BLUE}
                        strokeWidth={1.2} />
                      <polygon points="12,3 8,1 8,5" fill={tr.status === 'completed' ? GREEN : BLUE} />
                    </svg>
                    <span>{tr.pipelineTgt}</span>
                    <span style={{ marginLeft: 'auto', color: MUTED, fontSize: 6.5 }}>{tr.pct}%</span>
                  </div>
                ))}
                {proposals.slice(0, 2).map((p, i) => (
                  <div key={`p${i}`} style={{
                    display: 'flex', alignItems: 'center', gap: 3,
                    fontFamily: monoFont, fontSize: 7, color: BLUE,
                    fontStyle: 'italic',
                  }}>
                    <span>{p.pipelineSrc}</span>
                    <svg width={12} height={6} style={{ flexShrink: 0 }}>
                      <line x1={0} y1={3} x2={9} y2={3} stroke={BLUE} strokeWidth={1} strokeDasharray="2 1" opacity="0.7" />
                      <polygon points="12,3 8,1 8,5" fill={BLUE} opacity="0.7" />
                    </svg>
                    <span>{p.pipelineTgt}</span>
                    <span style={{ marginLeft: 'auto', color: MUTED, fontSize: 6.5, opacity: 0.7 }}>?{p.pct}%</span>
                  </div>
                ))}
                {events.length + proposals.length > 6 && (
                  <div style={{ fontFamily: handFont, fontSize: 11, color: MUTED }}>
                    +{events.length + proposals.length - 6} more
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <Legend includeProposed />
    </div>
  );
}

// ───────────────────────────────────────────────────────────────
// Shared legend footer
// ───────────────────────────────────────────────────────────────

function Legend({ includeProposed }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontFamily: monoFont, fontSize: 7.5, color: MUTED, letterSpacing: '0.04em', flexWrap: 'wrap' }}>
      <span style={{ fontWeight: 600, color: INK }}>STATE:</span>
      <LegendDot color="rgba(62,107,58,0.5)" label="FREE" />
      <LegendDot color="rgba(163,96,41,0.7)" label="GROWING" />
      <LegendDot color="rgba(41,82,163,0.6)" label="COOLDOWN" />
      <LegendDot color="#e8c896" label="CLEANING" />
      <LegendDot color="#e8b8b0" label="OFFLINE" />
      {includeProposed && (
        <>
          <span style={{ borderLeft: `1px solid ${FAINT}`, paddingLeft: 10, marginLeft: 2, fontWeight: 600, color: INK }}>PROPOSED:</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 14, height: 8, background: 'rgba(163,96,41,0.18)', border: `1px dashed ${AMBER}`, borderRadius: 1 }} />
            <span>PROP GROW</span>
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ width: 14, height: 8, background: 'rgba(41,82,163,0.18)', border: `1px dashed ${BLUE}`, borderRadius: 1 }} />
            <span>PROP COOL</span>
          </span>
        </>
      )}
      <span style={{ borderLeft: `1px solid ${FAINT}`, paddingLeft: 10, marginLeft: 2, fontWeight: 600, color: INK }}>FLOW:</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <svg width={20} height={6}><line x1={0} y1={3} x2={16} y2={3} stroke={BLUE} strokeWidth={1.2} /><polygon points="20,3 15,1 15,5" fill={BLUE} /></svg>
        <span>SCHED</span>
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <svg width={20} height={6}><line x1={0} y1={3} x2={16} y2={3} stroke={GREEN} strokeWidth={1.2} /><polygon points="20,3 15,1 15,5" fill={GREEN} /></svg>
        <span>DONE</span>
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <svg width={20} height={6}><line x1={0} y1={3} x2={16} y2={3} stroke={BLUE} strokeWidth={1} strokeDasharray="2 1.5" opacity="0.7" /><polygon points="20,3 15,1 15,5" fill={BLUE} opacity="0.7" /></svg>
        <span>PROP</span>
      </span>
    </div>
  );
}

Object.assign(window, { HeatmapArcs, HeatmapDiff, HeatmapCalendar });
