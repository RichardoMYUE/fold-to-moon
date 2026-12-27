// 粒子池：定长数组，运行中零分配。坐标是设计像素；镜头拉远时跟着世界一起缩。
import { base } from './sprites.js';

const MAX = 220;
const F = 12; // x y vx vy rot vr size life max color type wob
const a = new Float32Array(MAX * F);
let head = 0;
export let alive = 0;
export const KIND = { BIT: 0, SHEET: 1, DUST: 2, SPARK: 3, STAR: 4 };
let cap = MAX;
export function setCap(ratio) { cap = Math.max(40, Math.floor(MAX * ratio)); }

export function emit(kind, x, y, vx, vy, size, life, color) {
  let i = head;
  head = (head + 1) % cap;
  i *= F;
  a[i] = x; a[i + 1] = y; a[i + 2] = vx; a[i + 3] = vy; a[i + 4] = Math.random() * 6.28; a[i + 5] = (Math.random() - 0.5) * 14;
  a[i + 6] = size; a[i + 7] = life; a[i + 8] = life; a[i + 9] = color; a[i + 10] = kind; a[i + 11] = Math.random() * 6.28;
}
export function clear() { for (let i = 7; i < a.length; i += F) a[i] = 0; alive = 0; }

export function update(dt, f, cx, base, gravity) {
  alive = 0;
  for (let i = 0; i < MAX * F; i += F) {
    if (a[i + 7] <= 0) continue;
    a[i + 7] -= dt;
    if (a[i + 7] <= 0) continue;
    alive++;
    const k = a[i + 10];
    if (k === 0 || k === 1) {           // 纸屑：空气阻力大，左右飘
      const drag = k === 1 ? 2.6 : 3.4;
      a[i + 11] += dt * (k === 1 ? 5 : 8);
      a[i + 2] += (-a[i + 2] * drag + Math.sin(a[i + 11]) * 260 * gravity) * dt;
      a[i + 3] += (-a[i + 3] * drag + 620 * gravity) * dt;
    } else if (k === 2) { a[i + 2] -= a[i + 2] * 4.5 * dt; a[i + 3] -= a[i + 3] * 4.5 * dt; }
    else { a[i + 2] -= a[i + 2] * 2.2 * dt; a[i + 3] += (-a[i + 3] * 2.2 + 240 * gravity) * dt; }
    a[i] += a[i + 2] * dt; a[i + 1] += a[i + 3] * dt; a[i + 4] += a[i + 5] * dt;
    if (f !== 1) { a[i] = cx + (a[i] - cx) * f; a[i + 1] = base + (a[i + 1] - base) * f; if (f < 1) a[i + 6] *= 0.35 + 0.65 * f; }
  }
}

// 同色的粒子并成一条路径，一次填完；快消失时缩小而不是变透明，这样才能合批
const DUST_COLOR = 20;
const used = new Uint8Array(32);
export function draw(ctx, m, palette) {
  if (!alive) return;
  base(ctx, m);
  used.fill(0);
  for (let i = 0; i < MAX * F; i += F) if (a[i + 7] > 0) used[a[i + 9]] = 1;
  for (let color = 0; color < palette.length; color++) {
    if (!used[color]) continue;
    ctx.fillStyle = palette[color];
    ctx.globalAlpha = color === DUST_COLOR ? 0.55 : 1;
    ctx.beginPath();
    for (let i = 0; i < MAX * F; i += F) {
      const life = a[i + 7];
      if (life <= 0 || a[i + 9] !== color) continue;
      const u = life / a[i + 8], k = a[i + 10], x = a[i], y = a[i + 1], end = u > 0.3 ? 1 : u / 0.3;
      if (k <= 1) {
        const hw = a[i + 6] * 0.5 * end, hh = hw * 0.64 * (0.25 + 0.75 * Math.abs(Math.cos(a[i + 11] * 1.3))), c = Math.cos(a[i + 4]), n = Math.sin(a[i + 4]);
        const ax = c * hw, ay = n * hw, bx = -n * hh, by = c * hh;
        ctx.moveTo(x + ax + bx, y + ay + by); ctx.lineTo(x - ax + bx, y - ay + by); ctx.lineTo(x - ax - bx, y - ay - by); ctx.lineTo(x + ax - bx, y + ay - by); ctx.closePath();
      } else if (k === 2) {
        const r = a[i + 6] * (1.6 - u * 0.6) * end;
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
      } else {
        const r = a[i + 6] * (0.4 + u * 0.6), q = r * 0.22;
        ctx.moveTo(x, y - r); ctx.lineTo(x + q, y - q); ctx.lineTo(x + r, y); ctx.lineTo(x + q, y + q); ctx.lineTo(x, y + r); ctx.lineTo(x - q, y + q); ctx.lineTo(x - r, y); ctx.lineTo(x - q, y - q); ctx.closePath();
      }
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
