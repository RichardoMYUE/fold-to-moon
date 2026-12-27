// 舞台：把规则核心的事件变成镜头、形变、粒子、声音和震动。Feed 和详情共用同一个舞台，切页时这一局接着玩。
import * as R from './rules.js';
import * as P from './particles.js';
import { audio } from './audio.js';
import { nextGoal, passedGoal } from './world.js';

export const END_WAIT = 3;            // 通关那张大图至少看 3 秒，提示和可点击同时出现
const OPEN = 42;                     // 翻看尺度时，月球以内随便看；再远要自己折过去

const g = R.game;
export const Z0 = 5;                 // 前 5 折镜头不动，亲眼看着纸一倍一倍变厚；之后镜头才拉远
const rnd = (a, b) => a + Math.random() * (b - a);

export const stage = {
  L: { cx: 360, base: 1040, HT: 280 },
  z: Z0, zv: 0, vn: 0, show: 0,                // 镜头（对数尺度）、速度、画面上已经折好的次数
  queue: 0, queueT: 0,               // 一拍多折时，余下几折依次拍下
  camX: 0,
  segs: [],                          // 塔身：每一折一段，{a,b,x,w,c,fold}
  color: 0,                          // 当前飘着的纸的颜色序号
  squash: 0, squashV: 0,             // 塔顶弹性
  hit: 0,                            // 定格剩余时间
  shake: 0, shakeX: 0, shakeY: 0,
  beam: 0, beamKind: 0, beamY: 0, beamX: 0, beamW: 0,     // 折痕处的光
  ring: 0,
  label: '', labelT: 0, labelX: 0, labelSub: '',          // 「完美」之类的短字
  banner: null, bannerT: 0,          // 越过大目标的题字
  cut: null,                         // 被裁掉的那一条
  fallen: null,                      // 没拍上、掉下去的整叠
  step: 0, gift: 0,                  // 连折的间隔；这次越站送了多少纸宽
  slow: 0,                           // 慢动作剩余时间
  rewind: 0,                         // 重开时镜头倒回
  overT: 0,
  result: null,
  pulse: 0,                          // 大数字跳动
  moonHit: 0, moonHold: 0,
  hint: 0,                           // 手势提示透明度
  goldFx: 0,
  scrub: false, sz: 0, szV: 0, drag: false, scrubbed: false,   // 详情页：拖动翻看尺度
  moonAway: 0, capY: 372,            // 首屏那轮月亮被推远的进度；标题下沿
  time: 0,
  best: 0, best0: 0, beat: false,     // 历史最高；这一局开始时的最高；这一局有没有刷新过
  quality: 1,
  onBest: null, onLevel: null, vibrate: null,
};

function pushSeg(level, x, w, grow = 0) {
  const s = stage.segs;
  s.push({ a: level, b: level + 1, x, w, c: stage.color, fold: s.length & 1, grow, gt: 0 });
  stage.color++;
}

export function resetStage(rewind) {
  R.reset(g);
  stage.segs.length = 0;
  stage.color = 1; stage.cheered = false; stage.best0 = stage.best; stage.beat = false;
  audio.music(0);
  stage.vn = 0; stage.queue = 0; stage.zv = 0;
  stage.cut = null; stage.fallen = null; stage.result = null; stage.overT = 0; stage.banner = null; stage.labelT = 0;
  stage.scrub = false; stage.slow = 0; stage.hit = 0; stage.moonHit = 0; stage.moonHold = 0; stage.beam = 0; stage.goldFx = 0;
  if (rewind && stage.z > Z0 + 0.5) { stage.rewind = 1; stage.rewindFrom = stage.z; g.t = -0.3; }
  else { stage.z = Z0; stage.rewind = 0; stage.show = 0; if (rewind) g.t = -0.12; }
}

// 飘着的那叠纸此刻的画面厚度：和整座塔一样厚
export const sheetH = () => Math.max(7, Math.min(stage.L.HT * 1.06, stage.L.HT * Math.pow(2, g.n - stage.z)));      // 封顶：镜头没追上时也不许长到标题里去
// 塔顶 / 任意尺度在画面里的 y
export const yOf = level => stage.L.base - stage.L.HT * Math.pow(2, level - stage.z);
export const xOf = worldX => stage.L.cx + worldX - stage.camX;

