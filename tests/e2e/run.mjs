// MyCampusCircle · A8 端到端测试运行器（零第三方依赖）
//
// 用法：
//   node tests/e2e/run.mjs
//
// 行为（严格对应 AGENT_TASK §4.1）：
//   1. 使用固定端口 4100、独立临时 MCC_DATA_DIR、开启演示机器人(MCC_DEMO_BOT=1)
//      启动工程根目录下的 server.js，绝不写入工程 data/；
//   2. 轮询 GET /api/v1/health 直到服务就绪（最长 30s）；
//   3. 按 docs/04 的 E2E-1…E2E-8 顺序依次执行 8 个测试文件；
//   4. 汇总每个文件的通过/失败与耗时，失败时打印错误与响应定位信息；
//   5. 无论成功失败：终止服务子进程并删除临时数据目录；
//   6. 任一文件失败则以退出码 1 结束（可直接作为合并门禁）。
//
// 调试开关（非交付要求，默认行为不变）：
//   MCC_E2E_BASE=http://127.0.0.1:4100  复用已启动的服务，跳过自动拉起与清理。

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(HERE, '..', '..');
const SERVER_JS = path.join(PROJECT_ROOT, 'server.js');
const PORT = Number(process.env.MCC_E2E_PORT || 4100);
const BASE = process.env.MCC_E2E_BASE || `http://127.0.0.1:${PORT}`;
const EXTERNAL_BASE = Boolean(process.env.MCC_E2E_BASE);

