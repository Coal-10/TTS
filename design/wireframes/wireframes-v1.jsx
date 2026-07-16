// wireframes.jsx — algae tank SCADA wireframes
// Sketchy, low-fi. Caveat for handwritten bits, Plex Mono for tags/values.

const INK = '#1a1814';
const PAPER = '#fcfaf4';
const BLUE = '#2952a3';
const RED = '#b8361f';
const MUTED = 'rgba(26,24,20,0.55)';
const FAINT = 'rgba(26,24,20,0.18)';

const handFont = '"Caveat", "Architects Daughter", cursive';
const monoFont = '"IBM Plex Mono", ui-monospace, monospace';
const sansFont = '"IBM Plex Sans", system-ui, sans-serif';

// ────────────────────── SVG primitives ──────────────────────

// A "sketchy" stroke: slight offset shadow stroke + main stroke
function Sketchy({ children, dash }) {
  return (
    <g style={{ strokeLinecap: 'round', strokeLinejoin: 'round', strokeDasharray: dash || 'none' }}>
      {children}
    </g>
  );
}

// Pipe between two points — routing modes: ortho / angled / curved
function Pipe({ x1, y1, x2, y2, routing = 'ortho', stroke = INK, w = 2, dashed = false, arrow = false }) {
  let d;
  if (routing === 'curved') {
    const mx = (x1 + x2) / 2;
    d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
  } else if (routing === 'angled') {
    // 45° elbows
    const dx = x2 - x1, dy = y2 - y1;
    const absDx = Math.abs(dx), absDy = Math.abs(dy);
    const k = Math.min(absDx, absDy);
    const sx = Math.sign(dx), sy = Math.sign(dy);
    if (absDx >= absDy) {
      const ex = x1 + sx * (absDx - k);
      d = `M ${x1} ${y1} L ${ex} ${y1} L ${x2} ${y1 + sy * k}`;
    } else {
      const ey = y1 + sy * (absDy - k);
      d = `M ${x1} ${y1} L ${x1} ${ey} L ${x1 + sx * k} ${y2}`;
    }
    d += ` L ${x2} ${y2}`;
  } else {
    // orthogonal — horizontal then vertical (or pick longer leg)
    const midX = (x1 + x2) / 2;
    d = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
  }
  return (
    <g>
      <path d={d} fill="none" stroke={stroke} strokeWidth={w}
        strokeDasharray={dashed ? '4 3' : 'none'}
        strokeLinecap="round" strokeLinejoin="round" />
      {arrow && (
        <polygon points={`${x2},${y2} ${x2 - 5},${y2 - 3} ${x2 - 5},${y2 + 3}`} fill={stroke} />
      )}
    </g>
  );
}

// Tank icons — three styles
function Tank({ x, y, w = 36, h = 48, style = 'cylinder', fill = 0, label, sub, status }) {
  // status: 'ok' | 'down' | 'busy' | undefined
  const statusColor = status === 'down' ? RED : status === 'busy' ? BLUE : INK;
  const fillH = h * fill;
  return (
    <g transform={`translate(${x} ${y})`}>
      {style === 'cylinder' && (
        <g>
          {/* tank body */}
          <rect x={0} y={6} width={w} height={h - 6} fill={PAPER} stroke={INK} strokeWidth={1.5} />
          {/* fill */}
          {fill > 0 && (
            <rect x={2} y={h - fillH + 4} width={w - 4} height={Math.max(0, fillH - 2)} fill={INK} opacity={0.12} />
          )}
          {/* top ellipse */}
          <ellipse cx={w / 2} cy={6} rx={w / 2} ry={4} fill={PAPER} stroke={INK} strokeWidth={1.5} />
          {/* bottom curve hint */}
          <path d={`M 0 ${h - 4} Q ${w / 2} ${h + 2}, ${w} ${h - 4}`} fill="none" stroke={INK} strokeWidth={1.2} opacity={0.5} />
          {/* status dot */}
          {status && <circle cx={w - 4} cy={11} r={3} fill={statusColor} />}
        </g>
      )}
      {style === 'iso' && (
        <g>
          {/* isometric cylinder: top diamond + slanted sides */}
          <polygon points={`${w / 2},0 ${w},${h / 4} ${w / 2},${h / 2} 0,${h / 4}`}
            fill={PAPER} stroke={INK} strokeWidth={1.5} />
          <path d={`M 0 ${h / 4} L 0 ${h * 0.85} Q ${w / 2} ${h + 4} ${w} ${h * 0.85} L ${w} ${h / 4}`}
            fill={PAPER} stroke={INK} strokeWidth={1.5} />
          <path d={`M 0 ${h / 4} Q ${w / 2} ${h / 2 + 4} ${w} ${h / 4}`}
            fill="none" stroke={INK} strokeWidth={1.2} opacity={0.5} />
          {fill > 0 && (
            <path d={`M 2 ${h * 0.85 - fillH * 0.7} L 2 ${h * 0.85} Q ${w / 2} ${h + 2} ${w - 2} ${h * 0.85} L ${w - 2} ${h * 0.85 - fillH * 0.7} Z`}
              fill={INK} opacity={0.12} />
          )}
          {status && <circle cx={w - 4} cy={6} r={3} fill={statusColor} />}
        </g>
      )}
      {style === 'abstract' && (
        <g>
          {/* squircle/rounded square */}
          <rect x={1} y={2} width={w - 2} height={h - 4} rx={w * 0.18} fill={PAPER} stroke={INK} strokeWidth={1.5} />
          {fill > 0 && (
            <rect x={3} y={h - fillH} width={w - 6} height={Math.max(0, fillH - 4)} rx={w * 0.12} fill={INK} opacity={0.12} />
          )}
          {/* OD reading squiggle */}
          <path d={`M 4 ${h * 0.35} q 4 -3 8 0 t 8 0 t 8 0`} fill="none" stroke={INK} strokeWidth={1} opacity={0.4} />
          {status && <circle cx={w - 6} cy={8} r={3} fill={statusColor} />}
        </g>
      )}
      {label && (
        <text x={w / 2} y={h + 14} fontFamily={monoFont} fontSize={8.5} fill={INK} textAnchor="middle">{label}</text>
      )}
      {sub && (
        <text x={w / 2} y={h + 24} fontFamily={monoFont} fontSize={7.5} fill={MUTED} textAnchor="middle">{sub}</text>
      )}
    </g>
  );
}