function burst(kind, n, x, y, w, power, color, up = 1) {
  n = Math.round(n * stage.quality);
  for (let i = 0; i < n; i++) {
    const s = Math.random() < 0.5 ? -1 : 1;
    const px = x + s * w / 2;
    P.emit(kind, px - s * rnd(-6, w * 0.16), y + rnd(-6, 6), s * rnd(0.25, 1) * power, -rnd(0.1, 0.9) * power * up, kind === P.KIND.SHEET ? rnd(18, 34) : kind === P.KIND.DUST ? rnd(9, 22) : rnd(10, 20), rnd(0.5, 1.15), color < 0 ? 16 + ((Math.random() * 4) | 0) : color);
  }
}

function onLand(ev) {
  const L = stage.L;
  while (stage.queue > 0) foldNext();                  // 手快：上一拍还没折完就先补齐
  stage.lastFrom = ev.from;
  const topY = yOf(stage.vn);
  const heavy = Math.min(1, ev.from / 30);
  if (ev.kind === 'miss') {
    const dirn = Math.sign(ev.d) || 1;
    stage.fallen = { x: xOf(ev.prevX) + ev.d, y: topY - sheetH() / 2, vx: dirn * 90, vy: 60, r: 0, vr: dirn * 1.4, w: ev.prevW, h: sheetH(), c: stage.color, t: 0 };
    stage.overT = 0; stage.banner = null; stage.bannerT = 0; stage.labelT = 0;
    stage.shake = 10;
    const goal = nextGoal(ev.from);
    stage.result = { n: ev.from, record: ev.from > stage.best0, prevBest: stage.best0, goal, left: goal ? goal.n - ev.from : 0 };
    audio.play('fail');
    stage.vibrate && stage.vibrate('long');
    return;
  }
  if (g.n > stage.best) { stage.best = g.n; stage.onBest && stage.onBest(g.n); }      // 边玩边记：中途划走也不丢纪录
  const perfect = ev.kind === 'perfect';
  const seamX = xOf(g.x), seamW = g.w;
  stage.queue = ev.gain; stage.queueX = g.x; stage.queueW = g.w - ev.gift; stage.gift = ev.gift;
  stage.squashV = -(perfect ? 13 : 9) - heavy * 4;
  stage.hit = perfect ? 0.045 : 0.02;
  stage.shake = Math.max(stage.shake, (perfect ? 7 : 4) + heavy * 7);
  stage.beam = 1; stage.beamKind = perfect ? (ev.gold ? 2 : 1) : 0; stage.beamY = topY; stage.beamX = seamX; stage.beamW = seamW;
  stage.pulse = perfect ? 1 : 0.6;
  burst(P.KIND.DUST, perfect ? 10 : 6, seamX, topY, seamW, 420 + heavy * 160, 20, 0.3);
  if (perfect) {
    burst(P.KIND.BIT, 12 + Math.min(18, ev.streak * 2), seamX, topY, seamW, 760 + Math.min(12, ev.streak) * 26, -1, 1.25);
    stage.ring = 1;
    stage.label = ev.gold ? '金箔' : ev.streak >= 3 ? '连续完美 ' + ev.streak : ev.exact ? '分毫不差' : '完美';
    stage.labelSub = ev.gain > 1 ? '一拍 ' + ev.gain + ' 折' : '';
    stage.labelT = 0.9; stage.labelX = seamX;
    audio.note(ev.streak, ev.gain);
    if (ev.gold) { stage.goldFx = 1; burst(P.KIND.SPARK, 34, seamX, topY - 60, seamW, 620, 18, 1.2); audio.play('gold'); }
    if (ev.streak >= 3) burst(P.KIND.SPARK, 5 + ev.streak, seamX, topY, seamW, 480, 21);
    stage.vibrate && stage.vibrate('short');
  } else {
    // 裁下来的一条：以塔肩为支点向外倒，像推倒一块牌子，不往塔里插
    const side = Math.sign(ev.d) || 1;
    stage.cut = { side, x: xOf(ev.cutX) - side * ev.cutW / 2, y: topY, w: ev.cutW, h: sheetH(), vx: side * rnd(230, 300), vy: -60, r: 0, vr: side * rnd(2.6, 3.4), c: stage.color, t: 0 };
    burst(P.KIND.SHEET, 3 + Math.min(9, ev.cut / 9), xOf(ev.cutX), topY - 40, ev.cutW, 260, 1 + (stage.color - 1) % 15);
    stage.label = ev.kind === 'near' ? '就差一点' : ''; stage.labelSub = ''; stage.labelT = ev.kind === 'near' ? 0.6 : 0; stage.labelX = seamX;
    audio.play('cut');
  }
  if (ev.gift >= 6) { if (stage.labelT > 0) stage.labelSub = '纸变宽了'; else { stage.label = '纸变宽了'; stage.labelSub = ''; stage.labelT = 0.9; stage.labelX = seamX; } }
  audio.play('slam', ev.from);
  stage.pendingGoal = passedGoal(ev.from, g.n);
  if (!stage.beat && stage.best0 > 0 && g.n > stage.best0) { stage.beat = true; if (!stage.pendingGoal) stage.pendingGoal = MINE; }      // 越过自己的纪录，当场就告诉你
  stage.step = R.chainStep(ev.gain);
  foldNext();
  if (ev.moon) { stage.slow = 0.6; stage.moonHit = 1; g.t = -1.5; }      // 登月：把画面让给月亮，站稳了再翻出下一叠
  if (ev.end) {
    stage.overT = 0;
    stage.result = { n: g.n, record: g.n > stage.best0, prevBest: stage.best0, goal: null, left: 0, end: true };
  }
}

