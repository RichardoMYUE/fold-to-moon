/// <reference path="./.dy/dy.d.ts" />
// 入口：画布与坐标、安全区、生命周期、场景切换、首屏 Ready、自适应画质、云存档。玩法在 core/，两个场景在 scenes/。
import { createCloudProgress } from './cloud-progress.js';
import { pointerToCanvasUV } from './pointer-coordinates.js';
import { centeredBand, drawFittedText, isPointInteractive, placeCenteredHitbox, resolveSafeRegions } from './safe-layout.js';
import { createScene as createFeedScene } from './scenes/feed.js';
import { stage, update as updateStage } from './core/stage.js';
import { bakeSky, bakeAll, bakeFace, rebakeFaces } from './core/draw.js';
import { loadSheet, loadAhead } from './core/sprites.js';
import { audio } from './core/audio.js';
import { createGovernor } from './core/governor.js';

const ready = dy.deferFeedReady();
const requestDetail = () => dy.enterDetail();
const W = 720, H = 1560, MIN_HIT = 88;

// ---------- 画布和坐标 ----------
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const mat = { s: 1, ox: 0, oy: 0 };
const view = { left: 0, top: 0, right: W, bottom: H };
const governor = createGovernor();
let dpr = 0;
function applyCanvasSize() {
  const next = Math.min(window.devicePixelRatio || 1, governor.maxDpr);
  const w = Math.max(1, Math.round(window.innerWidth * next)), h = Math.max(1, Math.round(window.innerHeight * next));
  if (dpr === next && canvas.width === w && canvas.height === h) return false;
  dpr = next;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  mat.s = Math.min(w / W, h / H); mat.ox = (w - W * mat.s) / 2; mat.oy = (h - H * mat.s) / 2;
  view.left = -mat.ox / mat.s; view.top = -mat.oy / mat.s; view.right = (w - mat.ox) / mat.s; view.bottom = (h - mat.oy) / mat.s;
  return true;
}
applyCanvasSize();
const ctx = canvas.getContext('2d');

let snapshot = null, wanted = 'feed', regions = null, font = 'sans-serif';
const toDesign = (x, y) => ({ x: (x * dpr - mat.ox) / mat.s, y: (y * dpr - mat.oy) / mat.s });
const designRect = r => { const a = toDesign(r.left, r.top), b = toDesign(r.right, r.bottom); return { left: a.x, top: a.y, right: b.x, bottom: b.y }; };
function computeRegions() {
  return resolveSafeRegions({ ...view }, snapshot, wanted, { transformRect: designRect, fallbackBounds: { left: 0, top: 0, right: W, bottom: H } });
}
function pointerToDesign(e) {
  const p = pointerToCanvasUV(e, canvas);
  return p && { x: (p.x * canvas.width - mat.ox) / mat.s, y: (p.y * canvas.height - mat.oy) / mat.s };
}

// ---------- 进度：最高折数，跨次保存在云档 ----------
const cloud = createCloudProgress(() => ({ best: stage.best }), rec => {
  if (!Number.isSafeInteger(rec?.best) || rec.best < 0 || rec.best > 103) throw new Error('无效的进度');
  if (rec.best > stage.best) { stage.best = rec.best; if (stage.vn === 0) stage.best0 = rec.best; invalidate(); }
});
stage.onBest = () => cloud.changed();                                      // 每次刷新都排队保存，模板里 3 秒内合并成一次写入

let lastBuzz = 0;
stage.vibrate = kind => {
  const now = performance.now();
  if (now - lastBuzz < 70) return;
  lastBuzz = now;
  if (kind === 'long' && typeof dy.vibrateLong === 'function') dy.vibrateLong({});
  else if (typeof dy.vibrateShort === 'function') dy.vibrateShort({});
};

const app = {
  W, H, canvas, mat, view,
  get font() { return font; },
  get safe() { return regions.safe; },
  get hasSnapshot() { return !!snapshot; },
  centeredBand: (a, b) => centeredBand(a, b, regions),
  placeCenteredHitbox: spec => placeCenteredHitbox({ minHeight: MIN_HIT, hardMinWidth: MIN_HIT, ...spec }, regions),
  isPointInteractive: p => isPointInteractive(p, regions, snapshot, wanted),
  drawFittedText, invalidate,
};

// ---------- 场景 ----------
const loadDetailModule = () => import('./scenes/detail.js');
const loaded = { feed: createFeedScene };
let active = null, activeName = '', switching = null, loadFailed = false;
let readyCalled = false, detailPreloaded = false, paused = true, last = 0, frameId = null;

