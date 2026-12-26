'use strict';

/**
 * OWNER: A1 — 认证与资料路由
 * 契约：docs/03-接口契约.md §3.2
 * 由 server/router.js 自动装配：导出 routes 数组，handler 返回 data 或抛 ApiError。
 */

const identity = require('../domain/identity');

function rawToken(ctx) {
  return ctx.req.headers['x-mcc-user'];
}

module.exports = [
  {
    method: 'GET',
    path: '/api/v1/auth/demo-accounts',
    handler: () => identity.listDemoAccounts(),
  },
  {
    method: 'POST',
    path: '/api/v1/auth/login',
    handler: (ctx) => identity.login(ctx.body.userId),
  },
  {
    method: 'POST',
    path: '/api/v1/auth/logout',
    handler: (ctx) => identity.logout(rawToken(ctx)),
  },
  {
    method: 'GET',
    path: '/api/v1/me',
    handler: (ctx) => identity.getMe(ctx.user),
  },
  {
    method: 'PATCH',
    path: '/api/v1/me',
    handler: (ctx) => identity.updateMe(ctx.user, ctx.body),
  },
  {
    method: 'GET',
    path: '/api/v1/verification',
    handler: (ctx) => identity.getVerification(ctx.user),
  },
  {
    method: 'POST',
    path: '/api/v1/verification',
    handler: (ctx) => identity.submitVerification(ctx.user, ctx.body),
  },
  {
    method: 'POST',
    path: '/api/v1/me/block',
    handler: (ctx) => identity.setBlock(ctx.user, ctx.body),
  },
  {
    method: 'POST',
    path: '/api/v1/me/deactivate',
    handler: (ctx) => identity.deactivate(ctx.user),
  },
  {
    method: 'GET',
    path: '/api/v1/users/:id',
    handler: (ctx) => identity.profile(ctx.user, ctx.params.id),
  },
];
