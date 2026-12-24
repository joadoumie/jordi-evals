#!/usr/bin/env node
// Draws files/brief/section.png. Needs playwright: node kits/keep-the-light/section.mjs
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// --- the building, in meters. z = 0 is the door threshold. -------------------
const TOP = 10.2; // gallery deck and lantern room floor
const FLOORS = [
  { z: 0, name: 'store room' },
  { z: 3.4, name: "keeper's room" },
  { z: 7.0, name: 'clockwork room' },
  { z: TOP, name: 'lantern room' },
];
const SLAB = 0.25;
const SEA = -6;
const LANDING = -4.8;
const lerp = (a, b, z) => a + ((b - a) * z) / TOP;
const outer = (z) => lerp(3.8, 2.8, z);
const inner = (z) => lerp(2.9, 2.25, z);
const GALLERY = 3.6;
const LANTERN = { r: 1.9, glass: 11.1, eave: 13.4, dome: 15.0, rod: 16.4 };
const LENS = { r: 0.7, low: 11.2, high: 13.2, focal: 12.2 };
const SHAFT = 0.2;
// angle: 0 = east, 90 = north, counterclockwise, seen from above
const OPENINGS = [
  { id: 'D1', what: 'front door', floor: 0, face: 'south', angle: 270, sill: 0, w: 1.0, h: 2.1 },
  { id: 'W1', what: 'window', floor: 0, face: 'west', angle: 180, sill: 1.4, w: 0.5, h: 0.7 },
  { id: 'W2', what: 'window', floor: 1, face: 'south', angle: 270, sill: 4.4, w: 0.8, h: 1.2 },
  { id: 'W3', what: 'window', floor: 1, face: 'east', angle: 0, sill: 4.4, w: 0.8, h: 1.2 },
  { id: 'W4', what: 'window', floor: 2, face: 'north', angle: 90, sill: 8.0, w: 0.6, h: 0.9 },
  { id: 'D2', what: 'gallery door', floor: 3, face: 'west', angle: 180, sill: TOP, w: 0.8, h: 1.9 },
];
const FLIGHTS = [
  { from: 0, risers: 17, start: 300, sweep: 130 },
  { from: 1, risers: 18, start: 100, sweep: 132 },
];
const STAIR = 0.9;

