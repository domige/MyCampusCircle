'use strict';

/**
 * OWNER: A3 — 交换单、感谢卡、纪念册与演示机器人 tick 路由
 * 守卫：列表/详情/纪念册/bot tick = 登录；发起、动作、感谢 = 已认证（domain 内 requireVerified）
 */

const exchange = require('../domain/exchange');
const automation = require('../domain/automation');

module.exports = [
  {
    method: 'GET',
    path: '/api/v1/exchanges',
    handler: (ctx) => exchange.listExchanges(ctx.user, ctx.query),
  },
  {
    method: 'POST',
    path: '/api/v1/exchanges',
    handler: (ctx) => exchange.createExchange(ctx.user, ctx.body || {}),
  },
  {
    method: 'GET',
    path: '/api/v1/exchanges/:id',
    handler: (ctx) => exchange.getExchange(ctx.user, ctx.params.id),
  },
  {
    method: 'POST',
    path: '/api/v1/exchanges/:id/actions',
    handler: (ctx) => exchange.act(ctx.user, ctx.params.id, ctx.body || {}),
  },
  {
    method: 'POST',
    path: '/api/v1/exchanges/:id/feedback',
    handler: (ctx) => exchange.submitFeedback(ctx.user, ctx.params.id, ctx.body || {}),
  },
  {
    method: 'GET',
    path: '/api/v1/memories',
    handler: (ctx) => exchange.memories(ctx.user),
  },
  {
    method: 'POST',
    path: '/api/v1/bot/tick',
    handler: () => ({ ticked: automation.flushDue() }),
  },
];
