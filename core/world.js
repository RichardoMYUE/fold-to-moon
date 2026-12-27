// 尺度世界：0.1 毫米 × 2^n。所有地标用真实高度换算成「折数」坐标 k = log2(高度 / 0.1 毫米)，
// 画面上的高度 = 塔高 × 2^(k - 镜头)。数字对应的事实见 docs/事实核对.md。

const KM = 1e6;                          // 1 公里 = 1e6 毫米
const LY = 9.4607e18;                    // 1 光年（毫米）
export const levelOf = mm => Math.log2(mm / 0.1);

// 站在地上的地标：side -1 左 / 1 右；ar 是画面里宽高比的估计（贴图没到时占位用）
export const STANDING = [
  ['ant', 2.4, -1, 1.5], ['ladybug', 5, 1, 1.4], ['dice', 16, -1, 1], ['egg', 55, 1, .8], ['mug', 100, -1, 1.1],
  ['pencil', 190, 1, .26], ['cat', 400, -1, .75], ['kid', 1250, 1, .55], ['hoop', 3050, -1, .6], ['giraffe', 5200, 1, .6],
  ['house', 13000, -1, .95], ['temple', 38000, 1, 1.1], ['wheel', 120000, -1, .95], ['eiffel', 330000, 1, .5],
  ['pearl', 468000, -1, .34], ['burj', 828000, 1, .3], ['taishan', 1.533 * KM, -1, 1.8], ['fuji', 3.776 * KM, 1, 2.05], ['everest', 8.849 * KM, -1, 1.6],
].map(([id, mm, side, ar]) => ({ id, k: levelOf(mm), side, ar }));

// 悬在天上的：k 是高度，size 是画面里的大小（设计像素，随镜头只轻微缩放）
export const FLOATING = [
  ['kite', 6200, -1, 96, 214], ['bird', 21000, 1, 74, 236], ['balloon', 900000, 1, 118, 208], ['plane', 11 * KM, -1, 190, 196],
  ['weather', 30 * KM, 1, 110, 230], ['station', 400 * KM, -1, 230, 176], ['astronaut', 520 * KM, 1, 118, 214],
  ['beidou', 21528 * KM, -1, 176, 206], ['geo', 35786 * KM, 1, 130, 226],
  ['cloudB', 1300000, -1, 74, 250], ['cloudA', 2600000, 1, 96, 262], ['cloudB', 5.2 * KM, -1, 80, 236],
  ['sun', 149.6e6 * KM, 1, 250, 190], ['saturn', 1433e6 * KM, -1, 190, 200], ['voyager', 25.7e9 * KM, 1, 170, 210],
  ['nebula', 1344 * LY, -1, 300, 190], ['blackhole', 26700 * LY, 1, 230, 190], ['galaxy', 2.54e6 * LY, -1, 380, 150],
].map(([id, mm, side, size, dx]) => ({ id, k: levelOf(mm), side, size, dx }));

export const MOON_K = levelOf(384400 * KM);
export const EARTH_R_K = levelOf(6371 * KM);

