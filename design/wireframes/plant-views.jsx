// plant-views.jsx — 4 plant overview wireframes grounded in TTS schema

// Helper: lookup tank by name from FACILITY
function tanksByType(type) {
  return FACILITY.filter((t) => t.type === type);
}
function tankByName(name) {
  return FACILITY.find((t) => t.name === name);
}

// ────────────────────────────────────────────────────────────────────
// A · LINEAGE TREE — the canonical view for this app
// Left-to-right: 20L → PBR → A → B → C, with active pipelines drawn
// ────────────────────────────────────────────────────────────────────

function PlantLineage({ routing, tank }) {
  // 5 columns, one per type, x-positions and tank coords:
  const cols = [
    { type: 'TWENTY_L', x: 80,  label: '20L · 20 L',     w: 24, h: 34 },
    { type: 'PBR',      x: 260, label: 'PBR · 200 L',    w: 32, h: 44 },
    { type: 'A',        x: 460, label: 'A · 2 000 L',    w: 44, h: 58 },
    { type: 'B',        x: 660, label: 'B · 5 000 L',    w: 60, h: 74 },
    { type: 'C',        x: 850, label: 'C · 40 000 L',   w: 80, h: 92 },
  ];
  // Compute Y for each tank within column
  const layout = {};
  cols.forEach((col) => {
    const ts = tanksByType(col.type);
    const top = 110;
    const slot = (520 - 20) / ts.length;
    ts.forEach((t, i) => {
      layout[t.name] = {
        x: col.x, y: top + i * slot + (slot - col.h) / 2,
        cx: col.x + col.w / 2, cy: top + i * slot + slot / 2,
        w: col.w, h: col.h, col,
      };
    });
  });

  // Active pipelines only
  const activePL = PIPELINES.filter((p) => p.active);

  return (
    <svg viewBox="0 0 980 660" style={{ width: '100%', height: '100%' }}>
      {/* column headers */}
      {cols.map((c) => (
        <g key={c.type}>
          <line x1={c.x - 12} y1={88} x2={c.x + c.w + 12} y2={88} stroke={INK} strokeWidth={0.8} />
          <Callout x={c.x} y={80} size={20} color={INK}>{c.label.split(' · ')[0]}</Callout>
          <text x={c.x + c.w + 8} y={80} fontFamily={monoFont} fontSize={8} fill={MUTED}>
            {c.label.split(' · ')[1]}
          </text>
          <text x={c.x} y={102} fontFamily={monoFont} fontSize={7.5} fill={MUTED} letterSpacing="0.05em">
            {tanksByType(c.type).length} TANKS · max {TANK_TYPES[c.type].maxTransfers}× · {TANK_TYPES[c.type].growth}d growth
          </text>
        </g>
      ))}
      {/* pipelines */}
      {activePL.map((p) => {
        const s = layout[p.source]; const t = layout[p.target];
        if (!s || !t) return null;
        const isSplit = p.source.startsWith('A-') && p.target.startsWith('A-');
        return (
          <g key={p.id}>
            <Pipe
              x1={s.x + s.w + 2} y1={s.cy}
              x2={t.x - 2} y2={t.cy}
              routing={routing}
              stroke={isSplit ? BLUE : INK}
              w={isSplit ? 1.5 : 1}
              dashed={isSplit}
              opacity={isSplit ? 0.8 : 0.5}
            />
          </g>
        );
      })}
      {/* tanks */}
      {FACILITY.map((t) => {
        const l = layout[t.name];
        if (!l) return null;
        return (
          <TankIcon key={t.name} x={l.x} y={l.y} size={TYPE_SIZE[t.type]}
            style={tank} status={t.status} name={t.name}
            transfersUsed={t.transfersUsed} maxTransfers={t.maxTransfers}
            showMeta={t.type !== 'TWENTY_L' || t.name.endsWith('-1') || t.name.endsWith('-17')}
          />
        );
      })}
      {/* annotations */}
      <Callout x={530} y={250} size={16} color={BLUE} anchor="middle">A→A split routes</Callout>
      <path d="M 520 256 q -10 8 -50 10" fill="none" stroke={BLUE} strokeWidth={1} />

      <Callout x={350} y={620} size={16} color={MUTED}>20L bank (17 tanks) feeds PBRs in pairs · also direct-feeds A-4</Callout>

      <Callout x={870} y={620} size={16} color={MUTED} anchor="end">C tanks are terminal · harvest target</Callout>

      {/* maintenance/cleaning callouts */}
      {FACILITY.filter((t) => t.status === 'maintenance').map((t) => {
        const l = layout[t.name];
        if (!l) return null;
        return (
          <g key={t.name + 'm'}>
            <Callout x={l.x + l.w + 6} y={l.cy + 3} size={14} color={RED}>discarded</Callout>
          </g>
        );
      })}
    </svg>
  );
}

