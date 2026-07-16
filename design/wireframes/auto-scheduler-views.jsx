// auto-scheduler-views.jsx — alternate auto-scheduler paradigms

// Extra proposals (derived from PROPOSALS) — fleshed out with reasons + constraint checks
function buildProposalDetails() {
  const reasons = {
    'PBR-1→A-1':   'A-1 available · PBR growth complete',
    'A-1→B-1':     'B-1 ready to receive · A growth complete',
    'A-4→B-4':     'A-4 inoculated · 10d growth elapsed',
    'B-1→C-1':     'first harvest · 80% transfer · B-1 at full density',
    'B-4→C-3':     'first harvest from B-4 · 80%',
  };
  return PROPOSALS.map((p) => {
    const key = `${p.pipelineSrc}→${p.pipelineTgt}`;
    const src = tankByName(p.pipelineSrc);
    const tgt = tankByName(p.pipelineTgt);
    return {
      ...p, src, tgt,
      reason: reasons[key] || `auto · ${p.pct}% transfer`,
      checks: [
        { ok: src?.status === 'available', label: `${p.pipelineSrc} status: ${src?.status?.toUpperCase()}` },
        { ok: tgt?.status === 'available', label: `${p.pipelineTgt} can receive (status: ${tgt?.status?.toUpperCase()})` },
        { ok: true, label: `inter-transfer wait satisfied (${src?.wait || 0}d)` },
        { ok: true, label: 'pipeline active' },
      ],
    };
  });
}

// ─────────────────────────────────────────────────────────────
// AUTO-A · PROPOSAL CARDS — review queue, one card per proposal
// ─────────────────────────────────────────────────────────────

