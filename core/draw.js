// 绘制：天空 → 远景条带 → 地标 → 塔 → 飘着的纸 → 粒子 → 文字。
// 只做 setTransform + drawImage / fill，不在帧内建渐变、不建离屏画布、不用裁剪。
import * as R from './rules.js';
import * as P from './particles.js';
import { stage, yOf, xOf, sheetH, Z0, scrubLimit } from './stage.js';
import { STANDING, FLOATING, GOALS, MOON_K, EARTH_R_K, caption, measure } from './world.js';
import { sprite, drawSprite, imageOf, base, raw } from './sprites.js';

const g = R.game;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = 6.2831853;
export const label = (ctx, str, x, y, size, max, color, font) => { const k = Math.min(size, size * max / widthOf(ctx, str, size, font)); setFont(ctx, k, font); ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, x, y); };
const DX = 18, DY = 15;                 // 顶面和侧面的透视偏移：光从左上来，视线略高

// 16 张彩纸 + 纸屑 / 金箔 / 尘
export const PAPER = ['#fbf3e4', '#f2705c', '#f58a56', '#f7ab55', '#f8cc62', '#d3d871', '#96cf8a', '#5fc3a4', '#4fb7c0', '#58a0d6', '#6f86dc', '#9079d8', '#b176d2', '#d579c0', '#ea7da2', '#f27a7d'];
const FX = [...PAPER, '#ffd25e', '#ff7f6a', '#ffcf4a', '#7fd8c4', '#fff6e6', '#ffffff'];
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = c => clamp(Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k), 0, 255); return '#' + [f(n >> 16), f(n >> 8 & 255), f(n & 255)].map(v => v.toString(16).padStart(2, '0')).join(''); };
const TOP = PAPER.map(c => shade(c, 0.34)), SIDE = PAPER.map(c => shade(c, -0.24)), LINE = PAPER.map(c => shade(c, -0.12)), LITE = PAPER.map(c => shade(c, 0.2));
const colorOf = i => i === 0 ? 0 : 1 + ((i - 1) % 15);

// ---------- 天空：每个高度一条预先烘好的渐变，两条之间交叉淡化 ----------
const SKY = [
  [0, ['#fdeccb', '#fbdcb4', '#f6bf94']], [9, ['#bfe6e3', '#e6f0d6', '#fbe6b8']], [16, ['#6fc0e6', '#b4e0ea', '#fdebc6']],
  [21, ['#4d66ba', '#ffc3ab', '#ffe2b2']], [25, ['#2b478f', '#c3cbf4', '#ffdccb']], [28, ['#17245f', '#4a66c2', '#b9d0f4']],
  [31, ['#0a0f36', '#1f2d79', '#5f82de']], [36, ['#070a28', '#121950', '#2b3488']], [43, ['#0b0722', '#1f1450', '#4a2a7c']],
  [55, ['#0b0722', '#241353', '#5a2a78']], [60, ['#031019', '#08303f', '#11626c']], [74, ['#041220', '#0b3148', '#1a5f78']], [79, ['#14051f', '#43123f', '#9a3560']],
  [90, ['#160620', '#4a163c', '#a34a52']], [95, ['#02040f', '#0a1238', '#22357e']], [103, ['#05030f', '#1c1144', '#4a2c74']],
];
const SW = 64, SH = 256;
let skyTex = null;                      // 所有天空拼在一张画布上，避免启动时开一串小画布
export function bakeSky() {
  if (skyTex) return;
  skyTex = document.createElement('canvas'); skyTex.width = SW * SKY.length; skyTex.height = SH;
  const x = skyTex.getContext('2d');
  for (let i = 0; i < SKY.length; i++) {
    const [k, c] = SKY[i], ox = i * SW, gr = x.createLinearGradient(0, 0, 0, SH);
    gr.addColorStop(0, c[0]); if (k > 18 && k < 27) gr.addColorStop(0.19, c[0]);      // 黄昏到高空：数字背后留深色，纸叠背后提亮，灰度下也分得开
    gr.addColorStop(0.5, c[1]); gr.addColorStop(0.74, c[2]); gr.addColorStop(1, c[2]);
    x.fillStyle = gr; x.fillRect(ox, 0, SW, SH);
    const gl = x.createRadialGradient(ox + 6, 30, 2, ox + 6, 30, 92);          // 光从左上来
    const tint = k < 20 ? '255,246,220' : k < 27 ? '255,206,190' : '120,140,255', ga = k < 20 ? 0.42 : k < 27 ? 0.26 : 0.2;
    gl.addColorStop(0, 'rgba(' + tint + ',' + ga + ')'); gl.addColorStop(1, 'rgba(' + tint + ',0)');
    x.fillStyle = gl; x.fillRect(ox, 0, SW, SH);
  }
}
function drawSky(ctx, cw, ch, z) {
  let i = 0;
  while (i < SKY.length - 2 && z >= SKY[i + 1][0]) i++;
  const t = smooth(SKY[i][0], SKY[i + 1][0], z);
  raw(ctx, 1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  if (t < 0.995) ctx.drawImage(skyTex, i * SW + 2, 1, SW - 4, SH - 2, 0, 0, cw, ch);
  if (t > 0.005) { ctx.globalAlpha = t < 0.995 ? t : 1; ctx.drawImage(skyTex, (i + 1) * SW + 2, 1, SW - 4, SH - 2, 0, 0, cw, ch); ctx.globalAlpha = 1; }
}

// ---------- 纸叠贴图：16 种颜色烘在同一张画布的 16 格里 ----------
const TW = 304, TH = 288;
const faceOk = new Uint8Array(16);
let faceTex = null;
export function bakeFace(i) {
  if (faceOk[i]) return false;
  if (!faceTex) { faceTex = document.createElement('canvas'); faceTex.width = TW * 4; faceTex.height = TH * 4; }
  const x = faceTex.getContext('2d'), ox = (i & 3) * TW, oy = (i >> 2) * TH;
  x.globalAlpha = 1; x.fillStyle = PAPER[i]; x.fillRect(ox, oy, TW, TH);
  // 一张张纸的侧边：明暗交替的细线，间距略有不同
  let y = 3, k = 0;
  while (y < TH - 3) {
    x.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(k * 2.3)); x.fillStyle = LINE[i]; x.fillRect(ox, oy + y, TW, 1.6);
    x.globalAlpha = 0.8; x.fillStyle = LITE[i]; x.fillRect(ox, oy + y + 1.6, TW, 1.2);
    y += 7 + (k * 37 % 5); k++;
  }
  x.globalAlpha = 1;
  const e = sprite('stackShade');
  if (e) x.drawImage(imageOf(e), e[1], e[2], e[3], e[4], ox, oy, TW, TH);
  faceOk[i] = 1;
  return true;
}
export function rebakeFaces() { faceOk.fill(0); }
export function bakeAll() { let n = 0; for (let i = 0; i < 16; i++) if (bakeFace(i) && ++n >= 3) return false; return true; }

