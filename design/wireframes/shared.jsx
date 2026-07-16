// shared.jsx — shared primitives for AlgaeOps wireframes

const INK = '#1a1814';
const PAPER = '#fcfaf4';
const BLUE = '#2952a3';
const RED = '#b8361f';
const GREEN = '#3e6b3a';
const AMBER = '#a36029';
const MUTED = 'rgba(26,24,20,0.55)';
const FAINT = 'rgba(26,24,20,0.18)';

const handFont = '"Caveat", "Architects Daughter", cursive';
const monoFont = '"IBM Plex Mono", ui-monospace, monospace';
const sansFont = '"IBM Plex Sans", system-ui, sans-serif';

const STATUS_COLOR = {
  available: GREEN,
  cleaning: AMBER,
  maintenance: RED,
};

// Pipe between two points — routing modes: ortho / angled / curved
function Pipe({ x1, y1, x2, y2, routing = 'ortho', stroke = INK, w = 2, dashed = false, arrow = false, opacity = 1 }) {
  let d;
  if (routing === 'curved') {
    const mx = (x1 + x2) / 2;
    if (Math.abs(x2 - x1) > Math.abs(y2 - y1)) {
      d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
    } else {
      const my = (y1 + y2) / 2;
      d = `M ${x1} ${y1} C ${x1} ${my}, ${x2} ${my}, ${x2} ${y2}`;
    }
  } else if (routing === 'angled') {
    const dx = x2 - x1, dy = y2 - y1;
    const absDx = Math.abs(dx), absDy = Math.abs(dy);
    const k = Math.min(absDx, absDy);
    const sx = Math.sign(dx), sy = Math.sign(dy);
    if (absDx >= absDy) {
      const ex = x1 + sx * (absDx - k);
      d = `M ${x1} ${y1} L ${ex} ${y1} L ${x2} ${y2}`;
    } else {
      const ey = y1 + sy * (absDy - k);
      d = `M ${x1} ${y1} L ${x1} ${ey} L ${x2} ${y2}`;
    }
  } else {
    const midX = (x1 + x2) / 2;
    d = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
  }
  return (
    <g opacity={opacity}>
      <path d={d} fill="none" stroke={stroke} strokeWidth={w}
        strokeDasharray={dashed ? '4 3' : 'none'}
        strokeLinecap="round" strokeLinejoin="round" />
      {arrow && (
        <polygon points={`${x2},${y2} ${x2 - 6},${y2 - 4} ${x2 - 6},${y2 + 4}`} fill={stroke} />
      )}
    </g>
  );
}

// Tank — sized by type, style by tweak setting
// size: 'xs' | 's' | 'm' | 'l' | 'xl' — matches 20L/PBR/A/B/C visual progression
function TankIcon({ x, y, size = 'm', style = 'cylinder', status = 'available',
                    transfersUsed, maxTransfers, name, type, showMeta = true }) {
  const dims = {
    xs: { w: 22, h: 32 },
    s:  { w: 30, h: 42 },
    m:  { w: 42, h: 56 },
    l:  { w: 58, h: 72 },
    xl: { w: 78, h: 92 },
  }[size];
  const { w, h } = dims;
  const sColor = STATUS_COLOR[status];
  const fillFrac = maxTransfers ? Math.min(1, transfersUsed / maxTransfers) : 0.3;
  const fillH = h * (0.3 + fillFrac * 0.5);

  return (
    <g transform={`translate(${x} ${y})`}>
      {style === 'cylinder' && (
        <g>
          <rect x={0} y={6} width={w} height={h - 6} fill={PAPER} stroke={INK} strokeWidth={1.5} />
          {fillFrac > 0 && (
            <rect x={2} y={h - fillH + 6} width={w - 4} height={Math.max(0, fillH - 8)} fill={INK} opacity={0.1} />
          )}
          <ellipse cx={w / 2} cy={6} rx={w / 2} ry={4} fill={PAPER} stroke={INK} strokeWidth={1.5} />
          <path d={`M 0 ${h - 4} Q ${w / 2} ${h + 2}, ${w} ${h - 4}`} fill="none" stroke={INK} strokeWidth={1.2} opacity={0.5} />
        </g>
      )}
      {style === 'iso' && (
        <g>
          <polygon points={`${w / 2},0 ${w},${h / 4} ${w / 2},${h / 2} 0,${h / 4}`}
            fill={PAPER} stroke={INK} strokeWidth={1.5} />
          <path d={`M 0 ${h / 4} L 0 ${h * 0.85} Q ${w / 2} ${h + 4} ${w} ${h * 0.85} L ${w} ${h / 4}`}
            fill={PAPER} stroke={INK} strokeWidth={1.5} />
          <path d={`M 0 ${h / 4} Q ${w / 2} ${h / 2 + 4} ${w} ${h / 4}`}
            fill="none" stroke={INK} strokeWidth={1.2} opacity={0.5} />
          {fillFrac > 0 && (
            <path d={`M 2 ${h * 0.85 - fillH * 0.6} L 2 ${h * 0.85} Q ${w / 2} ${h + 2} ${w - 2} ${h * 0.85} L ${w - 2} ${h * 0.85 - fillH * 0.6} Z`}
              fill={INK} opacity={0.1} />
          )}
        </g>
      )}
      {style === 'abstract' && (
        <g>
          <rect x={1} y={2} width={w - 2} height={h - 4} rx={w * 0.16} fill={PAPER} stroke={INK} strokeWidth={1.5} />
          {fillFrac > 0 && (
            <rect x={3} y={h - fillH} width={w - 6} height={Math.max(0, fillH - 4)} rx={w * 0.12} fill={INK} opacity={0.1} />
          )}
        </g>
      )}
      {/* status indicator — small ring around top */}
      <circle cx={w - 4} cy={style === 'iso' ? 8 : 10} r={3.5} fill={sColor} stroke={PAPER} strokeWidth={1} />
      {/* labels */}
      {showMeta && name && (
        <text x={w / 2} y={h + 12} fontFamily={monoFont} fontSize={Math.max(7, w / 5)} fill={INK} textAnchor="middle" fontWeight={500}>{name}</text>
      )}
      {showMeta && maxTransfers !== undefined && (
        <text x={w / 2} y={h + 22} fontFamily={monoFont} fontSize={Math.max(6.5, w / 6)} fill={MUTED} textAnchor="middle">
          {transfersUsed}/{maxTransfers}
        </text>
      )}
    </g>
  );
}

