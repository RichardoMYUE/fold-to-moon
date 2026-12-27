// 纸签按钮：和世界同一套纸艺语言
import { base } from './sprites.js';
import { label } from './draw.js';
import { stage, yOf, END_WAIT } from './stage.js';

export const hitTag = (p, r) => r && p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
function shape(ctx, x, y, w, h) {
  const n = 16;
  ctx.beginPath(); ctx.moveTo(x + n, y); ctx.lineTo(x + w - n, y); ctx.lineTo(x + w, y + h / 2); ctx.lineTo(x + w - n, y + h); ctx.lineTo(x + n, y + h); ctx.lineTo(x, y + h / 2); ctx.closePath(); ctx.fill();
}
export function drawTag(ctx, app, r, str, pressed) {
  if (!r) return;
  const d = pressed ? 4 : 0, x = r.x, y = r.y + 8, w = r.width, h = r.height - 20;
  base(ctx, app.mat);
  if (!pressed) { ctx.fillStyle = 'rgba(40,20,50,.22)'; shape(ctx, x + 3, y + 7, w, h); }
  ctx.fillStyle = '#fffaf0'; shape(ctx, x, y + d, w, h);
  label(ctx, str, x + w / 2, y + h / 2 + d + 1, 32, w - 56, '#3b2b45', app.font);
}

// 失败之后的主按钮：点哪儿都能再来，但眼睛得先看到它。放在塔顶和成绩之间，像下一叠等着拍的纸
export function drawAgain(ctx, app, hud) {
  const end = stage.result && stage.result.end, u = Math.min(1, Math.max(0, (stage.overT - (end ? END_WAIT : 0.35)) / 0.22));
  if (u <= 0) return;
  if (end) {                                 // 通关：不挡大图，只在塔脚下轻轻提示一句
    base(ctx, app.mat); ctx.globalAlpha = u * (0.8 + 0.2 * Math.sin(stage.time * 5));
    label(ctx, '点一下，再折一次', hud.cx, stage.L.base + 57, 32, 400, '#fffaf0', app.font); ctx.globalAlpha = 1;
    return;
  }
  const pop = u < 1 ? 1 + 0.25 * Math.sin(u * 3.14) - (1 - u) * 0.4 : 1 + 0.025 * Math.sin(stage.time * 5);
  const top = hud.capY + 150, bot = Math.max(top + 130, yOf(stage.vn) - 30), y = Math.min((top + bot) / 2, top + 190);
  const w = 268 * pop, h = 104 * pop, x = hud.cx - w / 2;
  base(ctx, app.mat);
  ctx.globalAlpha = u;
  ctx.fillStyle = 'rgba(40,20,50,.28)'; shape(ctx, x + 4, y - h / 2 + 10, w, h);
  ctx.fillStyle = '#b03328'; shape(ctx, x, y - h / 2 + 7, w, h);
  ctx.fillStyle = '#ee5a47'; shape(ctx, x, y - h / 2, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(x + 16, y - h / 2, w - 32, 3);
  label(ctx, '再折一次', hud.cx, y + 1, 46 * pop, w - 40, '#fffaf0', app.font);
  ctx.globalAlpha = 1;
}