// 一叠纸：正面 + 顶面 + 右侧面。x 是中心，坐标原点已由调用方设好
function block(ctx, x, yTop, w, h, c, gold, layers = 1) {
  const l = x - w / 2, r = x + w / 2, yb = yTop + h;
  ctx.fillStyle = gold ? '#fff0b4' : TOP[c];
  ctx.beginPath(); ctx.moveTo(l, yTop + 0.5); ctx.lineTo(l + DX, yTop - DY); ctx.lineTo(r + DX, yTop - DY); ctx.lineTo(r, yTop + 0.5); ctx.fill();
  ctx.fillStyle = gold ? '#c98a1c' : SIDE[c];
  ctx.beginPath(); ctx.moveTo(r - 0.5, yTop); ctx.lineTo(r + DX, yTop - DY); ctx.lineTo(r + DX, yb - DY); ctx.lineTo(r - 0.5, yb); ctx.fill();
  if (h < 0.6) return;
  if (gold) { ctx.fillStyle = '#f3bb3c'; ctx.fillRect(l, yTop, w, h); const e = sprite('goldFace'); if (e) ctx.drawImage(imageOf(e), e[1], e[2], Math.min(e[3], w), e[4], l, yTop, w, h); }
  else if (faceOk[c]) { const sw = Math.min(w, TW - 4); ctx.drawImage(faceTex, (c & 3) * TW + (TW - sw) / 2, (c >> 2) * TH + 1, sw, (TH - 2) * layers, l, yTop, w, h); }      // 压扁时会比贴图格子宽，取样不能越界到邻色   // layers：这一叠占满屏一叠的几分之几，前几折能数出张数
  else { ctx.fillStyle = PAPER[c]; ctx.fillRect(l, yTop, w, h); }
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(l, yTop, w, Math.min(2.5, h));
}