const MINE = { n: -1, name: '你的纪录', big: 1 };
// 把排队的折数拍下一折
function foldNext() {
  const first = stage.vn === stage.lastFrom;
  const last = stage.queue === 1 ? stage.gift : 0;                 // 越站送的宽度：最后一折先按裁过的样子落下，再当面展开
  pushSeg(stage.vn, stage.queueX, stage.queueW + last, last);
  stage.vn++; stage.queue--; stage.queueT = stage.step;
  audio.music(stage.vn);
  stage.onLevel && stage.onLevel(stage.vn);
  if (!first) { stage.squashV -= 5; stage.shake = Math.max(stage.shake, 7); audio.play('fold', stage.vn); }
  if (stage.queue === 0 && stage.pendingGoal) { celebrate(stage.pendingGoal); stage.pendingGoal = null; }
}

function celebrate(goal) {
  const L = stage.L;
  stage.banner = goal; stage.bannerT = goal.big === 3 ? 2.4 : goal.big === 2 ? 1.6 : 1.2;
  stage.bannerMax = stage.bannerT;
  audio.play(goal.big === 3 ? 'moon' : goal.big === 2 ? 'big' : 'goal');
  stage.shake = Math.max(stage.shake, 6 + goal.big * 5);
  const y = yOf(stage.vn);
  if (goal.big >= 2) { burst(P.KIND.BIT, 30, L.cx, y, g.w, 760, -1, 1.5); burst(P.KIND.SPARK, 16, L.cx, y, g.w, 640, 18, 1.4); stage.vibrate && stage.vibrate('long'); }
  else burst(P.KIND.BIT, 16, L.cx, y, g.w, 560, -1, 1.3);
  if (goal.big === 3) for (let i = 0; i < 40 * stage.quality; i++) P.emit(i & 1 ? P.KIND.SPARK : P.KIND.SHEET, rnd(0, 720), rnd(120, 700), rnd(-60, 60), rnd(-220, 40), rnd(12, 30), rnd(1.2, 2.8), i & 1 ? 18 : 16 + (i % 4));
}

function drift(o, dv, f, grav) {
  if (!o) return;
  const L = stage.L;
  o.t += dv; o.vy += 1500 * grav * dv; o.x += o.vx * dv; o.y += o.vy * dv; o.r += o.vr * dv;
  if (f !== 1) { o.x = L.cx + (o.x - L.cx) * f; o.y = L.base + (o.y - L.base) * f; o.w *= f; o.h *= f; }
}