// Valve symbol
function Valve({ x, y, open = true }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <polygon points="-5,-5 5,5 5,-5 -5,5" fill={open ? PAPER : INK} stroke={INK} strokeWidth={1.2} />
    </g>
  );
}

// Hand-drawn callout label
function Callout({ x, y, children, anchor = 'start', rotate = 0, size = 18, color = INK }) {
  return (
    <text x={x} y={y} fontFamily={handFont} fontSize={size} fill={color}
      textAnchor={anchor} transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}>
      {children}
    </text>
  );
}

// Section title in artboard
function FrameTitle({ children, sub }) {
  return (
    <div style={{
      position: 'absolute', top: 14, left: 18, right: 18,
      display: 'flex', alignItems: 'baseline', justifyContent: 'space-between',
      fontFamily: handFont, color: INK,
    }}>
      <div style={{ fontSize: 26, lineHeight: 1 }}>{children}</div>
      <div style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{sub}</div>
    </div>
  );
}

// Crude top toolbar mock
function Toolbar({ title }) {
  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0, height: 32,
      borderBottom: `1px solid ${FAINT}`, display: 'flex', alignItems: 'center',
      padding: '0 14px', gap: 14, fontFamily: monoFont, fontSize: 9, color: MUTED,
      letterSpacing: '0.08em', textTransform: 'uppercase',
    }}>
      <span style={{ color: INK, fontWeight: 600 }}>ALGAEOPS</span>
      <span style={{ opacity: 0.4 }}>│</span>
      <span>{title}</span>
      <span style={{ marginLeft: 'auto', display: 'flex', gap: 12 }}>
        <span>OVERVIEW</span><span style={{ opacity: 0.4 }}>SCHEDULE</span><span style={{ opacity: 0.4 }}>BATCHES</span><span style={{ opacity: 0.4 }}>ALARMS</span>
      </span>
    </div>
  );
}

// ────────────────────── Plant Overview variants ──────────────────────

// 1. Rack grid — manifold header + rows of cylinder tanks
function PlantRack({ routing, tank }) {
  // 6 rows × 6 tanks = 36
  const rows = 6, cols = 6;
  const tankW = 38, tankH = 50;
  const colSpacing = 88;
  const rowSpacing = 92;
  const originX = 80, originY = 110;
  const tanks = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = `T${String(r * cols + c + 1).padStart(2, '0')}`;
      const x = originX + c * colSpacing;
      const y = originY + r * rowSpacing;
      const fillLevel = 0.3 + ((r * 7 + c * 3) % 6) / 10;
      const status = (r === 1 && c === 4) ? 'down' : (r === 3 && c === 1) ? 'busy' : undefined;
      tanks.push({ id, x, y, fillLevel, status });
    }
  }
  const headerY = originY - 30;
  return (
    <svg viewBox="0 0 980 660" style={{ width: '100%', height: '100%' }}>
      <defs>
        <pattern id="rack-grid" width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke={INK} strokeOpacity="0.04" strokeWidth="0.5" />
        </pattern>
      </defs>
      <rect width="980" height="660" fill="url(#rack-grid)" />

      {/* Main feed manifold (top) */}
      <Pipe x1={40} y1={headerY} x2={940} y2={headerY} routing="ortho" w={3} />
      <Callout x={50} y={headerY - 8} size={16} color={MUTED}>nutrient feed</Callout>
      {/* Source tank symbol */}
      <g transform={`translate(20 ${headerY - 18})`}>
        <rect x={0} y={0} width={16} height={32} fill={PAPER} stroke={INK} strokeWidth={1.5} />
        <text x={8} y={48} fontFamily={monoFont} fontSize={7} fill={MUTED} textAnchor="middle">FEED-01</text>
      </g>

      {/* Harvest return line (bottom) */}
      <Pipe x1={40} y1={originY + rows * rowSpacing - 30} x2={940} y2={originY + rows * rowSpacing - 30} routing="ortho" w={3} dashed />
      <Callout x={50} y={originY + rows * rowSpacing - 14} size={16} color={MUTED}>harvest return →</Callout>

      {/* Drops + tanks */}
      {tanks.map((t) => (
        <g key={t.id}>
          <Pipe x1={t.x + tankW / 2} y1={headerY} x2={t.x + tankW / 2} y2={t.y} routing={routing} w={1.5} />
          <Valve x={t.x + tankW / 2} y={t.y - 12} open={t.status !== 'down'} />
          <Tank x={t.x} y={t.y} w={tankW} h={tankH} style={tank} fill={t.fillLevel}
            label={t.id} sub={`OD ${(0.4 + t.fillLevel).toFixed(2)}`} status={t.status} />
        </g>
      ))}

      {/* Annotations */}
      <Callout x={920} y={150} size={18} anchor="end" color={BLUE}>row A — strain SP-7</Callout>
      <Callout x={920} y={242} size={18} anchor="end" color={BLUE}>row B</Callout>
      <Callout x={780} y={originY + 1 * rowSpacing + 18} size={16} color={RED} anchor="start">↙ T11 offline</Callout>
      <path d={`M 700 ${originY + 1 * rowSpacing + 18} q -20 -15 -40 -8`} fill="none" stroke={RED} strokeWidth={1.2} />
    </svg>
  );
}

