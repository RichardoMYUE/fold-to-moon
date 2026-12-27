// Feed 场景：只认独立单击。点任意空处＝拍下去对折；底部的纸签进详情。
// 手指滑动是在翻页，不算点按：按下时记住对齐的位置、纸先被捏住，抬手或 0.15 秒后拍下去；一滑就放开，不算这一下。
import { game, HOLD, HOLD_FEED } from '../core/rules.js';
import { stage, input } from '../core/stage.js';
import { render as draw } from '../core/draw.js';
import { drawTag, drawAgain, hitTag } from '../core/tag.js';

const SLOP = 9, LONG = 750;

export function createScene() {
  let app = null, press = null;
  const hud = { cx: 360, numY: 300, capY: 372, num: 96, cap: 32 };
  let entry = null;

  function layout() {
    const s = app.safe;
    entry = app.placeCenteredHitbox({ width: 300, height: 88, hardMinWidth: 200, preferredY: s.bottom - 58, bottomGap: 12 });
    const base = entry.y - 76;                    // 纸和入口隔开，手势点在纸上，不会带着人误进详情
    const band = app.centeredBand(s.top, s.top + 170);
    hud.cx = band.cx; hud.capW = band.width; hud.num = Math.min(96, band.width / 4.6); hud.cap = Math.min(32, band.width / 14.5);
    hud.numY = s.top + 58; hud.capY = hud.numY + 76;
    const L = stage.L;
    stage.capY = hud.capY;
    L.cx = (app.view.left + app.view.right) / 2; L.base = base;
    L.HT = Math.max(150, Math.min(286, (base - hud.capY - 66) / 2.5));
  }
  const entryOn = () => game.phase !== 'play' && !stage.banner;          // 缎带展开时先让位
  return {
    mount(a) { app = a; press = null; game.sticky = false; game.holdMax = HOLD_FEED; stage.scrub = false; layout(); },
    unmount() { input.cancel(); game.holdMax = HOLD; press = null; app = null; },
    onLayout() { layout(); },
    cancelPress() { input.cancel(); press = null; },
    onPointer(type, p, e) {
      if (type === 'pointerdown') {
        if (press && e.timeStamp - press.time < LONG) return;
        if (press) input.cancel();
        const onEntry = entryOn() && hitTag(p, entry);
        if (!onEntry && !app.isPointInteractive(p)) return;
        press = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, entry: onEntry, held: false, over: game.phase === 'over' };
        if (!onEntry && !press.over) press.held = input.hold();
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP || type === 'pointercancel') { if (press.held) input.cancel(); press = null; return; }
      if (type !== 'pointerup') return;
      const pr = press; press = null;
      if (e.timeStamp - pr.time > LONG) { input.cancel(); return; }
      if (pr.entry) return hitTag(p, entry) ? 'enter-detail' : undefined;
      if (pr.over) input.restart(); else if (pr.held) input.release();
    },
    render(ctx) {
      draw(ctx, app, hud);
      if (game.phase === 'over' && !stage.banner) drawAgain(ctx, app, hud);
      if (entryOn()) drawTag(ctx, app, entry, game.phase === 'over' ? '去看你折过的尺度' : '展开整个宇宙', press?.entry);
    },
  };
}