function Callout({ x, y, children, anchor = 'start', rotate = 0, size = 18, color = INK }) {
  return (
    <text x={x} y={y} fontFamily={handFont} fontSize={size} fill={color}
      textAnchor={anchor} transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}>
      {children}
    </text>
  );
}

function Toolbar({ title }) {
  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0, height: 32,
      borderBottom: `1px solid ${FAINT}`, display: 'flex', alignItems: 'center',
      padding: '0 14px', gap: 14, fontFamily: monoFont, fontSize: 9, color: MUTED,
      letterSpacing: '0.08em', textTransform: 'uppercase',
    }}>
      <span style={{ color: INK, fontWeight: 600 }}>TTS · TANK TRANSFER SCHEDULE</span>
      <span style={{ opacity: 0.4 }}>│</span>
      <span>{title}</span>
      <span style={{ marginLeft: 'auto', display: 'flex', gap: 12 }}>
        <span>FACILITY</span><span style={{ opacity: 0.4 }}>SCHEDULE</span><span style={{ opacity: 0.4 }}>PIPELINES</span><span style={{ opacity: 0.4 }}>HISTORY</span>
      </span>
    </div>
  );
}

function Frame({ title, sub, children }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: PAPER, color: INK, overflow: 'hidden' }}>
      <Toolbar title={sub} />
      <div style={{ position: 'absolute', top: 32, left: 0, right: 0, bottom: 0 }}>
        <div style={{ fontFamily: handFont, fontSize: 26, color: INK, position: 'absolute', top: 12, left: 18, lineHeight: 1, zIndex: 1 }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

function LegendDot({ color, label, dashed, hollow }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      <span style={{
        width: 14, height: 8,
        background: hollow ? 'transparent' : color,
        border: `1px ${dashed ? 'dashed' : 'solid'} ${color}`,
        borderRadius: 2,
      }} />
      <span>{label}</span>
    </span>
  );
}

function StatusDot({ status, label }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
      <span style={{
        width: 8, height: 8, borderRadius: '50%',
        background: STATUS_COLOR[status],
      }} />
      <span>{label || status.toUpperCase()}</span>
    </span>
  );
}

// Tank type → icon size
const TYPE_SIZE = {
  TWENTY_L: 'xs',
  PBR: 's',
  A: 'm',
  B: 'l',
  C: 'xl',
};

Object.assign(window, {
  INK, PAPER, BLUE, RED, GREEN, AMBER, MUTED, FAINT,
  handFont, monoFont, sansFont,
  STATUS_COLOR, TYPE_SIZE,
  Pipe, TankIcon, Callout, Toolbar, Frame, LegendDot, StatusDot,
});