// 2. Process flow — left → right pipeline through stages
function PlantFlow({ routing, tank }) {
  const stages = [
    { name: 'inoculum', count: 6, label: 'stage 1' },
    { name: 'seed', count: 12, label: 'stage 2' },
    { name: 'production', count: 12, label: 'stage 3' },
    { name: 'harvest', count: 6, label: 'stage 4' },
  ];
  const stageX = [80, 280, 530, 820];
  const stageW = [120, 200, 240, 100];
  const stageY = 110;
  const tankW = 28, tankH = 38;

  return (
    <svg viewBox="0 0 980 660" style={{ width: '100%', height: '100%' }}>
      {/* Backbone */}
      <Pipe x1={40} y1={stageY + 220} x2={940} y2={stageY + 220} routing="ortho" w={3.5} arrow />
      <Callout x={490} y={stageY + 244} size={16} color={MUTED} anchor="middle">main process flow →</Callout>

      {/* Stage zones */}
      {stages.map((s, i) => (
        <g key={s.name}>
          <rect x={stageX[i] - 14} y={70} width={stageW[i] + 28} height={420}
            fill={INK} fillOpacity={0.025} stroke={INK} strokeOpacity={0.35}
            strokeWidth={1} strokeDasharray="3 4" rx={6} />
          <Callout x={stageX[i]} y={62} size={20}>{s.name}</Callout>
          <text x={stageX[i] + stageW[i] + 14} y={62} fontFamily={monoFont} fontSize={8}
            fill={MUTED} textAnchor="end" letterSpacing="0.06em">{s.label.toUpperCase()}</text>
        </g>
      ))}

      {/* Tanks in each stage */}
      {stages.map((s, i) => {
        const cols = i === 0 ? 2 : i === 1 ? 3 : i === 2 ? 3 : 2;
        const rows = Math.ceil(s.count / cols);
        const items = [];
        for (let k = 0; k < s.count; k++) {
          const r = Math.floor(k / cols), c = k % cols;
          const x = stageX[i] + c * 46;
          const y = stageY + r * 70;
          const id = `${s.name[0].toUpperCase()}${String(k + 1).padStart(2, '0')}`;
          const fill = 0.3 + ((i * 5 + k) % 5) / 10;
          const status = (i === 2 && k === 7) ? 'busy' : (i === 1 && k === 4) ? 'down' : undefined;
          items.push(
            <g key={id}>
              <Tank x={x} y={y} w={tankW} h={tankH} style={tank} fill={fill}
                label={id} status={status} />
            </g>
          );
        }
        return <g key={s.name + 'tanks'}>{items}</g>;
      })}

      {/* Inter-stage transfer pipes */}
      {[0, 1, 2].map((i) => (
        <g key={`x${i}`}>
          <Pipe x1={stageX[i] + stageW[i] - 10} y1={stageY + 220}
            x2={stageX[i + 1] - 10} y2={stageY + 220}
            routing={routing} w={2.5} arrow />
          <Valve x={(stageX[i] + stageW[i] + stageX[i + 1]) / 2 - 10} y={stageY + 220} />
        </g>
      ))}

      {/* Drop lines from tanks to backbone */}
      {stages.map((s, i) => {
        const cols = i === 0 ? 2 : i === 1 ? 3 : i === 2 ? 3 : 2;
        const lines = [];
        for (let c = 0; c < cols; c++) {
          const x = stageX[i] + c * 46 + tankW / 2;
          lines.push(
            <Pipe key={`drop-${i}-${c}`} x1={x} y1={stageY + 180}
              x2={x} y2={stageY + 220} routing={routing} w={1} dashed />
          );
        }
        return <g key={`drops-${i}`}>{lines}</g>;
      })}

      {/* Callouts */}
      <Callout x={70} y={stageY + 470} size={16} color={MUTED}>← strain library</Callout>
      <Callout x={910} y={stageY + 470} size={16} color={MUTED} anchor="end">to centrifuge →</Callout>
      <Callout x={620} y={100} size={16} color={RED} anchor="start">S05 contam.</Callout>
      <path d="M 614 105 q -15 5 -38 18" fill="none" stroke={RED} strokeWidth={1.2} />
    </svg>
  );
}

