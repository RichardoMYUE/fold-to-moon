// 详情页：同一局接着玩，手指一落下就拍。没在折的时候，上下拖动可以翻看从一张纸到月球的每一折。
import { game } from '../core/rules.js';
import { stage, input, startScrub, moveScrub, endScrub, resetStage } from '../core/stage.js';
import { render as draw, drawScrubTip, drawStations } from '../core/draw.js';
import { drawAgain } from '../core/tag.js';

const DRAG = 14;

export function createScene() {
  let app = null, press = null, tipY = 0;
  const hud = { cx: 360, numY: 300, capY: 376, num: 104, cap: 34 };
  function layout() {
    const s = app.safe, band = app.centeredBand(s.top, s.top + 180);
    hud.cx = band.cx; hud.capW = band.width; hud.num = Math.min(104, band.width / 4.6); hud.cap = Math.min(34, band.width / 14.5);
    hud.numY = s.top + 64; hud.capY = hud.numY + 82;
    const L = stage.L;
    stage.capY = hud.capY;
    L.cx = (app.view.left + app.view.right) / 2;
    L.base = s.bottom - 246; tipY = L.base + 146;
    L.HT = Math.max(150, Math.min(330, (L.base - hud.capY - 74) / 2.5));
  }
  function drop() { if (press && press.drag) endScrub(); input.cancel(); game.sticky = false; press = null; }
  return {
    mount(a) { app = a; press = null; layout(); },
    unmount() { drop(); if (stage.scrub) resetStage(false); app = null; },
    onLayout() { layout(); },
    cancelPress() { drop(); },
    onPointer(type, p, e) {
      if (type === 'pointerdown') {
        if (press || !app.isPointInteractive(p)) return;
        const free = game.phase !== 'play';                      // 没在折：可能是点，也可能是拖
        press = { id: e.pointerId, y0: p.y, y: p.y, x0: p.x, t: e.timeStamp, free, drag: false, held: false };
        if (stage.scrub) { startScrub(); return; }
        if (game.phase === 'over') return;
        game.sticky = free;
        press.held = input.hold();
        if (!free && press.held) input.release();
        return;
      }
      if (!press || e.pointerId !== press.id) return;
      if (type === 'pointermove') {
        if (!press.free) return;
        if (!press.drag && Math.abs(p.y - press.y0) > DRAG) {
          if (press.held) { input.cancel(); game.sticky = false; press.held = false; }
          press.drag = startScrub(); press.y = p.y; press.t = e.timeStamp;
          return;
        }
        if (press.drag) { moveScrub(p.y - press.y, Math.min(0.1, (e.timeStamp - press.t) / 1000)); press.y = p.y; press.t = e.timeStamp; }
        return;
      }
      const pr = press; press = null; game.sticky = false;
      if (pr.drag) { if (e.timeStamp - pr.t > 90) stage.szV = 0; endScrub(); return; }
      if (stage.scrub) { endScrub(); if (type === 'pointerup') input.leaveScrub(); return; }
      if (type === 'pointercancel') { input.cancel(); return; }
      if (game.phase === 'over') input.restart(); else if (pr.held) input.release();
    },
    render(ctx) {
      draw(ctx, app, hud);
      if (game.phase === 'over' && !stage.scrub && !stage.banner) drawAgain(ctx, app, hud);
      drawScrubTip(ctx, app, hud, tipY);
      drawStations(ctx, app, hud, tipY + 50);
    },
  };
}