// ────────────────────────────────────────────────────────────────────
// B · TYPE-GROUPED RACKS — 5 horizontal racks, pipelines arc between them
// ────────────────────────────────────────────────────────────────────

function PlantRacks({ routing, tank }) {
  const rows = [
    { type: 'TWENTY_L', y: 110 },
    { type: 'PBR',      y: 215 },
    { type: 'A',        y: 325 },
    { type: 'B',        y: 440 },
    { type: 'C',        y: 555 },
  ];
  const layout = {};
  rows.forEach((row) => {
    const ts = tanksByType(row.type);
    const colSpacing = 880 / Math.max(ts.length, 1);
    ts.forEach((t, i) => {
      const size = TYPE_SIZE[t.type];
      const dims = { xs: 22, s: 30, m: 42, l: 58, xl: 78 }[size];
      const x = 60 + i * colSpacing + (colSpacing - dims) / 2;
      layout[t.name] = { x, y: row.y, cx: x + dims / 2, cy: row.y + 25, w: dims };
    });
  });

  return (
    <svg viewBox="0 0 980 660" style={{ width: '100%', height: '100%' }}>
      {/* rack labels & separators */}
      {rows.map((r) => (
        <g key={r.type}>
          <line x1={20} y1={r.y - 8} x2={960} y2={r.y - 8} stroke={INK} strokeOpacity={0.18} strokeDasharray="2 3" />
          <Callout x={28} y={r.y + 4} size={22} color={INK}>{TANK_TYPES[r.type].label}</Callout>
          <text x={28} y={r.y + 22} fontFamily={monoFont} fontSize={8} fill={MUTED} letterSpacing="0.06em">
            {tanksByType(r.type).length} × {TANK_TYPES[r.type].capacity}L
          </text>
        </g>
      ))}
      {/* pipelines as curves crossing racks */}
      {PIPELINES.filter((p) => p.active).map((p) => {
        const s = layout[p.source]; const t = layout[p.target];
        if (!s || !t) return null;
        const isSplit = p.source.startsWith('A-') && p.target.startsWith('A-');
        return (
          <Pipe key={p.id}
            x1={s.cx} y1={s.y + s.w * 0.9 + 5}
            x2={t.cx} y2={t.y - 5}
            routing={routing}
            stroke={isSplit ? BLUE : INK}
            w={1}
            dashed={isSplit}
            opacity={isSplit ? 0.85 : 0.4}
          />
        );
      })}
      {/* tanks */}
      {FACILITY.map((t) => {
        const l = layout[t.name];
        if (!l) return null;
        const showMeta = !['TWENTY_L'].includes(t.type) || ['20L-1', '20L-9', '20L-17'].includes(t.name);
        return (
          <TankIcon key={t.name} x={l.x} y={l.y} size={TYPE_SIZE[t.type]}
            style={tank} status={t.status} name={t.name}
            transfersUsed={t.transfersUsed} maxTransfers={t.maxTransfers}
            showMeta={showMeta}
          />
        );
      })}
      <Callout x={490} y={50} size={26} color={INK} anchor="middle">racks by type · pipelines connect across</Callout>
      <Callout x={490} y={68} size={14} color={MUTED} anchor="middle">routing rules from tank_types.md</Callout>
    </svg>
  );
}

// ────────────────────────────────────────────────────────────────────
// C · CAPACITY-SCALED ISO — tanks rendered at relative physical size
// ────────────────────────────────────────────────────────────────────