// 3. Zone cluster — group by strain
function PlantCluster({ routing, tank }) {
  const zones = [
    { name: 'Spirulina · SP', x: 200, y: 200, n: 12, color: '#2952a3' },
    { name: 'Chlorella · CH', x: 540, y: 180, n: 10, color: '#1f7a4a' },
    { name: 'Nannochloropsis · NA', x: 760, y: 380, n: 8, color: '#a35729' },
    { name: 'Quarantine · Q', x: 280, y: 480, n: 6, color: '#b8361f' },
  ];
  const tankW = 32, tankH = 42;
  return (
    <svg viewBox="0 0 980 660" style={{ width: '100%', height: '100%' }}>
      {/* zones */}
      {zones.map((z, zi) => {
        const radius = 70 + Math.sqrt(z.n) * 10;
        const tanks = [];
        for (let i = 0; i < z.n; i++) {
          const angle = (i / z.n) * Math.PI * 2 - Math.PI / 2;
          const tx = z.x + Math.cos(angle) * radius - tankW / 2;
          const ty = z.y + Math.sin(angle) * radius - tankH / 2;
          const id = `${z.name.split(' · ')[1]}${String(i + 1).padStart(2, '0')}`;
          const status = (zi === 3 && i === 1) ? 'down' : (zi === 0 && i === 3) ? 'busy' : undefined;
          tanks.push(<Tank key={id} x={tx} y={ty} w={tankW} h={tankH} style={tank}
            fill={0.4 + (i % 4) / 10} label={id} status={status} />);
          // pipe from hub
          tanks.push(
            <Pipe key={id + 'p'} x1={z.x} y1={z.y}
              x2={tx + tankW / 2} y2={ty + tankH / 2}
              routing={routing} w={1} stroke={INK} dashed />
          );
        }
        return (
          <g key={z.name}>
            <circle cx={z.x} cy={z.y} r={radius + 50}
              fill={z.color} fillOpacity={0.04} stroke={z.color} strokeOpacity={0.3}
              strokeWidth={1} strokeDasharray="4 5" />
            {tanks}
            {/* hub */}
            <circle cx={z.x} cy={z.y} r={14} fill={PAPER} stroke={INK} strokeWidth={1.5} />
            <text x={z.x} y={z.y + 3} fontFamily={monoFont} fontSize={7} fill={INK} textAnchor="middle">HUB</text>
            <Callout x={z.x} y={z.y - radius - 24} size={20} color={z.color} anchor="middle">{z.name}</Callout>
            <text x={z.x} y={z.y - radius - 8} fontFamily={monoFont} fontSize={8} fill={MUTED} textAnchor="middle">
              {z.n} TANKS
            </text>
          </g>
        );
      })}

      {/* Inter-hub trunk */}
      <Pipe x1={200} y1={200} x2={540} y2={180} routing={routing} w={2} stroke={INK} />
      <Pipe x1={540} y1={180} x2={760} y2={380} routing={routing} w={2} stroke={INK} />
      <Pipe x1={200} y1={200} x2={280} y2={480} routing={routing} w={2} stroke={INK} />

      <Callout x={490} y={620} size={16} color={MUTED} anchor="middle">grouped by strain · hubs route transfers between zones</Callout>
    </svg>
  );
}

// 4. Isometric floor
function PlantIso({ routing, tank }) {
  // Iso projection helper
  const iso = (x, y) => ({ ix: (x - y) * 0.866, iy: (x + y) * 0.5 });
  const rows = 4, cols = 9; // 36 tanks
  const cellW = 70, cellH = 70;
  const originX = 490, originY = 100;
  const tanks = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const { ix, iy } = iso(c * cellW, r * cellH);
      tanks.push({
        x: originX + ix - 14,
        y: originY + iy,
        id: `T${String(r * cols + c + 1).padStart(2, '0')}`,
        fill: 0.3 + ((r + c) % 5) / 10,
        status: (r === 2 && c === 5) ? 'down' : (r === 1 && c === 2) ? 'busy' : undefined,
      });
    }
  }
  return (
    <svg viewBox="0 0 980 660" style={{ width: '100%', height: '100%' }}>
      {/* floor tiles */}
      {Array.from({ length: rows + 1 }).map((_, r) => {
        const a = iso(0, r * cellH), b = iso(cols * cellW, r * cellH);
        return <line key={`hr${r}`}
          x1={originX + a.ix} y1={originY + a.iy + 24}
          x2={originX + b.ix} y2={originY + b.iy + 24}
          stroke={INK} strokeOpacity={0.18} strokeWidth={0.8} />;
      })}
      {Array.from({ length: cols + 1 }).map((_, c) => {
        const a = iso(c * cellW, 0), b = iso(c * cellW, rows * cellH);
        return <line key={`vr${c}`}
          x1={originX + a.ix} y1={originY + a.iy + 24}
          x2={originX + b.ix} y2={originY + b.iy + 24}
          stroke={INK} strokeOpacity={0.18} strokeWidth={0.8} />;
      })}

      {/* perimeter pipe (iso) */}
      {[0, rows].map((r) => {
        const a = iso(-30, r * cellH - 30), b = iso(cols * cellW + 30, r * cellH - 30);
        return <line key={`pp${r}`}
          x1={originX + a.ix} y1={originY + a.iy + 24}
          x2={originX + b.ix} y2={originY + b.iy + 24}
          stroke={INK} strokeWidth={2.5} strokeLinecap="round" />;
      })}

      {/* tanks — sorted back-to-front */}
      {tanks.sort((a, b) => a.y - b.y).map((t) => (
        <Tank key={t.id} x={t.x} y={t.y} w={28} h={44} style={tank}
          fill={t.fill} label={t.id} status={t.status} />
      ))}

      {/* Callouts */}
      <Callout x={50} y={120} size={22}>production floor</Callout>
      <text x={50} y={140} fontFamily={monoFont} fontSize={9} fill={MUTED} letterSpacing="0.08em">ISO · 36 TANKS · 4×9</text>
      <Callout x={50} y={180} size={16} color={MUTED}>↘ N facing</Callout>

      <Callout x={50} y={420} size={16} color={BLUE}>↘ tap a tank for detail</Callout>
      <Callout x={50} y={460} size={16} color={MUTED}>↘ scroll wheel = zoom</Callout>

      {/* legend */}
      <g transform="translate(50 520)">
        <text fontFamily={handFont} fontSize={18} fill={INK}>legend</text>
        <g transform="translate(0 12)">
          <circle cx={6} cy={14} r={3} fill={INK} /><text x={16} y={17} fontFamily={monoFont} fontSize={9} fill={INK}>ONLINE</text>
          <circle cx={6} cy={30} r={3} fill={BLUE} /><text x={16} y={33} fontFamily={monoFont} fontSize={9} fill={INK}>TRANSFER ACTIVE</text>
          <circle cx={6} cy={46} r={3} fill={RED} /><text x={16} y={49} fontFamily={monoFont} fontSize={9} fill={INK}>DOWN / CIP</text>
        </g>
      </g>
    </svg>
  );
}

// ────────────────────── Schedule Timeline variants ──────────────────────