export function update(dt) {
  audio.update(dt);
  const L = stage.L;
  stage.time += dt;
  let ds = dt;
  if (stage.slow > 0) { stage.slow -= dt; ds = dt * 0.35; }

  // 规则时钟：慢动作时整局一起慢，看到什么就判什么
  const ev = R.step(ds, g);
  if (ev) onLand(ev);

  // 定格只冻画面，不冻操作
  let dv = ds;
  if (stage.hit > 0) { stage.hit -= dt; dv = 0; }

  if (stage.queue > 0 && dv > 0) {
    stage.queueT -= dv;
    if (stage.queueT <= 0) foldNext();
  }

  // 镜头：弹簧追着折数走；重开时一口气倒回
  const z0 = stage.z;
  if (stage.rewind > 0) {
    stage.rewind = Math.max(0, stage.rewind - dt / 0.42);
    const u = stage.rewind;
    stage.z = Z0 + (stage.rewindFrom - Z0) * u * u * (3 - 2 * u);
    stage.show = (stage.z - Z0) / (stage.rewindFrom - Z0) * stage.rewindFrom; stage.zv = 0;
  } else if (stage.scrub) {
    updateScrub(dt);
  } else {
    const w = 14 + 9 * Math.max(0, Math.max(Z0, stage.vn) - stage.z - 1), zeta = 0.86;      // 落后越多追得越快
    const acc = w * w * (Math.max(Z0, stage.vn) - stage.z) - 2 * zeta * w * stage.zv;
    stage.zv += acc * dv; stage.z += stage.zv * dv;
  }
  if (stage.scrub) stage.show = stage.sz; else if (stage.rewind <= 0) stage.show += (stage.vn - stage.show) * Math.min(1, dv * 14);
  if (Math.abs(stage.show - stage.vn) < 0.004) stage.show = stage.vn;
  const f = Math.pow(2, z0 - stage.z);
  if (g.streak >= 3 && g.phase === 'play' && g.slam < 0 && g.t > 0.4 && Math.random() < dt * 22 * stage.quality) {      // 手感正热：飘着的纸拖着火星
    P.emit(P.KIND.SPARK, xOf(g.x) + R.floatX(g) + rnd(-0.5, 0.5) * g.w, yOf(stage.vn) - 60 - Math.random() * sheetH(), rnd(-30, 30), rnd(-20, 60), rnd(6, 13), rnd(0.4, 0.8), 18);
  }
  stage.camX += (g.x - stage.camX) * Math.min(1, dv * 6);

  const lastSeg = stage.segs[stage.segs.length - 1];
  if (lastSeg && lastSeg.grow > 0) { lastSeg.gt += dv; if (lastSeg.gt > 0.55) lastSeg.grow = 0; }

  // 塔顶弹性：欠阻尼弹簧，拍得越重压得越扁
  stage.squashV += (-stage.squash * 620 - stage.squashV * 19) * dv;
  stage.squash += stage.squashV * dv;

  stage.shake *= Math.exp(-dt * 11);
  if (stage.shake < 0.2) stage.shake = 0;
  stage.shakeX = Math.sin(stage.time * 71) * stage.shake; stage.shakeY = Math.cos(stage.time * 83) * stage.shake;
  stage.beam = Math.max(0, stage.beam - dv * 3.6);
  stage.ring = Math.max(0, stage.ring - dv * 2.6);
  stage.pulse = Math.max(0, stage.pulse - dt * 3.4);
  stage.labelT = Math.max(0, stage.labelT - dt);
  stage.goldFx = Math.max(0, stage.goldFx - dt * 1.1);
  stage.moonHit = Math.max(0, stage.moonHit - dt * 0.5);
  stage.moonHold = (stage.scrub ? Math.abs(stage.sz - R.MOON) < 0.3 : stage.vn === R.MOON && g.n === R.MOON && g.t < -0.12) ? Math.min(1, stage.moonHold + dt * 3.2) : Math.max(0, stage.moonHold - dt * 3.6);
  if (stage.bannerT > 0) { stage.bannerT -= dt; if (stage.bannerT <= 0) stage.banner = null; }

  const grav = stage.z < 28 ? 1 : Math.max(0.12, 1 - (stage.z - 28) / 5);     // 越高越失重，纸屑飘得越久
  drift(stage.cut, dv, f, grav); drift(stage.fallen, dv, f, grav);
  if (stage.cut && stage.cut.t > 1.4) stage.cut = null;
  if (stage.fallen && stage.fallen.t > 2.2) stage.fallen = null;
  P.update(dv, f, L.cx, L.base, grav);

  stage.moonAway = g.phase === 'idle' && stage.show < 1 ? Math.max(0, stage.moonAway - dt * 1.6) : Math.min(1, stage.moonAway + dt * 1.25);
  if (g.phase === 'over') {
    stage.overT += dt;
    const r = stage.result;                  // 破了自己的纪录：失败之后马上补一口气
    if (r && r.record && r.n > 1 && !stage.cheered && stage.overT > 0.6) {
      stage.cheered = true;
      if (!r.end) audio.play('record');
      for (let i = 0; i < 44 * stage.quality; i++) P.emit(i & 3 ? P.KIND.BIT : P.KIND.SHEET, rnd(40, 680), rnd(-40, 180), rnd(-80, 80), rnd(20, 220), rnd(12, 26), rnd(1.2, 2.4), 16 + (i % 4));
      stage.vibrate && stage.vibrate('short');
    }
  }
  const wantHint = g.phase === 'idle' && (g.idleFor > (g.learned ? 5 : 1.1)) || (g.phase === 'play' && !g.learned && g.idleFor > 2.2);
  stage.hint += ((wantHint ? 1 : 0) - stage.hint) * Math.min(1, dt * 7);
}