function PlantScaled({ routing, tank }) {
  // physical capacity (L) → visual diameter
  // Log scale + caps so C-1 (40,000L) doesn't dwarf the 20L cluster
  const diam = (cap) => Math.min(70, Math.max(16, Math.log10(cap) * 18));

  // Layout: groups in clusters, sorted by lineage stage
  const stages = [
    { type: 'TWENTY_L', x: 110, y: 140, gridCols: 5 },
    { type: 'PBR',      x: 320, y: 200, gridCols: 4 },
    { type: 'A',        x: 510, y: 260, gridCols: 2 },
    { type: 'B',        x: 690, y: 340, gridCols: 2 },
    { type: 'C',        x: 870, y: 380, gridCols: 1 },
  ];

  const layout = {};
  stages.forEach((s) => {
    const ts = tanksByType(s.type);
    const d = diam(TANK_TYPES[s.type].capacity);
    const gap = d * 1.4;
    ts.forEach((t, i) => {
      const col = i % s.gridCols;
      const row = Math.floor(i / s.gridCols);
      const x = s.x + col * gap - (s.gridCols - 1) * gap / 2;
      const y = s.y + row * gap;
      layout[t.name] = { cx: x, cy: y, d };
    });
  });

  return (
    <svg viewBox="0 0 980 660" style={{ width: '100%', height: '100%' }}>
      <Callout x={490} y={50} size={26} color={INK} anchor="middle">capacity-scaled · 20L → 40 000 L</Callout>

      {/* pipelines */}
      {PIPELINES.filter((p) => p.active).map((p) => {
        const s = layout[p.source]; const t = layout[p.target];
        if (!s || !t) return null;
        const isSplit = p.source.startsWith('A-') && p.target.startsWith('A-');
        return (
          <Pipe key={p.id}
            x1={s.cx} y1={s.cy}
            x2={t.cx} y2={t.cy}
            routing={routing}
            stroke={isSplit ? BLUE : INK}
            w={1}
            dashed={isSplit}
            opacity={0.35}
          />
        );
      })}

      {/* tanks as circles, scaled */}
      {FACILITY.map((t) => {
        const l = layout[t.name];
        if (!l) return null;
        const fillFrac = t.maxTransfers ? Math.min(1, t.transfersUsed / t.maxTransfers) : 0;
        return (
          <g key={t.name}>
            <circle cx={l.cx} cy={l.cy} r={l.d / 2} fill={PAPER} stroke={INK} strokeWidth={1.4} />
            {/* fill arc */}
            {fillFrac > 0 && (
              <circle cx={l.cx} cy={l.cy} r={l.d / 2 - 3} fill={INK} opacity={0.08} />
            )}
            <circle cx={l.cx + l.d / 2 - 4} cy={l.cy - l.d / 2 + 4} r={3.5}
              fill={STATUS_COLOR[t.status]} stroke={PAPER} strokeWidth={1} />
            <text x={l.cx} y={l.cy + 2} fontFamily={monoFont} fontSize={Math.max(7, l.d / 6)}
              fill={INK} textAnchor="middle" fontWeight={500}>{t.name}</text>
            {l.d > 30 && (
              <text x={l.cx} y={l.cy + 12} fontFamily={monoFont} fontSize={Math.max(6, l.d / 8)}
                fill={MUTED} textAnchor="middle">{t.transfersUsed}/{t.maxTransfers}</text>
            )}
          </g>
        );
      })}

      {/* type labels above each cluster */}
      {stages.map((s) => (
        <Callout key={s.type} x={s.x} y={s.y - diam(TANK_TYPES[s.type].capacity) - 14}
          size={18} color={MUTED} anchor="middle">
          {TANK_TYPES[s.type].label} · {TANK_TYPES[s.type].capacity}L
        </Callout>
      ))}

      <Callout x={50} y={620} size={14} color={MUTED}>circle area ∝ √capacity · positions show lineage flow</Callout>
    </svg>
  );
}

// ────────────────────────────────────────────────────────────────────
// D · HUB DIAGRAM — A tanks centered as branching/split hubs
// ────────────────────────────────────────────────────────────────────