const TEST_FILES = [
  'mcc-auth.test.mjs',      // E2E-1 认证门槛、学生认证与隐私
  'mcc-plaza.test.mjs',     // E2E-2 广场/搜索/发布/审核/互动通知
  'mcc-wish.test.mjs',      // E2E-3 心愿与心愿匹配
  'mcc-chat.test.mjs',      // E2E-4 会话复用/三类消息/机器人回复/未读
  'mcc-exchange.test.mjs',  // E2E-4/5 交换状态机、机器人推进、越权
  'mcc-thanks.test.mjs',    // E2E-6 感谢、纪念册、公开故事
  'mcc-admin.test.mjs',     // E2E-7 管理端审核/下架/举报/异常
  'mcc-guard.test.mjs',     // E2E-8 安全/越权/幂等/隐私
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(msg) {
  console.log(msg);
}

/** 轮询健康检查。 */
async function waitForHealth(base, timeoutMs = 30000) {
  const start = Date.now();
  let lastErr = '';
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${base}/api/v1/health`);
      if (res.ok) {
        const j = await res.json();
        if (j && j.ok && j.data && j.data.ok) return j.data;
        lastErr = `health 信封异常：${JSON.stringify(j).slice(0, 200)}`;
      } else {
        lastErr = `HTTP ${res.status}`;
      }
    } catch (e) {
      lastErr = e.message;
    }
    await sleep(250);
  }
  throw new Error(`服务在 ${timeoutMs}ms 内未通过健康检查（${base}）。最后错误：${lastErr}`);
}

function removeTempDir(dir) {
  if (!dir || !dir.startsWith(os.tmpdir())) return; // 安全守卫：只清理系统临时目录
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 });
  } catch (e) {
    console.warn(`  ! 临时数据目录清理失败（可手动删除）：${dir} · ${e.message}`);
  }
}

async function main() {
  log('================================================================');
  log(' MyCampusCircle · A8 端到端验收套件');
  log(` 工程根目录 : ${PROJECT_ROOT}`);
  log(` 目标地址   : ${BASE}`);
  log(` 运行模式   : ${EXTERNAL_BASE ? '复用外部服务（MCC_E2E_BASE）' : '自动拉起临时服务'}`);
  log('================================================================');

  let child = null;
  let dataDir = null;
  const serverLogs = [];

  if (!EXTERNAL_BASE) {
    if (!fs.existsSync(SERVER_JS)) {
      console.error(`✗ 找不到服务入口：${SERVER_JS}`);
      process.exit(2);
    }
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcc-e2e-'));
    log(` 临时数据目录: ${dataDir}（不会写入工程 data/）`);

    const env = {
      ...process.env,
      MCC_HOST: '127.0.0.1',
      MCC_PORT: String(PORT),
      MCC_DATA_DIR: dataDir,
      MCC_DEMO_BOT: '1',
      MCC_ADMIN_PASSWORD: process.env.MCC_ADMIN_PASSWORD || 'nanshan2026',
    };

    child = spawn(process.execPath, [SERVER_JS], {
      cwd: PROJECT_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    child.stdout.on('data', (b) => {
      const s = b.toString();
      serverLogs.push(s);
      if (serverLogs.join('').length > 20000) serverLogs.shift();
      process.stdout.write(`  [server] ${s}`);
    });
    child.stderr.on('data', (b) => {
      const s = b.toString();
      serverLogs.push(s);
      if (serverLogs.join('').length > 20000) serverLogs.shift();
      process.stderr.write(`  [server:err] ${s}`);
    });
    child.on('exit', (code, signal) => {
      if (code !== 0 && code !== null) {
        console.error(`  [server] 子进程提前退出 code=${code} signal=${signal}`);
      }
    });

    try {
      const health = await waitForHealth(BASE);
      log(` ✓ 服务就绪：baseline=${health.baseline || '?'} users=${health.stats?.users} items=${health.stats?.items} exchanges=${health.stats?.exchanges} demoBot=${health.demoBot}`);
    } catch (e) {
      console.error(`✗ ${e.message}`);
      console.error('---- 服务日志尾部 ----');
      console.error(serverLogs.join('').slice(-4000) || '(无输出)');
      if (child) child.kill();
      removeTempDir(dataDir);
      process.exit(1);
    }
  } else {
    await waitForHealth(BASE);
    log(' ✓ 外部服务健康检查通过');
  }

  // 跨文件共享的运行期状态（如 exchange 套件产出的已完成交换单，供 thanks 套件复用）
  const state = {
    startedAt: new Date().toISOString(),
    base: BASE,
    completedExchangeId: null,
    thanksContext: null,
  };

  const results = [];
  let passedFiles = 0;
  let failedFiles = 0;

  for (const file of TEST_FILES) {
    const fileUrl = pathToFileURL(path.join(HERE, file)).href;
    const started = Date.now();
    log('\n----------------------------------------------------------------');
    log(`▶ ${file}`);
    try {
      const mod = await import(fileUrl);
      const fn = mod.default;
      if (typeof fn !== 'function') throw new Error(`${file} 必须 default export 一个 async 函数`);
      await fn(state);
      const ms = Date.now() - started;
      results.push({ file, ok: true, ms });
      passedFiles += 1;
      log(`✓ PASS ${file} (${ms}ms)`);
    } catch (e) {
      const ms = Date.now() - started;
      results.push({ file, ok: false, ms, error: e });
      failedFiles += 1;
      console.error(`✗ FAIL ${file} (${ms}ms)`);
      console.error(`  ${e && e.stack ? e.stack.split('\n').slice(0, 6).join('\n  ') : e}`);
    }
  }

  log('\n================================================================');
  log(' 汇总');
  log('----------------------------------------------------------------');
  for (const r of results) {
    log(` ${r.ok ? '✓' : '✗'} ${r.file.padEnd(28)} ${String(r.ms).padStart(6)}ms${r.ok ? '' : '  — ' + String(r.error && r.error.message ? r.error.message : r.error).split('\n')[0].slice(0, 160)}`);
  }
  log('----------------------------------------------------------------');
  log(` 文件：${TEST_FILES.length}  通过：${passedFiles}  失败：${failedFiles}`);
  log('================================================================');

  // 清理：先停服务（store 收到终止信号会 flush），再删除临时目录。
  if (child) {
    try {
      child.kill('SIGTERM');
    } catch {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
    }
    await sleep(400);
    if (!child.killed) {
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
    }
  }
  if (!EXTERNAL_BASE) removeTempDir(dataDir);

  process.exitCode = failedFiles === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error('运行器发生未捕获错误：', e);
  process.exit(1);
});