function prefetchDetail() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch(err => { detailPreloaded = false; console.warn('[scene] 详情分包预加载失败', err); });
}
function render() {
  if (paused) return;
  if (active) { active.render(ctx); return; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#fbdcb4'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (wanted !== 'detail') return;
  ctx.setTransform(mat.s, 0, 0, mat.s, mat.ox, mat.oy);
  ctx.fillStyle = '#3b2b45'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '900 34px ' + font;
  ctx.fillText(loadFailed ? '没加载出来，点一下重试' : '正在展开…', W / 2, H * 0.6);
}
function markReady() {
  if (readyCalled || paused || !active || activeName !== wanted) return;
  readyCalled = true;
  ready();
  setTimeout(afterReady, 0);
}
// 首屏之后再做的事：字体、其余图集、声音、云档、详情分包，逐个来，不挤在一帧
function afterReady() {
  loadFont().catch(err => console.warn('[font] 字体加载失败', err));
  void cloud.start();
  stage.onLevel = n => loadAhead(n, invalidate);
  stage.onLevel(0);
  setTimeout(() => { audio.load(); prefetchDetail(); }, 350);
}
function switchScene(name) {
  if (name !== wanted) { active?.cancelPress?.(); loadFailed = false; }
  wanted = name;
  regions = computeRegions();
  if (switching || name === activeName || loadFailed) return;
  if (loaded[name]) {
    active?.unmount();
    active = loaded[name](); activeName = name;
    active.mount(app); render(); markReady(); invalidate();
    return;
  }
  if (active) { active.unmount(); active = null; activeName = ''; render(); }
  switching = loadDetailModule()
    .then(mod => { loaded[name] = mod.createScene; })
    .catch(err => { console.warn('[scene] 加载失败', name, err); if (wanted === name) { loadFailed = true; invalidate(); } })
    .then(() => { switching = null; switchScene(wanted); });
}
function relayout() {
  regions = computeRegions();
  if (active) { active.onLayout?.(); render(); markReady(); }
}

// ---------- 输入 ----------
let entering = false;
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvas.addEventListener(type, e => {
    const p = pointerToDesign(e);
    if (paused || !p) return;
    if (type === 'pointerdown') audio.unlock();
    if (loadFailed && wanted === 'detail' && type === 'pointerup') { loadFailed = false; switchScene(wanted); invalidate(); return; }
    if (!active || activeName !== wanted) return;
    if (active.onPointer(type, p, e) === 'enter-detail' && activeName === 'feed' && !entering) {
      entering = true;
      requestDetail().catch(err => console.warn('[scene] 进入详情失败', err)).finally(() => { entering = false; });
    }
    if (type !== 'pointermove') invalidate();
  });
}

// ---------- 主循环 ----------
function invalidate() {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}
function frame(now) {
  frameId = null;
  if (paused) return;
  const raw = (now - last) / 1000;
  const dt = Math.min(0.05, Math.max(0, raw));
  last = now;
  const t0 = performance.now();
  active?.update?.(dt);
  updateStage(dt);
  render();
  markReady();
  bakeAll();
  if (governor.sample(raw * 1000, performance.now() - t0)) { stage.quality = governor.quality; if (applyCanvasSize()) relayout(); }
  if (frameId === null) frameId = requestAnimationFrame(frame);
}

async function loadFont() {
  const path = 'fonts/Fold-Black.ttf';
  let family = dy.loadFont?.(path);
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace('FoldBlack', 'url(' + path + ')').load();
    document.fonts.add(face); family = face.family;
  }
  if (family) { font = JSON.stringify(family); invalidate(); }
}

// ---------- 启动 ----------
if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
bakeSky(); bakeFace(0); bakeFace(1);
loadSheet('moon0', () => invalidate());
loadSheet('first', ok => { if (ok) rebakeFaces(); invalidate(); });
const safeSub = dy.watchSafeArea(next => { snapshot = next; applyCanvasSize(); relayout(); });
window.addEventListener('resize', () => { const changed = applyCanvasSize(); if (!safeSub?.supportsChanges) snapshot = dy.refreshSafeArea(); if (changed || snapshot) relayout(); });
window.addEventListener('pagehide', e => { if (!(e && e.persisted)) safeSub?.unsubscribe(); });
dy.onLifecycleChange(state => {
  paused = !state.visible;
  if (paused) {
    active?.cancelPress?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null; audio.pause();
    return;
  }
  audio.resume();
  if (state.type === 'show') void cloud.start();
  switchScene(state.scene ?? 'feed');
  if (readyCalled && state.type === 'show') setTimeout(prefetchDetail, 0);
  invalidate();
});
