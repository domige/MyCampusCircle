// MyCampusCircle · 前端 API 客户端（A5 维护）
// 约定：所有请求带 x-mcc-user；响应信封 { ok, data }；错误抛 ApiError。
// 开发辅助：localStorage.mcc.mock = '1'（或 URL ?mock=1）时读取 /fixtures/*.json，
// 让前端在 A1–A4 后端尚未合并时也能开发页面。

const TOKEN_KEY = 'mcc.token';
const MOCK_KEY = 'mcc.mock';

export class ApiError extends Error {
  constructor(code, message, status) {
    super(message || code);
    this.code = code;
    this.status = status || 0;
  }
}

export const api = {
  get token() {
    return localStorage.getItem(TOKEN_KEY) || '';
  },
  setToken(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  },
  mockEnabled() {
    const params = new URLSearchParams(location.search);
    if (params.get('mock') === '1') localStorage.setItem(MOCK_KEY, '1');
    if (params.get('mock') === '0') localStorage.setItem(MOCK_KEY, '0');
    const stored = localStorage.getItem(MOCK_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
    // 纯静态托管（如 GitHub Pages 的 *.github.io）没有后端，默认开启内置 Mock 演示
    return location.hostname.endsWith('.github.io');
  },
  setMock(on) {
    localStorage.setItem(MOCK_KEY, on ? '1' : '0');
  },
  async get(path, options) {
    return request(path, { ...(options || {}), method: 'GET' });
  },
  async post(path, body, options) {
    return request(path, { ...(options || {}), method: 'POST', body });
  },
  async patch(path, body, options) {
    return request(path, { ...(options || {}), method: 'PATCH', body });
  },
};

async function request(path, options) {
  if (api.mockEnabled()) return mockRequest(path, options);

  const headers = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (api.token) headers['x-mcc-user'] = api.token;
  if (options.adminToken) headers['x-mcc-admin'] = options.adminToken;
  if (options.method !== 'GET') {
    headers['Idempotency-Key'] =
      options.idempotencyKey || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  let res;
  try {
    res = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (err) {
    throw new ApiError('NETWORK', '网络不可用，请检查连接');
  }

  let json = null;
  try {
    json = await res.json();
  } catch (err) {
    throw new ApiError('BAD_RESPONSE', '服务器返回异常', res.status);
  }
  if (!res.ok || !json.ok) {
    const e = json.error || {};
    throw new ApiError(e.code || 'ERROR', e.message || '请求失败', res.status);
  }
  return json.data;
}

/* ---------------- Mock（仅供前端开发，合并后请关闭） ---------------- */
/* eslint-disable */

const MOCK_UID_KEY = 'mcc.mock.uid';
const MOCK_VERIFY_KEY = 'mcc.mock.verify';

/* 演示账号（与 server/seed 保持一致；仅用于 ?mock=1 开发模式） */
const MOCK_EXTRA_USERS = {
  u3: {
    id: 'u3', nickname: '苏念', avatar: '🌿', avatarBg: 'linear-gradient(135deg,#DCEBD8,#A9CBA0)',
    school: '南山大学', campus: '东校区', college: '新闻传播学院', grade: '大三',
    bio: '植物、手账、和会写字的人做朋友。', interests: ['植物', '手账', '播客', '旧书'],
    verified: true, verificationStatus: 'verified', validUntil: '2027-07-01',
    exchangeCount: 4, thanksCount: 9, joinedAt: '2025-03-01T06:37:51.893Z',
    isMe: true, isFriend: false, isFollowed: false, blocked: false,
    email: 'demo-u3@example.test', realNameMasked: '苏**', studentNoMasked: '20** **** **',
    verification: { status: 'verified', email: 'demo-u3@example.test', material: '学生证照片.jpg', validUntil: '2027-07-01' },
    messagePolicy: 'all', blockedUsers: [], pendingVerification: false,
  },
  u5: {
    id: 'u5', nickname: '何知', avatar: '📎', avatarBg: 'linear-gradient(135deg,#E3E6EC,#B8C0CF)',
    school: '南山大学', campus: '东校区', college: '数学学院', grade: '大一',
    bio: '刚入学，正在把宿舍收拾成一个家。', interests: ['球鞋', '漫画'],
    verified: false, verificationStatus: 'pending', validUntil: null,
    exchangeCount: 0, thanksCount: 0, joinedAt: '2026-12-20T06:37:51.893Z',
    isMe: true, isFriend: false, isFollowed: false, blocked: false,
    email: 'demo-u5@example.test', realNameMasked: '何**', studentNoMasked: '20** **** **',
    verification: { status: 'pending', email: 'demo-u5@example.test', material: '录取通知书.jpg', submittedAt: '2026-12-25T06:37:51.893Z' },
    messagePolicy: 'all', blockedUsers: [], pendingVerification: true,
  },
  u8: {
    id: 'u8', nickname: '罗一', avatar: '🎒', avatarBg: 'linear-gradient(135deg,#E6E1D6,#C0B7A4)',
    school: '南山大学', campus: '北校区', college: '外国语学院', grade: '大二',
    bio: '刚认证，先看看大家都在换什么。', interests: ['外语书', '羽毛球'],
    verified: false, verificationStatus: 'pending', validUntil: null,
    exchangeCount: 0, thanksCount: 0, joinedAt: '2026-12-18T06:37:51.893Z',
    isMe: true, isFriend: false, isFollowed: false, blocked: false,
    email: 'demo-u8@example.test', realNameMasked: '罗**', studentNoMasked: '20** **** **',
    verification: { status: 'pending', email: 'demo-u8@example.test', material: '学生证照片.jpg', submittedAt: '2026-12-26T02:00:00.000Z' },
    messagePolicy: 'all', blockedUsers: [], pendingVerification: true,
  },
};

const MOCK_SENSITIVE = ['代购', '微信', '加v', '转账', '现金', '包邮', '出售', '发票', '私聊'];

const mockCache = new Map();
/* 本次会话内新建的物品，供 GET /items/:id 立即回读 */
const createdItems = new Map();
/* 本次会话内物品的点赞 / 收藏状态，保证计数连续 */
const interactionState = new Map();

function getInteraction(id, base) {
  if (!interactionState.has(id)) {
    interactionState.set(id, {
      likes: base.likes || 0,
      liked: !!base.liked,
      favorites: base.favorites || 0,
      favorited: !!base.favorited,
    });
  }
  return interactionState.get(id);
}

async function fixture(name) {
  if (!mockCache.has(name)) {
    const res = await fetch(`fixtures/${name}.json`, { cache: 'no-store' });
    if (!res.ok) throw new ApiError('MOCK_MISS', `缺少 fixtures/${name}.json`);
    const json = await res.json();
    mockCache.set(name, json.data);
  }
  return mockCache.get(name);
}

function mockUid() {
  const uid = localStorage.getItem(MOCK_UID_KEY);
  if (uid === 'u1' || MOCK_EXTRA_USERS[uid]) return uid;
  return 'u1';
}

function mockVerifyOverrides() {
  try {
    return JSON.parse(localStorage.getItem(MOCK_VERIFY_KEY) || '{}');
  } catch {
    return {};
  }
}

/* 当前登录的 Mock 用户（可被认证状态覆盖，便于演示四态） */
async function mockMe() {
  const uid = mockUid();
  let base;
  if (uid === 'u1') {
    const meta = await fixture('meta');
    base = JSON.parse(JSON.stringify(meta.me));
  } else {
    base = JSON.parse(JSON.stringify(MOCK_EXTRA_USERS[uid]));
  }
  const ov = mockVerifyOverrides()[uid];
  if (ov && ov.status) {
    base.verificationStatus = ov.status;
    base.verified = ov.status === 'verified';
    base.pendingVerification = ov.status === 'pending';
    base.validUntil = ov.status === 'verified' ? ov.validUntil || '2027-07-01' : null;
    base.verification = Object.assign({}, base.verification || {}, ov);
  }
  return base;
}

/* 模拟服务端认证门禁：未认证账号发布 / 建会话返回 NEED_VERIFY */
function assertVerified(me) {
  if (!me || (!me.verified && me.verificationStatus !== 'verified')) {
    throw new ApiError('NEED_VERIFY', '完成学生认证后才能发布、发起聊天或交换', 403);
  }
}

function mockAccountSummary(u) {
  return {
    id: u.id, nickname: u.nickname, avatar: u.avatar, avatarBg: u.avatarBg,
    college: u.college, grade: u.grade, campus: u.campus,
    verified: !!u.verified, verificationStatus: u.verificationStatus, bio: u.bio,
  };
}

function parsePath(path) {
  try {
    const url = new URL(path, location.origin);
    return { pathname: url.pathname, query: Object.fromEntries(url.searchParams) };
  } catch {
    return { pathname: path, query: {} };
  }
}

function matchMock(method, pathname) {
  const table = [
    ['GET', /^\/api\/v1\/meta$/, 'meta'],
    ['GET', /^\/api\/v1\/feed$/, 'feed'],
    ['GET', /^\/api\/v1\/items\/[^/]+$/, 'item'],
    ['GET', /^\/api\/v1\/conversations$/, 'conversations'],
    ['GET', /^\/api\/v1\/conversations\/[^/]+$/, 'conversation'],
    ['GET', /^\/api\/v1\/exchanges\/[^/]+$/, 'exchange'],
    ['GET', /^\/api\/v1\/memories$/, 'memories'],
    ['GET', /^\/api\/v1\/notifications$/, 'notifications'],
    ['GET', /^\/api\/v1\/themes$/, 'themes'],
    ['GET', /^\/api\/v1\/friends$/, 'friends'],
    ['GET', /^\/api\/v1\/admin\/overview$/, 'admin-overview'],
    ['GET', /^\/api\/v1\/admin\/verifications/, 'admin-verifications'],
    ['GET', /^\/api\/v1\/admin\/items/, 'admin-items'],
    ['GET', /^\/api\/v1\/admin\/reports/, 'admin-reports'],
    ['GET', /^\/api\/v1\/admin\/exchanges/, 'admin-exchanges'],
  ];
  const hit = table.find(([m, re]) => m === method && re.test(pathname));
  return hit ? hit[2] : null;
}

/* 广场 / 发现的本地过滤与排序（模拟服务端查询参数） */
async function queryFeed(query) {
  const feed = await fixture('feed');
  let entries = (feed.entries || []).slice();
  const tab = query.tab || 'recommend';
  if (tab === 'item' || tab === 'items') entries = entries.filter((e) => e.type === 'item' && e.data.kind !== 'wish');
  else if (tab === 'wish' || tab === 'wishes') entries = entries.filter((e) => e.type === 'wish' || e.data.kind === 'wish');
  else if (tab === 'story' || tab === 'stories') entries = entries.filter((e) => e.type === 'story');

  if (query.category) entries = entries.filter((e) => e.data.category === query.category);
  if (query.campus) entries = entries.filter((e) => e.data.campus === query.campus);
  const q = (query.q || '').trim().toLowerCase();
  if (q) {
    entries = entries.filter((e) => {
      const d = e.data;
      const ownerName = d.owner?.nickname || '';
      return [d.title, d.story, d.want, d.category, d.mood, d.content, ownerName]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(q));
    });
  }
  if (query.sort === 'latest') {
    entries.sort((a, b) => new Date(b.data.createdAt || 0) - new Date(a.data.createdAt || 0));
  } else if (query.sort === 'hot') {
    entries.sort((a, b) => (b.data.likes || 0) - (a.data.likes || 0));
  } else if (query.sort === 'wish') {
    entries.sort((a, b) => {
      const aw = a.type === 'wish' || a.data.kind === 'wish' ? 1 : 0;
      const bw = b.type === 'wish' || b.data.kind === 'wish' ? 1 : 0;
      if (bw !== aw) return bw - aw;
      return new Date(b.data.createdAt || 0) - new Date(a.data.createdAt || 0);
    });
  }
  return { entries, totals: feed.totals || {}, stats: feed.stats || {} };
}

async function getItemDetail(id) {
  if (createdItems.has(id)) {
    const fallback = await fixture('item');
    return { item: createdItems.get(id), related: fallback.related || [] };
  }
  if (id === 'i1') return fixture('item');
  const feed = await fixture('feed');
  const entry = (feed.entries || []).find((e) => e.data && e.data.id === id);
  const fallback = await fixture('item');
  if (entry) return { item: entry.data, related: fallback.related || [] };
  throw new ApiError('NOT_FOUND', '物品不存在或已下架', 404);
}

async function mockRequest(rawPath, options) {
  const method = options.method || 'GET';
  const { pathname, query } = parsePath(rawPath);
  const body = options.body || {};

  /* ---- 鉴权 ---- */
  if (method === 'GET' && pathname === '/api/v1/auth/demo-accounts') {
    const meta = await fixture('meta');
    const accounts = [meta.me, MOCK_EXTRA_USERS.u3, MOCK_EXTRA_USERS.u5, MOCK_EXTRA_USERS.u8].map(
      mockAccountSummary
    );
    return { accounts };
  }
  if (method === 'POST' && pathname === '/api/v1/auth/login') {
    const uid = body.userId || 'u1';
    localStorage.setItem(MOCK_UID_KEY, uid);
    const user = await mockMe();
    return { token: `mock-token-${uid}`, user };
  }
  if (method === 'POST' && pathname === '/api/v1/auth/logout') {
    localStorage.removeItem(MOCK_UID_KEY);
    return { ok: true };
  }

  /* ---- 当前用户 / 认证 ---- */
  if (method === 'GET' && pathname === '/api/v1/me') return { me: await mockMe() };
  if (method === 'GET' && pathname === '/api/v1/meta') {
    const meta = await fixture('meta');
    const me = await mockMe();
    return Object.assign({}, meta, { me, unread: me.id === 'u1' ? meta.unread : 0 });
  }
  if (method === 'GET' && pathname === '/api/v1/verification') {
    const me = await mockMe();
    return { verification: me.verification || { status: me.verificationStatus }, me };
  }
  if (method === 'POST' && pathname === '/api/v1/verification') {
    if (!/\.edu\.cn$/.test(body.email || '')) {
      throw new ApiError('VALIDATION', '请使用学校提供的 .edu.cn 校园邮箱');
    }
    if (!body.material) throw new ApiError('VALIDATION', '请上传学生证或录取通知书照片');
    const uid = mockUid();
    const all = mockVerifyOverrides();
    all[uid] = {
      status: 'pending',
      email: body.email,
      material: body.material,
      note: body.note || '',
      submittedAt: new Date().toISOString(),
    };
    localStorage.setItem(MOCK_VERIFY_KEY, JSON.stringify(all));
    return { me: await mockMe() };
  }

  /* ---- 广场 / 物品 ---- */
  if (method === 'GET' && pathname === '/api/v1/categories') {
    const meta = await fixture('meta');
    const feed = await fixture('feed');
    const counts = {};
    (feed.entries || []).forEach((e) => {
      const c = e.data && e.data.category;
      if (c && e.type !== 'story') counts[c] = (counts[c] || 0) + 1;
    });
    return { categories: (meta.categories || []).map((c) => Object.assign({}, c, { count: counts[c.name] || 0 })) };
  }

  if (method === 'GET' && pathname === '/api/v1/feed') return queryFeed(query);

  if (method === 'GET' && pathname === '/api/v1/items') {
    const feed = await fixture('feed');
    const uid = mockUid();
    let items = (feed.entries || [])
      .filter((e) => e.type !== 'story')
      .map((e) => e.data)
      .filter((d) => d.ownerId === uid || d.owner?.id === uid || d.mine === true);
    if (query.kind) items = items.filter((d) => d.kind === query.kind);
    return { items };
  }

  const itemDetailMatch = method === 'GET' && /^\/api\/v1\/items\/([^/]+)$/.exec(pathname);
  if (itemDetailMatch) return getItemDetail(decodeURIComponent(itemDetailMatch[1]));

  if (method === 'POST' && pathname === '/api/v1/items') {
    const me = await mockMe();
    assertVerified(me);
    const hitSensitive = MOCK_SENSITIVE.find((w) => String(body.title || '').includes(w) || String(body.story || '').includes(w));
    const review = hitSensitive ? 'pending' : 'approved';
    const now = new Date().toISOString();
    const item = Object.assign(
      {
        id: `mock-i-${Date.now()}`,
        kind: body.kind || 'item',
        title: body.title,
        category: body.category,
        condition: body.condition || '9成新',
        flaws: body.flaws || '',
        story: body.story || '',
        want: body.want || '',
        campus: body.campus || me.campus,
        timeSlot: body.timeSlot || '',
        surprise: !!body.surprise,
        openToOther: body.openToOther !== false,
        themeId: body.themeId || null,
        art: body.art || { emoji: '🎁', from: '#E9D9C6', to: '#D3B393' },
        status: 'available',
        review,
        likes: 0,
        favorites: 0,
        liked: false,
        favorited: false,
        comments: [],
        owner: me,
        ownerId: me.id,
        mine: true,
        createdAt: now,
      },
      {}
    );
    createdItems.set(item.id, item);
    return { item, review };
  }

  const likeMatch = method === 'POST' && /^\/api\/v1\/items\/([^/]+)\/like$/.exec(pathname);
  if (likeMatch) {
    const liked = body.liked !== undefined ? !!body.liked : true;
    const targetId = decodeURIComponent(likeMatch[1]);
    const detail = await getItemDetail(targetId);
    const st = getInteraction(targetId, detail.item);
    if (st.liked !== liked) {
      st.likes = Math.max(0, st.likes + (liked ? 1 : -1));
      st.liked = liked;
    }
    return { liked, likes: st.likes };
  }
  const favMatch = method === 'POST' && /^\/api\/v1\/items\/([^/]+)\/favorite$/.exec(pathname);
  if (favMatch) {
    const favorited = body.favorited !== undefined ? !!body.favorited : true;
    const targetId = decodeURIComponent(favMatch[1]);
    const detail = await getItemDetail(targetId);
    const st = getInteraction(targetId, detail.item);
    if (st.favorited !== favorited) {
      st.favorites = Math.max(0, st.favorites + (favorited ? 1 : -1));
      st.favorited = favorited;
    }
    return { favorited, favorites: st.favorites };
  }
  const commentMatch = method === 'POST' && /^\/api\/v1\/items\/([^/]+)\/comments$/.exec(pathname);
  if (commentMatch) {
    const me = await mockMe();
    return {
      comment: {
        id: `mock-cm-${Date.now()}`,
        text: body.text || '',
        createdAt: new Date().toISOString(),
        user: me,
      },
    };
  }

  /* ---- 他人主页（fixtures 无独立 user 文件，从 feed owner / friends / 内置账号聚合） ---- */
  const userMatch = method === 'GET' && /^\/api\/v1\/users\/([^/]+)$/.exec(pathname);
  if (userMatch) {
    const uid = decodeURIComponent(userMatch[1]);
    let user = null;
    if (uid === 'u1') {
      user = JSON.parse(JSON.stringify((await fixture('meta')).me));
    } else if (MOCK_EXTRA_USERS[uid]) {
      user = JSON.parse(JSON.stringify(MOCK_EXTRA_USERS[uid]));
    } else {
      const feed = await fixture('feed');
      for (const entry of feed.entries || []) {
        const d = entry.data || {};
        const oid = d.ownerId || (d.owner && d.owner.id);
        if (oid === uid && d.owner) {
          user = JSON.parse(JSON.stringify(d.owner));
          break;
        }
      }
      if (!user) {
        const fr = await fixture('friends');
        const f = (fr.friends || []).find((x) => x.id === uid);
        if (f) user = JSON.parse(JSON.stringify(f));
      }
    }
    if (!user) throw new ApiError('NOT_FOUND', '用户不存在或主页已关闭', 404);
    const feed = await fixture('feed');
    const own = (feed.entries || [])
      .map((e) => e.data)
      .filter((d) => d && (d.ownerId === uid || (d.owner && d.owner.id === uid)));
    user.isMe = uid === mockUid();
    return {
      user,
      items: own.filter((d) => d.kind !== 'wish'),
      wishes: own.filter((d) => d.kind === 'wish'),
    };
  }
  if (method === 'POST' && /^\/api\/v1\/users\/[^/]+\/follow$/.test(pathname)) {
    return { followed: true };
  }
  if (method === 'POST' && /^\/api\/v1\/users\/[^/]+\/friend$/.test(pathname)) {
    return { friend: true, already: false };
  }

  /* ---- 举报 / 通知已读 ---- */
  if (method === 'POST' && pathname === '/api/v1/reports') {
    return { report: { id: `mock-r-${Date.now()}`, status: 'received' } };
  }
  if (method === 'POST' && pathname === '/api/v1/notifications/read') return { ok: true };

  /* ---- 会话 / 交换 ---- */
  if (method === 'POST' && pathname === '/api/v1/conversations') {
    const convMe = await mockMe();
    assertVerified(convMe);
    return fixture('conversation');
  }
  if (method === 'POST' && /\/messages$/.test(pathname)) {
    const conv = await fixture('conversation');
    return {
      message: {
        id: `mock-${Date.now()}`,
        senderId: mockUid(),
        type: body.type || 'text',
        text: body.text || '',
        createdAt: new Date().toISOString(),
        mine: true,
      },
      conversation: conv.conversation,
    };
  }
  if (method === 'POST' && pathname === '/api/v1/exchanges') {
    return fixture('exchange');
  }
  if (method === 'POST' && /\/exchanges\/[^/]+\/(actions|feedback)$/.test(pathname)) {
    return fixture('exchange');
  }
  if (method === 'POST' && pathname === '/api/v1/admin/login') {
    return { token: 'mock-admin', admin: { name: '演示管理员' } };
  }

  /* ---- 其余 GET 走静态 fixture 表 ---- */
  if (method === 'GET') {
    const name = matchMock(method, pathname);
    if (name) return fixture(name);
  }
  return { ok: true, mock: true };
}

export function needVerifySheet() {
  return {
    title: '先完成学生认证',
    desc: '认证后才能发布闲置、发起聊天和交换，这也是同校之间的信任底座。',
    confirmText: '去认证',
    href: '#/verify',
  };
}
