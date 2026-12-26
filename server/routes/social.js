'use strict';

/**
 * OWNER: A4 — 好友 / 关注 / 通知路由
 * 契约：docs/03-接口契约.md §3.5；守卫均为 U（需登录，由 server/router.js 统一校验）。
 */

const social = require('../domain/social');

module.exports = [
  {
    method: 'POST',
    path: '/api/v1/users/:id/friend',
    handler: (ctx) => social.addFriend(ctx.user, ctx.params.id),
  },
  {
    method: 'POST',
    path: '/api/v1/users/:id/follow',
    handler: (ctx) => social.toggleFollow(ctx.user, ctx.params.id),
  },
  {
    method: 'GET',
    path: '/api/v1/friends',
    handler: (ctx) => social.friends(ctx.user),
  },
  {
    method: 'GET',
    path: '/api/v1/notifications',
    handler: (ctx) => social.notifications(ctx.user),
  },
  {
    method: 'POST',
    path: '/api/v1/notifications/read',
    handler: (ctx) => social.readNotifications(ctx.user, ctx.body.id),
  },
];