// 到第 n 折时说的话（短，一眼看完）。差得多的只说「超过」，不说「等于」
const CAPTIONS = [
  '一张纸', '两张纸厚', '一张明信片厚', '一张银行卡厚', '差不多一枚硬币', '两枚硬币', '一只瓢虫高', '一根手指宽', '一颗大骰子',
  '一颗鸡蛋', '一个马克杯', '一支铅笔', '一只坐着的猫', '一张餐桌高', '和你差不多高', '一个篮筐', '超过长颈鹿',
  '四层楼', '九层楼', '超过天坛祈年殿', '一整个足球场', '超过天津之眼', '超过埃菲尔铁塔', '超过哈利法塔', '超过泰山', '超过华山',
  '超过富士山', '超过珠穆朗玛峰', '伸进臭氧层', '穿过平流层', '冲出大气层', '飞进太空', '超过中国空间站', '超过哈勃望远镜',
  '比北京到上海还远', '快有月球那么宽', '比横穿中国还长', '比地球还宽', '超过北斗卫星', '能绕地球一圈', '能绕地球两圈半', '离月球只差一折',
  '到月球了',
];
// 月球之后：真实距离。刚越过说「超过 X」，再远就说是它的几倍，数字和名字永远对得上
const FAR = [
  ['月球', 384400 * KM], ['韦布望远镜', 1.5e6 * KM], ['火星', 54.6e6 * KM], ['太阳', 149.6e6 * KM], ['木星', 778e6 * KM], ['土星', 1433e6 * KM], ['天王星', 2.87e9 * KM],
  ['冥王星', 5.9e9 * KM], ['旅行者一号', 25.9e9 * KM], ['一光年', LY], ['比邻星', 4.24 * LY], ['天狼星', 8.6 * LY], ['织女星', 25 * LY], ['北极星', 433 * LY],
  ['猎户座大星云', 1344 * LY], ['银河系中心', 26700 * LY], ['整个银河系', 1e5 * LY], ['大麦哲伦云', 1.63e5 * LY], ['仙女座星系', 2.54e6 * LY],
  ['M87 黑洞', 5.35e7 * LY], ['后发座星系团', 3.2e8 * LY],
];
const farText = [];
for (let n = 43; n <= 103; n++) {
  const mm = 0.1 * Math.pow(2, n);
  let i = 0;
  while (i < FAR.length - 1 && FAR[i + 1][1] <= mm) i++;
  const k = mm / FAR[i][1], q = k >= 100 ? Math.round(k / 10) * 10 : Math.round(k);
  farText[n] = n === 103 ? '装下可观测宇宙' : k < 1.95 ? '超过' + FAR[i][0] : FAR[i][0] + '的 ' + q + ' 倍远';
}
export function caption(n) { return n <= 42 ? CAPTIONS[n] : farText[Math.min(103, n)]; }

// 大目标：越过它们时有专属演出
export const GOALS = [
  { n: 8, name: '七次的传说', title: '打破七次的传说', want: '打破七次的传说', line: '都说纸最多对折 7 次', big: 1 },
  { n: 13, name: '世界纪录', title: '打破世界纪录', want: '打破世界纪录', line: '现实中的纪录是 12 次', big: 2 },
  { n: 19, name: '天坛', big: 1 },
  { n: 23, name: '哈利法塔', line: '世界最高楼', big: 2 },
  { n: 27, name: '珠穆朗玛峰', line: '世界最高峰', big: 2 },
  { n: 30, name: '大气层', line: '欢迎来到太空', big: 2 },
  { n: 32, name: '中国空间站', big: 1 },
  { n: 37, name: '地球直径', big: 1 },
  { n: 42, name: '月球', title: '到月球了！', want: '到月球了', line: '一张纸，对折了 42 次', big: 3 },
  { n: 51, name: '太阳', big: 2 },
  { n: 67, name: '一光年', big: 2 },
  { n: 83, name: '银河系', big: 2 },
  { n: 103, name: '可观测宇宙', title: '装下可观测宇宙', want: '装下可观测宇宙', line: '一张纸，对折了 103 次', big: 3 },
];
export function nextGoal(n) { for (const g of GOALS) if (g.n > n) return g; return null; }
export function passedGoal(from, to) { let hit = null; for (const g of GOALS) if (g.n > from && g.n <= to) hit = g; return hit; }

// 0.1 毫米 × 2^level → [数字, 单位]
const UNITS = [[10, 1, '毫米'], [1000, 10, '厘米'], [KM, 1000, '米'], [1e4 * KM, KM, '公里'], [1e8 * KM, 1e4 * KM, '万公里'], [LY, 1e8 * KM, '亿公里'], [1e4 * LY, LY, '光年'], [1e8 * LY, 1e4 * LY, '万光年'], [Infinity, 1e8 * LY, '亿光年']];
const out = ['', ''];
let lastLevel = -1;
export function measure(level) {
  if (level === lastLevel) return out;
  lastLevel = level;
  const mm = 0.1 * Math.pow(2, level);
  for (const [max, div, unit] of UNITS) {
    if (mm < max) {
      const v = mm / div;
      out[0] = v >= 1000 ? String(Math.round(v)) : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(1);
      out[1] = unit;
      return out;
    }
  }
  return out;
}
