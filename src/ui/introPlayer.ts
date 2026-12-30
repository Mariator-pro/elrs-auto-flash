// Plays the start animation of the desktop app on a canvas over the page, which loads underneath meanwhile. Every app
// has the same player and brings its own animation (intro.ts); this file is the same in all of them.
import { INTRO_PARAM } from '../server/api.ts';

// All apps take the same time.
export const INTRO_MS = 4000;

type G = CanvasRenderingContext2D;
// Sets up the animation for a window of this size and returns what draws the picture at a time from 0 to INTRO_MS.
export type Intro = (g: G, w: number, h: number) => (ms: number) => void;

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const at = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
export const easeOut = (p: number) => 1 - (1 - p) ** 3;
export const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);

export const DARK = '#18181b'; // zinc-900, as the sidebar
// favicon.svg: one unit of the shapes in it for a logo of size 1, and the share its tile takes of the image
export const UNIT = 5.6032 / 824;
const TILE = 824 / 840;

// The same "random" numbers on every start.
export function random(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// The logo in the sidebar, which may be collapsed.
export function home(): { x: number; y: number; size: number } {
  const r = document.querySelector('nav img')?.getBoundingClientRect();
  return r?.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width * TILE } : { x: 37, y: 40, size: 30 * TILE };
}

// Draws in the units of the shapes in favicon.svg, whose middle is 50, 50.
export function inGlyph(g: G, x: number, y: number, size: number, shapes: () => void): void {
  g.save();
  g.translate(x, y);
  g.scale(size * UNIT, size * UNIT);
  g.translate(-50, -50);
  g.lineJoin = g.lineCap = 'round';
  shapes();
  g.restore();
}

export function drawTile(g: G, x: number, y: number, size: number, top: string, bottom: string): void {
  const fill = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  fill.addColorStop(0, top);
  fill.addColorStop(1, bottom);
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x - size / 2, y - size / 2, size, size, size * 0.2237);
  g.fill();
}

// rgb: "160 140 255"
export function drawGlow(g: G, x: number, y: number, r: number, rgb: string, alpha: number): void {
  if (alpha <= 0 || r <= 0) return;
  const fill = g.createRadialGradient(x, y, 0, x, y, r);
  fill.addColorStop(0, `rgb(${rgb} / ${alpha})`);
  fill.addColorStop(0.5, `rgb(${rgb} / ${alpha * 0.3})`);
  fill.addColorStop(1, `rgb(${rgb} / 0)`);
  g.fillStyle = fill;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// A wave: a bright line with a soft trail behind it.
export function drawWave(g: G, x: number, y: number, r: number, trail: number, rgb: string, alpha: number): void {
  if (alpha <= 0 || r <= 1) return;
  const fill = g.createRadialGradient(x, y, Math.max(0, r - trail), x, y, r + 2);
  fill.addColorStop(0, `rgb(${rgb} / 0)`);
  fill.addColorStop(0.9, `rgb(${rgb} / ${alpha * 0.28})`);
  fill.addColorStop(0.985, `rgb(${rgb} / ${alpha})`);
  fill.addColorStop(1, `rgb(${rgb} / 0)`);
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r + 2, 0, 7);
  g.fill();
}

// The app's name below the logo; come and leave from 0 to 1.
export function drawName(g: G, name: string, x: number, y: number, scale: number, come: number, leave: number): void {
  g.globalAlpha = come * (1 - leave);
  g.fillStyle = '#fff';
  g.font = `600 ${46 * scale}px ${getComputedStyle(document.body).fontFamily}`;
  g.textAlign = 'center';
  g.fillText(name, x, y + (200 + 22 * (1 - come) - 30 * leave) * scale);
  g.globalAlpha = 1;
}

// Plays once when the desktop app opens its window, not in the browser, after a reload or with reduced motion.
// A click or any key skips it, and so does hiding or covering the window.
export function playIntro(intro: Intro): void {
  const query = new URLSearchParams(location.search);
  if (!query.has(INTRO_PARAM)) return;
  history.replaceState(null, '', location.pathname + location.hash);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  if (!g) return;
  canvas.className = 'intro';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);

  let picture = (_ms: number) => {};
  let ms = 0;
  let last: number | undefined;
  const draw = () => {
    g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, innerWidth, innerHeight);
    picture(ms);
  };
  const fit = () => {
    canvas.width = Math.round(innerWidth * devicePixelRatio);
    canvas.height = Math.round(innerHeight * devicePixelRatio);
    picture = intro(g, innerWidth, innerHeight);
    draw();
  };
  const stop = new AbortController();
  const end = () => {
    stop.abort();
    canvas.remove();
  };
  const skip = () => {
    stop.abort();
    canvas.style.pointerEvents = 'none';
    canvas.animate({ opacity: [1, 0] }, 150).finished.then(end, end);
  };
  addEventListener('resize', fit, { signal: stop.signal });
  addEventListener('keydown', skip, { signal: stop.signal });
  // a hidden or covered window gets no pictures: the page is there when it comes back
  document.addEventListener('visibilitychange', () => document.hidden && end(), { signal: stop.signal });
  canvas.addEventListener('pointerdown', skip, { signal: stop.signal });
  const frame = (now: number) => {
    if (stop.signal.aborted) return;
    // a late picture while the page is still loading must not cut the animation short
    ms += Math.min(50, now - (last ?? now));
    last = now;
    if (ms >= INTRO_MS) return end();
    draw();
    requestAnimationFrame(frame);
  };
  fit();
  requestAnimationFrame(frame);
}
