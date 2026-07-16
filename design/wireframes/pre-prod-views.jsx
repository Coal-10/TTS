// pre-prod-views.jsx — 20L + PBR (pre-production) wireframes

// daysFromToday: positive = future, negative = past (vs NOW = May 4, 2026)
function daysFromToday(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const today = new Date(2026, 4, 4);
  return Math.round((date - today) / 86400000);
}

// How many days until this tank can donate again (based on inter_transfer_wait)
function readyInDays(t) {
  if (t.status !== 'available') return null;
  if (!t.lastTransfer) return 0;
  const ago = -daysFromToday(t.lastTransfer);
  return Math.max(0, t.wait - ago);
}

function statusLabel(t) {
  if (t.status === 'maintenance') return 'OFFLINE';
  if (t.status === 'cleaning') return 'CLEANING';
  if (t.transfersUsed >= t.maxTransfers) return 'AT MAX';
  const ready = readyInDays(t);
  if (ready === 0) return 'READY';
  return `WAIT ${ready}D`;
}

function statusLabelColor(t) {
  if (t.status === 'maintenance') return RED;
  if (t.status === 'cleaning') return AMBER;
  const ready = readyInDays(t);
  if (ready === 0) return GREEN;
  return MUTED;
}

// ─────────────────────────────────────────────────────────────
// PRE-A · PRODUCTION PAIRS — each PBR with its 2 × 20L feeders explicitly grouped
// ─────────────────────────────────────────────────────────────

function PreProdPairs({ routing, tank }) {
  const pbrs = tanksByType('PBR');
  const pairs = pbrs.map((pbr) => {
    const feeders = PIPELINES
      .filter((p) => p.target === pbr.name && p.source.startsWith('20L-'))
      .map((p) => ({ pl: p, tank: tankByName(p.source) }))
      .filter((x) => x.tank);
    return { pbr, feeders };
  });

  // 20Ls without a PBR target (direct-to-A bank)
  const directA = FACILITY.filter((t) => t.type === 'TWENTY_L')
    .filter((t) => !PIPELINES.some((p) => p.source === t.name && p.target.startsWith('PBR-')));

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 60, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ fontFamily: monoFont, fontSize: 8.5, color: MUTED, letterSpacing: '0.06em', marginTop: 4 }}>
        PRE-PRODUCTION · 17 × 20L · 8 × PBR · 12 PBR-FEEDING PAIRS + 5 DIRECT-TO-A
      </div>
      {/* pair cards grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, flex: 1 }}>
        {pairs.map((pair) => {
          const isCleaning = pair.pbr.status === 'cleaning';
          const isOffline = pair.pbr.status === 'maintenance';
          const isUnstaffed = pair.feeders.length === 0;
          return (
            <div key={pair.pbr.name} style={{
              border: `1px solid ${isOffline ? RED : isCleaning ? AMBER : FAINT}`,
              borderRadius: 6, padding: '10px 12px',
              background: isOffline ? 'rgba(184,54,31,0.04)' : isCleaning ? 'rgba(163,96,41,0.04)' : PAPER,
              display: 'flex', flexDirection: 'column', gap: 6, position: 'relative',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontFamily: handFont, fontSize: 22, color: INK, lineHeight: 1 }}>{pair.pbr.name}</span>
                <span style={{ fontFamily: monoFont, fontSize: 7, color: statusLabelColor(pair.pbr), letterSpacing: '0.06em', fontWeight: 600 }}>
                  {statusLabel(pair.pbr)}
                </span>
              </div>
              <div style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED }}>
                200 L · {pair.pbr.transfersUsed}/{pair.pbr.maxTransfers} · 28d growth
              </div>
              {/* pair visualization */}
              <svg viewBox="0 0 220 90" style={{ width: '100%', height: 80 }}>
                {/* 2 × 20L feeders on left */}
                {pair.feeders.map((f, i) => (
                  <g key={f.tank.name}>
                    <TankIcon
                      x={4 + i * 38} y={26}
                      size="xs" style={tank}
                      status={f.tank.status} name={f.tank.name}
                      transfersUsed={f.tank.transfersUsed} maxTransfers={f.tank.maxTransfers}
                    />
                    <Pipe x1={4 + i * 38 + 11} y1={45}
                      x2={150} y2={45} routing={routing}
                      w={1} stroke={INK} opacity={0.45} dashed={isCleaning || isOffline}
                      arrow={i === pair.feeders.length - 1} />
                  </g>
                ))}
                {pair.feeders.length === 0 && (
                  <text x={50} y={50} fontFamily={handFont} fontSize={16} fill={MUTED}>no feeders</text>
                )}
                {/* PBR receiver */}
                <TankIcon x={155} y={20} size="s" style={tank}
                  status={pair.pbr.status} transfersUsed={pair.pbr.transfersUsed}
                  maxTransfers={pair.pbr.maxTransfers} showMeta={false} />
              </svg>
              {/* feeder summary text */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: monoFont, fontSize: 7, color: MUTED }}>
                <span>feeders: {pair.feeders.map((f) => f.tank.name).join(' · ') || '—'}</span>
                <span>{pair.feeders[0]?.pl.defaultPct || '—'}%</span>
              </div>
            </div>
          );
        })}
      </div>
      {/* direct-to-A bank */}
      <div style={{
        border: `1px dashed ${FAINT}`, borderRadius: 6, padding: '8px 12px',
        display: 'flex', alignItems: 'center', gap: 12,
      }}>
        <div>
          <div style={{ fontFamily: handFont, fontSize: 20, color: INK, lineHeight: 1 }}>direct-to-A bank</div>
          <div style={{ fontFamily: monoFont, fontSize: 7.5, color: MUTED, marginTop: 2 }}>
            {directA.length} × 20L → A-4 · skips PBR stage
          </div>
        </div>
        <svg viewBox="0 0 540 50" style={{ flex: 1, height: 50 }}>
          {directA.map((t, i) => (
            <TankIcon key={t.name} x={i * 38} y={2} size="xs" style={tank}
              status={t.status} name={t.name}
              transfersUsed={t.transfersUsed} maxTransfers={t.maxTransfers} />
          ))}
          <text x={520} y={20} fontFamily={handFont} fontSize={18} fill={MUTED} textAnchor="end">→ A-4</text>
        </svg>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// PRE-B · STATUS BOARD — table view of all 20L + PBR tanks
