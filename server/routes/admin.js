'use strict';

/**
 * OWNER: A7 — 管理后台路由
 * 导出 routes 数组，由 server/router.js 自动装配。
 * 除 POST /admin/login 外，其余 /api/v1/admin/* 均由 router 校验 x-mcc-admin。
 * 返回值即契约 data 结构，统一由 router 包成 { ok, data }。
 */

const adminDomain = require('../domain/admin');

const P = '/api/v1/admin';

module.exports = [
  {
    method: 'POST',
    path: `${P}/login`,
    handler: (ctx) => adminDomain.login(ctx.body),
  },
  {
    method: 'GET',
    path: `${P}/overview`,
    handler: () => adminDomain.overview(),
  },
  {
    method: 'GET',
    path: `${P}/verifications`,
    handler: (ctx) => adminDomain.listVerifications(ctx.query),
  },
  {
    method: 'POST',
    path: `${P}/verifications/:userId/review`,
    handler: (ctx) =>
      adminDomain.reviewVerification(ctx.params.userId, ctx.body, ctx.admin && ctx.admin.name),
  },
  {
    method: 'GET',
    path: `${P}/items`,
    handler: (ctx) => adminDomain.listItems(ctx.query),
  },
  {
    method: 'POST',
    path: `${P}/items/:id/review`,
    handler: (ctx) =>
      adminDomain.reviewItem(ctx.params.id, ctx.body, ctx.admin && ctx.admin.name),
  },
  {
    method: 'GET',
    path: `${P}/reports`,
    handler: (ctx) => adminDomain.listReports(ctx.query),
  },
  {
    method: 'POST',
    path: `${P}/reports/:id/resolve`,
    handler: (ctx) =>
      adminDomain.resolveReport(ctx.params.id, ctx.body, ctx.admin && ctx.admin.name),
  },
  {
    method: 'GET',
    path: `${P}/exchanges`,
    handler: (ctx) => adminDomain.listExchanges(ctx.query),
  },
  {
    method: 'POST',
    path: `${P}/exchanges/:id/resolve`,
    handler: (ctx) =>
      adminDomain.resolveExchange(ctx.params.id, ctx.body, ctx.admin && ctx.admin.name),
  },
  {
    method: 'POST',
    path: `${P}/reseed`,
    handler: (ctx) => adminDomain.reseed(ctx.admin && ctx.admin.name),
  },
];