// 剪纸白边：只给正在飘的那叠，任何天色下轮廓都分得开
function rim(ctx, w, h, al) {
  const l = -w / 2, r = w / 2, t = -h / 2, b = h / 2;
  ctx.globalAlpha = al; ctx.fillStyle = '#fffaf0';
  ctx.beginPath(); ctx.moveTo(l - 5, t - 2); ctx.lineTo(l + DX - 2, t - DY - 5); ctx.lineTo(r + DX + 5, t - DY - 5); ctx.lineTo(r + DX + 5, b - DY + 2); ctx.lineTo(r + 2, b + 5); ctx.lineTo(l - 5, b + 5); ctx.fill();
  ctx.globalAlpha = 1;
}
function sheet(ctx, x, yTop, w, h, c, bend, gold) {
  const l = x - w / 2, r = x + w / 2, yb = yTop + h, q = bend * 2;
  ctx.fillStyle = gold ? '#c98a1c' : SIDE[c];
  ctx.beginPath(); ctx.moveTo(r - 0.5, yTop); ctx.lineTo(r + DX, yTop - DY); ctx.lineTo(r + DX, yb - DY); ctx.lineTo(r - 0.5, yb); ctx.fill();
  ctx.fillStyle = gold ? '#fff0b4' : TOP[c];
  ctx.beginPath(); ctx.moveTo(l, yTop); ctx.lineTo(l + DX, yTop - DY); ctx.quadraticCurveTo(x + DX, yTop - DY - q, r + DX, yTop - DY); ctx.lineTo(r, yTop); ctx.quadraticCurveTo(x, yTop - q, l, yTop); ctx.fill();
  ctx.fillStyle = gold ? '#f3bb3c' : PAPER[c];
  ctx.beginPath(); ctx.moveTo(l, yTop); ctx.quadraticCurveTo(x, yTop - q, r, yTop); ctx.lineTo(r, yb); ctx.quadraticCurveTo(x, yb - q, l, yb); ctx.fill();
  ctx.lineWidth = 1.5;
  for (let y = 9; y < h - 3; y += 9) { ctx.strokeStyle = LINE[c]; ctx.beginPath(); ctx.moveTo(l, yTop + y); ctx.quadraticCurveTo(x, yTop + y - q, r, yTop + y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(l, yTop); ctx.quadraticCurveTo(x, yTop - q, r, yTop); ctx.stroke();
}


const layersOf = a => a >= Z0 ? 1 : Math.pow(2, a - Z0);
// 翻看尺度：塔顶正好停在正在看的那一折上；自己折过的层用自己的，没折到的层是半透明的
function drawScrubTower(ctx, m) {
  const L = stage.L, sz = Math.max(0, stage.sz), segs = stage.segs, own = segs.length;
  base(ctx, m);
  ctx.fillStyle = 'rgba(30,20,50,.16)';
  ctx.beginPath(); ctx.ellipse(xOf(0) + 34, L.base + 3, R.W0 * 0.56 + 20, 15, 0, 0, TAU); ctx.fill();
  if (sz < 0.02) { const h = L.HT * Math.pow(2, sz - stage.z); block(ctx, xOf(0), L.base - h, R.W0, h, 0, false, 1 / 32); return; }
  for (let i = Math.max(0, Math.floor(sz) - 9); i < sz; i++) {
    const yt = yOf(Math.min(sz, i + 1)), yb = i === 0 || i < sz - 9 ? L.base : yOf(i), s = segs[i];
    if (yb - yt < 0.8) continue;
    ctx.globalAlpha = own && !s ? 0.5 : 1;
    block(ctx, xOf(s ? s.x : own ? segs[own - 1].x : 0), yt, s ? s.w : own ? segs[own - 1].w : R.W0, yb - yt, colorOf(s ? s.c : i + 1), false, layersOf(i));
  }
  ctx.globalAlpha = 1;
}

function drawTower(ctx, m) {
  if (stage.scrub) return drawScrubTower(ctx, m);
  const L = stage.L, segs = stage.segs, sway = R.towerSway(g.n, g.clock) * (stage.rewind > 0 ? 0 : 1);
  const top = stage.vn;
  base(ctx, m);
  // 地面上的影子
  ctx.fillStyle = 'rgba(30,20,50,.16)';
  const w0 = segs.length ? segs[0].w : R.W0;
  ctx.beginPath(); ctx.ellipse(xOf(segs.length ? segs[0].x : 0) + 34, L.base + 3, w0 * 0.56 + 20, 15, 0, 0, TAU); ctx.fill();
  if (!segs.length) {                       // 只有一张纸
    const h = Math.max(4, L.HT * Math.pow(2, -stage.z));
    block(ctx, xOf(0), L.base - h, R.W0, h, 0, false, 1 / 32);
    return;
  }
  const sq = stage.squash;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    let yb = i === 0 ? L.base : yOf(s.a), yt = yOf(s.b);
    if (yb - yt < 0.8 && i < segs.length - 1) continue;
    const u0 = Math.pow(2, s.a - top), u1 = Math.pow(2, s.b - top);
    const bend = (u0 + u1) / 2;            // 越靠近塔顶晃得越多
    yt = L.base - (L.base - yt) * (1 + sq * 0.9);
    if (i > 0) yb = L.base - (L.base - yb) * (1 + sq * 0.9);
    const wide = 1 - sq * 0.55 * u1;
    let sw = s.w;
    if (s.grow > 0) { const t = clamp((s.gt - 0.14) / 0.3, 0, 1); sw -= s.grow * (1 - (1 - Math.pow(1 - t, 3)) * (1 + 0.25 * Math.sin(t * 3.14))); }      // 送的那截宽：裁完再向两边展开
    block(ctx, xOf(s.x) + sway * bend * (i === segs.length - 1 ? 1 / Math.max(0.01, bend) : 1), yt, sw * wide, yb - yt, colorOf(s.c), false, layersOf(s.a));
  }
}

// 塔顶中心的画面位置（含晃动与弹性）
function topPoint(out) {
  const L = stage.L;
  out.x = xOf(g.x) + (stage.rewind > 0 ? 0 : R.towerSway(g.n, g.clock));
  out.y = L.base - (L.base - yOf(stage.vn)) * (1 + stage.squash * 0.9);
  return out;
}
const tp = { x: 0, y: 0 };

const SHADOW = Array.from({ length: 11 }, (_, i) => 'rgba(40,20,50,' + (0.12 + 0.02 * i).toFixed(2) + ')');
function drawFloating(ctx, m) {
  if (g.phase === 'over' || stage.scrub || stage.rewind > 0.15) return;
  const L = stage.L, S = m.s;
  topPoint(tp);
  const birth = g.n === 0 ? clamp((g.t + 0.02) / 0.24, 0, 1) : clamp((g.t - 0.07) / 0.24, 0, 1);   // 先让这一下拍实，再翻出下一叠
  if (birth <= 0) return;
  // 这叠纸是整座塔翻过来的一份：镜头还没拉远时它更大，跟着世界一起缩
  const h = sheetH();
  const c = colorOf(stage.color + stage.queue);
  const fx = g.held >= 0 || g.slam >= 0 ? g.hitX + R.towerSway(g.n, g.clock) : R.floatX(g);
  const nx = fx / R.SWING, space = g.n >= 31 && g.n < R.MOON;
  let x = xOf(g.x) + fx, gap = 50 + 70 * Math.max(0, 1 - g.n / 5) + 40 * nx * nx + Math.sin(g.t * 5.2) * 5;
  let rot = nx * (space ? 0.4 : 0.15), sx = 1, sy = 1;
  if (birth < 1) {                           // 从塔顶翻出来：翻页一样，越过半程露出正面
    const e = 1 - Math.pow(1 - birth, 3);
    x = tp.x + (x - tp.x) * e; gap = 6 + (gap - 6) * e; sx = Math.max(0.05, 1.05 * e - 0.05 * e * e * e); rot *= e;
  }
  if (g.held >= 0) { const u = clamp(g.held / 0.05, 0, 1); gap += 16 * u; sy = 1 - 0.05 * u; sx = 1 + 0.03 * u; rot *= 1 - u; }     // 预备：先往上提一口气
  if (g.slam >= 0) { const u = clamp(g.slam / R.SLAM, 0, 1); gap = (gap + 16) * (1 - u * u * u); rot = 0; sy = 1 + 0.13 * Math.sin(u * Math.PI * 0.8); sx = 1 - 0.05 * Math.sin(u * Math.PI * 0.8); }
  const y = Math.max(tp.y - gap, stage.capY + 58 + h + Math.abs(Math.sin(rot)) * g.w / 2);      // 纸叠底边；镜头还在追时也不许顶进标题
  const w = g.w;

  base(ctx, m);
  // 投在塔顶上的影子：重合多少一眼就看得出
  if (g.slam < 0) {
    const l = Math.max(tp.x - w / 2, x - w / 2), r = Math.min(tp.x + w / 2, x + w / 2);
    if (r > l) {
      const near = 1 - clamp(Math.abs(x - tp.x) / w, 0, 1);
      ctx.fillStyle = SHADOW[Math.round(near * 10)];
      ctx.beginPath(); ctx.moveTo(l, tp.y); ctx.lineTo(l + DX, tp.y - DY); ctx.lineTo(r + DX, tp.y - DY); ctx.lineTo(r, tp.y); ctx.fill();
    }
    // 头几折：对齐的那一刻塔顶两角亮起来，不用文字也知道什么时候拍
    const teach = g.n < 4 ? 1 : g.assist > 0 ? 0.7 : 0;
    const p = R.perfectWindow(g), d = Math.abs(x - tp.x);
    if (teach > 0 && d < p * 2.2 && birth >= 1) {
      ctx.globalAlpha = teach * (1 - smooth(p * 0.8, p * 2.2, d));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tp.x - w / 2 - 14, tp.y - gap - 3, 5, gap + 6); ctx.fillRect(tp.x + w / 2 + DX + 8, tp.y - gap - 3 - DY, 5, gap + 6);
      ctx.globalAlpha = 1;
    }
  }
  if (g.slam >= 0) {                         // 下坠残影
    ctx.globalAlpha = 0.22; ctx.fillStyle = TOP[c];
    ctx.fillRect(x - w / 2 + 6, y - h - 46, w - 12, 60); ctx.globalAlpha = 1;
  }
  const cs = Math.cos(rot), sn = Math.sin(rot);
  const px = x, py = y - h / 2;
  raw(ctx, S * cs * sx, S * sn * sx, -S * sn * sy, S * cs * sy, m.ox + px * S, m.oy + (py + (1 - sy) * h / 2) * S);
  const soft = clamp(1 - h / 80, 0, 1);
  if (soft > 0) sheet(ctx, 0, -h / 2, w, h, c, soft * (g.slam >= 0 ? -26 * (1 - g.slam / R.SLAM) : g.held >= 0 ? 20 : 13 * Math.sin(g.t * 4.4) - 15 * nx * g.dir), g.gold);
  else { rim(ctx, w, h, clamp((h - 80) / 40, 0, 1)); block(ctx, 0, -h / 2, w, h, c, g.gold, layersOf(g.n)); }
}