// ─────────────────────────────────────────────────────────────

function PreProdStatusBoard({ routing, tank }) {
  const twenty = tanksByType('TWENTY_L');
  const pbrs = tanksByType('PBR');

  // tooltip-style next-action lookup: find next scheduled transfer for this tank
  function nextActionFor(name) {
    const next = TRANSFERS
      .filter((tr) => tr.pipelineSrc === name && tr.status === 'scheduled')
      .sort((a, b) => a.day - b.day)[0];
    if (!next) return '—';
    const labels = DAY_LABELS[next.day];
    return `→${next.pipelineTgt} · ${labels.mon} ${labels.dom}`;
  }

  function Column({ title, sub, tanks }) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontFamily: handFont, fontSize: 24, color: INK }}>{title}</span>
          <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.06em' }}>{sub}</span>
        </div>
        {/* table header */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '12px 70px 80px 60px 90px 1fr',
          gap: 8, padding: '4px 8px',
          fontFamily: monoFont, fontSize: 7, color: MUTED, letterSpacing: '0.08em',
          borderBottom: `1px solid ${FAINT}`,
        }}>
          <span></span><span>NAME</span><span>STATUS</span><span>USED</span><span>READY</span><span>NEXT</span>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
          {tanks.map((t) => (
            <div key={t.name} style={{
              display: 'grid',
              gridTemplateColumns: '12px 70px 80px 60px 90px 1fr',
              gap: 8, padding: '5px 8px',
              fontFamily: monoFont, fontSize: 8.5, color: INK,
              borderBottom: `1px solid ${FAINT}`, alignItems: 'center',
              background: t.status === 'available' ? PAPER : 'rgba(0,0,0,0.02)',
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_COLOR[t.status] }} />
              <span style={{ fontWeight: 500 }}>{t.name}</span>
              <span style={{ color: statusLabelColor(t), fontWeight: 500, fontSize: 7.5, letterSpacing: '0.04em' }}>
                {statusLabel(t)}
              </span>
              <span style={{ color: MUTED }}>{t.transfersUsed}/{t.maxTransfers}</span>
              <span style={{ color: MUTED, fontSize: 7.5 }}>
                {t.lastTransfer ? (() => {
                  const ago = -daysFromToday(t.lastTransfer);
                  return ago === 0 ? 'today' : `${ago}d ago`;
                })() : 'never'}
              </span>
              <span style={{ color: MUTED, fontSize: 7.5 }}>{nextActionFor(t.name)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Sort: ready first, then waiting, then cleaning, then offline
  const sortFn = (a, b) => {
    const order = { available: 0, cleaning: 2, maintenance: 3 };
    if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
    return a.name.localeCompare(b.name);
  };

  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 60, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <span style={{ fontFamily: monoFont, fontSize: 8.5, color: MUTED, letterSpacing: '0.06em' }}>
          PRE-PRODUCTION STATUS · 25 TANKS · SORTED BY READINESS
        </span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 12, fontFamily: monoFont, fontSize: 8, color: MUTED }}>
          <StatusDot status="available" label="READY/WAITING" />
          <StatusDot status="cleaning" label="CLEANING" />
          <StatusDot status="maintenance" label="OFFLINE" />
        </span>
      </div>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, minHeight: 0 }}>
        <Column title="20L · seed tanks" sub={`${twenty.length} TANKS · 20 L`} tanks={[...twenty].sort(sortFn)} />
        <Column title="PBR · photobioreactors" sub={`${pbrs.length} TANKS · 200 L`} tanks={[...pbrs].sort(sortFn)} />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// PRE-C · LINEAGE — focused pipeline view, just pre-prod flow
