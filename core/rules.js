// 《对折到月球》规则核心：不碰画布、不碰声音，浏览器和 Node（机器人试玩）跑的是同一份。
// 一次点按 = 把飘着的那叠纸拍下去对折。对齐误差会被裁掉，厚度翻倍。

export const W0 = 300;          // 初始纸宽（设计像素）
export const MIN_W = 14;        // 窄到这个程度就撑不住了
export const SWING = 236;       // 飘动幅度
export const SLAM = 0.085;      // 从点按到拍实的时间（秒）
export const HOLD = 0.07;       // 捏住多久自动拍下
export const HOLD_FEED = 0.15;  // Feed 里多等一会儿，用来认出滑动翻页；比人的反应时间短，来不及看清再反悔
export const REARM = 0.10;      // 拍实后多久接受下一次点按（只防误触，不考手速）
export const MOON = 42;
export const END = 103;         // 可观测宇宙
export const CHAIN = 0.24;      // 一拍多折时，整串最多拍这么久；拍完塔停稳了才发下一叠
export const GIFT_AT = [8, 13, 19, 23, 27, 30, 32, 37];      // 越过大站送一截纸宽，和 world.js 的大目标对齐
export const GIFT = 20;
const FAIR = 0.017;             // 完美窗口折算成时间，前后各不低于 17 毫秒（合起来两帧多），不变成抽奖

const lerp = (a, b, t) => a + (b - a) * (t < 0 ? 0 : t > 1 ? 1 : t);

export const game = {
  phase: 'idle',                // idle 还没点第一下；play 进行中；over 这一局结束
  n: 0,                         // 已对折次数
  taps: 0,
  w: W0, x: 0,                  // 最上面一叠的宽度与中心
  t: 0,                         // 当前飘动的纸的时钟，拍实那一刻归零
  dir: 1,
  slam: -1,                     // >=0 时正在拍下去
  hitX: 0,                      // 点按那一刻纸相对塔顶的偏移
  held: -1,                     // >=0：手指刚按下，纸被捏住（预备动作），抬手（或 70 毫秒后，看 sticky）拍下去
  holdMax: HOLD,
  sticky: false,                // 抬手才拍：只用在详情页开局，要排除拖动翻看
  streak: 0, bestStreak: 0,
  gold: false,                  // 稀有：金箔纸
  phi: 0,                       // 入场位置：每叠纸从不同的地方飘出来，不能闭着眼按节拍点
  windy: false,
  clock: 0,
  assist: 0,                    // 连续早早失败时变宽容，0..3
  shortRuns: 0,
  runs: 0,
  learned: false,               // 已经自己点中过两次
  idleFor: 0,                   // 多久没操作了，提示手势用
  seedless: Math.random,
};

// 难度：每一段只多一个新东西。速度只有小幅变化，难度主要来自节奏和参照物的变化。
const tuned = { T: 0, P: 0 };                                                   // 每帧要问好几次，复用同一个对象
export function tune(n, g = game) {
  let T, P;
  if (n < 8) { T = lerp(3.1, 2.6, n / 8); P = lerp(26, 20, n / 8); }            // 桌面：引入
  else if (n < 15) { T = lerp(2.6, 2.4, (n - 8) / 7); P = 18; }                 // 房间：每叠入场的位置不一样了
  else if (n < 24) { T = 2.35; P = 17; }                                        // 城市：阵风
  else if (n < 31) { T = lerp(2.4, 2.3, (n - 24) / 7); P = 16; }                // 高空：塔自己会晃
  else if (n < MOON) { T = lerp(2.35, 2.15, (n - 31) / 11); P = 15; }           // 太空：失重翻转 + 前面的全部
  else { T = Math.max(1.5, 2.0 - (n - MOON) * 0.011); P = 12; }                 // 月球之外：检验极限
  const ease = 1 + 0.09 * g.assist;
  const heat = g.streak >= 7 ? 0.93 : 1;                                        // 一直完美就再紧一点点
  tuned.T = T * ease * heat;
  tuned.P = Math.max(P, FAIR * SWING * 6.2832 / tuned.T * (g.windy ? 1.48 : 1)) * (1 + 0.14 * g.assist);
  return tuned;
}

export function zoneOf(n) { return n < 8 ? 0 : n < 15 ? 1 : n < 24 ? 2 : n < 31 ? 3 : n < MOON ? 4 : 5; }

// 塔顶自己的晃动（高空开始才有）
export function towerSway(n, clock) {
  if (n < 24) return 0;
  const amp = Math.min(26, 10 + (n - 24) * 3);
  return Math.sin(clock * 1.75) * amp;
}

// 飘着的纸相对中线的位置
export function floatX(g = game) {
  const { T } = tune(g.n, g);
  const u = g.t / T;
  let c = u + g.phi;
  if (u > 1 && g.n >= 8) { const v = Math.min(u, 4) - 1; c += 0.06 * v * v + 0.36 * Math.max(0, u - 4); }      // 一直不拍：纸越飘越急，第一趟最好拍
  const p = c * Math.PI * 2;
  const warped = g.windy ? p - 0.24 * Math.sin(2 * p) : p;                      // 阵风：两端悬停，中间一阵疾走
  return g.dir * SWING * Math.cos(warped);
}

// 离塔顶的偏差：>0 偏右（纸绕着塔的中线飘，塔在高空会自己晃）
export function offset(g = game) { return floatX(g) - towerSway(g.n, g.clock); }

export function perfectWindow(g = game) { return Math.min(tune(g.n, g).P, Math.max(10, g.w * 0.42)); }

