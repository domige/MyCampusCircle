'use strict';

/**
 * 健康检查与元信息（A0 独占）。
 * 契约：docs/03-接口契约.md §3.1
 */

const store = require('../lib/store');
const U = require('../lib/util');
const content = require('../domain/content');

const SCHOOL = '南山大学';
const CAMPUSES = ['东校区', '西校区', '北校区'];

function meta(ctx) {
  const me = ctx.user ? U.meView(ctx.user) : null;
  let unread = 0;
  if (ctx.user) {
    const db = store.get();
    unread = (db.notifications || []).filter((n) => n.userId === ctx.user.id && !n.read).length;
  }
  return {
    school: SCHOOL,
    campuses: CAMPUSES,
    categories: content.CATEGORIES,
    palettes: content.PALETTES,
    demoBot: process.env.MCC_DEMO_BOT !== '0',
    me,
    unread,
  };
}

module.exports = [
  {
    method: 'GET',
    path: '/api/v1/health',
    handler: () => ({
      app: 'MyCampusCircle',
      baseline: '1.0.0',
      ok: true,
      stats: store.stats(),
      demoBot: process.env.MCC_DEMO_BOT !== '0',
      time: new Date().toISOString(),
    }),
  },
  {
    method: 'GET',
    path: '/api/v1/meta',
    handler: (ctx) => meta(ctx),
  },
];
