// tts-data.jsx — fixture data grounded in the Coal-10/TTS schema.
// Tank types, routing rules, and a 36-tank facility (17×20L, 8 PBR, 4 A, 4 B, 3 C)
// with realistic pipelines + a 14-day transfer schedule.

const TANK_TYPES = {
  TWENTY_L: { key: 'TWENTY_L', label: '20L',  capacity:    20, color: '#5a7a3e', maxTransfers: 4, growth:  7, wait: 7 },
  PBR:      { key: 'PBR',      label: 'PBR',  capacity:   200, color: '#3e6a86', maxTransfers: 4, growth: 28, wait: 7 },
  A:        { key: 'A',        label: 'A',    capacity:  2000, color: '#2952a3', maxTransfers: 1, growth: 10, wait: 0 },
  B:        { key: 'B',        label: 'B',    capacity:  5000, color: '#a36029', maxTransfers: 3, growth:  7, wait: 4 },
  C:        { key: 'C',        label: 'C',    capacity: 40000, color: '#6a2952', maxTransfers: 99, growth: 0, wait: 0 },
};

// Valid routing — from tank_types.md
const ROUTES = [
  ['TWENTY_L', 'PBR'],
  ['TWENTY_L', 'A'],
  ['PBR', 'A'],
  ['A', 'B'],
  ['A', 'A'],
  ['B', 'C'],
];

// Generate a plausible 36-tank facility
function buildFacility() {
  const tanks = [];
  let id = 0;
  const mk = (type, idx, overrides = {}) => {
    const t = TANK_TYPES[type];
    tanks.push({
      id: ++id,
      name: `${t.label}-${idx}`,
      type,
      capacity: t.capacity,
      maxTransfers: t.maxTransfers,
      transfersUsed: 0,
      growth: t.growth,
      wait: t.wait,
      status: 'available',
      ...overrides,
    });
  };
  // 17 × 20L — large bank
  for (let i = 1; i <= 17; i++) mk('TWENTY_L', i);
  // 8 × PBR
  for (let i = 1; i <= 8; i++) mk('PBR', i);
  // 4 × A
  for (let i = 1; i <= 4; i++) mk('A', i);
  // 4 × B
  for (let i = 1; i <= 4; i++) mk('B', i);
  // 12 × C
  for (let i = 1; i <= 12; i++) mk('C', i);

  // Lifecycle states — mirror demo_seed.py mix
  const byName = Object.fromEntries(tanks.map((t) => [t.name, t]));
  // some 20Ls partway through donations
  byName['20L-1'].transfersUsed = 2; byName['20L-1'].lastTransfer = '2026-04-17';
  byName['20L-2'].transfersUsed = 2; byName['20L-2'].lastTransfer = '2026-04-17';
  byName['20L-3'].transfersUsed = 3; byName['20L-3'].lastTransfer = '2026-04-22';
  byName['20L-4'].transfersUsed = 1; byName['20L-4'].lastTransfer = '2026-04-25';
  byName['20L-5'].transfersUsed = 4; byName['20L-5'].status = 'cleaning';
  byName['20L-9'].status = 'maintenance'; // discard event
  // PBRs
  byName['PBR-1'].transfersUsed = 0;
  byName['PBR-2'].transfersUsed = 4; byName['PBR-2'].status = 'cleaning'; byName['PBR-2'].lastTransfer = '2026-04-28';
  byName['PBR-3'].transfersUsed = 1; byName['PBR-3'].lastTransfer = '2026-04-30';
  byName['PBR-7'].status = 'maintenance';
  // A tanks
  byName['A-1'].transfersUsed = 0;
  byName['A-2'].maxTransfers = 2; // configured for A→A split
  byName['A-3'].transfersUsed = 1; byName['A-3'].status = 'cleaning'; byName['A-3'].lastTransfer = '2026-04-29';
  // B tanks — mid harvest cycle
  byName['B-1'].transfersUsed = 0;
  byName['B-2'].transfersUsed = 2; byName['B-2'].lastTransfer = '2026-04-26';
  byName['B-3'].transfersUsed = 3; byName['B-3'].status = 'cleaning';

  return tanks;
}

const FACILITY = buildFacility();

