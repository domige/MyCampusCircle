'use strict';

/**
 * OWNER: A2 — 广场/物品/搜索/惊喜换路由
 * 契约：docs/03-接口契约.md §3.3
 * 由 server/router.js 自动装配：导出 routes 数组，handler 返回 data 或抛 ApiError。
 */

const content = require('../domain/content');

function viewerId(ctx) {
  return ctx.user ? ctx.user.id : null;
}

module.exports = [
  {
    method: 'GET',
    path: '/api/v1/feed',
    handler: (ctx) => content.feed(viewerId(ctx), ctx.query),
  },
  {
    method: 'GET',
    path: '/api/v1/categories',
    handler: () => content.categories(),
  },
  {
    method: 'GET',
    path: '/api/v1/items',
    handler: (ctx) => content.myItems(ctx.user, ctx.query),
  },
  {
    method: 'POST',
    path: '/api/v1/items',
    handler: (ctx) => content.createItem(ctx.user, ctx.body),
  },
  {
    method: 'GET',
    path: '/api/v1/items/:id',
    handler: (ctx) => content.getItem(ctx.params.id, viewerId(ctx)),
  },
  {
    method: 'PATCH',
    path: '/api/v1/items/:id',
    handler: (ctx) => content.updateItem(ctx.user, ctx.params.id, ctx.body),
  },
  {
    method: 'POST',
    path: '/api/v1/items/:id/like',
    handler: (ctx) => content.toggleLike(ctx.user, ctx.params.id),
  },
  {
    method: 'POST',
    path: '/api/v1/items/:id/favorite',
    handler: (ctx) => content.toggleFavorite(ctx.user, ctx.params.id),
  },
  {
    method: 'POST',
    path: '/api/v1/items/:id/comments',
    handler: (ctx) => content.addComment(ctx.user, ctx.params.id, ctx.body),
  },
  {
    method: 'POST',
    path: '/api/v1/reports',
    handler: (ctx) => content.report(ctx.user, ctx.body),
  },
  {
    method: 'GET',
    path: '/api/v1/themes',
    handler: (ctx) => content.themes(viewerId(ctx)),
  },
  {
    method: 'POST',
    path: '/api/v1/themes/:id/join',
    handler: (ctx) => content.joinTheme(ctx.user, ctx.params.id, ctx.body),
  },
];
