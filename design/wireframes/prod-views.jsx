// prod-views.jsx — vertical-lineage + month-snapshot production views (A/B/C)

// ───────────────────────────────────────────────────────────────
// Shared: compute state bands for a tank across the day window
// ───────────────────────────────────────────────────────────────

function computeTankBands(t) {
  const days = new Array(DAYS_COUNT).fill('free');
  if (t.status === 'maintenance') {
    return [{ start: 0, end: DAYS_COUNT, kind: 'offline' }];
  }
  const incoming = TRANSFERS.filter((tr) => tr.pipelineTgt === t.name).sort((a, b) => a.day - b.day);
  const outgoing = TRANSFERS.filter((tr) => tr.pipelineSrc === t.name).sort((a, b) => a.day - b.day);
  incoming.forEach((tr) => {
    for (let i = 0; i <= t.growth; i++) {
      const d = tr.day + i;
      if (d >= 0 && d < DAYS_COUNT && days[d] === 'free') days[d] = 'growing';
    }
  });
  outgoing.forEach((tr) => {
    for (let i = 1; i <= t.wait; i++) {
      const d = tr.day + i;
      if (d >= 0 && d < DAYS_COUNT && days[d] === 'free') days[d] = 'cooldown';
    }
  });
  if (t.status === 'cleaning') {
    for (let i = Math.max(0, NOW_DAY - 4); i < Math.min(DAYS_COUNT, NOW_DAY + 4); i++) days[i] = 'cleaning';
  }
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

const PROD_BAND_FILL = {
  free:     'rgba(62,107,58,0.18)',
  growing:  'rgba(163,96,41,0.32)',
  cooldown: 'rgba(41,82,163,0.25)',
  cleaning: '#e8c896',
  offline:  '#e8b8b0',
};

// Mini month-strip SVG for a tank card
function MonthStrip({ t, w, h, showLabels = false }) {
  const bands = computeTankBands(t);
  const dayW = w / DAYS_COUNT;
  const outgoing = TRANSFERS.filter((tr) => tr.pipelineSrc === t.name);
  const incoming = TRANSFERS.filter((tr) => tr.pipelineTgt === t.name);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ width: w, height: h, display: 'block' }}>
      {/* day grid */}
      {DAY_LABELS.map((d, di) => (
        <line key={di} x1={di * dayW} y1={0} x2={di * dayW} y2={h}
          stroke={INK} strokeOpacity={d.isWeekend ? 0.1 : 0.05} />
      ))}
      {/* bands */}
      {bands.map((b, bi) => (
        <rect key={bi} x={b.start * dayW} y={1}
          width={(b.end - b.start) * dayW} height={h - 2}
          fill={PROD_BAND_FILL[b.kind]}
          stroke={(b.kind === 'cleaning' || b.kind === 'offline') ? (b.kind === 'cleaning' ? AMBER : RED) : 'none'}
          strokeWidth={0.5} rx={1} />
      ))}
      {/* outgoing transfer markers (top edge) */}
      {outgoing.map((tr, i) => {
        const x = tr.day * dayW;
        const tw = Math.max(2, tr.dur * dayW / 24);
        return (
          <rect key={`o${i}`} x={x} y={1} width={tw} height={3}
            fill={tr.status === 'completed' ? GREEN : BLUE} />
        );
      })}
      {/* incoming transfer markers (bottom edge) */}
      {incoming.map((tr, i) => {
        const x = tr.day * dayW;
        const tw = Math.max(2, tr.dur * dayW / 24);
        return (
          <rect key={`i${i}`} x={x} y={h - 4} width={tw} height={3}
            fill={tr.status === 'completed' ? GREEN : BLUE} opacity={0.6} />
        );
      })}
      {/* now marker */}
      <line x1={NOW_DAY * dayW} y1={0} x2={NOW_DAY * dayW} y2={h}
        stroke={RED} strokeWidth={1} />
    </svg>
  );
}