// Build pipelines reflecting realistic feeding patterns.
// 20L bank → A tanks (some), pairs → PBRs, PBR → A, A → B, B → C
function buildPipelines() {
  const byName = Object.fromEntries(FACILITY.map((t) => [t.name, t]));
  const pl = [];
  let pid = 0;
  const add = (src, tgt, pct, active = true) => {
    pl.push({
      id: ++pid, source: src, target: tgt,
      defaultPct: pct, active,
    });
  };
  // 20L pairs → PBRs (PBR-1..6 served by 20L-1..12 in pairs)
  const pbrPairs = [
    ['20L-1', '20L-2', 'PBR-1'],
    ['20L-3', '20L-4', 'PBR-2'],
    ['20L-5', '20L-6', 'PBR-3'],
    ['20L-7', '20L-8', 'PBR-4'],
    ['20L-9', '20L-10', 'PBR-5'],
    ['20L-11', '20L-12', 'PBR-6'],
  ];
  pbrPairs.forEach(([s1, s2, t]) => {
    add(s1, t, 95);
    add(s2, t, 95);
  });
  // 20L direct → A bank (20L-13..17 → A-4 as a partial demonstration)
  ['20L-13', '20L-14', '20L-15', '20L-16', '20L-17'].forEach((s) =>
    add(s, 'A-4', 95)
  );
  // PBR → A
  add('PBR-1', 'A-1', 90);
  add('PBR-2', 'A-1', 90, false); // deactivated since PBR-2 cleaning
  add('PBR-3', 'A-2', 90);
  add('PBR-4', 'A-3', 90);
  add('PBR-5', 'A-3', 90);
  add('PBR-6', 'A-2', 90);
  // A → A split (A-2 splits into two future A tanks — modeled as → A-1 / A-3 for demo)
  add('A-2', 'A-1', 50);
  add('A-2', 'A-3', 50);
  // A → B
  add('A-1', 'B-1', 100);
  add('A-2', 'B-2', 100);
  add('A-3', 'B-3', 100);
  add('A-4', 'B-4', 100);
  // B → C — each B feeds 3 different C tanks (per cycle: max_transfers=3, one harvest per C)
  [
    ['B-1', ['C-1', 'C-2', 'C-3']],
    ['B-2', ['C-4', 'C-5', 'C-6']],
    ['B-3', ['C-7', 'C-8', 'C-9']],
    ['B-4', ['C-10', 'C-11', 'C-12']],
  ].forEach(([b, cs]) => cs.forEach((c) => add(b, c, 80)));
  return pl;
}

const PIPELINES = buildPipelines();

// Generate a 14-day transfer schedule (May 1 to May 14, 2026)
// Some completed (past), most scheduled (future). "Now" = May 4.
const TODAY = { y: 2026, m: 5, d: 4 }; // May 4, 2026
const SCHEDULE_START = new Date(2026, 3, 27); // Apr 27 — show 1 week back + 2 weeks forward

function dayIdx(y, m, d) {
  return Math.floor((new Date(y, m - 1, d) - SCHEDULE_START) / 86400000);
}