// --- svg helpers --------------------------------------------------------------
const W = 3200;
const H = 2240;
const INK = '#f2efe6';
const DIM = '#9a9a9f';
const FAINT = '#55555b';
const FILL = '#34343a';
const S = 76; // px per meter in the elevation and section
const out = [];
const rad = (d) => (d * Math.PI) / 180;
const f = (n) => Number(n.toFixed(2));
// html keeps the first of two equal attributes, so overrides go first
const path = (d, a = '') => out.push(`<path ${a} d="${d}" fill="none" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`);
const poly = (pts, a) => path('M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'Z', a);
const seg = (x1, y1, x2, y2, a = '') => path(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`, a);
const text = (x, y, s, { size = 24, anchor = 'start', color = INK, weight = 400 } = {}) =>
  out.push(`<text x="${f(x)}" y="${f(y)}" font-size="${size}" text-anchor="${anchor}" fill="${color}" font-weight="${weight}" stroke="#0e0e10" stroke-width="7" paint-order="stroke">${s}</text>`);
const thin = `stroke="${DIM}" stroke-width="2"`;
const dashed = `stroke="${DIM}" stroke-width="2" stroke-dasharray="10 8"`;
const m = (n) => (n < 0 ? '-' : '') + Math.abs(n).toFixed(1);
const m2 = (n) => n.toFixed(2);

function dimH(x1, x2, y, label) {
  path(`M${x1} ${y}H${x2}M${x1} ${y - 9}v18M${x2} ${y - 9}v18`, thin);
  text((x1 + x2) / 2, y - 12, label, { anchor: 'middle', size: 23 });
}
function dimV(x, y1, y2, label) {
  path(`M${x} ${y1}V${y2}M${x - 9} ${y1}h18M${x - 9} ${y2}h18`, thin);
  text(x + 14, (y1 + y2) / 2 + 8, label, { size: 23 });
}

// --- elevation and section share a datum -----------------------------------------
const Y = (z) => 1560 - z * S;
const EL = 620;
const SE = 1600;

function level(z, label) {
  seg(70, Y(z), 2080, Y(z), `stroke="${FAINT}" stroke-width="1.5" stroke-dasharray="4 10"`);
  text(70, Y(z) - 8, `${z > 0 ? '+' : ''}${m(z)}  ${label}`, { size: 22, color: DIM });
}
level(SEA, 'high water');
level(LANDING, 'landing');
FLOORS.forEach(({ z }, i) => level(z, ['threshold', "keeper's", 'clockwork', 'gallery'][i]));
level(LENS.focal, 'focal plane');
level(LANTERN.eave, 'eave');
level(LANTERN.dome, 'top of dome');
level(LANTERN.rod, 'tip of rod');

// rock
const rock = (cx, pts) => {
  const d = pts.map(([x, z]) => `${f(cx + x * S)} ${f(Y(z))}`).join('L');
  path(`M${d}`, `stroke="${DIM}"`);
};
rock(EL, [[-4.9, -6.9], [-4.8, -5.1], [-4.4, -4.2], [-4.6, -2.6], [-4.2, -1.4], [-4.1, -0.3], [-3.8, 0], [4.2, 0], [4.6, -0.8], [5.3, -1.2], [5.2, -3.1], [5.7, -4.8], [6.4, -4.8], [6.5, -6.9]]);
rock(SE, [[-5.6, -2.9], [-4.7, -1.4], [-4.5, -0.3], [-3.8, 0], [4.2, 0], [4.6, -0.8], [5.3, -1.2], [5.5, -2.9]]);
text(EL, Y(-3), 'rock: shape is yours', { anchor: 'middle', color: DIM });

function lantern(cx, cut) {
  const { r, glass, eave, dome, rod } = LANTERN;
  const x = (v) => cx + v * S;
  poly([[x(-GALLERY), Y(TOP)], [x(GALLERY), Y(TOP)], [x(GALLERY), Y(TOP - 0.25)], [x(-GALLERY), Y(TOP - 0.25)]], cut ? `style="fill:${FILL}"` : 'style="fill:#0e0e10"');
  // railing
  for (const side of [-1, 1]) {
    const from = side * GALLERY;
    const to = side * r;
    for (const h of [1.1, 0.6]) seg(x(from), Y(TOP + h), x(to), Y(TOP + h), thin);
    for (let i = 0; i <= 3; i++) seg(x(from - side * i * 0.55), Y(TOP), x(from - side * i * 0.55), Y(TOP + 1.1), thin);
  }
  poly([[x(-r), Y(TOP)], [x(-r), Y(eave)], [x(r), Y(eave)], [x(r), Y(TOP)]]);
  seg(x(-r), Y(glass), x(r), Y(glass));
  // 12 panes, projected: glazing bars every 30 degrees
  for (let a = 0; a <= 180; a += 30) seg(x(r * Math.cos(rad(a))), Y(glass), x(r * Math.cos(rad(a))), Y(eave), thin);
  path(`M${x(-r - 0.2)} ${Y(eave)}H${x(r + 0.2)}Q${x(r * 0.75)} ${Y(dome)} ${x(0)} ${Y(dome)}Q${x(-r * 0.75)} ${Y(dome)} ${x(-r - 0.2)} ${Y(eave)}Z`, 'style="fill:#0e0e10"');
  out.push(`<circle cx="${x(0)}" cy="${Y(dome + 0.25)}" r="${0.25 * S}" fill="#0e0e10" stroke="${INK}" stroke-width="3"/>`);
  seg(x(0), Y(dome + 0.5), x(0), Y(rod));
}

// elevation from the south
{
  const x = (v) => EL + v * S;
  poly([[x(-outer(0)), Y(0)], [x(-outer(TOP)), Y(TOP - 0.25)], [x(outer(TOP)), Y(TOP - 0.25)], [x(outer(0)), Y(0)]], 'style="fill:#0e0e10"');
  lantern(EL, false);
  for (const o of OPENINGS.filter((o) => o.face === 'south')) {
    poly([[x(-o.w / 2), Y(o.sill)], [x(-o.w / 2), Y(o.sill + o.h)], [x(o.w / 2), Y(o.sill + o.h)], [x(o.w / 2), Y(o.sill)]], `style="fill:${FILL}"`);
    text(x(o.w / 2) + 12, Y(o.sill + o.h / 2) + 8, o.id, { weight: 700 });
  }
  dimH(x(-outer(0)), x(outer(0)), Y(0) + 56, `${m2(outer(0) * 2)} dia at base`);
  dimH(x(-GALLERY), x(GALLERY), Y(16.85), `${m2(GALLERY * 2)} dia gallery`);
  dimH(x(-outer(TOP)), x(outer(TOP)), Y(9.2), `${m2(outer(TOP) * 2)} dia at top`);
  dimV(x(GALLERY) + 26, Y(TOP + 1.1), Y(TOP), '1.10');
  text(EL, 2160, 'south elevation', { anchor: 'middle', size: 34, weight: 700 });
}

// section on the east-west line, looking north
{
  const x = (v) => SE + v * S;
  for (const side of [-1, 1]) {
    const cuts = OPENINGS.filter((o) => o.floor < 3 && o.angle === (side < 0 ? 180 : 0)).sort((a, b) => a.sill - b.sill);
    let z = 0;
    const wall = (a, b) =>
      poly([[x(side * outer(a)), Y(a)], [x(side * outer(b)), Y(b)], [x(side * inner(b)), Y(b)], [x(side * inner(a)), Y(a)]], `style="fill:${FILL}"`);
    for (const o of cuts) {
      wall(z, o.sill);
      z = o.sill + o.h;
      const mid = (outer(o.sill) + inner(o.sill)) / 2;
      seg(x(side * mid), Y(o.sill), x(side * mid), Y(z), thin);
      text(x(side * (outer(o.sill) + 0.15)), Y(o.sill + o.h / 2) + 8, o.id, { anchor: side < 0 ? 'end' : 'start', weight: 700 });
    }
    wall(z, TOP - 0.25);
  }
  // stairs that are north of the cut
  for (const { from, risers, start, sweep } of FLIGHTS) {
    const z0 = FLOORS[from].z;
    for (let i = 0; i < risers; i++) {
      const a = start + (sweep * i) / risers;
      const b = start + (sweep * (i + 1)) / risers;
      if (Math.sin(rad((a + b) / 2)) < 0) continue;
      const z = z0 + (i + 1) * 0.2;
      const r = inner(z);
      seg(x(r * Math.cos(rad(a))), Y(z), x(r * Math.cos(rad(b))), Y(z), thin);
      seg(x(r * Math.cos(rad(a))), Y(z), x(r * Math.cos(rad(a))), Y(z - 0.2), thin);
    }
  }
  // W4 is in the far wall
  const w4 = OPENINGS.find((o) => o.id === 'W4');
  poly([[x(-w4.w / 2), Y(w4.sill)], [x(-w4.w / 2), Y(w4.sill + w4.h)], [x(w4.w / 2), Y(w4.sill + w4.h)], [x(w4.w / 2), Y(w4.sill)]], thin);
  text(x(w4.w / 2) + 10, Y(w4.sill + w4.h) + 20, 'W4', { weight: 700 });
  for (const { z } of FLOORS.slice(1, 3))
    for (const side of [-1, 1]) {
      const r = inner(z);
      poly([[x(side * SHAFT), Y(z)], [x(side * r), Y(z)], [x(side * r), Y(z - SLAB)], [x(side * SHAFT), Y(z - SLAB)]], `style="fill:${FILL}"`);
    }
  seg(x(-inner(0)), Y(0), x(inner(0)), Y(0));
  lantern(SE, true);
  // weight shaft and weight
  path(`M${x(-SHAFT)} ${Y(0)}V${Y(7)}M${x(SHAFT)} ${Y(0)}V${Y(7)}`, dashed);
  poly([[x(-0.12), Y(4.0)], [x(0.12), Y(4.0)], [x(0.12), Y(4.7)], [x(-0.12), Y(4.7)]], 'style="fill:#9a9a9f"');
  seg(x(0), Y(4.7), x(0), Y(7), thin);
  text(x(0.35), Y(2.2), 'weight shaft', { size: 22, color: DIM });
  text(x(0.35), Y(1.85), '0.40 dia', { size: 22, color: DIM });
  // lens and its pedestal
  poly([[x(-0.3), Y(TOP)], [x(-0.3), Y(LENS.low)], [x(0.3), Y(LENS.low)], [x(0.3), Y(TOP)]], thin);
  path(`M${x(-0.45)} ${Y(LENS.low)}Q${x(-LENS.r * 1.3)} ${Y(LENS.focal)} ${x(-0.45)} ${Y(LENS.high)}H${x(0.45)}Q${x(LENS.r * 1.3)} ${Y(LENS.focal)} ${x(0.45)} ${Y(LENS.low)}Z`, `style="fill:${FILL}"`);
  text(x(0), Y(LENS.focal) + 8, 'lens', { anchor: 'middle', size: 22 });
  text(x(2.1), Y(12.65), 'lens: 1.40 dia x 2.00 high', { size: 22 });
  // clear heights and diameters
  for (let i = 0; i < 3; i++) {
    const { z, name } = FLOORS[i];
    const next = FLOORS[i + 1].z;
    dimV(x(outer(0)) + 60, Y(next), Y(z), `${m2(next - z)}`);
    text(x(-0.4), Y(z + 0.25), name.replace(/('s)? room/, ''), { anchor: 'end', size: 23, weight: 700 });
  }
  text(x(outer(0)) + 74, Y(10.45), 'floor to floor', { size: 20, color: DIM });
  dimH(x(-inner(0)), x(inner(0)), Y(0) + 56, `${m2(inner(0) * 2)} clear at base`);
  dimH(x(-LANTERN.r), x(LANTERN.r), Y(16.85), `${m2(LANTERN.r * 2)} dia lantern`);
  text(x(-inner(TOP)) + 10, Y(9.35), `${m2(inner(TOP) * 2)} clear at top`, { size: 22, color: DIM });
  text(SE, 2160, 'section, looking north', { anchor: 'middle', size: 34, weight: 700 });
  text(x(-4.5), Y(0.35), 'W', { anchor: 'end', color: DIM });
  text(x(4.1), Y(0.35), 'E', { color: DIM });
}

// --- plans -------------------------------------------------------------------------
const P = 50;
function plan(cx, cy, index) {
  const { z, name } = FLOORS[index];
  const at = (r, deg) => [cx + r * P * Math.cos(rad(deg)), cy - r * P * Math.sin(rad(deg))];
  const circle = (r, a) => out.push(`<circle cx="${cx}" cy="${cy}" r="${f(r * P)}" fill="none" stroke="${INK}" stroke-width="3" ${a ?? ''}/>`);
  const ring = (r, a, b, attrs) => {
    const [x1, y1] = at(r, a);
    const [x2, y2] = at(r, b);
    path(`M${f(x1)} ${f(y1)}A${r * P} ${r * P} 0 ${b - a > 180 ? 1 : 0} 0 ${f(x2)} ${f(y2)}`, attrs);
  };
  const ro = index === 3 ? GALLERY : outer(z);
  const ri = index === 3 ? LANTERN.r : inner(z);
  if (index < 3) {
    out.push(`<circle cx="${cx}" cy="${cy}" r="${f(((ro + ri) / 2) * P)}" fill="none" stroke="${FILL}" stroke-width="${f((ro - ri) * P)}"/>`);
  }
  circle(ro);
  circle(ri);
  const spokes = (start, sweep, n, r, attrs) => {
    for (let i = 0; i <= n; i++) {
      const a = start + (sweep * i) / n;
      seg(...at(r - STAIR, a), ...at(r, a), attrs);
    }
    ring(r - STAIR, start, start + sweep, attrs);
  };
  for (const fl of FLIGHTS) {
    if (fl.from === index) {
      spokes(fl.start, fl.sweep, fl.risers, ri, thin);
      text(...at(ri - 1.4, fl.start + 22), 'up', { size: 20, anchor: 'middle', color: DIM });
    }
    if (fl.from === index - 1) {
      // the well above the last steps of the flight below, for headroom
      const open = fl.sweep * 0.6;
      spokes(fl.start + fl.sweep - open, open, 1, ri, dashed);
      text(...at(ri - 0.45, fl.start + fl.sweep - open / 2), 'well', { size: 19, anchor: 'middle', color: DIM });
    }
  }
  if (index === 2 || index === 3) {
    // ladder below, hatch above: 0.80 x 1.00, centered 1.30 m east of the axis
    out.push(`<rect x="${cx + 0.9 * P}" y="${cy - 0.5 * P}" width="${0.8 * P}" height="${P}" fill="none" stroke="${index === 2 ? DIM : INK}" stroke-width="2" ${index === 2 ? 'stroke-dasharray="8 6"' : ''}/>`);
    text(cx + 1.3 * P, cy + 0.5 * P + 22, index === 2 ? 'ladder' : 'hatch', { size: 19, anchor: 'middle', color: DIM });
  }
  if (index < 3) circle(SHAFT, `style="stroke:${DIM};stroke-width:2"`);
  else {
    circle(LENS.r);
    text(cx, cy + 7, 'lens', { size: 19, anchor: 'middle' });
    for (let a = 15; a < 360; a += 30) out.push(`<circle cx="${f(at(ri, a)[0])}" cy="${f(at(ri, a)[1])}" r="5" fill="${INK}"/>`);
  }
  for (const o of OPENINGS.filter((o) => o.floor === index)) {
    // blank the wall, then draw the jambs
    const a = rad(o.angle);
    const [ux, uy] = [Math.cos(a), -Math.sin(a)];
    const [nx, ny] = [-uy, ux];
    const near = index === 3 ? ri - 0.08 : ri - 0.05;
    const far = index === 3 ? ri + 0.08 : ro + 0.05;
    const c = (r, w) => [cx + (ux * r + nx * w) * P, cy + (uy * r + ny * w) * P];
    const pts = [c(near, -o.w / 2), c(far, -o.w / 2), c(far, o.w / 2), c(near, o.w / 2)];
    poly(pts, 'style="fill:#0e0e10;stroke:none"');
    seg(...pts[0], ...pts[1]);
    seg(...pts[3], ...pts[2]);
    const [lx, ly] = c(ro + 0.45, 0);
    text(lx, ly + 8, o.id, { anchor: 'middle', weight: 700, size: 22 });
  }
  text(cx, cy + 5.0 * P, name, { anchor: 'middle', size: 26, weight: 700 });
  text(cx, cy + 5.0 * P + 28, `floor at ${z > 0 ? '+' : ''}${m(z)}`, { anchor: 'middle', size: 21, color: DIM });
}
plan(2420, 390, 3);
plan(2900, 390, 2);
plan(2420, 960, 1);
plan(2900, 960, 0);
// north arrow
path('M2660 175V95M2645 120L2660 95L2675 120');
text(2660, 82, 'N', { anchor: 'middle', weight: 700 });

// --- tables and notes ------------------------------------------------------------------
{
  const x = 2210;
  let y = 1360;
  const cols = [0, 70, 260, 390, 560, 720];
  const row = (cells, opts) => cells.forEach((c, i) => text(x + cols[i], y, c, { size: 23, ...opts }));
  text(x, y, 'openings', { size: 28, weight: 700 });
  y += 42;
  row(['', '', 'faces', 'sill', 'width', 'height'], { color: DIM });
  for (const o of OPENINGS) {
    y += 34;
    row([o.id, o.what, o.face, `${o.sill >= 0 ? '+' : ''}${m(o.sill)}`, m2(o.w), m2(o.h)]);
  }
  y += 74;
  text(x, y, 'notes', { size: 28, weight: 700 });
  const notes = [
    'all sizes in meters. levels are above the threshold.',
    'walls taper evenly, from 0.90 thick to 0.55. slabs are 0.25.',
    'stairs follow the wall, counterclockwise going up, 0.90 wide.',
    'every riser is 0.20: 17 to the keeper, 18 to the clockwork.',
    'dashed "well": hole in the floor above the stairs below.',
    'a steep ladder goes to the lantern room, hatch 0.80 x 1.00.',
    'lantern: 12 glazed sides on a solid base 0.90 high.',
    'D2 replaces one glazed side and the base below it.',
    'the clock weight falls down the shaft, clockwork to store room.',
    'the rock, the path and everything loose are yours to design.',
  ];
  for (const n of notes) {
    y += 38;
    text(x, y, n, { size: 23 });
  }
}
text(70, 70, 'keep the light', { size: 44, weight: 700 });

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="'JetBrains Mono',monospace"><rect width="100%" height="100%" fill="#0e0e10"/>${out.join('')}</svg>`;
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.setContent(`<body style="margin:0">${svg}`);
await page.screenshot({ path: join(here, 'files/brief/section.png') });
await browser.close();
console.log('wrote files/brief/section.png');
