// 图集：首屏只等第一张小图，其余在 Ready 之后逐张加载。没到之前画面用纸片几何形顶着，不影响玩。
import { ATLAS } from './atlas.js';
const sheets = {};
// 按 1:1 画一小块，逼浏览器在加载时就把整张图解码好，别拖到玩家拍下去的那一帧
let pad = null;
function warm(img) {
  if (!pad) { pad = document.createElement('canvas'); pad.width = pad.height = 4; }
  pad.getContext('2d').drawImage(img, 0, 0, 4, 4, 0, 0, 4, 4);
}
export function loadSheet(name, done) {
  if (sheets[name]) return;
  const img = new Image();
  const rec = sheets[name] = { img, ok: false };
  // 先解码再启用：否则第一次上屏的那一帧要现场解码，正好卡在玩家拍下去的时候
  const enable = () => { warm(img); rec.ok = true; done && done(true); };
  img.onload = () => { if (typeof img.decode === 'function') img.decode().then(enable, enable); else enable(); };
  img.onerror = () => { delete sheets[name]; done && done(false); };
  img.src = 'assets/' + name + '.png';
}
// 分批：折到哪一段，提前几折去取那一段的图；多数人用不到的深空图不占内存和流量
const PLAN = [['land1', 0], ['strips1', 0], ['fronts', 0], ['land2', 0], ['strips2', 6], ['space', 24], ['deep', 36], ['far', 46]];
let planAt = 0, planBusy = false;
export function loadAhead(level, done) {
  if (planBusy || planAt >= PLAN.length || level < PLAN[planAt][1]) return;
  planBusy = true;
  loadSheet(PLAN[planAt][0], ok => {
    planBusy = false;
    if (ok) { planAt++; done && done(); }
    setTimeout(() => loadAhead(level, done), ok ? 60 : 1500);
  });
}
export function sprite(id) {
  const e = ATLAS[id];
  if (!e) return null;
  const s = sheets[e[0]];
  return s && s.ok ? e : null;
}
export const imageOf = e => sheets[e[0]].img;
// 变换缓存：大多数东西都画在同一个坐标系里，没变就不重复设置（实测 setTransform 是每帧最贵的一项）
let bs = NaN, bx = NaN, by = NaN;
export function base(ctx, m) {
  if (m.s === bs && m.ox === bx && m.oy === by) return;
  bs = m.s; bx = m.ox; by = m.oy;
  ctx.setTransform(bs, 0, 0, bs, bx, by);
}
export function raw(ctx, a, b, c, d, e, f) { bs = NaN; ctx.setTransform(a, b, c, d, e, f); }

// 以锚点（通常是底部中心）对齐，把物体高度画成 h
export function drawSprite(ctx, m, id, x, y, h, alpha = 1, rot = 0) {
  const e = sprite(id);
  if (!e) return false;
  if (alpha <= 0.004) return true;
  if (alpha < 1) ctx.globalAlpha = alpha;
  if (rot === 0) {
    const k = h / e[7];
    base(ctx, m);
    ctx.drawImage(sheets[e[0]].img, e[1], e[2], e[3], e[4], x - e[5] * k, y - e[6] * k, e[3] * k, e[4] * k);
  } else {
    const k = m.s * h / e[7], c = Math.cos(rot) * k, n = Math.sin(rot) * k;
    raw(ctx, c, n, -n, c, m.ox + x * m.s, m.oy + y * m.s);
    ctx.drawImage(sheets[e[0]].img, e[1], e[2], e[3], e[4], -e[5], -e[6], e[3], e[4]);
  }
  if (alpha < 1) ctx.globalAlpha = 1;
  return true;
}