const TRANSFERS = [
  // 20L pair to PBR-1 — completed Apr 10/17 (out of window), upcoming May 8
  { pipelineSrc: '20L-1', pipelineTgt: 'PBR-1', pct: 95, day: dayIdx(2026, 5, 8),  hour:  8, dur: 2, status: 'scheduled' },
  { pipelineSrc: '20L-2', pipelineTgt: 'PBR-1', pct: 95, day: dayIdx(2026, 5, 8),  hour:  8, dur: 2, status: 'scheduled' },
  // PBR-1 → A-1 same day
  { pipelineSrc: 'PBR-1', pipelineTgt: 'A-1',  pct: 90, day: dayIdx(2026, 5, 8),  hour: 14, dur: 3, status: 'scheduled' },
  // A-1 → B-1
  { pipelineSrc: 'A-1',   pipelineTgt: 'B-1',  pct: 100, day: dayIdx(2026, 5, 11), hour: 10, dur: 4, status: 'scheduled' },
  // B-1 harvests to C-1
  { pipelineSrc: 'B-1',   pipelineTgt: 'C-1',  pct: 80,  day: dayIdx(2026, 5, 14), hour:  9, dur: 3, status: 'scheduled' },
  // earlier completed transfers (within window)
  { pipelineSrc: '20L-3', pipelineTgt: 'PBR-2', pct: 95, day: dayIdx(2026, 4, 28), hour:  8, dur: 2, status: 'completed' },
  { pipelineSrc: '20L-4', pipelineTgt: 'PBR-2', pct: 95, day: dayIdx(2026, 4, 28), hour:  8, dur: 2, status: 'completed' },
  { pipelineSrc: 'PBR-3', pipelineTgt: 'A-2',  pct: 90,  day: dayIdx(2026, 4, 30), hour: 11, dur: 3, status: 'completed' },
  { pipelineSrc: '20L-5', pipelineTgt: 'PBR-3', pct: 100, day: dayIdx(2026, 4, 30), hour:  9, dur: 2, status: 'completed' },
  // A-2 split — atomic pair (A→A)
  { pipelineSrc: 'A-2',   pipelineTgt: 'A-1',  pct: 50,  day: dayIdx(2026, 5, 10), hour: 10, dur: 3, status: 'scheduled', split: true, splitId: 'sp1' },
  { pipelineSrc: 'A-2',   pipelineTgt: 'A-3',  pct: 50,  day: dayIdx(2026, 5, 10), hour: 10, dur: 3, status: 'scheduled', split: true, splitId: 'sp1' },
  // Some B-2 → C-4 ongoing harvests
  { pipelineSrc: 'B-2',   pipelineTgt: 'C-4',  pct: 80,  day: dayIdx(2026, 4, 26), hour: 12, dur: 4, status: 'completed' },
  { pipelineSrc: 'B-2',   pipelineTgt: 'C-5',  pct: 80,  day: dayIdx(2026, 5,  1), hour:  9, dur: 4, status: 'completed' },
  { pipelineSrc: 'B-2',   pipelineTgt: 'C-6',  pct: 100, day: dayIdx(2026, 5,  6), hour:  9, dur: 4, status: 'scheduled' },
  // 20L second-bank to A-4
  { pipelineSrc: '20L-13', pipelineTgt: 'A-4', pct: 95, day: dayIdx(2026, 5,  9), hour:  9, dur: 2, status: 'scheduled' },
  { pipelineSrc: '20L-14', pipelineTgt: 'A-4', pct: 95, day: dayIdx(2026, 5,  9), hour:  9, dur: 2, status: 'scheduled' },
  { pipelineSrc: '20L-15', pipelineTgt: 'A-4', pct: 95, day: dayIdx(2026, 5,  9), hour:  9, dur: 2, status: 'scheduled' },
  { pipelineSrc: '20L-16', pipelineTgt: 'A-4', pct: 95, day: dayIdx(2026, 5,  9), hour:  9, dur: 2, status: 'scheduled' },
  { pipelineSrc: '20L-17', pipelineTgt: 'A-4', pct: 95, day: dayIdx(2026, 5,  9), hour:  9, dur: 2, status: 'scheduled' },
  // A-4 → B-4
  { pipelineSrc: 'A-4',   pipelineTgt: 'B-4',  pct: 100, day: dayIdx(2026, 5, 13), hour: 10, dur: 4, status: 'scheduled' },
  // PBR-3 second donation
  { pipelineSrc: 'PBR-3', pipelineTgt: 'A-2',  pct: 90,  day: dayIdx(2026, 5,  7), hour: 11, dur: 3, status: 'scheduled' },
  // B-3 final harvest already done — B-3 in cleaning
  { pipelineSrc: 'B-3',   pipelineTgt: 'C-7',  pct: 100, day: dayIdx(2026, 4, 29), hour: 10, dur: 4, status: 'completed' },
];

// Auto-scheduler proposals (ghost blocks) — production-focused
const PROPOSALS = [
  { pipelineSrc: 'PBR-1', pipelineTgt: 'A-1',  pct: 90,  day: dayIdx(2026, 5, 16), hour: 10, dur: 3 },
  { pipelineSrc: 'A-1',   pipelineTgt: 'B-1',  pct: 100, day: dayIdx(2026, 5, 18), hour:  9, dur: 4 },
  { pipelineSrc: 'A-4',   pipelineTgt: 'B-4',  pct: 100, day: dayIdx(2026, 5, 19), hour: 10, dur: 4 },
  { pipelineSrc: 'B-1',   pipelineTgt: 'C-1',  pct: 80,  day: dayIdx(2026, 5, 21), hour:  9, dur: 4 },
  { pipelineSrc: 'B-4',   pipelineTgt: 'C-10', pct: 80,  day: dayIdx(2026, 5, 21), hour: 11, dur: 4 },
  { pipelineSrc: 'B-1',   pipelineTgt: 'C-2',  pct: 80,  day: dayIdx(2026, 5, 24), hour:  9, dur: 4 },
  { pipelineSrc: 'B-4',   pipelineTgt: 'C-11', pct: 80,  day: dayIdx(2026, 5, 24), hour: 11, dur: 4 },
];

// Blockers — when a wait/cleaning prevents proposed transfers (production)
const BLOCKERS = [
  { tank: 'A-3',   day: dayIdx(2026, 5, 9),  reason: 'cleaning' },
  { tank: 'B-3',   day: dayIdx(2026, 5, 10), reason: 'cleaning · 6d left' },
];

Object.assign(window, { TANK_TYPES, ROUTES, FACILITY, PIPELINES, TRANSFERS, PROPOSALS, BLOCKERS, TODAY, SCHEDULE_START });