function AutoSchedulerCards() {
  const proposals = buildProposalDetails();
  const btnGhost = {
    padding: '6px 12px', background: 'transparent', border: `1px solid ${INK}`, borderRadius: 4,
    fontFamily: monoFont, fontSize: 9.5, letterSpacing: '0.05em', color: INK, cursor: 'pointer',
  };
  const btnSolid = {
    padding: '6px 12px', background: INK, border: `1px solid ${INK}`, borderRadius: 4,
    fontFamily: monoFont, fontSize: 9.5, letterSpacing: '0.05em', color: PAPER, cursor: 'pointer',
  };
  const btnSubtle = {
    padding: '6px 12px', background: 'transparent', border: `1px dashed ${MUTED}`, borderRadius: 4,
    fontFamily: monoFont, fontSize: 9.5, letterSpacing: '0.05em', color: MUTED, cursor: 'pointer',
  };

  return (
    <div style={{
      position: 'absolute', inset: 0, paddingTop: 60, paddingLeft: 18, paddingRight: 18, paddingBottom: 18,
      display: 'flex', flexDirection: 'column', gap: 12,
    }}>
      {/* header */}
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>
          PROPOSAL REVIEW · {proposals.length} PROPOSALS · WORK THROUGH IN ORDER
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button style={btnGhost}>REJECT ALL</button>
          <button style={btnGhost}>RE-RUN</button>
          <button style={btnSolid}>ACCEPT ALL</button>
        </span>
      </div>

      {/* card list */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', paddingRight: 4 }}>
        {proposals.map((p, idx) => {
          const allOk = p.checks.every((c) => c.ok);
          const dayLbl = DAY_LABELS[p.day];
          return (
            <div key={idx} style={{
              border: `1px solid ${allOk ? FAINT : RED}`, borderRadius: 6,
              background: PAPER, padding: '12px 16px',
              display: 'grid', gridTemplateColumns: '180px 1fr 220px', gap: 16, alignItems: 'center',
            }}>
              {/* mini lineage svg */}
              <svg viewBox="0 0 180 80" style={{ width: 180, height: 80 }}>
                <TankIcon x={0} y={10} size={TYPE_SIZE[p.src.type]}
                  style="cylinder" status={p.src.status}
                  transfersUsed={p.src.transfersUsed} maxTransfers={p.src.maxTransfers}
                  name={p.src.name} />
                <Pipe x1={70} y1={36} x2={120} y2={36} routing="ortho" w={1.5} arrow stroke={BLUE} dashed />
                <text x={95} y={28} fontFamily={monoFont} fontSize={8} fill={BLUE} textAnchor="middle">{p.pct}%</text>
                <TankIcon x={125} y={4} size={TYPE_SIZE[p.tgt.type]}
                  style="cylinder" status={p.tgt.status}
                  transfersUsed={p.tgt.transfersUsed} maxTransfers={p.tgt.maxTransfers}
                  name={p.tgt.name} />
              </svg>

              {/* details */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                  <span style={{ fontFamily: handFont, fontSize: 24, color: INK, lineHeight: 1 }}>
                    {p.src.name} → {p.tgt.name}
                  </span>
                  <span style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED, letterSpacing: '0.06em' }}>
                    PROPOSAL · #{String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <div style={{ fontFamily: monoFont, fontSize: 9, color: INK }}>
                  {dayLbl.dow} {dayLbl.mon} {dayLbl.dom} · {String(p.hour).padStart(2, '0')}:00 · {p.dur}h duration · {p.pct}%
                </div>
                <div style={{ fontFamily: handFont, fontSize: 15, color: MUTED, marginTop: 2 }}>
                  {p.reason}
                </div>
                {/* constraint checks */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '2px 12px', marginTop: 4 }}>
                  {p.checks.map((c, ci) => (
                    <div key={ci} style={{ display: 'flex', alignItems: 'center', gap: 4, fontFamily: monoFont, fontSize: 7.5 }}>
                      <span style={{
                        width: 10, height: 10, borderRadius: '50%',
                        background: c.ok ? GREEN : RED, color: PAPER,
                        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 7, fontWeight: 700,
                      }}>{c.ok ? '✓' : '!'}</span>
                      <span style={{ color: c.ok ? MUTED : RED }}>{c.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* actions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <button style={{ ...btnSolid, background: allOk ? INK : MUTED }}>ACCEPT</button>
                <button style={btnSubtle}>DEFER</button>
                <button style={btnGhost}>REJECT</button>
              </div>
            </div>
          );
        })}
      </div>

      {/* footer */}
      <div style={{ display: 'flex', gap: 16, fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.04em', alignItems: 'center' }}>
        <span>↑↓ NAVIGATE</span>
        <span>A · ACCEPT</span>
        <span>D · DEFER</span>
        <span>R · REJECT</span>
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: INK }}>
          review one-by-one · keyboard-driven
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// AUTO-B · LINEAGE OVERLAY — full facility with proposals drawn over pipelines
// ─────────────────────────────────────────────────────────────

function AutoSchedulerLineage() {
  // Build column-based layout (like PlantLineage but cleaner for proposals)
  const cols = [
    { type: 'PBR', x: 100,  w: 32 },
    { type: 'A',   x: 360, w: 44 },
    { type: 'B',   x: 620, w: 60 },
    { type: 'C',   x: 870, w: 78 },
  ];
  const layout = {};
  cols.forEach((col) => {
    const ts = tanksByType(col.type);
    const top = 130;
    const slot = (440 - 20) / Math.max(1, ts.length);
    ts.forEach((t, i) => {
      layout[t.name] = {
        x: col.x, y: top + i * slot + (slot - 50) / 2,
        cx: col.x + col.w / 2, cy: top + i * slot + slot / 2,
        w: col.w,
      };
    });
  });

  // Map proposals: count per tank
  const proposalsByTank = {};
  PROPOSALS.forEach((p) => {
    proposalsByTank[p.pipelineSrc] = (proposalsByTank[p.pipelineSrc] || 0) + 1;
    proposalsByTank[p.pipelineTgt] = (proposalsByTank[p.pipelineTgt] || 0) + 1;
  });

  const btnSolid = {
    padding: '5px 12px', background: INK, border: `1px solid ${INK}`, borderRadius: 4,
    fontFamily: monoFont, fontSize: 9, letterSpacing: '0.05em', color: PAPER, cursor: 'pointer',
  };
  const btnGhost = {
    padding: '5px 12px', background: 'transparent', border: `1px solid ${INK}`, borderRadius: 4,
    fontFamily: monoFont, fontSize: 9, letterSpacing: '0.05em', color: INK, cursor: 'pointer',
  };

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 60, display: 'flex', flexDirection: 'column' }}>
      {/* header bar */}
      <div style={{
        display: 'flex', alignItems: 'baseline', gap: 12, padding: '0 18px 8px',
      }}>
        <span style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>
          {PROPOSALS.length} PROPOSED TRANSFERS · {BLOCKERS.length} BLOCKERS · OVERLAID ON FACILITY
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button style={btnGhost}>RE-RUN</button>
          <button style={btnSolid}>ACCEPT ALL</button>
        </span>
      </div>

      <div style={{ flex: 1, display: 'flex' }}>
        {/* main canvas */}
        <div style={{ flex: 1, position: 'relative' }}>
          <svg viewBox="0 0 1000 600" style={{ width: '100%', height: '100%' }}>
            {/* column headers */}
            {cols.map((c) => (
              <g key={c.type}>
                <line x1={c.x - 12} y1={108} x2={c.x + c.w + 12} y2={108} stroke={INK} strokeOpacity={0.5} />
                <text x={c.x} y={100} fontFamily={handFont} fontSize={20} fill={INK}>
                  {TANK_TYPES[c.type].label}
                </text>
                <text x={c.x} y={122} fontFamily={monoFont} fontSize={7.5} fill={MUTED} letterSpacing="0.05em">
                  {tanksByType(c.type).length}× · {TANK_TYPES[c.type].capacity} L
                </text>
              </g>
            ))}
            {/* active pipelines — faded background */}
            {PIPELINES.filter((p) => p.active && layout[p.source] && layout[p.target]).map((p) => {
              const s = layout[p.source]; const t = layout[p.target];
              return (
                <Pipe key={p.id}
                  x1={s.x + s.w + 2} y1={s.cy}
                  x2={t.x - 2} y2={t.cy}
                  routing="ortho" stroke={INK} w={0.8} opacity={0.18}
                />
              );
            })}
            {/* PROPOSED transfers — blue dashed bright overlay */}
            {PROPOSALS.map((p, i) => {
              const s = layout[p.pipelineSrc]; const t = layout[p.pipelineTgt];
              if (!s || !t) return null;
              return (
                <g key={`prop${i}`}>
                  <Pipe
                    x1={s.x + s.w + 2} y1={s.cy}
                    x2={t.x - 2} y2={t.cy}
                    routing="ortho" stroke={BLUE} w={1.8} dashed arrow
                    opacity={0.9}
                  />
                  {/* small badge mid-path */}
                  <g transform={`translate(${(s.x + s.w + 2 + t.x - 2) / 2} ${s.cy})`}>
                    <rect x={-14} y={-7} width={28} height={14} rx={2} fill={PAPER} stroke={BLUE} strokeWidth={0.8} />
                    <text fontFamily={monoFont} fontSize={7.5} fill={BLUE} textAnchor="middle" y={3.5} fontWeight={600}>
                      {p.pct}%
                    </text>
                  </g>
                </g>
              );
            })}
            {/* tanks */}
            {FACILITY.filter((t) => layout[t.name]).map((t) => {
              const l = layout[t.name];
              const propCount = proposalsByTank[t.name] || 0;
              return (
                <g key={t.name}>
                  <TankIcon x={l.x} y={l.y} size={TYPE_SIZE[t.type]} style="cylinder"
                    status={t.status} name={t.name}
                    transfersUsed={t.transfersUsed} maxTransfers={t.maxTransfers}
                    showMeta={true}
                  />
                  {/* proposal count badge */}
                  {propCount > 0 && (
                    <g>
                      <circle cx={l.x - 4} cy={l.y + 4} r={6} fill={BLUE} />
                      <text x={l.x - 4} y={l.y + 7} fontFamily={monoFont} fontSize={8}
                        fill={PAPER} textAnchor="middle" fontWeight={700}>{propCount}</text>
                    </g>
                  )}
                </g>
              );
            })}
            {/* blocker markers */}
            {BLOCKERS.map((b, i) => {
              const l = layout[b.tank];
              if (!l) return null;
              return (
                <g key={`bk${i}`}>
                  <circle cx={l.x + l.w + 4} cy={l.y + 4} r={6} fill={RED} />
                  <text x={l.x + l.w + 4} y={l.y + 7} fontFamily={monoFont} fontSize={8}
                    fill={PAPER} textAnchor="middle" fontWeight={700}>!</text>
                </g>
              );
            })}
            {/* legend */}
            <g transform="translate(50 560)">
              <text fontFamily={handFont} fontSize={16} fill={INK}>proposed transfer →</text>
              <line x1={150} y1={-5} x2={200} y2={-5} stroke={BLUE} strokeWidth={1.8} strokeDasharray="4 3" />
              <text x={220} y={0} fontFamily={handFont} fontSize={16} fill={INK}>existing route</text>
              <line x1={320} y1={-5} x2={370} y2={-5} stroke={INK} strokeWidth={0.8} opacity={0.4} />
            </g>
          </svg>
        </div>

        {/* right rail: proposal list */}
        <div style={{
          width: 250, borderLeft: `1px solid ${FAINT}`, padding: '10px 12px',
          display: 'flex', flexDirection: 'column', gap: 8, overflowY: 'auto',
        }}>
          <div style={{ fontFamily: handFont, fontSize: 20, color: INK }}>proposals</div>
          <div style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED, letterSpacing: '0.06em', marginBottom: 6 }}>
            CLICK TO INSPECT
          </div>
          {PROPOSALS.map((p, i) => {
            const dayLbl = DAY_LABELS[p.day];
            return (
              <div key={i} style={{
                border: `1px solid ${FAINT}`, borderRadius: 4, padding: '6px 10px',
                fontFamily: monoFont, fontSize: 8, display: 'flex', flexDirection: 'column', gap: 2,
                cursor: 'pointer',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: INK, fontWeight: 500 }}>{p.pipelineSrc} → {p.pipelineTgt}</span>
                  <span style={{ color: BLUE, fontWeight: 600 }}>{p.pct}%</span>
                </div>
                <div style={{ color: MUTED, fontSize: 7.5 }}>
                  {dayLbl.dow} {dayLbl.mon} {dayLbl.dom} · {String(p.hour).padStart(2, '0')}:00
                </div>
              </div>
            );
          })}
          <div style={{ marginTop: 12, fontFamily: handFont, fontSize: 18, color: RED }}>blockers</div>
          {BLOCKERS.map((b, i) => (
            <div key={i} style={{
              borderLeft: `2px solid ${RED}`, paddingLeft: 8,
              fontFamily: monoFont, fontSize: 7.5, color: INK,
            }}>
              <div style={{ fontWeight: 500 }}>{b.tank}</div>
              <div style={{ color: MUTED }}>{b.reason}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// AUTO-C · DECISION QUEUE — focused on blockers, "human decision required"
// ─────────────────────────────────────────────────────────────

function AutoSchedulerConflicts() {
  // Production-focused decision queue
  const decisions = [
    {
      tank: 'PBR-2', kind: 'cleaning',
      reason: 'CLEANING cycle · 4d remaining until May 8',
      impact: 'Blocks PBR-2 → A-1 proposal · A-1 starts late',
      options: [
        { label: 'Reroute via PBR-5 → A-1 (next-best feeder)', recommended: true },
        { label: 'Defer A-1 inoculation 4 days · downstream slips' },
        { label: 'Mark PBR-2 ready early (override)' },
      ],
    },
    {
      tank: 'A-3', kind: 'cleaning',
      reason: 'CLEANING after 1 transfer · ready May 6',
      impact: 'A-3 → B-3 deferred · B-3 starts late',
      options: [
        { label: 'Wait 2 days · accept downstream slip', recommended: true },
        { label: 'Use A-1 as B-3 feeder instead' },
      ],
    },
    {
      tank: 'B-3', kind: 'cleaning',
      reason: 'B-3 hit max_transfers (3) · in CLEANING',
      impact: 'C-2 receives nothing this week',
      options: [
        { label: 'Reset B-3 after cleaning complete', recommended: true },
        { label: 'Route via B-4 → C-2 (cross-pipeline)' },
      ],
    },
    {
      tank: 'A-2', kind: 'split-pending',
      reason: 'A→A split scheduled (50%/50% to A-1, A-3)',
      impact: 'Both targets must be ready · A-3 in cleaning blocks atomic schedule',
      options: [
        { label: 'Defer split until A-3 ready (May 6)', recommended: true },
        { label: 'Re-target second leg to A-4 instead' },
        { label: 'Cancel split, do single A-2 → B-2 transfer' },
      ],
    },
  ];

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 60, paddingLeft: 18, paddingRight: 18, paddingBottom: 18,
      display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>
          DECISION QUEUE · {decisions.length} BLOCKERS · HUMAN DECISION REQUIRED
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: RED }}>
          scheduler does not auto-heal · per scheduler.md
        </span>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', paddingRight: 4 }}>
        {decisions.map((d, idx) => {
          const t = tankByName(d.tank);
          return (
            <div key={idx} style={{
              border: `1px solid ${RED}`, borderRadius: 6,
              background: 'rgba(184,54,31,0.03)', padding: '12px 16px',
              display: 'grid', gridTemplateColumns: '110px 1fr', gap: 16,
            }}>
              {/* left: tank + status */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <svg viewBox="0 0 60 80" style={{ width: 60, height: 80 }}>
                  {t && <TankIcon x={10} y={4} size={TYPE_SIZE[t.type]} style="cylinder"
                    status={t.status} showMeta={false}
                    transfersUsed={t.transfersUsed} maxTransfers={t.maxTransfers} />}
                </svg>
                <div style={{ fontFamily: handFont, fontSize: 22, color: INK, lineHeight: 1 }}>{d.tank}</div>
                <div style={{ fontFamily: monoFont, fontSize: 7, color: STATUS_COLOR[d.kind === 'maintenance' ? 'maintenance' : 'cleaning'],
                  letterSpacing: '0.06em', fontWeight: 600 }}>
                  {d.kind.toUpperCase()}
                </div>
              </div>

              {/* right: details + options */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontFamily: handFont, fontSize: 20, color: RED }}>{d.reason}</span>
                  <span style={{ marginLeft: 'auto', fontFamily: monoFont, fontSize: 7.5, color: MUTED, letterSpacing: '0.05em' }}>
                    #{String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <div style={{ fontFamily: monoFont, fontSize: 8.5, color: INK }}>
                  <span style={{ color: MUTED, letterSpacing: '0.05em' }}>IMPACT · </span>
                  {d.impact}
                </div>
                {/* options */}
                <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontFamily: monoFont, fontSize: 7, color: MUTED, letterSpacing: '0.08em' }}>
                    PROPOSED ACTIONS — PICK ONE
                  </div>
                  {d.options.map((opt, oi) => (
                    <button key={oi} style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '6px 10px',
                      border: `1px ${opt.recommended ? 'solid' : 'dashed'} ${opt.recommended ? INK : MUTED}`,
                      borderRadius: 4,
                      background: opt.recommended ? PAPER : 'transparent',
                      cursor: 'pointer', textAlign: 'left',
                      fontFamily: monoFont, fontSize: 8.5, color: INK,
                    }}>
                      <span style={{
                        width: 12, height: 12, borderRadius: '50%',
                        border: `1.5px solid ${opt.recommended ? INK : MUTED}`,
                        background: opt.recommended ? INK : 'transparent',
                        flexShrink: 0,
                      }} />
                      <span style={{ flex: 1 }}>{opt.label}</span>
                      {opt.recommended && (
                        <span style={{ fontFamily: handFont, fontSize: 14, color: INK }}>
                          ↞ recommended
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 16, fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.04em', alignItems: 'center' }}>
        <span>↑↓ NAVIGATE</span>
        <span>1·2·3 PICK</span>
        <span>↵ APPLY</span>
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: INK }}>
          re-run scheduler after applying decisions
        </span>
      </div>
    </div>
  );
}

Object.assign(window, { AutoSchedulerCards, AutoSchedulerLineage, AutoSchedulerConflicts });