const TANK_IDS = Array.from({ length: 36 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

// Pseudo-deterministic schedule blocks
function genBlocks(tankIdx) {
  // returns [{day, startH, durH, kind}]
  const out = [];
  const seed = tankIdx * 7;
  let h = (seed * 3) % 24;
  let d = (seed) % 7;
  while (d < 7) {
    const kind = ['feed', 'transfer', 'down', 'feed', 'transfer'][(h + d + seed) % 5];
    const dur = kind === 'down' ? 6 + (seed % 4) : kind === 'transfer' ? 2 + (seed % 3) : 1;
    out.push({ day: d, startH: h, durH: dur, kind });
    h += dur + 2 + ((seed + d) % 5);
    while (h >= 24) { h -= 24; d += 1; }
  }
  return out;
}

const KIND_COLORS = {
  feed: { fill: BLUE, stroke: BLUE, label: 'FEED', dash: false },
  transfer: { fill: '#1f7a4a', stroke: '#1f7a4a', label: 'XFER', dash: false },
  down: { fill: '#d9d4c5', stroke: INK, label: 'DOWN', dash: true },
  suggest: { fill: PAPER, stroke: INK, label: 'AUTO', dash: true },
};

// 1. Classic Gantt — rows = tanks, cols = hours, scrollable
function ScheduleGantt({ routing, tank }) {
  const rowH = 14;
  const colW = 22; // per hour
  const labelW = 50;
  const totalH = TANK_IDS.length * rowH;
  const totalW = 7 * 24 * colW;
  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 64, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {/* header */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${FAINT}`, fontFamily: monoFont, fontSize: 8, background: 'rgba(0,0,0,0.02)', flexShrink: 0 }}>
          <div style={{ width: labelW, flexShrink: 0, padding: '6px 8px', color: MUTED, letterSpacing: '0.05em' }}>TANK</div>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <div style={{ width: totalW, display: 'flex' }}>
              {DAYS.map((d, di) => (
                <div key={d} style={{ width: 24 * colW, borderLeft: di > 0 ? `1px solid ${FAINT}` : 'none', padding: '4px 6px' }}>
                  <div style={{ fontFamily: handFont, fontSize: 18, color: INK, lineHeight: 1 }}>{d.toLowerCase()}</div>
                  <div style={{ display: 'flex', marginTop: 2 }}>
                    {[0, 6, 12, 18].map((h) => (
                      <div key={h} style={{ width: 6 * colW, color: MUTED }}>{String(h).padStart(2, '0')}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* body */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          <div style={{ width: labelW, flexShrink: 0, borderRight: `1px solid ${FAINT}` }}>
            {TANK_IDS.map((id, i) => (
              <div key={id} style={{ height: rowH, padding: '0 8px', fontFamily: monoFont, fontSize: 8, color: INK, display: 'flex', alignItems: 'center', borderBottom: `1px solid ${FAINT}`, opacity: 0.85 }}>
                {id}
              </div>
            ))}
          </div>
          <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
            <svg width={totalW} height={totalH} style={{ display: 'block' }}>
              {/* grid */}
              {DAYS.map((_, di) => (
                <line key={di} x1={di * 24 * colW} y1={0} x2={di * 24 * colW} y2={totalH} stroke={INK} strokeOpacity={0.15} />
              ))}
              {TANK_IDS.map((_, ri) => (
                <line key={ri} x1={0} y1={(ri + 1) * rowH} x2={totalW} y2={(ri + 1) * rowH} stroke={INK} strokeOpacity={0.05} />
              ))}
              {/* "now" line */}
              <line x1={2 * 24 * colW + 9 * colW} y1={0} x2={2 * 24 * colW + 9 * colW} y2={totalH} stroke={RED} strokeWidth={1.5} />
              <text x={2 * 24 * colW + 9 * colW + 4} y={10} fontFamily={monoFont} fontSize={8} fill={RED}>NOW</text>
              {/* blocks */}
              {TANK_IDS.map((id, ri) => {
                const blocks = genBlocks(ri);
                return blocks.map((b, bi) => {
                  const x = (b.day * 24 + b.startH) * colW;
                  const w = b.durH * colW;
                  const c = KIND_COLORS[b.kind];
                  return (
                    <g key={`${id}-${bi}`}>
                      <rect x={x + 1} y={ri * rowH + 2} width={Math.max(2, w - 2)} height={rowH - 4}
                        fill={c.fill} fillOpacity={b.kind === 'down' ? 1 : 0.85}
                        stroke={c.stroke} strokeWidth={0.8}
                        strokeDasharray={c.dash ? '2 2' : 'none'} rx={2} />
                      {w > 30 && (
                        <text x={x + 4} y={ri * rowH + rowH - 4}
                          fontFamily={monoFont} fontSize={7} fill={b.kind === 'down' ? INK : PAPER}>
                          {c.label}
                        </text>
                      )}
                    </g>
                  );
                });
              })}
            </svg>
          </div>
        </div>
      </div>
      {/* legend / footer */}
      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 16, fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.05em' }}>
        <LegendDot color={BLUE} label="FEED" />
        <LegendDot color="#1f7a4a" label="TRANSFER" />
        <LegendDot color="#d9d4c5" label="DOWNTIME" dashed />
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: INK }}>
          drag a block to reschedule · ⏎ to commit
        </span>
      </div>
    </div>
  );
}

function LegendDot({ color, label, dashed }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      <span style={{ width: 14, height: 8, background: dashed ? 'transparent' : color, border: `1px ${dashed ? 'dashed' : 'solid'} ${color === '#d9d4c5' ? INK : color}`, borderRadius: 2 }} />
      <span>{label}</span>
    </span>
  );
}

// 2. Density heatmap — 36 tanks × 14 days, each cell color-coded
function ScheduleHeatmap({ routing, tank }) {
  const days = 14;
  const cellW = 36;
  const cellH = 14;
  // For each tank-day cell, compute dominant activity
  function cellKind(ti, di) {
    const v = (ti * 11 + di * 17) % 19;
    if (v < 3) return 'down';
    if (v < 9) return 'feed';
    if (v < 14) return 'transfer';
    return 'idle';
  }
  const C = {
    idle: PAPER,
    feed: 'rgba(41,82,163,0.7)',
    transfer: 'rgba(31,122,74,0.7)',
    down: 'rgba(184,54,31,0.6)',
  };
  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 64, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, display: 'flex', gap: 12, minHeight: 0 }}>
        {/* heatmap */}
        <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, overflow: 'auto', padding: 8 }}>
          <svg width={50 + days * cellW} height={20 + 36 * cellH}>
            {/* day headers */}
            {Array.from({ length: days }).map((_, d) => (
              <g key={d}>
                <text x={50 + d * cellW + cellW / 2} y={14} fontFamily={monoFont} fontSize={8}
                  fill={MUTED} textAnchor="middle">
                  {d % 7 === 0 ? `W${Math.floor(d / 7) + 1}` : ''} {DAYS[d % 7][0]}{d + 1}
                </text>
              </g>
            ))}
            {/* row labels */}
            {TANK_IDS.map((id, r) => (
              <text key={id} x={42} y={26 + r * cellH + 9} fontFamily={monoFont} fontSize={7.5}
                fill={INK} textAnchor="end">{id}</text>
            ))}
            {/* cells */}
            {TANK_IDS.map((id, r) =>
              Array.from({ length: days }).map((_, d) => {
                const k = cellKind(r, d);
                return (
                  <rect key={`${r}-${d}`} x={50 + d * cellW + 1} y={20 + r * cellH + 1}
                    width={cellW - 2} height={cellH - 2}
                    fill={C[k]} stroke={INK} strokeOpacity={0.18} strokeWidth={0.6} />
                );
              })
            )}
            {/* now marker */}
            <line x1={50 + 4.4 * cellW} y1={18} x2={50 + 4.4 * cellW} y2={20 + 36 * cellH}
              stroke={RED} strokeWidth={1.5} />
            <text x={50 + 4.4 * cellW + 3} y={14} fontFamily={monoFont} fontSize={8} fill={RED}>NOW</text>
          </svg>
        </div>
        {/* side detail */}
        <div style={{ width: 220, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ fontFamily: handFont, fontSize: 22, color: INK, marginBottom: 4 }}>14-day outlook</div>
            <div style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>
              36 TANKS · 504 SLOTS
            </div>
          </div>
          <div style={{ borderTop: `1px dashed ${FAINT}`, paddingTop: 10 }}>
            <div style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.08em', marginBottom: 6 }}>UTILIZATION</div>
            <div style={{ fontFamily: handFont, fontSize: 38, color: INK, lineHeight: 1 }}>71%</div>
            <div style={{ fontFamily: monoFont, fontSize: 8, color: MUTED }}>+4% vs last cycle</div>
          </div>
          <div>
            <div style={{ fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.08em', marginBottom: 6 }}>LEGEND</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontFamily: monoFont, fontSize: 9 }}>
              <SwatchRow color={C.feed} label="FEED" />
              <SwatchRow color={C.transfer} label="TRANSFER" />
              <SwatchRow color={C.down} label="DOWN / CIP" />
              <SwatchRow color={C.idle} label="IDLE" />
            </div>
          </div>
          <div style={{ marginTop: 'auto', fontFamily: handFont, fontSize: 16, color: BLUE }}>
            ↗ click a cell to inspect
          </div>
        </div>
      </div>
    </div>
  );
}

function SwatchRow({ color, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ width: 16, height: 10, background: color, border: `0.5px solid ${INK}` }} />
      <span>{label}</span>
    </div>
  );
}

// 3. Auto-scheduler swimlanes — ghost suggestions
function ScheduleAuto({ routing, tank }) {
  const rowH = 22;
  const colW = 18;
  const labelW = 60;
  // show 18 tanks for legibility
  const shown = TANK_IDS.slice(0, 14);
  const totalW = 4 * 24 * colW;
  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 64, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', gap: 10, marginBottom: 10, alignItems: 'baseline' }}>
        <div style={{ fontFamily: handFont, fontSize: 22, color: INK }}>auto-scheduler</div>
        <div style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>
          PROPOSED · 14 TANKS · 96H WINDOW
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, fontFamily: monoFont, fontSize: 9 }}>
          <button style={btnStyleGhost}>REJECT</button>
          <button style={btnStyleGhost}>REJIG</button>
          <button style={btnStyleSolid}>ACCEPT ALL</button>
        </div>
      </div>
      <div style={{ flex: 1, border: `1px solid ${FAINT}`, borderRadius: 4, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* header */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${FAINT}`, flexShrink: 0 }}>
          <div style={{ width: labelW, flexShrink: 0, padding: '6px 8px', fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.05em' }}>TANK</div>
          <div style={{ flex: 1, overflow: 'hidden' }}>
            <div style={{ width: totalW, display: 'flex', fontFamily: monoFont, fontSize: 8, color: MUTED }}>
              {[0, 1, 2, 3].map((d) => (
                <div key={d} style={{ width: 24 * colW, borderLeft: d > 0 ? `1px solid ${FAINT}` : 'none', padding: '6px 8px' }}>
                  <span style={{ fontFamily: handFont, fontSize: 16, color: INK }}>day {d + 1}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        {/* body */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          <div style={{ width: labelW, flexShrink: 0, borderRight: `1px solid ${FAINT}` }}>
            {shown.map((id) => (
              <div key={id} style={{ height: rowH, padding: '0 8px', fontFamily: monoFont, fontSize: 9, color: INK, display: 'flex', alignItems: 'center', borderBottom: `1px solid ${FAINT}` }}>
                {id}
              </div>
            ))}
          </div>
          <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
            <svg width={totalW} height={shown.length * rowH} style={{ display: 'block' }}>
              {/* day lines */}
              {[1, 2, 3].map((d) => (
                <line key={d} x1={d * 24 * colW} y1={0} x2={d * 24 * colW} y2={shown.length * rowH}
                  stroke={INK} strokeOpacity={0.15} />
              ))}
              {shown.map((_, ri) => (
                <line key={ri} x1={0} y1={(ri + 1) * rowH} x2={totalW} y2={(ri + 1) * rowH}
                  stroke={INK} strokeOpacity={0.06} />
              ))}
              {/* committed blocks */}
              {shown.map((id, ri) => {
                const blocks = genBlocks(ri).slice(0, 3).map((b) => ({ ...b, day: b.day % 4 }));
                const ghosts = genBlocks(ri + 13).slice(0, 2).map((b) => ({ ...b, day: b.day % 4, kind: 'suggest' }));
                return [...blocks, ...ghosts].map((b, bi) => {
                  const x = (b.day * 24 + b.startH) * colW;
                  const w = b.durH * colW;
                  const c = KIND_COLORS[b.kind];
                  return (
                    <g key={`${id}-${bi}`}>
                      <rect x={x + 1} y={ri * rowH + 3} width={Math.max(2, w - 2)} height={rowH - 6}
                        fill={b.kind === 'suggest' ? PAPER : c.fill}
                        fillOpacity={b.kind === 'suggest' ? 1 : 0.85}
                        stroke={c.stroke} strokeWidth={b.kind === 'suggest' ? 1.5 : 0.8}
                        strokeDasharray={c.dash ? '3 3' : 'none'} rx={2} />
                      {w > 28 && (
                        <text x={x + 5} y={ri * rowH + rowH - 7}
                          fontFamily={monoFont} fontSize={7.5}
                          fill={b.kind === 'suggest' ? c.stroke : PAPER}>
                          {b.kind === 'suggest' ? '· ' + c.label : c.label}
                        </text>
                      )}
                    </g>
                  );
                });
              })}
              {/* transfer arrows between tanks (suggested) */}
              <g>
                {[
                  { fromRow: 2, toRow: 6, day: 1, hour: 14 },
                  { fromRow: 4, toRow: 11, day: 2, hour: 8 },
                  { fromRow: 8, toRow: 1, day: 0, hour: 20 },
                ].map((a, i) => {
                  const x = (a.day * 24 + a.hour) * colW;
                  const y1 = a.fromRow * rowH + rowH / 2;
                  const y2 = a.toRow * rowH + rowH / 2;
                  return (
                    <g key={i}>
                      <path d={`M ${x} ${y1} C ${x + 30} ${y1}, ${x + 30} ${y2}, ${x} ${y2}`}
                        fill="none" stroke={BLUE} strokeWidth={1} strokeDasharray="3 2" opacity={0.7} />
                      <circle cx={x} cy={y1} r={3} fill={BLUE} />
                      <polygon points={`${x},${y2} ${x + 5},${y2 - 3} ${x + 5},${y2 + 3}`} fill={BLUE} />
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>
        </div>
      </div>
      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 16, fontFamily: monoFont, fontSize: 8, color: MUTED, letterSpacing: '0.05em' }}>
        <LegendDot color={BLUE} label="COMMITTED · FEED" />
        <LegendDot color="#1f7a4a" label="COMMITTED · XFER" />
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 8, background: PAPER, border: `1.5px dashed ${INK}`, borderRadius: 2 }} />
          <span>PROPOSED</span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 14, height: 1, borderTop: `1.5px dashed ${BLUE}` }} />
          <span style={{ color: BLUE }}>SUGGESTED TRANSFER</span>
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: INK }}>
          12 proposals · 0 conflicts
        </span>
      </div>
    </div>
  );
}

const btnStyleGhost = {
  padding: '4px 10px', background: 'transparent', border: `1px solid ${INK}`, borderRadius: 3,
  fontFamily: monoFont, fontSize: 9, letterSpacing: '0.06em', color: INK, cursor: 'pointer',
};
const btnStyleSolid = {
  padding: '4px 10px', background: INK, border: `1px solid ${INK}`, borderRadius: 3,
  fontFamily: monoFont, fontSize: 9, letterSpacing: '0.06em', color: PAPER, cursor: 'pointer',
};

// 4. Week calendar — days as columns, tanks stacked
function ScheduleCalendar({ routing, tank }) {
  return (
    <div style={{ position: 'absolute', inset: 0, paddingTop: 64, paddingLeft: 18, paddingRight: 18, paddingBottom: 18, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10 }}>
        <div style={{ fontFamily: handFont, fontSize: 22, color: INK }}>week of mar 17</div>
        <div style={{ fontFamily: monoFont, fontSize: 9, color: MUTED, letterSpacing: '0.06em' }}>FILTER: ALL TANKS</div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          <button style={btnStyleGhost}>‹ PREV</button>
          <button style={btnStyleGhost}>NEXT ›</button>
        </div>
      </div>
      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, minHeight: 0 }}>
        {DAYS.map((d, di) => (
          <div key={d} style={{ border: `1px solid ${FAINT}`, borderRadius: 4, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: di === 2 ? 'rgba(184,54,31,0.04)' : PAPER }}>
            <div style={{ padding: '6px 8px', borderBottom: `1px solid ${FAINT}`, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <span style={{ fontFamily: handFont, fontSize: 18, color: INK }}>{d.toLowerCase()}</span>
              <span style={{ fontFamily: monoFont, fontSize: 8, color: MUTED }}>{17 + di}</span>
            </div>
            <div style={{ flex: 1, overflow: 'hidden', padding: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
              {Array.from({ length: 7 + (di % 3) }).map((_, ei) => {
                const kind = ['feed', 'transfer', 'down', 'feed', 'transfer', 'feed', 'feed'][(di + ei) % 7];
                const c = KIND_COLORS[kind];
                const tankNum = ((di * 5 + ei * 3) % 36) + 1;
                const hour = (6 + ei * 2 + di) % 24;
                return (
                  <div key={ei} style={{
                    fontFamily: monoFont, fontSize: 8, padding: '3px 5px',
                    background: kind === 'down' ? c.fill : c.fill,
                    color: kind === 'down' ? INK : PAPER,
                    border: `1px ${c.dash ? 'dashed' : 'solid'} ${c.stroke}`,
                    borderRadius: 2, opacity: 0.95,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4,
                  }}>
                    <span style={{ fontWeight: 600 }}>{c.label}</span>
                    <span style={{ opacity: 0.85 }}>T{String(tankNum).padStart(2, '0')}</span>
                    <span style={{ opacity: 0.7 }}>{String(hour).padStart(2, '0')}:00</span>
                  </div>
                );
              })}
              {di === 2 && (
                <div style={{ marginTop: 'auto', fontFamily: handFont, fontSize: 15, color: RED, padding: 4 }}>
                  ↑ today
                </div>
              )}
            </div>
            <div style={{ padding: '4px 8px', borderTop: `1px dashed ${FAINT}`, fontFamily: monoFont, fontSize: 7.5, color: MUTED, display: 'flex', justifyContent: 'space-between' }}>
              <span>{7 + (di % 3)} EVT</span>
              <span>{60 + di * 3}% LOAD</span>
            </div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 10, display: 'flex', gap: 16, fontFamily: monoFont, fontSize: 8, color: MUTED }}>
        <LegendDot color={BLUE} label="FEED" />
        <LegendDot color="#1f7a4a" label="TRANSFER" />
        <LegendDot color="#d9d4c5" label="DOWNTIME" dashed />
        <span style={{ marginLeft: 'auto', fontFamily: handFont, fontSize: 16, color: INK }}>
          + click any day to add events
        </span>
      </div>
    </div>
  );
}

// ────────────────────── Artboard wrapper ──────────────────────
function Frame({ title, sub, children, padded = true }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: PAPER, color: INK, overflow: 'hidden' }}>
      <Toolbar title={sub} />
      <div style={{ position: 'absolute', top: 32, left: 0, right: 0, bottom: 0 }}>
        {padded && (
          <div style={{ fontFamily: handFont, fontSize: 26, color: INK, position: 'absolute', top: 12, left: 18, lineHeight: 1 }}>{title}</div>
        )}
        {children}
      </div>
    </div>
  );
}

// ────────────────────── App ──────────────────────

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "routing": "ortho",
  "tank": "cylinder"
}/*EDITMODE-END*/;

function App() {
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);

  return (
    <div>
      <DesignCanvas>
        <DCSection id="plant" title="Plant overview · P&ID"
          subtitle="36 tanks · how operators see the whole facility at once">
          <DCArtboard id="rack" label="A · Rack grid" width={980} height={660}>
            <Frame title="Plant overview — rack grid" sub="PLANT-01 / RACK">
              <PlantRack routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="flow" label="B · Process flow" width={980} height={660}>
            <Frame title="Plant overview — process flow" sub="PLANT-01 / FLOW">
              <PlantFlow routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="cluster" label="C · Zone cluster" width={980} height={660}>
            <Frame title="Plant overview — zone cluster" sub="PLANT-01 / ZONES">
              <PlantCluster routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="iso" label="D · Isometric floor" width={980} height={660}>
            <Frame title="Plant overview — isometric" sub="PLANT-01 / ISO">
              <PlantIso routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
        </DCSection>

        <DCSection id="schedule" title="Schedule timeline"
          subtitle="primary working screen · transfers · feeding · downtime · auto-scheduler outputs">
          <DCArtboard id="gantt" label="A · Classic Gantt" width={1100} height={720}>
            <Frame title="Schedule — classic Gantt" sub="SCHED-01 / WEEK">
              <ScheduleGantt routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="heatmap" label="B · Density heatmap" width={1100} height={720}>
            <Frame title="Schedule — density heatmap" sub="SCHED-01 / 14D">
              <ScheduleHeatmap routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="auto" label="C · Auto-scheduler swimlanes" width={1100} height={720}>
            <Frame title="Schedule — auto-scheduler proposal" sub="SCHED-01 / AUTO">
              <ScheduleAuto routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
          <DCArtboard id="cal" label="D · Week calendar" width={1100} height={720}>
            <Frame title="Schedule — week calendar" sub="SCHED-01 / CAL">
              <ScheduleCalendar routing={t.routing} tank={t.tank} />
            </Frame>
          </DCArtboard>
        </DCSection>
      </DesignCanvas>

      <TweaksPanel>
        <TweakSection label="Pipe routing" />
        <TweakRadio
          label="Style"
          value={t.routing}
          options={['ortho', 'angled', 'curved']}
          onChange={(v) => setTweak('routing', v)}
        />
        <TweakSection label="Tank icon" />
        <TweakRadio
          label="Shape"
          value={t.tank}
          options={['cylinder', 'iso', 'abstract']}
          onChange={(v) => setTweak('tank', v)}
        />
        <div style={{ fontFamily: handFont, fontSize: 16, color: '#29261b', marginTop: 8, lineHeight: 1.2, opacity: 0.7 }}>
          wireframes — focus on structure & flow, not polish
        </div>
      </TweaksPanel>
    </div>
  );
}

Object.assign(window, { App });