// Day-scale header bar to show on top of strips
function MonthScaleHeader({ w }) {
  const dayW = w / DAYS_COUNT;
  return (
    <svg viewBox={`0 0 ${w} 16`} preserveAspectRatio="none" style={{ width: w, height: 16, display: 'block' }}>
      {DAY_LABELS.map((d, di) => (
        <g key={di}>
          {(di === 0 || d.dom === 1 || di % 7 === 0) && (
            <text x={di * dayW + 1} y={12} fontFamily={monoFont} fontSize={7} fill={MUTED}>
              {d.dom === 1 || di === 0 ? `${d.mon} ${d.dom}` : `${d.dom}`}
            </text>
          )}
          {d.isWeekend && (
            <rect x={di * dayW} y={0} width={dayW} height={16} fill={INK} fillOpacity={0.04} />
          )}
        </g>
      ))}
      <line x1={NOW_DAY * dayW} y1={0} x2={NOW_DAY * dayW} y2={16} stroke={RED} strokeWidth={1} />
    </svg>
  );
}

// ───────────────────────────────────────────────────────────────
// A · STAGE STACK — vertical lineage, A row → B row → C grid
//                   each card has embedded 30-day month strip
// ───────────────────────────────────────────────────────────────

function ProdMonthStack({ routing, tank }) {
  function ABCard({ t, w }) {
    const nextOut = TRANSFERS.find((tr) => tr.pipelineSrc === t.name && tr.status === 'scheduled');
    const stripW = w - 16;
    const stripH = 18;
    return (
      <div style={{
        width: w, border: `1px solid ${FAINT}`, borderRadius: 5,
        padding: '8px 8px 7px', background: PAPER,
        display: 'flex', flexDirection: 'column', gap: 4,
        borderLeft: `3px solid ${STATUS_COLOR[t.status]}`,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontFamily: handFont, fontSize: 20, color: INK, lineHeight: 1 }}>{t.name}</span>
          <span style={{ fontFamily: monoFont, fontSize: 7, color: statusLabelColor(t), fontWeight: 600, letterSpacing: '0.05em' }}>
            {statusLabel(t)}
          </span>
        </div>
        <div style={{ fontFamily: monoFont, fontSize: 7, color: MUTED }}>
          {TANK_TYPES[t.type].capacity} L · {t.transfersUsed}/{t.maxTransfers}
        </div>
        {/* progress bar */}
        <div style={{ height: 3, background: 'rgba(0,0,0,0.08)', borderRadius: 2 }}>
          <div style={{
            height: '100%', borderRadius: 2,
            background: STATUS_COLOR[t.status],
            width: `${(t.transfersUsed / Math.max(1, t.maxTransfers)) * 100}%`,
          }} />
        </div>
        {/* month strip */}
        <div style={{ marginTop: 2 }}>
          <MonthStrip t={t} w={stripW} h={stripH} />
        </div>
        {/* next event */}
        <div style={{ fontFamily: monoFont, fontSize: 7, color: nextOut ? BLUE : MUTED }}>
          {nextOut ? `→ ${DAY_LABELS[nextOut.day]?.mon} ${DAY_LABELS[nextOut.day]?.dom} · ${nextOut.pipelineTgt}` : 'no scheduled outgoing'}
        </div>
      </div>
    );
  }

  function CCard({ t, w }) {
    const incoming = TRANSFERS.filter((tr) => tr.pipelineTgt === t.name);
    const completedCount = incoming.filter((tr) => tr.status === 'completed').length;
    const scheduledCount = incoming.filter((tr) => tr.status === 'scheduled').length;
    return (
      <div style={{
        width: w, border: `1px solid ${FAINT}`, borderRadius: 5,
        padding: '5px 7px 5px', background: PAPER,
        display: 'flex', flexDirection: 'column', gap: 2,
        borderLeft: `3px solid ${completedCount > 0 ? GREEN : MUTED}`,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontFamily: handFont, fontSize: 16, color: INK, lineHeight: 1 }}>{t.name}</span>
          <span style={{ fontFamily: monoFont, fontSize: 6.5, color: MUTED, letterSpacing: '0.05em' }}>
            {completedCount}/3 · +{scheduledCount}
          </span>
        </div>
        <MonthStrip t={t} w={w - 14} h={11} />
      </div>
    );
  }

  const cardW_A = 222;
  const cardW_B = 222;
  const cardW_C = 142;
  const stripScaleW = 4 * cardW_A + 30;

  return (
    <div style={{
      position: 'absolute', inset: 0, paddingTop: 56, paddingLeft: 14, paddingRight: 14, paddingBottom: 12,
      display: 'flex', flexDirection: 'column', gap: 8, overflow: 'hidden',
    }}>
      {/* top banner: month scale */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 2 }}>
        <span style={{ fontFamily: handFont, fontSize: 18, color: INK }}>production · May 2026</span>
        <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
          25-DAY WINDOW · NOW · MAY 4
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: monoFont, fontSize: 8, color: MUTED }}>
          {tanksByType('A').length} A · {tanksByType('B').length} B · {tanksByType('C').length} C
        </span>
      </div>

      {/* A row */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: handFont, fontSize: 18, color: INK }}>A · 2 000 L</span>
          <span style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED }}>10d growth · max 1</span>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-start' }}>
          {tanksByType('A').map((t) => <ABCard key={t.name} t={t} w={cardW_A} />)}
        </div>
      </div>

      {/* flow arrow A→B */}
      <div style={{ height: 14, position: 'relative' }}>
        <svg viewBox="0 0 968 14" preserveAspectRatio="none" style={{ width: '100%', height: 14 }}>
          {tanksByType('A').map((_, i) => {
            const x = 14 + cardW_A / 2 + i * (cardW_A + 10);
            return (
              <g key={i}>
                <line x1={x} y1={0} x2={x} y2={9} stroke={INK} strokeWidth={1} opacity={0.4} />
                <polygon points={`${x},14 ${x - 3},10 ${x + 3},10`} fill={INK} opacity={0.6} />
              </g>
            );
          })}
        </svg>
      </div>

      {/* B row */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: handFont, fontSize: 18, color: INK }}>B · 5 000 L</span>
          <span style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED }}>7d growth · max 3 (1 per C)</span>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {tanksByType('B').map((t) => <ABCard key={t.name} t={t} w={cardW_B} />)}
        </div>
      </div>

      {/* fan-out B→C (each B → 3 Cs visualized) */}
      <div style={{ height: 18, position: 'relative' }}>
        <svg viewBox="0 0 968 18" preserveAspectRatio="none" style={{ width: '100%', height: 18 }}>
          {tanksByType('B').map((_, i) => {
            const x = 14 + cardW_B / 2 + i * (cardW_B + 10);
            // Each B branches to 3 C tanks in its column zone
            const cZoneL = 14 + i * (cardW_B + 10);
            const cZoneR = cZoneL + cardW_B;
            for (let j = 0; j < 3; j++) {
              // x positions of children handled below
            }
            // simple Y-fan
            const targets = [cZoneL + cardW_C / 2 + 4, x, cZoneR - cardW_C / 2 - 4];
            return (
              <g key={i}>
                {targets.map((tx, ti) => (
                  <g key={ti}>
                    <path d={`M ${x} 0 Q ${x} 8, ${tx} 14`} fill="none" stroke={INK} strokeWidth={0.8} opacity={0.4} />
                    <polygon points={`${tx},18 ${tx - 2.5},14.5 ${tx + 2.5},14.5`} fill={INK} opacity={0.6} />
                  </g>
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      {/* C grid — 4 B-columns × 3 C-tanks-per-B = 12, arranged as 4 wide × 3 tall (grouped by B) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: handFont, fontSize: 18, color: INK }}>C · 40 000 L</span>
          <span style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED }}>terminal · grouped by feeding B tank</span>
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-start', flex: 1, minHeight: 0 }}>
          {tanksByType('B').map((b, bi) => {
            // Look up C tanks fed by this B
            const cTanks = PIPELINES.filter((p) => p.source === b.name && p.target.startsWith('C-'))
              .map((p) => tankByName(p.target)).filter(Boolean);
            return (
              <div key={b.name} style={{
                width: cardW_B, display: 'flex', flexDirection: 'column', gap: 4,
                padding: '6px 5px', border: `1px dashed ${FAINT}`, borderRadius: 4,
                background: 'rgba(0,0,0,0.015)',
              }}>
                <div style={{ fontFamily: monoFont, fontSize: 7, color: MUTED, letterSpacing: '0.06em', textAlign: 'center' }}>
                  ↑ {b.name}
                </div>
                {cTanks.map((c) => <CCard key={c.name} t={c} w={cardW_C} />)}
              </div>
            );
          })}
        </div>
      </div>

      {/* legend */}
      <div style={{ display: 'flex', gap: 12, fontFamily: monoFont, fontSize: 7.5, color: MUTED, letterSpacing: '0.04em', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600, color: INK }}>STRIP:</span>
        <LegendDot color="rgba(163,96,41,0.6)" label="GROWING" />
        <LegendDot color="rgba(41,82,163,0.5)" label="COOLDOWN" />
        <LegendDot color="#e8c896" label="CLEANING" />
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 12, height: 2, background: BLUE }} /><span>OUT (top edge)</span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 12, height: 2, background: BLUE, opacity: 0.6 }} /><span>IN (bottom edge)</span>
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 14, color: RED }}>red line · NOW</span>
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────
// B · LINEAGE TREE + AGENDA
// ───────────────────────────────────────────────────────────────

function ProdMonthTree({ routing, tank }) {
  // Build positions for tree layout (vertical: A top, B middle, C bottom)
  const aTanks = tanksByType('A');
  const bTanks = tanksByType('B');
  const cTanks = tanksByType('C');

  const W = 620; // tree width
  const layout = {};
  // A row
  const aY = 70, bY = 230, cY = 430;
  aTanks.forEach((t, i) => {
    layout[t.name] = { x: 60 + i * 140, y: aY };
  });
  bTanks.forEach((t, i) => {
    layout[t.name] = { x: 60 + i * 140, y: bY };
  });
  // C tanks — 3 per B, fan-out below each B
  bTanks.forEach((b, bi) => {
    const bX = layout[b.name].x;
    const myCs = PIPELINES.filter((p) => p.source === b.name && p.target.startsWith('C-'))
      .map((p) => tankByName(p.target)).filter(Boolean);
    myCs.forEach((c, ci) => {
      layout[c.name] = { x: bX - 36 + ci * 36, y: cY + (ci % 2) * 22 };
    });
  });

  // Collect month events sorted by day
  const events = [
    ...TRANSFERS.filter((tr) => tr.day >= NOW_DAY - 4 && tr.day < DAYS_COUNT &&
      (tr.pipelineSrc.match(/^[AB]-/) || tr.pipelineTgt.match(/^[BC]-/))),
  ].sort((a, b) => a.day - b.day);

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 56, display: 'flex', overflow: 'hidden' }}>
      {/* left: tree */}
      <div style={{ flex: 1, position: 'relative', padding: '8px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 4 }}>
          <span style={{ fontFamily: handFont, fontSize: 20, color: INK }}>lineage tree</span>
          <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
            4 A · 4 B · 12 C
          </span>
        </div>
        <svg viewBox={`0 0 ${W} 560`} style={{ width: '100%', height: 'calc(100% - 30px)' }}>
          {/* stage headers */}
          <line x1={10} y1={aY - 22} x2={W - 10} y2={aY - 22} stroke={INK} strokeOpacity={0.2} />
          <text x={10} y={aY - 28} fontFamily={handFont} fontSize={16} fill={INK}>A · 2 000 L</text>
          <text x={W - 10} y={aY - 28} fontFamily={monoFont} fontSize={7.5} fill={MUTED}
            textAnchor="end" letterSpacing="0.06em">10D GROWTH · MAX 1</text>

          <line x1={10} y1={bY - 22} x2={W - 10} y2={bY - 22} stroke={INK} strokeOpacity={0.2} />
          <text x={10} y={bY - 28} fontFamily={handFont} fontSize={16} fill={INK}>B · 5 000 L</text>
          <text x={W - 10} y={bY - 28} fontFamily={monoFont} fontSize={7.5} fill={MUTED}
            textAnchor="end" letterSpacing="0.06em">7D GROWTH · MAX 3 · 4D WAIT</text>

          <line x1={10} y1={cY - 22} x2={W - 10} y2={cY - 22} stroke={INK} strokeOpacity={0.2} />
          <text x={10} y={cY - 28} fontFamily={handFont} fontSize={16} fill={INK}>C · 40 000 L</text>
          <text x={W - 10} y={cY - 28} fontFamily={monoFont} fontSize={7.5} fill={MUTED}
            textAnchor="end" letterSpacing="0.06em">TERMINAL · 12 TANKS</text>

          {/* active pipelines */}
          {PIPELINES.filter((p) => p.active && layout[p.source] && layout[p.target]).map((p) => {
            const s = layout[p.source]; const t = layout[p.target];
            const isSplit = p.source.startsWith('A-') && p.target.startsWith('A-');
            return (
              <Pipe key={p.id} x1={s.x} y1={s.y + 24} x2={t.x} y2={t.y - 4}
                routing="ortho"
                stroke={isSplit ? BLUE : INK}
                w={isSplit ? 1.2 : 0.9}
                dashed={isSplit} opacity={isSplit ? 0.8 : 0.35} />
            );
          })}
          {/* A tanks */}
          {aTanks.map((t) => {
            const l = layout[t.name];
            return (
              <g key={t.name}>
                <rect x={l.x - 22} y={l.y} width={44} height={24} rx={3}
                  fill={PAPER} stroke={STATUS_COLOR[t.status]} strokeWidth={1.4} />
                <text x={l.x} y={l.y + 12} fontFamily={monoFont} fontSize={9} fill={INK}
                  textAnchor="middle" fontWeight={500}>{t.name}</text>
                <text x={l.x} y={l.y + 21} fontFamily={monoFont} fontSize={7} fill={MUTED} textAnchor="middle">
                  {t.transfersUsed}/{t.maxTransfers}
                </text>
              </g>
            );
          })}
          {/* B tanks */}
          {bTanks.map((t) => {
            const l = layout[t.name];
            return (
              <g key={t.name}>
                <rect x={l.x - 26} y={l.y} width={52} height={26} rx={3}
                  fill={PAPER} stroke={STATUS_COLOR[t.status]} strokeWidth={1.4} />
                <text x={l.x} y={l.y + 12} fontFamily={monoFont} fontSize={9} fill={INK}
                  textAnchor="middle" fontWeight={500}>{t.name}</text>
                <text x={l.x} y={l.y + 22} fontFamily={monoFont} fontSize={7} fill={MUTED} textAnchor="middle">
                  {t.transfersUsed}/{t.maxTransfers}
                </text>
              </g>
            );
          })}
          {/* C tanks */}
          {cTanks.map((t) => {
            const l = layout[t.name];
            if (!l) return null;
            const incoming = TRANSFERS.filter((tr) => tr.pipelineTgt === t.name);
            const completedCount = incoming.filter((tr) => tr.status === 'completed').length;
            return (
              <g key={t.name}>
                <rect x={l.x - 16} y={l.y} width={32} height={18} rx={2}
                  fill={PAPER} stroke={completedCount > 0 ? GREEN : INK} strokeWidth={1} strokeOpacity={0.7} />
                <text x={l.x} y={l.y + 12} fontFamily={monoFont} fontSize={7.5} fill={INK}
                  textAnchor="middle" fontWeight={500}>{t.name}</text>
                {completedCount > 0 && (
                  <circle cx={l.x + 14} cy={l.y + 4} r={3} fill={GREEN} />
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {/* right: month agenda */}
      <div style={{
        width: 350, borderLeft: `1px solid ${FAINT}`,
        padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 6, overflow: 'hidden',
      }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: handFont, fontSize: 20, color: INK }}>month agenda</span>
          <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
            {events.length} EVENTS
          </span>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3, paddingRight: 4 }}>
          {events.map((tr, i) => {
            const dl = DAY_LABELS[tr.day];
            const isPast = tr.day < NOW_DAY;
            const isNow = tr.day === NOW_DAY;
            return (
              <div key={i} style={{
                display: 'grid', gridTemplateColumns: '40px 1fr 50px', gap: 6,
                padding: '4px 8px',
                background: isNow ? 'rgba(184,54,31,0.05)' : 'transparent',
                borderLeft: `3px solid ${tr.status === 'completed' ? GREEN : isNow ? RED : BLUE}`,
                opacity: isPast ? 0.65 : 1, alignItems: 'center',
                fontFamily: monoFont, fontSize: 8.5,
              }}>
                <span style={{ color: MUTED }}>{dl.mon} {dl.dom}</span>
                <span style={{ color: INK }}>
                  <span style={{ fontWeight: 500 }}>{tr.pipelineSrc}</span>
                  <span style={{ color: MUTED }}> → </span>
                  <span style={{ fontWeight: 500 }}>{tr.pipelineTgt}</span>
                </span>
                <span style={{ color: MUTED, fontSize: 7.5, textAlign: 'right' }}>{tr.pct}%</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────
// C · TANK HEATMAP MONTH
// ───────────────────────────────────────────────────────────────

function ProdMonthHeatmap({ routing, tank }) {
  const groups = [
    { type: 'A', label: 'A · 2 000 L', tanks: tanksByType('A') },
    { type: 'B', label: 'B · 5 000 L', tanks: tanksByType('B') },
    { type: 'C', label: 'C · 40 000 L', tanks: tanksByType('C') },
  ];
  const cellW = 26;
  const rowH = 18;
  const headerH = 22;
  const labelW = 70;

  // Compute state per day per tank
  function dayStateOf(t, d) {
    if (t.status === 'maintenance') return 'offline';
    const incoming = TRANSFERS.filter((tr) => tr.pipelineTgt === t.name);
    const outgoing = TRANSFERS.filter((tr) => tr.pipelineSrc === t.name);
    // event days
    if (incoming.some((tr) => tr.day === d)) return 'xfer-in';
    if (outgoing.some((tr) => tr.day === d)) return 'xfer-out';
    // growing windows
    for (const tr of incoming) {
      if (d > tr.day && d <= tr.day + t.growth) return 'growing';
    }
    // cooldown windows
    for (const tr of outgoing) {
      if (d > tr.day && d <= tr.day + t.wait) return 'cooldown';
    }
    if (t.status === 'cleaning' && Math.abs(d - NOW_DAY) <= 4) return 'cleaning';
    return 'free';
  }

  const CELL_FILL = {
    free:     'rgba(62,107,58,0.16)',
    growing:  'rgba(163,96,41,0.45)',
    cooldown: 'rgba(41,82,163,0.35)',
    cleaning: '#e8c896',
    offline:  '#e8b8b0',
    'xfer-in': BLUE,
    'xfer-out': BLUE,
  };

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 56, paddingLeft: 14, paddingRight: 14, paddingBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontFamily: handFont, fontSize: 20, color: INK }}>tank heatmap · May 2026</span>
        <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>
          20 PRODUCTION TANKS × 25 DAYS · STATE BY DAY
        </span>
      </div>
      <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, overflow: 'auto' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {/* day header */}
          <div style={{ display: 'flex', position: 'sticky', top: 0, background: PAPER, borderBottom: `1px solid ${FAINT}`, zIndex: 1 }}>
            <div style={{ width: labelW, flexShrink: 0, padding: '4px 6px', fontFamily: monoFont, fontSize: 7.5, color: MUTED, letterSpacing: '0.06em' }}>
              TANK
            </div>
            {DAY_LABELS.map((d, di) => (
              <div key={di} style={{
                width: cellW, padding: '3px 0',
                borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none',
                background: d.isWeekend ? 'rgba(0,0,0,0.03)' : 'transparent',
                fontFamily: monoFont, fontSize: 7, color: MUTED, textAlign: 'center',
              }}>
                <div style={{ color: di === NOW_DAY ? RED : INK, fontWeight: di === NOW_DAY ? 600 : 400 }}>{d.dom}</div>
                <div style={{ fontSize: 6, opacity: 0.7 }}>{d.dow[0]}</div>
              </div>
            ))}
          </div>
          {/* groups */}
          {groups.map((g) => (
            <div key={g.type}>
              <div style={{
                display: 'flex', height: headerH, alignItems: 'center',
                padding: '0 8px', background: 'rgba(0,0,0,0.04)', borderBottom: `1px solid ${FAINT}`,
                fontFamily: handFont, fontSize: 15, color: INK,
              }}>
                <span>{TANK_TYPES[g.type].label}</span>
                <span style={{ marginLeft: 6, fontFamily: monoFont, fontSize: 7, color: MUTED, letterSpacing: '0.06em' }}>
                  {g.tanks.length} TANKS
                </span>
              </div>
              {g.tanks.map((t) => (
                <div key={t.name} style={{ display: 'flex', height: rowH, borderBottom: `1px solid ${FAINT}` }}>
                  <div style={{
                    width: labelW, flexShrink: 0, padding: '0 8px',
                    fontFamily: monoFont, fontSize: 8, color: INK,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4,
                  }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: STATUS_COLOR[t.status] }} />
                      {t.name}
                    </span>
                    <span style={{ color: MUTED, fontSize: 7 }}>{t.transfersUsed}/{t.maxTransfers}</span>
                  </div>
                  {DAY_LABELS.map((d, di) => {
                    const state = dayStateOf(t, di);
                    const isXfer = state === 'xfer-in' || state === 'xfer-out';
                    return (
                      <div key={di} style={{
                        width: cellW, height: rowH,
                        borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none',
                        background: d.isWeekend ? 'rgba(0,0,0,0.03)' : 'transparent',
                        position: 'relative',
                      }}>
                        {state !== 'free' || true ? (
                          <div style={{
                            position: 'absolute', inset: 2,
                            background: CELL_FILL[state],
                            borderRadius: 1,
                            border: isXfer ? `1px solid ${BLUE}` : (state === 'cleaning' ? `0.5px solid ${AMBER}` : state === 'offline' ? `0.5px solid ${RED}` : 'none'),
                          }}>
                            {isXfer && (
                              <div style={{
                                position: 'absolute', inset: 0,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontFamily: monoFont, fontSize: 7, color: PAPER, fontWeight: 700,
                              }}>{state === 'xfer-in' ? '↓' : '↑'}</div>
                            )}
                          </div>
                        ) : null}
                        {di === NOW_DAY && (
                          <div style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: 1.5, background: RED }} />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      {/* legend */}
      <div style={{ display: 'flex', gap: 14, fontFamily: monoFont, fontSize: 7.5, color: MUTED, letterSpacing: '0.04em', flexWrap: 'wrap' }}>
        <LegendDot color="rgba(62,107,58,0.5)" label="FREE" />
        <LegendDot color="rgba(163,96,41,0.7)" label="GROWING" />
        <LegendDot color="rgba(41,82,163,0.5)" label="COOLDOWN" />
        <LegendDot color="#e8c896" label="CLEANING" />
        <LegendDot color="#e8b8b0" label="OFFLINE" />
        <LegendDot color={BLUE} label="↑ XFER OUT · ↓ XFER IN" />
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 14, color: RED }}>red line · NOW</span>
      </div>
    </div>
  );
}

Object.assign(window, { ProdMonthStack, ProdMonthTree, ProdMonthHeatmap, computeTankBands, MonthStrip });
