// 补齐抖音小站的官方文件。它们归抖音所有，没有附开源许可，所以不放在仓库里。
// 先装好抖音小站 CLI，再运行：node setup.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const files = ['douyin-interact-bridge-sdk.js', 'safe-layout.js', 'pointer-coordinates.js', 'cloud-progress.js', '.dy/dy.d.ts'];
const here = import.meta.dirname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaozhan-'));
try {
  const r = spawnSync('douyin-interact-bridge-cli', ['template', tmp, '--name', 'setup', '--json'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    console.error('没能运行 douyin-interact-bridge-cli，请先安装抖音小站 CLI。\n' + (r.error?.message || r.stderr || r.stdout));
    process.exitCode = 1;
  } else {
    for (const f of files) {
      const to = path.join(here, f);
      if (fs.existsSync(to)) { console.log('已有', f); continue; }
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(path.join(tmp, f), to);
      console.log('补上', f);
    }
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