// ─────────────────────────────────────────────────────────────

function PreProdLineage({ routing, tank }) {
  const twenty = tanksByType('TWENTY_L');
  const pbrs = tanksByType('PBR');
  const layout = {};

  // 20L tanks: 2 columns × 9 rows on left
  twenty.forEach((t, i) => {
    const col = i < 9 ? 0 : 1;
    const row = i < 9 ? i : i - 9;
    const x = 100 + col * 80;
    const y = 130 + row * 48;
    layout[t.name] = { x, y, cx: x + 11, cy: y + 16, w: 22 };
  });

  // PBRs: single column on right
  pbrs.forEach((p, i) => {
    const x = 600;
    const y = 130 + i * 56;
    layout[p.name] = { x, y, cx: x + 15, cy: y + 21, w: 30 };
  });

  return (
    <svg viewBox="0 0 1000 660" style={{ width: '100%', height: '100%' }}>
      <text x={100} y={92} fontFamily={handFont} fontSize={20} fill={INK}>20L seed tanks</text>
      <text x={100} y={108} fontFamily={monoFont} fontSize={8} fill={MUTED} letterSpacing="0.05em">17 × 20 L · 7d growth · 7d wait · max 4 donations</text>

      <text x={600} y={92} fontFamily={handFont} fontSize={20} fill={INK}>PBR · photobioreactors</text>
      <text x={600} y={108} fontFamily={monoFont} fontSize={8} fill={MUTED} letterSpacing="0.05em">8 × 200 L · 28d growth · 7d wait · max 4 donations</text>

      {/* pipelines between 20L → PBR */}
      {PIPELINES.filter((p) => p.active && p.source.startsWith('20L-') && p.target.startsWith('PBR-')).map((p) => {
        const s = layout[p.source]; const t = layout[p.target];
        if (!s || !t) return null;
        return (
          <Pipe key={p.id}
            x1={s.cx + s.w / 2 + 2} y1={s.cy}
            x2={t.x - 2} y2={t.cy}
            routing={routing} stroke={INK} w={0.8} opacity={0.45}
          />
        );
      })}

      {/* 20L tanks */}
      {twenty.map((t) => {
        const l = layout[t.name];
        return (
          <TankIcon key={t.name} x={l.x} y={l.y} size="xs" style={tank}
            status={t.status} name={t.name}
            transfersUsed={t.transfersUsed} maxTransfers={t.maxTransfers} />
        );
      })}
      {/* PBR tanks */}
      {pbrs.map((t) => {
        const l = layout[t.name];
        return (
          <TankIcon key={t.name} x={l.x} y={l.y} size="s" style={tank}
            status={t.status} name={t.name}
            transfersUsed={t.transfersUsed} maxTransfers={t.maxTransfers} />
        );
      })}

      {/* outgoing arrows → A (faded, suggest continuation) */}
      <g opacity={0.4}>
        <line x1={680} y1={330} x2={780} y2={330} stroke={INK} strokeDasharray="3 3" />
        <polygon points="780,330 770,326 770,334" fill={INK} />
        <text x={690} y={322} fontFamily={handFont} fontSize={16} fill={MUTED}>→ production (A · B · C)</text>
      </g>

      {/* callouts */}
      <text x={500} y={620} fontFamily={handFont} fontSize={18} fill={BLUE} textAnchor="middle">
        each PBR receives from 2 × 20L · "production pair" model
      </text>
      <text x={500} y={638} fontFamily={monoFont} fontSize={8} fill={MUTED} textAnchor="middle" letterSpacing="0.05em">
        5 × 20L tanks (T13–T17) also direct-feed A-4 as the "20L bank" pattern
      </text>
    </svg>
  );
}

Object.assign(window, { PreProdPairs, PreProdStatusBoard, PreProdLineage, daysFromToday, readyInDays, statusLabel, statusLabelColor });
