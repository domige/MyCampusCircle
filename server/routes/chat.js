'use strict';

/**
 * OWNER: A3 — 会话路由
 * 守卫：列表/详情/已读/免打扰 = 登录；进入聊天、发消息 = 已认证（domain 内 requireVerified）
 */

const chat = require('../domain/chat');

module.exports = [
  {
    method: 'GET',
    path: '/api/v1/conversations',
    handler: (ctx) => chat.listConversations(ctx.user),
  },
  {
    method: 'POST',
    path: '/api/v1/conversations',
    handler: (ctx) => chat.openConversation(ctx.user, ctx.body.itemId),
  },
  {
    method: 'GET',
    path: '/api/v1/conversations/:id',
    handler: (ctx) => chat.getConversation(ctx.user, ctx.params.id),
  },
  {
    method: 'POST',
    path: '/api/v1/conversations/:id/messages',
    handler: (ctx) => chat.sendMessage(ctx.user, ctx.params.id, ctx.body || {}),
  },
  {
    method: 'POST',
    path: '/api/v1/conversations/:id/read',
    handler: (ctx) => chat.markRead(ctx.user, ctx.params.id),
  },
  {
    method: 'POST',
    path: '/api/v1/conversations/:id/mute',
    handler: (ctx) => chat.mute(ctx.user, ctx.params.id, (ctx.body || {}).muted),
  },
];
