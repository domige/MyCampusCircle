// MyCampusCircle · 基线冒烟测试（A0）
// 用法：npm run smoke
// 行为：用临时数据目录启动服务，请求 /api/v1/health，校验基线可用后退出。

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PORT = 3999;
const dataDir = mkdtempSync(path.join(tmpdir(), 'mcc-smoke-'));
const root = path.resolve(import.meta.dirname, '..');

const server = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, MCC_PORT: String(PORT), MCC_HOST: '127.0.0.1', MCC_DATA_DIR: dataDir },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let output = '';
server.stdout.on('data', (d) => {
  output += d.toString();
});
server.stderr.on('data', (d) => {
  output += d.toString();
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForHealth() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/api/v1/health`);
      if (res.ok) return res.json();
    } catch (err) {
      // not ready
    }
    await sleep(150);
  }
  throw new Error('服务未在预期时间内启动');
}

let failed = false;
try {
  const json = await waitForHealth();
  if (!json.ok || json.data.app !== 'MyCampusCircle') throw new Error('健康检查返回不符合契约');
  if (!json.data.stats || typeof json.data.stats.users !== 'number') {
    throw new Error('健康检查缺少 stats');
  }
  const home = await fetch(`http://127.0.0.1:${PORT}/`);
  const html = await home.text();
  if (!html.includes('MyCampusCircle')) throw new Error('首页未正确返回');
  console.log('✓ 基线冒烟测试通过：health / 静态首页 / 种子数据加载');
} catch (err) {
  failed = true;
  console.error('✗ 基线冒烟测试失败：', err.message);
  console.error(output.slice(-2000));
} finally {
  server.kill('SIGTERM');
  await sleep(200);
  rmSync(dataDir, { recursive: true, force: true });
}

process.exit(failed ? 1 : 0);
