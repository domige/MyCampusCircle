// MyCampusCircle · 重置演示数据（A0）
// 用法：npm run seed
// 会把 data/mycampuscircle.json 重置为种子数据（请先停止服务）。

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const store = require('../server/lib/store.js');

store.init();
store.reset();
console.log('✓ 演示数据已重置');
console.log(store.stats());