function PlantHubs({ routing, tank }) {
  // Each A tank is a hub. Around it: PBR feeders on left, B-targets on right.
  // Above: any 20L direct feeders. Below: A→A split targets.
  const aTanks = tanksByType('A');
  const hubs = aTanks.map((a, i) => {
    const x = 180 + i * 200;
    const y = 340;
    return { name: a.name, tank: a, x, y };
  });

  // Build neighbor index from pipelines
  const pipelinesBySource = {};
  const pipelinesByTarget = {};
  PIPELINES.forEach((p) => {
    (pipelinesBySource[p.source] = pipelinesBySource[p.source] || []).push(p);
    (pipelinesByTarget[p.target] = pipelinesByTarget[p.target] || []).push(p);
  });

  const positions = {};
  hubs.forEach((h) => {
    positions[h.name] = { cx: h.x, cy: h.y };
    // upstream: PBR feeders left, 20L feeders top-left
    const incoming = pipelinesByTarget[h.name] || [];
    const pbrFeeders = incoming.filter((p) => p.source.startsWith('PBR-'));
    const twentyFeeders = incoming.filter((p) => p.source.startsWith('20L-'));
    const aFeeders = incoming.filter((p) => p.source.startsWith('A-'));
    pbrFeeders.forEach((p, j) => {
      positions[p.source] = { cx: h.x - 100, cy: h.y - 30 + j * 50 };
    });
    twentyFeeders.forEach((p, j) => {
      positions[p.source] = { cx: h.x - 110 + (j % 3) * 30, cy: h.y - 150 + Math.floor(j / 3) * 35 };
    });
    aFeeders.forEach((p) => {
      // already a hub
    });
    // downstream: B-targets right, A→A targets bottom
    const outgoing = pipelinesBySource[h.name] || [];
    outgoing.forEach((p, j) => {
      if (p.target.startsWith('B-')) {
        positions[p.target] = { cx: h.x + 110, cy: h.y };
      } else if (p.target.startsWith('A-')) {
        // skip — it's another hub
      }
    });
  });

  // C tanks at far right
  tanksByType('C').forEach((c, i) => {
    positions[c.name] = { cx: 920, cy: 200 + i * 140 };
  });

  return (
    <svg viewBox="0 0 980 660" style={{ width: '100%', height: '100%' }}>
      <Callout x={490} y={50} size={26} color={INK} anchor="middle">A-tank hubs · branch & split points</Callout>
      <Callout x={490} y={68} size={14} color={MUTED} anchor="middle">A tanks are the only ones that can split (A→A 50%/50%)</Callout>

      {/* hub zones */}
      {hubs.map((h) => (
        <g key={h.name + 'zone'}>
          <circle cx={h.x} cy={h.y} r={92} fill={INK} fillOpacity={0.025}
            stroke={INK} strokeOpacity={0.3} strokeWidth={1} strokeDasharray="3 5" />
        </g>
      ))}

      {/* pipelines */}
      {PIPELINES.filter((p) => p.active).map((p) => {
        const s = positions[p.source]; const t = positions[p.target];
        if (!s || !t) return null;
        const isSplit = p.source.startsWith('A-') && p.target.startsWith('A-');
        return (
          <Pipe key={p.id}
            x1={s.cx} y1={s.cy + 20}
            x2={t.cx} y2={t.cy + 10}
            routing={routing}
            stroke={isSplit ? BLUE : INK}
            w={isSplit ? 1.5 : 1}
            dashed={isSplit}
            opacity={isSplit ? 0.85 : 0.45}
          />
        );
      })}

      {/* tanks at their positions */}
      {Object.entries(positions).map(([name, pos]) => {
        const t = tankByName(name);
        if (!t) return null;
        const size = TYPE_SIZE[t.type];
        const dims = { xs: 22, s: 30, m: 42, l: 58, xl: 78 }[size];
        const heights = { xs: 32, s: 42, m: 56, l: 72, xl: 92 }[size];
        return (
          <TankIcon key={name}
            x={pos.cx - dims / 2} y={pos.cy - heights / 2}
            size={size} style={tank}
            status={t.status} name={t.name}
            transfersUsed={t.transfersUsed} maxTransfers={t.maxTransfers}
          />
        );
      })}

      <Callout x={70} y={210} size={14} color={MUTED}>↑ 20L feeders</Callout>
      <Callout x={70} y={340} size={14} color={MUTED}>← PBR feeders</Callout>
      <Callout x={920} y={120} size={14} color={MUTED} anchor="end">B → C terminal →</Callout>
    </svg>
  );
}

Object.assign(window, { PlantLineage, PlantRacks, PlantScaled, PlantHubs, tanksByType, tankByName });
