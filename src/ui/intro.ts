// Start animation of the desktop app: dots gather to the logo, it flies to its place in the sidebar and sends a
// wave from there that uncovers the page.
import { at, clamp, DARK, drawGlow, drawName, drawTile, drawWave, easeInOut, easeOut, home, inGlyph, INTRO_MS, mix, random, type Intro } from './introPlayer.ts';

// The times in draw() run from 0 to DURATION. They pass at SPEED, and stand still for HOLD ms while the logo and the
// name are there, INTRO_MS in all.
const DURATION = 2600;
const SPEED = 0.75;
const HOLD_AT = 1440;
const HOLD = INTRO_MS - DURATION / SPEED;
const timeline = (ms: number) => Math.min(ms * SPEED, Math.max(HOLD_AT, (ms - HOLD) * SPEED));
const AMBER = '249 160 63';
const BLUE = '4 133 247';
const GRID = 22; // as the dots behind the devices (index.css)

// The shapes of favicon.svg.
const BOLT = new Path2D('M55 25 L40 52 H50.5 L46 75 L61 47 H50.5 Z');
const ARCS = new Path2D('M31 37 A19 19 0 0 0 31 63 M69 37 A19 19 0 0 1 69 63 M19 26 A34 34 0 0 0 19 74 M81 26 A34 34 0 0 1 81 74');

function drawGlyph(g: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  inGlyph(g, x, y, size, () => {
    g.fillStyle = g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.fill(BOLT);
    g.stroke(BOLT);
    g.lineWidth = 9;
    g.stroke(ARCS);
  });
}

// Where the logo is made of dots, as shares of its size from its centre.
function glyphPoints(): [number, number][] {
  const n = 300;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return [];
  drawGlyph(g, n / 2, n / 2, n);
  const { data } = g.getImageData(0, 0, n, n);
  const points: [number, number][] = [];
  for (let y = 0; y < n; y += 5) for (let x = 0; x < n; x += 5) if (data[(y * n + x) * 4 + 3]! > 128) points.push([x / n - 0.5, y / n - 0.5]);
  return points.sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
}

// d: distance from the centre; to: the dot's place in the logo, if it sets out; wait: how long it hesitates
interface Dot { x: number; y: number; d: number; to?: [number, number]; wait: number }

function layout(points: [number, number][], w: number, h: number) {
  const cx = w / 2;
  const cy = h * 0.455;
  const scale = Math.min(w / 1600, h / 1100);
  const left = document.querySelector('main')?.getBoundingClientRect().left ?? 0;
  const rnd = random(11);
  const dots: Dot[] = [];
  for (let y = 0; y < h + GRID; y += GRID) for (let x = left % GRID; x < w + GRID; x += GRID) dots.push({ x, y, d: Math.hypot(x - cx, y - cy), wait: rnd() * 120 });
  // dots from all over the middle set out, sorted by angle like the points, so that their paths hardly cross
  const angle = (d: Dot) => Math.atan2(d.y - cy, d.x - cx);
  dots
    .filter((d) => d.d < Math.max(640 * scale, 420))
    .map((d) => ({ d, key: rnd() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, points.length)
    .map(({ d }) => d)
    .sort((a, b) => angle(a) - angle(b))
    .forEach((d, i) => (d.to = points[i]));
  return { w, h, cx, cy, scale, dots, reach: Math.hypot(cx, h - cy) };
}

function draw(g: CanvasRenderingContext2D, l: ReturnType<typeof layout>, t: number): void {
  const { w, h, cx, cy, scale } = l;
  const big = 230 * scale;
  const dotted = 330 * scale; // the logo made of dots is larger, then snaps together
  const to = home();
  const fly = easeInOut(at(t, 1500, 1950));
  const x = mix(cx, to.x, fly);
  const y = mix(cy, to.y, fly);
  const solid = at(t, 1060, 1240);

  g.globalAlpha = 1;
  g.fillStyle = DARK;
  g.fillRect(0, 0, w, h);
  drawGlow(g, x, y, mix(420 * scale, 60, fly), AMBER, 0.24 * at(t, 700, 1100) * (1 - fly));

  // a wave lights up the grid; once it has passed, a second dot sets out from some places and swirls in
  const band = 150 * scale;
  const wave = (l.reach + band) * at(t, 80, 800);
  for (const d of l.dots) {
    const lit = t > 80 ? clamp(1 - Math.abs(d.d - wave) / band) : 0;
    g.globalAlpha = at(t, 0, 180) * Math.max(0.16, lit);
    g.fillStyle = lit > 0.05 ? '#FFB347' : '#fff';
    g.beginPath();
    g.arc(d.x, d.y, 1.2 + lit * 1.6, 0, 7);
    g.fill();
    if (!d.to || solid === 1) continue;
    const start = 80 + (d.d / (l.reach + band)) * 720 + d.wait;
    const p = easeInOut(at(t, start, start + 520));
    if (p === 0) continue;
    const dx = mix(d.x - cx, d.to[0] * dotted, p);
    const dy = mix(d.y - cy, d.to[1] * dotted, p);
    const turn = 1.8 * p * (1 - p);
    g.globalAlpha = Math.min(1, 0.4 + p) * (1 - solid);
    g.fillStyle = '#FFB347';
    g.beginPath();
    g.arc(cx + dx * Math.cos(turn) - dy * Math.sin(turn), cy + dx * Math.sin(turn) + dy * Math.cos(turn), mix(3, 2.5, p) * Math.max(scale, 0.6), 0, 7);
    g.fill();
  }

  // the wave from the logo in the sidebar uncovers the page
  const far = Math.hypot(Math.max(to.x, w - to.x), Math.max(to.y, h - to.y)) + 4;
  const r = far * easeInOut(at(t, 1900, DURATION)) ** 0.9;
  g.globalAlpha = 1;
  if (r > 1) {
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(to.x, to.y, r, 0, 7);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    drawWave(g, to.x, to.y, r, 320 * scale, BLUE, 0.9 * (1 - at(t, DURATION - 150, DURATION)));
  }

  if (solid > 0) {
    const snap = mix(dotted / big, 1, easeOut(at(t, 1060, 1400)));
    const send = 1 + 0.25 * Math.sin(Math.PI * at(t, 1880, 2080));
    g.globalAlpha = solid * (1 - at(t, DURATION - 100, DURATION));
    const size = mix(big * snap, to.size, fly) * send;
    drawTile(g, x, y, size, '#FFC457', '#F2771A');
    drawGlyph(g, x, y, size);
  }
  drawName(g, 'ELRS Auto Flash', cx, cy, scale, easeOut(at(t, 1160, 1400)), at(t, 1480, 1620));
}

export const intro: Intro = (g, w, h) => {
  const l = layout(glyphPoints(), w, h);
  return (ms) => draw(g, l, timeline(ms));
};
