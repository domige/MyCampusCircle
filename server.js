'use strict';

/**
 * MyCampusCircle 服务入口（A0 独占）
 * 零依赖：Node >= 20，直接 `npm start`
 *
 * 环境变量：
 *   MCC_PORT=3000            端口
 *   MCC_HOST=0.0.0.0         监听地址（手机通过局域网 IP 访问时必须 0.0.0.0）
 *   MCC_DATA_DIR=./data      JSON 数据目录
 *   MCC_DEMO_BOT=1           演示机器人开关（0 关闭）
 *   MCC_ADMIN_PASSWORD=...   管理后台口令
 */

const http = require('http');
const path = require('path');
const store = require('./server/lib/store');
const router = require('./server/router');
const httpLib = require('./server/lib/http');

const PORT = Number(process.env.MCC_PORT || 3000);
const HOST = process.env.MCC_HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

store.init();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (url.pathname.startsWith('/api/')) {
    router.tick();
    try {
      const body = req.method === 'GET' || req.method === 'HEAD' ? {} : await httpLib.readJson(req);
      await router.dispatch(req, res, url, body);
    } catch (err) {
      httpLib.fail(res, err);
    }
    return;
  }

  httpLib.serveStatic(req, res, PUBLIC_DIR, url);
});

server.listen(PORT, HOST, () => {
  const addresses = httpLib.listAddresses();
  console.log('');
  console.log('  MyCampusCircle · 基线服务已启动');
  console.log(`  本机：   http://localhost:${PORT}`);
  addresses.forEach((ip) => {
    console.log(`  局域网： http://${ip}:${PORT}   （Android 手机同一 Wi-Fi 可直接访问）`);
  });
  console.log(`  管理端： http://localhost:${PORT}/admin.html`);
  console.log(`  数据：   ${store.stats().file}`);
  console.log(`  演示机器人：${process.env.MCC_DEMO_BOT === '0' ? '关闭' : '开启'}`);
  console.log('');
});

process.on('SIGINT', () => {
  console.log('\n[mcc] 正在退出…');
  process.exit(0);
});
