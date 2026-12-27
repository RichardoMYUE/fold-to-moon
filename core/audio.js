// 声音：只播放包内预先做好的 MP3。一条音效合集按时间切片，三段同速同调的配乐随高度叠化。
// 第一次点按之后才发声；切到后台就停。
import { SFX, LOOP } from './sfx-map.js';

const PRE = 0.15;                        // 配乐文件开头多录的一截
const NOTES = 12;
const BGM = ['ground', 'sky', 'space'];
let ac = null, master = null, musicBus = null, shift = 0;
const buffers = {}, loading = {}, tracks = {};
let unlocked = false, paused = false, level = 0, noteBase = 0, lastSlam = 0, voices = 0;

function context() {
  if (ac) return ac;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  ac = typeof dy !== 'undefined' && typeof dy.getAudioContext === 'function' ? dy.getAudioContext() : Ctor ? new Ctor() : null;
  if (!ac) return null;
  master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
  musicBus = ac.createGain(); musicBus.gain.value = 0.62; musicBus.connect(master);
  return ac;
}

const files = {};
function fetchFile(name) {
  return files[name] || (files[name] = fetch('assets/' + name + '.mp3').then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.arrayBuffer(); }).catch(e => { delete files[name]; throw e; }));
}
function decode(name) {
  if (buffers[name] || loading[name] || !context()) return loading[name] || Promise.resolve();
  return loading[name] = fetchFile(name).then(b => ac.decodeAudioData(b.slice(0))).then(buf => {
    buffers[name] = buf;
    if (name === 'sfx') {                // 各家解码器开头多出来的空白不一样长，用 0.05 秒处的标记对齐
      const d = buf.getChannelData(0), n = Math.min(d.length, buf.sampleRate * 0.4 | 0);
      for (let i = 0; i < n; i++) if (Math.abs(d[i]) > 0.2) { shift = Math.max(0, i / buf.sampleRate - 0.05); break; }
    }
  }).catch(e => console.warn('[audio] 加载失败', name, e)).then(() => { delete loading[name]; });
}

function clip(name, { gain = 1, rate = 1, delay = 0 } = {}) {
  const buf = buffers.sfx, c = SFX[name];
  if (!buf || !c || paused || !unlocked || voices > 18) return;
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain;
  s.connect(g); g.connect(master);
  voices++;
  s.onended = () => { voices--; s.disconnect(); g.disconnect(); };
  s.start(ac.currentTime + delay, c[0] + shift, c[1]);
}

function startTrack(name) {
  if (tracks[name] || !buffers[name]) return;
  const s = ac.createBufferSource(), g = ac.createGain();
  s.buffer = buffers[name]; s.loop = true; s.loopStart = PRE + shift; s.loopEnd = PRE + shift + LOOP;
  g.gain.value = 0;
  s.connect(g); g.connect(musicBus);
  // 三段共用一个节拍原点，叠化时拍子对得上
  if (!startTrack.t0) startTrack.t0 = ac.currentTime + 0.05;
  const at = Math.max(ac.currentTime + 0.02, startTrack.t0);
  s.start(at, PRE + shift + ((at - startTrack.t0) % LOOP));
  tracks[name] = { s, g, v: 0 };
}
const want = { ground: 1, sky: 0, space: 0 };
let bus = 0.62, duckTo = 1, duckT = 0, ease = 2;
function mix(speed) {
  if (!ac || !unlocked) return;
  ease = speed;
  const up = (a, b) => Math.max(0, Math.min(1, (level - a) / (b - a)));
  want.space = up(29, 33); want.sky = up(15, 19) * (1 - want.space); want.ground = 1 - up(15, 19);
  for (const k of BGM) if (want[k] > 0 && !tracks[k]) { if (buffers[k]) startTrack(k); else if (!loading[k] && buffers.sfx) decode(k).then(() => mix(1.6)); }
}

export const audio = {
  // 首屏之后把文件先取回来，第一次点按时就能立刻解码
  load() { fetchFile('sfx').then(() => fetchFile('ground')).catch(() => {}); },
  unlock() {
    if (!context()) return;
    if (ac.state === 'suspended' && !paused) ac.resume();
    if (unlocked) return;
    unlocked = true;
    decode('sfx').then(() => mix(2));
  },
  pause() { paused = true; if (ac && ac.state === 'running') ac.suspend(); },
  resume() { paused = false; if (ac && unlocked && ac.state === 'suspended') ac.resume(); },
  // 音量淡入淡出：每帧直接写 .value，真机上不依赖调度方法
  update(dt) {
    if (!ac || !unlocked || paused) return;
    if (duckT > 0) duckT -= dt;
    const target = 0.62 * (duckT > 0 ? duckTo : 1);
    if (Math.abs(target - bus) > 0.002) { bus += (target - bus) * Math.min(1, dt * (duckT > 0 ? 18 : 2.4)); musicBus.gain.value = bus; }
    for (let i = 0; i < BGM.length; i++) {
      const t = tracks[BGM[i]], w = want[BGM[i]];
      if (t && Math.abs(t.v - w) > 0.002) { t.v += (w - t.v) * Math.min(1, dt * ease); t.g.gain.value = t.v; }
    }
  },
  // 高度变了：换配乐。只在跨折时调用，不必每帧来
  music(n) { if (n === level) return; level = n; mix(n < 2 ? 4 : 1.4); },
  // 完美：连续几次就升几个音；一拍多折时余下几折继续往上爬
  note(streak, gain) { noteBase = streak <= NOTES ? streak - 1 : 5 + (streak - NOTES - 1) % 5; clip('note' + noteBase, { gain: 0.95 }); void gain; },
  play(name, v) {
    switch (name) {
      case 'press': return clip('pick' + (Math.random() * 2 | 0), { rate: 0.94 + Math.random() * 0.12 });
      case 'slam': { lastSlam ^= 1; const w = v < 10 ? 0 : v < 26 ? 1 : 2; return clip('slam' + w + lastSlam, { rate: 0.96 + Math.random() * 0.08 }); }
      case 'fold': noteBase = noteBase < NOTES - 1 ? noteBase + 1 : 7;      // 爬到顶就折回来再爬，最高档也有起伏
        clip('snap' + v % 3, { rate: 0.95 + Math.random() * 0.12 }); return clip('note' + noteBase, { gain: 0.6 });
      case 'cut': return clip('rip' + (Math.random() * 2 | 0), { rate: 0.92 + Math.random() * 0.16, gain: 0.85 });
      case 'tick': return clip('tick' + (v % 4), { gain: 0.8 });
      case 'fail': noteBase = 0; duck(0.25, 0.9); return clip('fail');
      case 'moon': duck(0.2, 2.6); return clip('moon');
      case 'big': duck(0.45, 1.1); return clip('big', { gain: 0.9 });
      case 'gold': case 'goal': case 'record': case 'rewind': return clip(name, { gain: 0.9 });
    }
  },
};
function duck(to, hold) { duckTo = to; duckT = hold; }