// ---------- 翻看尺度（详情页，没在折的时候） ----------
export const scrubLimit = () => Math.max(OPEN, stage.best, stage.vn);
export function startScrub() {
  if (stage.rewind > 0 || g.phase === 'play') return false;
  if (!stage.scrub) { stage.scrub = true; stage.sz = stage.vn; stage.banner = null; stage.labelT = 0; stage.queue = 0; }
  stage.drag = true; stage.szV = 0; stage.scrubbed = true;
  return true;
}
export function moveScrub(dy, dt) {
  const d = -dy / 104;
  const lim = scrubLimit(), over = stage.sz + d < 0 || stage.sz + d > lim;
  stage.sz += over ? d * 0.25 : d;                       // 到头了：越拉越沉
  if (dt > 0) stage.szV += (d / dt - stage.szV) * 0.4;
}
export function endScrub() { stage.drag = false; stage.szV = Math.max(-26, Math.min(26, stage.szV)); }
function updateScrub(dt) {
  const before = Math.floor(stage.sz + 1e-4), lim = scrubLimit();
  if (!stage.drag) {
    stage.sz += stage.szV * dt; stage.szV *= Math.exp(-dt * 3.4);
    if (stage.sz < 0 || stage.sz > lim) { const t = stage.sz < 0 ? 0 : lim; stage.sz += (t - stage.sz) * Math.min(1, dt * 14); stage.szV *= Math.exp(-dt * 20); }
    else if (Math.abs(stage.szV) < 1.2) { stage.szV *= Math.exp(-dt * 10); stage.sz += (Math.round(stage.sz) - stage.sz) * Math.min(1, dt * 11); }   // 停在整数折上
  }
  const now = Math.floor(stage.sz + 1e-4);
  if (now !== before) { audio.play('tick', now); audio.music(now); stage.onLevel && stage.onLevel(now + 4); if (Math.abs(stage.szV) < 14) stage.vibrate && stage.vibrate('short'); }
  stage.z = Math.max(Z0, stage.sz); stage.zv = 0;
}

export const input = {
  hold() { if (g.phase === 'over' || stage.rewind > 0) return false; const ok = R.hold(g); if (ok) audio.play('press'); return ok; },
  release() { return R.release(g); },
  cancel() { R.cancelHold(g); },
  leaveScrub() { audio.play('rewind'); resetStage(true); },
  canRestart() { return g.phase === 'over' && stage.overT > (stage.result && stage.result.end ? END_WAIT : 0.35); },
  restart() { if (!input.canRestart()) return false; audio.play('rewind'); resetStage(true); return true; },
};

resetStage(false);
