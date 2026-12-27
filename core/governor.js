// 画质调节：连续掉帧时先减粒子，再降渲染分辨率。只动表现，规则时钟和判定不受影响。
const LEVELS = [{ q: 1, dpr: 2 }, { q: 0.6, dpr: 2 }, { q: 0.45, dpr: 1.5 }, { q: 0.3, dpr: 1.15 }];
export function createGovernor() {
  let level = 0, n = 0, slow = 0, busy = 0;
  return {
    get maxDpr() { return LEVELS[level].dpr; },
    get quality() { return LEVELS[level].q; },
    get level() { return level; },
    // 每 45 帧看一次；返回 true 表示档位变了
    sample(gap, cost) {
      if (gap > 250) return false;                       // 切后台回来的那一帧不算
      n++; if (gap > 22) slow++; busy += cost;
      if (n < 45) return false;
      const bad = slow / n > 0.3 || busy / n > 13;
      n = 0; slow = 0; busy = 0;
      if (bad && level < LEVELS.length - 1) { level++; return true; }
      return false;
    },
  };
}