export function gainFor(streak, n, gold) {
  let k = 1;
  if (n >= MOON) k += streak >= 4 ? 1 : 0;                                      // 月球之后是高手区：一折一折走
  else if (streak >= 12) k += 3; else if (streak >= 7) k += 2; else if (streak >= 3) k += 1;   // 连续完美：一拍顶几折
  if (gold) k += 3;
  return k;
}
export const chainStep = gain => gain > 1 ? Math.min(0.085, CHAIN / (gain - 1)) : 0;

function deal(g, wait = 0) {
  g.t = -wait;
  g.dir = -g.dir;
  const z = zoneOf(g.n);
  g.windy = z === 2 ? g.taps % 2 === 0 : z >= 4 ? g.taps % 3 === 0 : false;
  g.phi = z === 0 ? 0 : -0.15 + 0.19 * g.seedless();
  g.gold = g.n >= 6 && g.n < END - 4 && g.seedless() < 0.06;
}

export function reset(g = game) {
  g.phase = 'idle'; g.n = 0; g.taps = 0; g.w = W0; g.x = 0; g.slam = -1; g.held = -1; g.streak = 0; g.bestStreak = 0; g.idleFor = 0; g.gold = false;
  g.dir = -1; deal(g);
}

// 按下：登记这一刻的偏差（就是玩家眼睛看到的那一帧），纸先被捏住
export function hold(g = game) {
  if (g.phase === 'over' || g.slam >= 0 || g.held >= 0 || g.t < REARM) return false;
  g.hitX = offset(g);
  g.held = 0;
  g.idleFor = 0;
  return true;
}
export function release(g = game) { if (g.held < 0) return false; g.slam = Math.min(0.04, g.held * 0.4); g.held = -1; return true; }      // 捏着的那点时间算进下坠里，手慢也不觉得拖
export function cancelHold(g = game) { if (g.held > 0) g.t += g.held; g.held = -1; }          // 手指滑走了（在翻页），这一下不算
// 点按一步到位
export function tap(g = game) { return hold(g) && release(g); }

// 拍实：返回发生了什么，画面和声音照着它演
export function land(g = game) {
  const d = g.hitX, ad = Math.abs(d), P = perfectWindow(g);
  const ev = { kind: '', d, cut: 0, cutX: 0, cutW: 0, gain: 0, from: g.n, streak: 0, gold: g.gold, regained: 0, gift: 0, record: false, prevW: g.w, prevX: g.x, closeness: 1 - Math.min(1, ad / g.w) };
  g.slam = -1; g.taps++;
  if (ad <= P) {
    g.streak++;
    g.bestStreak = Math.max(g.bestStreak, g.streak);
    ev.kind = 'perfect';
    ev.exact = ad <= 2.5;
    if (g.streak >= 3) { const w = Math.min(W0, g.w + (g.n >= MOON ? 8 : 12)); ev.regained = w - g.w; g.w = w; }
  } else if (ad >= g.w - 2 || g.w - ad < MIN_W) {
    ev.kind = 'miss';
    g.streak = 0; g.phase = 'over'; g.runs++;
    if (g.n < 11) { g.shortRuns++; if (g.shortRuns >= 2) g.assist = Math.min(3, g.assist + 1); }
    else { g.shortRuns = 0; if (g.n > 20) g.assist = Math.max(0, g.assist - 1); }
    return ev;
  } else {
    ev.kind = ad <= P * 1.9 ? 'near' : 'good';
    g.streak = 0;
    g.w -= ad;
    g.x += d / 2;
    ev.cut = ad; ev.cutW = ad; ev.cutX = d > 0 ? g.x + g.w / 2 + ad / 2 : g.x - g.w / 2 - ad / 2;
  }
  ev.streak = g.streak;
  // 月球是第一站终点：再长的连折也在这里停一下
  ev.gain = Math.min((g.n < MOON ? MOON : END) - g.n, gainFor(g.streak, g.n, g.gold && ev.kind === 'perfect'));
  g.n += ev.gain;
  g.phase = 'play';
  if (g.taps >= 2) g.learned = true;
  if (ev.from < MOON && g.n >= MOON) { ev.moon = true; ev.gift = 60; }
  for (let i = 0; i < GIFT_AT.length; i++) if (ev.from < GIFT_AT[i] && g.n >= GIFT_AT[i]) ev.gift += GIFT;
  if (ev.gift) { const w = Math.min(W0, g.w + ev.gift); ev.gift = w - g.w; g.w = w; }
  if (g.n >= END) { ev.end = true; g.phase = 'over'; g.runs++; }
  deal(g, chainStep(ev.gain) * (ev.gain - 1));
  return ev;
}

// 推进时间。返回拍实事件或 null
export function step(dt, g = game) {
  if (g.phase === 'over') { g.clock += dt; return null; }
  if (g.held < 0 && g.slam < 0) g.clock += dt;
  if (g.slam >= 0) {
    g.slam += dt;
    return g.slam >= SLAM ? land(g) : null;
  }
  if (g.held >= 0) {
    g.held += dt;
    if (g.sticky) { if (g.held > 0.8) cancelHold(g); }                          // 抬手才算；按住太久或抬手丢了，就放开继续飘
    else if (g.held >= g.holdMax) release(g);
    return null;
  }
  g.idleFor += dt;
  // 头两折：快对齐时时间稍微慢一点，新手几乎一定能拍准第一下
  let k = 1;
  if (!g.learned && g.n < 2) { const o = Math.abs(offset(g)); if (o < 60) k = 0.5 + 0.5 * (o / 60); }
  g.t += dt * k;
  if (g.gold && g.t > tune(g.n, g).T * (0.6 - g.phi)) g.gold = false;           // 金箔只亮第一趟：抢，还是等稳了再拍
  return null;
}