function drawCut(ctx, m, o) {
  if (!o || o.t > 0.75) return;
  const S = m.s, cs = Math.cos(o.r) * S, sn = Math.sin(o.r) * S;
  ctx.globalAlpha = 1 - smooth(0.45, 0.75, o.t);
  raw(ctx, cs, sn, -sn, cs, m.ox + o.x * S, m.oy + o.y * S);
  block(ctx, o.side * o.w / 2, -o.h, o.w, o.h, colorOf(o.c), false, Math.min(1, o.h / stage.L.HT));
  ctx.globalAlpha = 1;
}
function drawLoose(ctx, m, o) {
  if (!o) return;
  const S = m.s, cs = Math.cos(o.r) * S, sn = Math.sin(o.r) * S;
  raw(ctx, cs, sn, -sn, cs, m.ox + o.x * S, m.oy + o.y * S);
  block(ctx, 0, -o.h / 2, o.w, o.h, colorOf(o.c), false, Math.min(1, o.h / stage.L.HT));
}

// ---------- 远景条带：每条画在自己的尺度上，镜头拉远时一层套一层地缩进去 ----------
const STRIPS = [['strip_micro', 5], ['strip_desk', 8.6], ['strip_garden', 12.4], ['strip_town', 16.4], ['strip_city', 20.4], ['strip_hills', 23.5], ['strip_range', 26.4], ['strip_clouds', 28.6]];
function drawStrips(ctx, m, z) {
  for (let i = STRIPS.length - 1; i >= 0; i--) {
    const s = Math.pow(2, STRIPS[i][1] - z);
    if (s > 1.95 || s < 0.16) continue;
    const e = sprite(STRIPS[i][0]);
    if (!e) continue;
    const al = smooth(1.95, 1.35, s) * smooth(0.16, 0.3, s);
    drawSprite(ctx, m, STRIPS[i][0], stage.L.cx - stage.camX * 0.5, stage.L.base - 10, e[7] * s, al);
  }
}

const GROUND = [[0, '#e9a672', '#d98d5c'], [8, '#e3b27c', '#cf9660'], [12, '#9fce8b', '#79b677'], [17, '#8cc48a', '#66a676'], [21, '#7a86b8', '#5d679f'], [24, '#4f8f8c', '#3b7478'], [27, '#8fa6d8', '#6d86c2'], [30, '#5f8fd8', '#3f6cc0'], [36, '#4d8fd8', '#3a72c4']];
const gc = GROUND.map(e => [e[0], hex(e[1]), hex(e[2])]);
function hex(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
const mix = (a, b, t) => 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' + Math.round(a[2] + (b[2] - a[2]) * t) + ')';
let gA = '', gB = '', gZ = -1;
function drawGround(ctx, m, z, view) {
  const L = stage.L, q = Math.round(z * 24), vl = view.left - 40, vr = view.right + 40, vb = view.bottom + 40;
  if (q !== gZ) {                            // 颜色只在镜头动的时候重算
    gZ = q; let i = 0;
    while (i < gc.length - 2 && z >= gc[i + 1][0]) i++;
    const t = smooth(gc[i][0], gc[i + 1][0], z);
    gA = mix(gc[i][1], gc[i + 1][1], t); gB = mix(gc[i][2], gc[i + 1][2], t);
  }
  base(ctx, m);
  const Rpx = L.HT * Math.pow(2, EARTH_R_K - z);
  if (Rpx > 9000) {
    ctx.fillStyle = gA; ctx.fillRect(vl, L.base - 24, vr - vl, vb - L.base + 30);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(vl, L.base - 24, vr - vl, 3);
    ctx.fillStyle = gB;
    ctx.beginPath(); ctx.moveTo(vl, L.base + 74); ctx.quadraticCurveTo(200, L.base + 40, 420, L.base + 66); ctx.quadraticCurveTo(600, L.base + 88, vr, L.base + 52);
    ctx.lineTo(vr, vb + 2); ctx.lineTo(vl, vb + 2); ctx.fill();
    const e = sprite('grain');
    if (e && stage.quality > 0.4) ctx.drawImage(imageOf(e), e[1], e[2], e[3], e[4], vl, L.base - 24, vr - vl, vb - L.base + 26);
    return;
  }
  // 地面弯成地球
  const cy = L.base + Rpx - 4, x = L.cx - stage.camX;
  const globe = smooth(1500, 700, Rpx);
  if (globe < 1) {
    ctx.fillStyle = 'rgba(150,200,255,.16)'; ctx.beginPath(); ctx.arc(x, cy, Rpx + 34, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(170,215,255,.28)'; ctx.beginPath(); ctx.arc(x, cy, Rpx + 14, 0, TAU); ctx.fill();
    ctx.fillStyle = gA; ctx.beginPath(); ctx.arc(x, cy, Rpx, 0, TAU); ctx.fill();
    const e = sprite('grain');
    if (e && stage.quality > 0.4) { ctx.globalAlpha = 1 - globe; ctx.drawImage(imageOf(e), e[1], e[2], e[3], e[4], view.left - 40, L.base + 46, view.right - view.left + 80, view.bottom - L.base); ctx.globalAlpha = 1; }
  }
  if (globe > 0 && Rpx > 3) {
    if (!drawSprite(ctx, m, 'globe', x, cy + Rpx, Rpx * 2, globe, stage.time * 0.02)) { ctx.globalAlpha = globe; ctx.fillStyle = '#4d8fd8'; ctx.beginPath(); ctx.arc(x, cy, Rpx, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  } else if (Rpx <= 3) { ctx.fillStyle = '#9fd0ff'; ctx.beginPath(); ctx.arc(x, cy, 3, 0, TAU); ctx.fill(); }
}

// 前景：压在最下方的一层纸，颜色偏暗，不和主体抢
const FRONTS = [['front_desk', -1, 9.5], ['front_grass', 9.5, 18], ['front_city', 18, 25], ['front_cloud', 25, 35], ['front_nebula', 38.6, 57.5], ['front_dust', 57.5, 76.5], ['front_arm', 76.5, 92.5], ['front_web', 92.5, 200]];
function drawFront(ctx, m, z, view) {
  for (const [id, a, b] of FRONTS) {
    const al = smooth(a - 0.5, a + 0.6, z) * (1 - smooth(b - 0.5, b + 0.6, z));
    if (al <= 0) continue;
    const e = sprite(id);
    if (!e) continue;
    const k = (view.right - view.left + 90) / (760 * e[7] / 340), h = e[7] * k;
    const y = Math.max(view.bottom - h, stage.L.base + 96) + h + (1 - al) * 120 + Math.min(20, stage.shake);
    drawSprite(ctx, m, id, (view.left + view.right) / 2 - clamp(stage.camX * 0.25, -22, 22), y, h, al);
  }
}

const STARS = Array.from({ length: 46 }, (_, i) => ({ x: (i * 197.3 + 31) % 760 - 20, y: (i * 331.7 + 77) % 1040, v: 0.6 + i % 5 * 0.23, a: i % 4 === 0 ? 0.95 : 0.55, r: i % 9 === 0 ? 3.4 : i % 4 === 0 ? 2.3 : 1.4 }));
function drawStars(ctx, m, z, view) {
  const al = smooth(27, 31, z);
  if (al <= 0) return;
  base(ctx, m);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < STARS.length; i++) {
    const s = STARS[i];
    ctx.globalAlpha = al * s.a * (0.45 + 0.55 * Math.abs(Math.sin(stage.time * s.v + i)));
    ctx.fillRect(s.x - s.r, view.top + s.y - s.r, s.r * 2, s.r * 2);
  }
  const low = smooth(36.6, 39, z);           // 地球缩小以后，脚下也是星空
  if (low > 0) for (let i = 0; i < 26; i++) {
    const s = STARS[i];
    ctx.globalAlpha = low * s.a * (0.4 + 0.5 * Math.abs(Math.sin(stage.time * s.v + i * 2)));
    ctx.fillRect(748 - s.x - s.r, view.top + 1000 + s.y * 0.62 - s.r, s.r * 2, s.r * 2);
  }
  ctx.globalAlpha = 1;
}

function drawLandmarks(ctx, m, z, view) {
  const L = stage.L, half = R.W0 / 2;
  for (let i = STANDING.length - 1; i >= 0; i--) {
    const o = STANDING[i], h = L.HT * Math.pow(2, o.k - z);
    if (h < 5 || h > 1700) continue;
    const near = 20 + half + h * 0.16;
    const w = h * o.ar;
    const x = L.cx - stage.camX * 0.8 + o.side * (near + w / 2);
    const vis = (Math.min(view.right, x + w / 2) - Math.max(view.left, x - w / 2)) / w;
    const al = smooth(5, 16, h) * smooth(1700, 1300, h) * smooth(0.26, 0.5, vis);
    if (al <= 0) continue;
    if (drawSprite(ctx, m, o.id, x, L.base - 4, h, al)) continue;
    base(ctx, m); ctx.globalAlpha = al * 0.55; ctx.fillStyle = '#8a93b8'; ctx.fillRect(x - w / 2, L.base - h, w, h); ctx.globalAlpha = 1;
  }
}

function drawFloaters(ctx, m, z) {
  const L = stage.L, ov = stage.result ? Math.min(1, Math.max(0, stage.overT / 0.4)) * 120 : 0;      // 结算多了两行字，让开的范围也往下伸
  for (const o of FLOATING) {
    const y = yOf(o.k);
    if (y < -260 || y > L.base - 26) continue;
    const near = smooth(L.base - 26, L.base - 170, y);
    const hudward = smooth(stage.capY + 190 + ov, stage.capY + 20 + ov, y);      // 经过大数字时让到两边、退到后面，不和字抢
    const x = L.cx + o.side * (o.dx * (0.55 + 0.45 * near) + hudward * 120) + Math.sin(stage.time * 0.7 + o.k) * 9;
    const h = o.size * (0.25 + 0.75 * near);
    const bob = Math.sin(stage.time * 1.3 + o.k * 2) * 7;
    if (drawSprite(ctx, m, o.id, x, y + bob, h, smooth(L.base - 26, L.base - 90, y) * (1 - 0.6 * hudward), Math.sin(stage.time * 0.8 + o.k) * 0.05)) continue;
    base(ctx, m); ctx.globalAlpha = 0.6; ctx.fillStyle = '#dfe6ff'; ctx.fillRect(x - h / 2, y - h / 2 + bob, h, h); ctx.globalAlpha = 1;
  }
  if (stage.moonAway < 1) {
    const u = stage.moonAway, e = u * u * u, top = L.base - 150, r = 112 * (1 - 0.7 * u);
    const x = L.cx + Math.sin(stage.time * 0.7) * 5, y = (stage.capY + 44 + top) / 2 - 20 + Math.sin(stage.time * 1.1) * 6 - e * 900 + Math.sin(u * 3.14) * 26 * (1 - u);
    if (!drawSprite(ctx, m, 'moonS', x, y + r, r * 2, 1, Math.sin(stage.time * 0.5) * 0.05)) { base(ctx, m); ctx.fillStyle = '#ffe6ae'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  }
  // 月球：真实距离换算的位置，大小放大过（真实比例下只有几个像素）
  const my = yOf(MOON_K);
  if (my > -330 && z > 37) {
    const hold = stage.moonHold * stage.moonHold * (3 - 2 * stage.moonHold);      // 登月那一刻：整个月亮稳稳坐在塔顶
    const passed = smooth(42, 46, z), r = 132 * (1 - 0.72 * passed) + 26 * hold;
    const touch = stage.moonHit;
    const x = L.cx + (1 - smooth(39.6, 41.6, z)) * 120 + Math.sin(stage.time * 60) * touch * 8 - passed * 170;
    const y0 = my - r * 0.25 * (1 - passed), y = y0 + (yOf(stage.scrub ? stage.sz : stage.vn) - r * 0.86 - y0) * hold - touch * touch * 26;
    if (!drawSprite(ctx, m, 'moon', x, y + r, r * 2, smooth(L.base, L.base - 60, my), Math.sin(stage.time * 0.3) * 0.04)) {
      base(ctx, m); ctx.fillStyle = '#ffe9b8'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  }
}

// 大目标：塔后面转起来的纸光芒
function drawRays(ctx, m) {
  const b = stage.banner;
  if (!b || b.big < 2) return;
  const u = 1 - stage.bannerT / stage.bannerMax, a = smooth(0, 0.1, u) * (1 - smooth(0.7, 1, u));
  if (a <= 0) return;
  base(ctx, m);
  const x = xOf(g.x), y = yOf(stage.vn - 0.3), r0 = 900 * (0.5 + 0.5 * smooth(0, 0.2, u)), t = stage.time * 0.35;
  ctx.globalAlpha = a * (b.big === 3 ? 0.42 : 0.28);
  ctx.fillStyle = stage.z > 19.4 ? '#ffe39a' : '#fffbe8';
  ctx.beginPath();
  for (let i = 0; i < 14; i++) { const p = t + i * TAU / 14; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(p) * r0, y + Math.sin(p) * r0); ctx.lineTo(x + Math.cos(p + 0.2) * r0, y + Math.sin(p + 0.2) * r0); }
  ctx.fill(); ctx.globalAlpha = 1;
}

// 终点：宇宙像一盏纸雕灯箱，在塔后面一层层亮起来
function drawFinale(ctx, m) {
  if (stage.vn < R.END || stage.scrub || stage.rewind > 0) return;
  const u = clamp((stage.overT - 0.15) / 0.9, 0, 1), L = stage.L;
  if (u <= 0) return;
  const e = 1 - Math.pow(1 - u, 3), h = Math.min(560, (L.base - stage.capY - 70) * 0.98) * (0.3 + 0.7 * e) * (1 + 0.04 * Math.sin(u * 3.14));
  drawSprite(ctx, m, 'universe', L.cx, L.base + 26 - Math.min(560, (L.base - stage.capY - 70) * 0.98) / 2, h, Math.min(1, u * 3), (1 - e) * -0.9 + stage.time * 0.03);
}
function drawImpact(ctx, m) {
  base(ctx, m);
  if (stage.beam > 0) {
    const u = stage.beam, w = stage.beamW * (1 + (1 - u) * (stage.beamKind ? 0.9 : 0.25)), y = yOf(stage.vn - 1);
    ctx.globalAlpha = u * (stage.beamKind ? 0.95 : 0.5);
    ctx.fillStyle = stage.beamKind === 2 ? '#ffd45a' : '#ffffff';
    const hh = (stage.beamKind ? 9 : 5) * u;
    ctx.fillRect(stage.beamX - w / 2, y - hh / 2, w, hh);
    ctx.globalAlpha = 1;
  }
  if (stage.ring > 0) {
    const u = 1 - stage.ring, y = yOf(stage.vn - 0.4), w = stage.beamW + 40 + u * 190, h = 70 + u * 170;
    ctx.globalAlpha = stage.ring * stage.ring * 0.7;
    ctx.strokeStyle = stage.beamKind === 2 ? '#ffd45a' : '#ffffff'; ctx.lineWidth = 10 * stage.ring + 1;
    const l = stage.beamX - w / 2 + DX / 2, t = y - h / 2, r = 26 + u * 30;
    ctx.beginPath(); ctx.moveTo(l + r, t); ctx.arcTo(l + w, t, l + w, t + h, r); ctx.arcTo(l + w, t + h, l, t + h, r); ctx.arcTo(l, t + h, l, t, r); ctx.arcTo(l, t, l + w, t, r); ctx.closePath(); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

// ---------- 文字 ----------
export const inkAt = z => z < 19.4 ? '#3b2b45' : '#fffaf0';
// 字体串和字宽都缓存：数字没变就不重新量
const fonts = []; let widths = new Map(), fontKey = '';
function setFont(ctx, size, font) {
  if (font !== fontKey) { fontKey = font; fonts.length = 0; widths.clear(); }
  const n = size > 40 ? Math.round(size / 4) * 4 : Math.round(size);     // 大字按 4 像素一档：跳动时字形能命中缓存
  ctx.font = fonts[n] || (fonts[n] = '900 ' + n + 'px ' + font);
  return n;
}
function widthOf(ctx, str, size, font) {
  if (font !== fontKey) setFont(ctx, 100, font);
  let w = widths.get(str);
  if (w === undefined) { setFont(ctx, 100, font); w = ctx.measureText(str).width; if (widths.size > 300) widths.clear(); widths.set(str, w); }
  return w * size / 100;
}
function text(ctx, str, x, y, size, color, font, align) {
  const n = setFont(ctx, size, font);
  ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  if (stage.z >= 19.4 || color === '#ffffff' || color === '#fff3c4') { ctx.strokeStyle = 'rgba(38,20,64,.55)'; ctx.lineWidth = Math.max(5, n * 0.14); }
  else { ctx.strokeStyle = 'rgba(255,250,236,.6)'; ctx.lineWidth = Math.max(4, n * 0.1); }
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
const fit = (ctx, str, size, max, font) => Math.min(size, size * max / widthOf(ctx, str, size, font));
// 首屏那句话：第一次来讲玩法，再来就提醒你上回到了哪
const greet = b => b < 2 ? '一张纸，对折 42 次就能到月球' : b < R.MOON ? '最高 ' + b + ' 折，离月球还差 ' + (R.MOON - b) + ' 折' : b < R.END ? '最高 ' + b + ' 折，离尽头还差 ' + (R.END - b) + ' 折' : '你折完过整个宇宙';
let sayAt = NaN, sayStr = '';
function saying(n) { const key = n || -1 - stage.best; if (key !== sayAt) { sayAt = key; sayStr = n === 0 ? greet(stage.best) : '第 ' + n + ' 折 · ' + caption(n); } return sayStr; }
function drawHud(ctx, m, app, hud) {
  const z = stage.z, L = stage.L, ink = inkAt(z), cx = hud.cx;
  base(ctx, m);
  const over = g.phase === 'over' && !stage.scrub;
  const mv = measure(over ? stage.vn : Math.max(0, stage.show)), num = mv[0], unit = mv[1];
  const k = 1 + 0.16 * stage.pulse * stage.pulse;
  const size = hud.num * k, us = hud.num * 0.42;
  const nw = widthOf(ctx, num, size, app.font), uw = widthOf(ctx, unit, us, app.font), tot = nw + 10 + uw;
  text(ctx, num, cx - tot / 2, hud.numY, size, ink, app.font, 'left');
  text(ctx, unit, cx - tot / 2 + nw + 10, hud.numY + size * 0.17, us, ink, app.font, 'left');
  if (!over) {
    ctx.globalAlpha = 0.86;
    const say = saying(stage.scrub ? Math.max(0, Math.floor(stage.sz + 0.02)) : Math.min(stage.vn, Math.max(0, Math.floor(stage.show + 0.3))));      // 数字滚到了，名字才换
    text(ctx, say, cx, hud.capY, fit(ctx, say, hud.cap, hud.capW, app.font), ink, app.font);
    ctx.globalAlpha = 1;
  }
  if (stage.labelT > 0 && stage.label && !over) {
    const u = 1 - stage.labelT / 0.9, pop = u < 0.12 ? 0.6 + u / 0.12 * 0.5 : 1.1 - Math.min(0.1, (u - 0.12) * 0.6);
    ctx.globalAlpha = Math.min(1, stage.labelT * 4);
const ly = Math.max(yOf(stage.vn) + 96, stage.L.base - stage.L.HT * 0.52) - u * 20;      // 贴在塔身上：不进飘纸和塔顶之间的判定区
    text(ctx, stage.label, stage.labelX, ly, 46 * pop, '#ffffff', app.font);
    if (stage.labelSub) text(ctx, stage.labelSub, stage.labelX, ly + 46, 32 * pop, '#fff3c4', app.font);
    ctx.globalAlpha = 1;
  }
}

// 越过大目标：塔脚下面展开一条纸缎带，判定区里不放任何东西
function drawBanner(ctx, m, app, hud) {
  const b = stage.banner;
  if (!b || (g.phase === 'over' && b.big < 3)) return;
  const u = 1 - stage.bannerT / stage.bannerMax, t = u * stage.bannerMax;
  const pop = t < 0.3 ? 1 - Math.exp(-t * 16) * Math.cos(t * 26) : 1, out = 1 - smooth(0.86, 1, u);
  const line = b.line || '', fs = b.big === 3 ? 44 : b.big === 2 ? 40 : 36;
  const str = b.title || '超过' + b.name, h = line ? fs + 62 : fs + 34;
  base(ctx, m);
  const w = (Math.max(widthOf(ctx, str, fs, app.font), line ? widthOf(ctx, line, 28, app.font) : 0) + 76) * pop, x = hud.cx, y = stage.L.base + 28 + h / 2 + (1 - out) * 30, l = x - w / 2, r = x + w / 2, t0 = y - h / 2, b0 = y + h / 2;
  ctx.globalAlpha = Math.min(1, t * 12) * out;
  const main = b.big === 3 ? '#f7b637' : b.big === 2 ? '#e8503f' : '#2f9c8d', dark = b.big === 3 ? '#c9821b' : b.big === 2 ? '#b03328' : '#1f7469';
  ctx.fillStyle = 'rgba(40,20,50,.25)'; ctx.fillRect(l + 5, t0 + 9, w, h);
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.moveTo(l + 14, t0 + 14); ctx.lineTo(l - 32, t0 + 14); ctx.lineTo(l - 15, y + 14); ctx.lineTo(l - 32, b0 + 12); ctx.lineTo(l + 14, b0 + 12); ctx.fill();
  ctx.beginPath(); ctx.moveTo(r - 14, t0 + 14); ctx.lineTo(r + 32, t0 + 14); ctx.lineTo(r + 15, y + 14); ctx.lineTo(r + 32, b0 + 12); ctx.lineTo(r - 14, b0 + 12); ctx.fill();
  ctx.fillStyle = main; ctx.fillRect(l, t0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(l, t0, w, 3);
  if (pop > 0.6) {
    const ink = b.big === 3 ? '#4a2a10' : '#fffaf0';
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    setFont(ctx, fs, app.font); ctx.fillText(str, x, line ? t0 + 14 + fs / 2 : y + 2);
    if (line) { setFont(ctx, 28, app.font); ctx.fillText(line, x, b0 - 25); }
  }
  ctx.globalAlpha = 1;
}

function drawResult(ctx, m, app, hud) {
  if (g.phase !== 'over' || !stage.result || stage.scrub || stage.queue > 0 || (stage.banner && stage.banner.big === 3)) return;
  const r = stage.result, u = smooth(0.1, 0.45, stage.overT), ink = inkAt(stage.z);
  base(ctx, m);
  ctx.globalAlpha = u;
  const said = '第 ' + r.n + ' 折 · ' + caption(r.n);
  text(ctx, said, hud.cx, hud.capY, fit(ctx, said, hud.cap * 1.12, hud.capW, app.font), ink, app.font);
  const hot = ink === '#fffaf0' ? '#ffd873' : '#e0452f';
  const gap = r.prevBest - r.n;
  if (r.record && r.n > 1) text(ctx, '新纪录', hud.cx, hud.capY + 58, 44 * (1 + 0.05 * Math.sin(stage.time * 7)), hot, app.font);
  else if (r.prevBest) text(ctx, gap > 0 ? '离你的纪录还差 ' + gap + ' 折' : '追平了你的纪录', hud.cx, hud.capY + 62, 36, ink, app.font);
  // 离纪录还远就先追纪录；破了纪录再告诉他下一站
  if (r.goal && gap <= 0) text(ctx, (r.left <= 3 ? '只差 ' + r.left + ' 折，就' : '再折 ' + r.left + ' 次，就') + (r.goal.want || '超过' + r.goal.name), hud.cx, hud.capY + 108, 34, ink, app.font);
  ctx.globalAlpha = 1;
}

function drawHint(ctx, m) {
  if (stage.hint < 0.02 || g.phase === 'over' || stage.scrub) return;
  const d = Math.abs(R.offset(g));
  const press = 1 - smooth(8, 90, d);        // 快对齐时手指按下去
  topPoint(tp);
  const x = tp.x + g.w / 2 - 66 + (1 - press) * 24, y = tp.y - 22 + (1 - press) * 20;     // 指尖从右下方点到纸边
  if (press > 0.05) { base(ctx, m); ctx.globalAlpha = stage.hint * press * 0.7; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, 12 + press * 24, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  if (drawSprite(ctx, m, 'hand', x + 94, y + 86, 128 * (1 - press * 0.06), stage.hint * 0.96, -0.8)) return;
  base(ctx, m); ctx.globalAlpha = stage.hint * 0.7; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 30 - press * 5, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
}

// 详情页：告诉玩家可以拖着翻看；拖到头时说一句为什么
export function drawScrubTip(ctx, app, hud, y) {
  const busy = g.phase === 'play' || stage.rewind > 0 || (g.phase === 'over' && stage.overT < 0.7);
  if (busy) return;
  const atEnd = stage.scrub && stage.sz > scrubLimit() - 0.3 && scrubLimit() < R.END;
  if (stage.scrubbed && !atEnd && !(stage.scrub && !stage.drag && Math.abs(stage.szV) < 0.3)) return;
  base(ctx, app.mat);
  text(ctx, atEnd ? '再远，要自己折过去' : stage.scrub ? '点一下，自己折一次' : '上下拖动，翻看每一折有多高', hud.cx, y, 32, inkAt(stage.z), app.font);
}

// 详情页：到过的站。跨局积攒，一局点亮不完
export function drawStations(ctx, app, hud, y) {
  if (g.phase === 'play' || stage.rewind > 0 || stage.banner || (g.phase === 'over' && stage.overT < 0.7)) return;
  base(ctx, app.mat);
  const gapX = Math.min(40, (hud.capW - 30) / (GOALS.length - 1)), x0 = hud.cx - gapX * (GOALS.length - 1) / 2, at = stage.scrub ? Math.floor(stage.sz + 0.02) : -1;
  let got = 0;
  for (let i = 0; i < GOALS.length; i++) {
    const on = stage.best >= GOALS[i].n, x = x0 + i * gapX, q = (on ? 15 : 11) * (at === GOALS[i].n ? 1.5 : 1);
    if (on) got++;
    ctx.fillStyle = 'rgba(40,20,50,.35)'; star(ctx, x + 1.5, y + 2.5, q);
    ctx.fillStyle = on ? '#ffd25e' : 'rgba(255,250,240,.75)'; star(ctx, x, y, q);
  }
  if (got !== gotAt) { gotAt = got; gotStr = '到过 ' + got + ' / ' + GOALS.length + ' 站'; }
  text(ctx, gotStr, hud.cx, y + 40, 28, inkAt(stage.z), app.font);
}
let gotAt = -1, gotStr = '';
function star(ctx, x, y, q) {
  ctx.beginPath(); ctx.moveTo(x, y - q);
  for (let i = 1; i < 10; i++) { const a = -1.5708 + i * 0.62832, k = i & 1 ? q * 0.5 : q; ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  ctx.closePath(); ctx.fill();
}

const mm = { s: 1, ox: 0, oy: 0 };
export function render(ctx, app, hud) {
  const cw = app.canvas.width, ch = app.canvas.height, z = stage.z, view = app.view;
  const m = mm; m.s = app.mat.s; m.ox = app.mat.ox + stage.shakeX * app.mat.s; m.oy = app.mat.oy + stage.shakeY * app.mat.s;
  drawSky(ctx, cw, ch, z);
  drawStars(ctx, m, z, view);
  if (z > 36) drawFloaters(ctx, m, z);
  drawStrips(ctx, m, z);
  drawGround(ctx, m, z, view);
  if (z <= 36) drawFloaters(ctx, m, z);
  drawLandmarks(ctx, m, z, view);
  drawRays(ctx, m);
  drawFinale(ctx, m);
  drawCut(ctx, m, stage.cut);                // 裁下来的画在塔后面，不挡接下来要判断的那一叠
  drawTower(ctx, m);
  drawLoose(ctx, m, stage.fallen);
  drawFloating(ctx, m);
  drawImpact(ctx, m);
  drawFront(ctx, m, z, view);
  P.draw(ctx, m, FX);
  m.ox = app.mat.ox; m.oy = app.mat.oy;      // 文字不跟着震，始终好读
  drawHud(ctx, m, app, hud);
  drawBanner(ctx, m, app, hud);
  drawResult(ctx, m, app, hud);
  drawHint(ctx, m);
}
