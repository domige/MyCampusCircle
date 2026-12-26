> **分包落地说明（优先阅读）**：本文件是架构 v1 的完整背景。实际分工以 `OWNERSHIP.json` 与 `docs/02-共享基线包说明.md` §6 为准（基础设施归 A0、情绪反馈并入 A3、管理后台归 A7）。接口以 `docs/03-接口契约.md` 为准。

# MyCampusCircle · 学生易物社交 App — 技术架构方案 v1

> 工程名：**MyCampusCircle**（简称/字标：MCC）。本文所有目录、模块、包名、配置键、数据文件、测试目录均以此为准。
> 依据《学生易物社交需求.docx》整理。本文只定义架构与协作边界，不含业务实现。
> 目标：先冻结契约，再让多个 Agent 并行开发，最后集成联调。

---

## 1. 架构结论（先给结论）

| 决策项 | 方案 | 理由 |
| --- | --- | --- |
| 工程命名 | **MyCampusCircle**：仓库/目录/包名 `MyCampusCircle`、`mycampuscircle`；代码命名空间 `mcc` / `MCC` | 全链路统一命名，避免多个 Agent 各自起名 |
| 客户端形态 | **一套响应式 PWA（原生 ESM + CSS，零构建）** | Android Chrome 与桌面浏览器同一套代码；可「添加到主屏幕」，具备 App 观感；无需打包链，Agent 并行改文件不会冲突 |
| 后端 | **Node.js 零依赖 HTTP 服务**（`node:http` + 自写路由） | 当前环境 Node 22，装包有网络风险；零依赖启动最快、最稳 |
| 数据存储 | **单进程内存镜像 + 单文件 JSON 原子落盘**（`data/mycampuscircle.json`） | 满足「数据端先用 JSON」；单机试点量级足够；接口层与存储层解耦，后续可换 SQLite |
| 管理后台 | 独立静态页 `/admin.html` + 同一套 `/api/v1/admin/*` | 桌面端宽屏布局，与 C 端互不影响 |
| 前后端契约 | REST + JSON，统一信封，`/api/v1` 前缀 | 契约可冻结、可 mock，是并行开发的前提 |
| 演示完整性 | 单用户也能走完「聊天→交换→感谢」：对端由**演示机器人**按时间片推进（可开关） | 否则演示必须两个账号来回切；机器人策略需你确认（见 §12） |

**不做**（与文档第五节一致）：支付/补差、跨校与快递、群聊/语音房、信誉积分商城、复杂 AI 匹配、碳减排计算、常态化随机盲盒。

### 1.1 命名与目录约定（全工程强制）

| 类别 | 规范 | 示例 |
| --- | --- | --- |
| 工程/仓库 | `MyCampusCircle` | `/workspace/MyCampusCircle` |
| npm 包名 | 小写无分隔 | `"name": "mycampuscircle"` |
| 代码命名空间 | JS 全局/日志作用域 `MCC`，文件内 scope 小写 `mcc` | `window.MCC`、`[mcc:exchange]` |
| CSS 前缀 | 全部类名 `mcc-` | `.mcc-card`、`.mcc-item-grid` |
| 存储键 | `mcc.*` | `mcc.user`、`mcc.adminToken`、`mcc.recentSearch` |
| 请求头 | `x-mcc-user`、`x-mcc-admin` | — |
| 环境变量 | `MCC_` 前缀 | `MCC_PORT=3000`、`MCC_DEMO_BOT=1`、`MCC_DATA_DIR=./data` |
| 数据文件 | 工程名 | `data/mycampuscircle.json`、`data/mycampuscircle.bak.json` |
| 模块/日志 ID | `mcc.<模块>` | `mcc.identity`、`mcc.exchange`、`mcc.admin` |
| PWA | name / short_name | `MyCampusCircle` / `MCC` |
| 测试 | `tests/e2e/mcc-*.test.mjs` | `mcc-exchange-loop.test.mjs` |
| 文档 | `docs/` 下按主题英文命名 | `docs/architecture.md`、`docs/api.md`、`docs/ui-spec.md` |

> UI 显示品牌名统一为 **MyCampusCircle**；空间不足（如顶栏字标、头像水印）使用 **MCC**。不再使用任何临时产品名。

### 1.2 目标工程结构（冻结）

```
MyCampusCircle/
├─ package.json                  name: mycampuscircle, scripts: start / seed / test
├─ server.js                     入口：静态资源 + API 装配（A0 维护）
├─ server/
│  ├─ router.js                  路由表自动装配（A0）
│  ├─ lib/                       基础设施：store / ids / time / validate / scheduler / http
│  ├─ domain/                    领域服务：identity catalog feed chat exchange emotion social notify surprise admin
│  ├─ routes/                    路由模块：与 domain 一一对应，导出 routes 数组
│  └─ seed/mycampuscircle.seed.js 种子数据（A0）
├─ public/
│  ├─ index.html                  C 端壳
│  ├─ admin.html                  管理后台
│  ├─ manifest.webmanifest        name: MyCampusCircle
│  ├─ sw.js
│  ├─ css/                       tokens / base / components / pages/*.css / admin
│  └─ js/
│     ├─ app.js                  路由注册表（A5）
│     ├─ admin.js                管理后台（A7）
│     ├─ core/                   router store api ui icons
│     └─ pages/                  每页一个文件
├─ data/                         mycampuscircle.json / .bak.json / uploads/
├─ docs/                         architecture.md api.md ui-spec.md test-plan.md
└─ tests/e2e/                    mcc-*.test.mjs
```

---

## 2. 总体分层

```
┌─────────────────────────────────────────────────────────────┐
│  客户端（同一套代码）                                          │
│  Android Chrome (PWA 可安装)   桌面浏览器    /admin.html(管理端) │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTP  /api/v1  (JSON, x-mcc-user / x-mcc-admin)
┌───────────────────────────▼─────────────────────────────────┐
│ 接入层  MyCampusCircle/server.js                              │
│  静态资源(public/) · 路由表 · 会话解析 · 配额/校验 · 错误信封      │
├─────────────────────────────────────────────────────────────┤
│ 应用服务层  server/domain/*.js                                 │
│  identity  catalog  feed  chat  exchange  emotion  social     │
│  notify    surprise  admin                                    │
├─────────────────────────────────────────────────────────────┤
│ 基础设施层  server/lib/*.js                                    │
│  store(单写事务) · ids · time · validate · scheduler(惰性定时)  │
└───────────────────────────┬─────────────────────────────────┘
                            │ 原子写（tmp + rename）
        data/mycampuscircle.json  +  data/mycampuscircle.bak.json
```

**分层铁律**
1. 前端只认 `/api/v1`，不读取任何存储文件。
2. 路由层只做「解析/鉴权/校验/调用 domain/组装响应」，不放业务规则。
3. domain 之间只通过导出的服务函数调用，**禁止直接改别的域拥有的集合**（集合归属见 §5）。
4. 所有写操作经 `store.transaction(fn)`，返回投影对象而非内部引用。

---

## 3. 客户端架构

### 3.1 页面模块（对应需求文档第七节的 9 个主页面 + 扩展）

| # | 路由 | 页面 | 核心职责 | 主接口 |
| --- | --- | --- | --- | --- |
| 1 | `#/verify` | 学生认证 | 邮箱/证明材料提交、状态展示、驳回重提 | `POST /verification` |
| 2 | `#/` | 校园广场 | 推荐/闲置/心愿/故事四流、分类筛选、搜索入口、惊喜换入口、认证提示条 | `GET /feed` |
| 3 | `#/explore` | 分类与搜索 | 六分类宫格、关键词搜索、排序（最新/最热/心愿优先）、校区筛选 | `GET /feed?q=&category=&sort=` |
| 4 | `#/item/:id` | 物品/心愿详情 | 图片与瑕疵、物品故事、想换什么、物主卡片、点赞/收藏/评论/举报、我想要 | `GET /items/:id`、`POST /conversations` |
| 5 | `#/publish` | 发布闲置/心愿 | 类型切换、六分类、成色/瑕疵、故事、想换什么、时间地点、惊喜换开关 | `POST /items` |
| 6 | `#/messages`、`#/chat/:id` | 会话列表 / 一对一聊天 | 携带物品卡片、开场提示、报价卡、约定卡、发起交换单、举报/拉黑/免打扰 | `GET/POST /conversations*` |
| 7 | `#/exchange/:id` | 交换单 | 双方物品快照、状态步进、同意/确认/完成/取消/异常、时间线 | `GET /exchanges/:id`、`POST .../actions` |
| 8 | `#/thanks/:id` | 交换完成与感谢卡 | 心情标签、评价维度、留言、公开开关、纪念卡预览、加好友 | `POST .../feedback`、`POST .../story` |
| 9 | `#/me` + `#/me/items`、`#/friends`、`#/memories`、`#/settings` | 我的主页 / 好友 / 交换纪念册 / 设置 | 资料、统计、认证状态、我的物品、好友、纪念册、消息权限、拉黑、注销、举报 | `GET /me`、`GET /memories` 等 |
| 10 | `#/surprise` | 主题惊喜换 | 四个主题、规则、参与人数、参加→带主题发布、我的惊喜卡 | `GET /themes` |
| 11 | `#/notifications` | 通知 | 点赞/评论/求换匹配/交换进度/感谢 | `GET /notifications` |
| 12 | `/admin.html` | 管理后台 | 认证审核、内容审核、举报处理、交换异常、北极星指标（独立 Agent） | `/api/v1/admin/*` |

### 3.2 前端内部分层

```
MyCampusCircle/public/
  index.html            外壳：viewport/safe-area/主题色/manifest
  manifest.webmanifest  name: MyCampusCircle / short_name: MCC
  sw.js                 仅缓存壳与静态资源，写操作永不离线
  css/
    tokens.css          设计变量（色彩/字号/间距/圆角/阴影/动效）— A5 独占
    base.css            重置、排版、布局骨架 — A5 独占
    components.css      通用组件（mcc- 前缀）— A5 独占
    pages/*.css         每页一个样式文件，由该页负责人独占
    admin.css           管理后台（引用 tokens）— A7 独占
  js/
    core/router.js      hash 路由 + 页面切换动画 + 返回栈
    core/store.js       极简订阅式全局状态（me / 未读数 / 缓存）
    core/api.js         fetch 封装、x-mcc-user、错误码统一处理、NEED_VERIFY 拦截
    core/ui.js          组件：按钮/卡片/头像/标签/空态/骨架/弹层/Toast
    core/icons.js       内联 SVG 图标集
    pages/*.js          每页一个文件，默认导出 { render(ctx), unmount? }
    app.js              路由注册表（只由前端骨架负责人维护）
    admin.js            管理后台逻辑（A7 维护）
```

**页面契约（写进骨架，供并行开发）**
```js
export default {
  async render(ctx) { /* ctx: {params, query, el, api, me} */ },
  unmount() {}
}
```
页面文件互不引用，只依赖 `core/*`；路由注册表一次性建好，各 Agent 只填自己的页面文件 ⇒ 无共享文件冲突。

### 3.3 视觉与 UI 规范

#### 3.3.1 设计定位

**「闲鱼的信息骨架 + 校园的纸张质感」**：沿用闲鱼的逛感与效率——吸顶搜索、双列瀑布流、高密度物品卡、底部凸起发布、详情页底部双 CTA、消息列表「头像 + 物品卡 + 预览」；但**品牌色与情绪完全不同**：不用闲鱼的明黄，改为松绿 + 柿子橙，纸张底、细描边、克制阴影，避免促销感。

**明确不借鉴**：促销红黄配色、砍价/包邮/直播入口、等级成长体系、任何「限时秒杀」式压迫感。

**用交换语境替代闲鱼的价格锚点**：闲鱼卡片核心是价格，我们的卡片核心是「想换什么」+「交换次数 / 感谢次数」+「学生已认证」，这三者承担信任与决策信息。

#### 3.3.2 必须统一定义的设计规范（冻结清单）

| # | 规范 | 内容 | 归属 |
| --- | --- | --- | --- |
| 1 | 色彩令牌 | 品牌/强调/语义/分类色，共 20 个 CSS 变量 | A5 |
| 2 | 字体与字号 | 字族、8 级字阶、行高、字重、数字字体 | A5 |
| 3 | 间距与栅格 | 4pt 基准、容器内边距、双列 gutter、模块间距 | A5 |
| 4 | 圆角与阴影 | 4 级圆角、3 级阴影、描边规则 | A5 |
| 5 | 组件库 | 按钮/卡片/标签/头像/输入/弹层/Toast/骨架/空态，含状态矩阵 | A5 |
| 6 | 图标集 | 24 个内联 SVG，统一 1.6 描边、24 视框 | A5 |
| 7 | 物品图生成器 | 渐变 + emoji + 噪点，7 组预设色板，禁止外链图片 | A5 |
| 8 | 页面骨架模式 | 列表页 / 详情页 / 表单页 / 会话页 / 结果页 5 种版式 | A5 |
| 9 | 文案语调 | 第二人称、短句、不催促；禁用「秒杀/砍价/抢」 | A0 |
| 10 | 动效与反馈 | 时长/缓动/触发条件，加载与错误反馈规则 | A5 |
| 11 | 响应式断点 | 360/390/430/768/1280 五档行为定义 | A5 |
| 12 | 视觉验收清单 | 对比度、点击区、溢出、遮挡、深色模式范围 | A8 |

> 冻结后，A5 把 1–11 落到 `css/tokens.css` + `js/core/ui.js` + `js/core/icons.js`；**其他 Agent 只能消费，不得新增颜色、圆角、阴影或自造按钮样式**。确需新增 → 提交 A0，由 A0 更新清单并通知。

#### 3.3.3 色彩令牌（与闲鱼明确区隔）

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--brand` | `#0F6B58` 松绿 | 主按钮、选中态、品牌标识 |
| `--brand-deep` | `#0A4C3F` | 按下态、深色标题块 |
| `--brand-soft` | `#E6F1EB` | 认证徽章底、选中标签底 |
| `--accent` | `#F2683C` 柿子橙 | 「我想要」主 CTA、心愿标识、未读点 |
| `--accent-soft` | `#FDECE5` | 心愿卡底色、提示条 |
| `--gold` | `#D99A3D` | 惊喜换、纪念卡描边（仅点缀） |
| `--bg` | `#F7F4EE` 纸白 | 页面底色 |
| `--surface` | `#FFFFFF` | 卡片、输入框 |
| `--surface-2` | `#FCFAF6` | 次级区块、评论底 |
| `--ink` | `#1D2723` | 主文字 |
| `--ink-2` | `#5C6B63` | 次要文字、meta |
| `--ink-3` | `#95A19A` | 占位、禁用 |
| `--line` | `#ECE7DE` | 分割线、卡片描边 |
| `--danger` | `#D64545` | 举报、取消、异常 |
| `--success` | `#2E8B65` | 完成态 |
| 分类色 ×6 | 电子 `#6E8FB5`／书籍 `#B08A5A`／衣物 `#C08497`／生活 `#7FA88B`／运动 `#5F9EA0`／兴趣 `#9A86B8` | 仅用于分类小标签与物品图渐变 |

规则：品牌色不用于大面积背景；橙只用于「唯一主 CTA」，一屏最多 1 个；分类色饱和度统一压到 45% 左右。

#### 3.3.4 字体与字阶

- 字族：`-apple-system, "PingFang SC", "HarmonyOS Sans SC", "Noto Sans SC", sans-serif`
- 衬线仅用于：物品故事引言、感谢卡、纪念卡、品牌 slogan（`"Songti SC", "Noto Serif SC", serif`）
- 字阶（移动端）：`26/34` 页面大标题（衬线）· `19/26` 区块标题 · `16/24` 卡片标题 · `15/24` 正文 · `13/20` 次要 · `12/18` 标签 · `11/16` 角标
- 数字（交换次数/感谢数/人数）：`font-variant-numeric: tabular-nums`，字重 600
- 中文标题不超过 2 行，超出省略；正文行高 1.65 保证阅读呼吸

#### 3.3.5 间距 / 圆角 / 阴影 / 密度

- 间距：4 基准 → 4/8/12/16/20/24/32/40；页面左右 16；卡片内 12–14；模块间距 20
- 圆角：标签 999 · 输入 12 · 卡片 16 · 大图容器 16 · 弹层 20（顶部）· 头像 50%
- 阴影：`sm 0 1px 2px rgba(29,39,35,.04)` · `md 0 6px 20px rgba(29,39,35,.06)` · `lg 0 16px 40px rgba(29,39,35,.12)`（仅弹层）
- 描边：卡片默认 `1px solid var(--line)`，用描边代替重阴影 → 更接近纸张、区别于电商
- 密度：双列卡片 gutter 10；卡片图 1:1.08；信息区固定 3 行（标题 2 行 + meta 1 行）
- 列表行高：会话/通知行 72px；按钮：主 48、次 40、小 32；触控热区最小 44

#### 3.3.6 组件库（`js/core/ui.js`，A5 唯一维护）

| 组件 | 关键形态 | 状态 |
| --- | --- | --- |
| `Button` | primary(松绿实心) / accent(橙实心，仅详情主 CTA) / ghost / text / danger | default·hover·active·disabled·loading |
| `ArtTile` | 渐变+emoji+噪点；尺寸 1:1 / 4:3 / 全宽 | + 角标槽（已换出/惊喜/心愿） |
| `ItemCard` | `grid`（双列）与 `wide`（单列带故事）两种 | 正常 / 已换出（降饱和）/ 审核中（蒙层） |
| `StoryCard` | 大图 + 心情标签 + 引言 | — |
| `Avatar` | emoji 渐变底 + 认证小角标 | 尺寸 24/32/40/56 |
| `Badge` | 认证、交换 N 次、感谢 N、惊喜换、心愿、已换出 | 6 色板 |
| `Chip` | 分类/筛选/开场提示/心情标签 | 未选·选中·禁用 |
| `Field` | 输入/多行/选择/开关/图片占位 | 默认·聚焦·错误·禁用 |
| `Sheet` | 底部弹层（含拖拽条、标题、关闭） | 打开/关闭动画 |
| `Dialog` | 二次确认（举报、取消、注销） | — |
| `Toast` | 2s 自动消失，成功/失败/中性 | — |
| `Skeleton` | 卡片/列表/详情三种骨架 | — |
| `EmptyState` | 插画式 emoji + 一句引导 + 一个行动 | — |
| `Stepper` | 交换单 5 步状态条 | 已完成/当前/未开始/异常 |
| `MessageBubble` | 文字/报价卡/约定卡/系统消息 | 我方/对方/系统 |
| `BottomBar` | 详情双 CTA、发布表单提交条（吸底 + 安全区） | — |
| `TopBar` | 返回/标题/右侧动作；搜索版吸顶 | 透明/实心两种 |

#### 3.3.7 页面骨架模式（保证各页观感一致）

1. **列表页**（广场/消息/好友/纪念册）：吸顶搜索或标题 → 筛选 chip 行 → 内容区 → 底部 tab。
2. **详情页**（物品/交换单）：大图或状态头 → 信息卡 → 故事块 → 物主/对方卡 → 评论/时间线 → 吸底 CTA。
3. **表单页**（发布/认证/设置）：分组卡片（每组 ≤5 项）→ 每项一行标签+控件 → 吸底主按钮。
4. **会话页**：顶栏对方信息 + 物品迷你卡 → 消息流 → 快捷话术 chip 行 → 输入条（吸底 + 安全区）。
5. **结果页**（感谢卡/纪念卡）：居中卡片 + 动效 + 1 个主行动 + 1 个次行动。

#### 3.3.8 关键页面视觉要点（对齐闲鱼习惯，但换成我们的气质）

- **广场**：顶部 **MyCampusCircle** 字标（窄屏用 MCC）+ 搜索框（吸顶，滚动后加阴影）；搜索框下横滑六分类；再下双列瀑布流；双列中每 6 个卡插入一条「故事卡」或「心愿卡」，制造节奏。
- **详情**：大图区占屏 42%，右上悬浮返回/收藏/举报；标题 19px/2 行；成色与瑕疵用「信息行 + 小标签」；故事区用米色引用块 + 衬线字；物主卡含认证徽章与交换/感谢数据；底部固定「收藏（图标）」+「我想要（橙实心，占 70%）」。
- **聊天**：顶栏常驻物品迷你卡（图 + 标题 + 状态），下滑折叠为一行；报价卡/约定卡用描边卡 + 左侧品牌色竖条，与文字气泡明显区分；快捷话术为横滑 chip。
- **交换单**：顶部状态色带（进行中=松绿，异常=红，完成=金）；五步 Stepper；双方物品并排 + 中间「⇄」；时间地点卡；吸底按钮随状态与角色变化。
- **感谢卡**：米色卡片 + 衬线留言 + 心情标签贴纸感 + 双方头像；生成后轻微上浮动效，不用撒花特效。
- **我的**：头部渐变 + 头像 + 认证徽章 + 三枚数据（交换/感谢/好友）；下方宫格入口，保持闲鱼式信息密度但用描边卡片。

#### 3.3.9 动效与反馈

- 页面切换：180ms `cubic-bezier(.22,.61,.36,1)`，淡入 + 8px 上移
- 弹层：240ms 上滑；遮罩 160ms 淡入
- 卡片按压：`scale(.985)` 90ms
- 点赞：心形 1→1.15→1，320ms
- 骨架屏：1.2s 渐变扫光；列表首次加载必须骨架，禁止空白闪烁
- 错误：Toast + 保留用户输入；`NEED_VERIFY` 用 Sheet 引导而非整页跳转
- 尊重 `prefers-reduced-motion`：关闭位移与缩放，仅保留透明度

#### 3.3.10 响应式与 Android 适配

| 断点 | 行为 |
| --- | --- |
| 360–430 | 手机单列；双列卡片 gutter 10；底部 tab 56 + 安全区 |
| 431–767 | 保持单列但内容居中 460，双列卡片放大 |
| ≥768 桌面 | App 栏居中 520，两侧留白 + 柔和径向渐变背景；`/admin.html` 走宽屏布局 |
| ≥1280 | 可加左侧品牌栏（可选，不作为首版必做） |

Android 专项：`viewport-fit=cover` + `env(safe-area-inset-*)`；禁用 300ms 点击延迟；禁止仅 hover 可见的操作；输入框 `font-size ≥16px` 防缩放；PWA 主题色 = `--brand`；返回键走路由返回栈。

#### 3.3.11 视觉责任与验收

| 环节 | 责任 Agent | 交付证据 |
| --- | --- | --- |
| 令牌/组件/图标/骨架模式 | A5 | `tokens.css` + 组件页 `/dev/ui`（仅开发环境可访问） |
| 页面视觉落地 | A5（广场/详情/发布/我的/认证）、A6（聊天/交换/感谢/好友/纪念册/惊喜换） | 375 与 390 宽截图各 1 组，含空/加载/错误态 |
| 管理后台视觉 | A7 | 复用 tokens，桌面 1440 截图 |
| 文案语调统一 | A0 | 文案清单 + 禁用词表 |
| 视觉回归与适配 | A8 | 360/390/430/768/1440 五档截图 + 对比度与点击区检查表 |

**样式写入规则**：`tokens.css` / `base.css` / `components.css` 只由 A5 修改；每个页面仅在自己独占的 `css/pages/<page>.css` 内写页面级样式（统一 `.mcc-<page>-*` 类名前缀）；A7 的 `admin.css` 通过 `@import tokens.css` 复用令牌，不复制色值。

### 3.4 客户端非功能要求

| 项 | 要求 |
| --- | --- |
| 适配 | 360–430px 手机优先；≥768px 时内容居中成 520px 栏 + 背景氛围层 |
| 性能 | 首屏无框架、无外网字体；JS 分包按页面动态 `import()` |
| 离线 | 壳可离线打开，展示「离线，仅浏览缓存」提示；所有写操作需联网 |
| Android | 支持 PWA 安装、返回键行为（hash 路由天然支持）、微信内置浏览器可用 |
| 安全 | 不展示真名/学号/手机号/宿舍；仅显示昵称；公开内容二次确认 |

---

## 4. 服务端模块职责

| 模块 | 职责 | 拥有的集合 | 对外接口（域函数） |
| --- | --- | --- | --- |
| `identity` | 会话、资料、学生认证提交与审核、消息权限、拉黑、注销 | `users`、`verifications` | `login`、`getMe`、`updateProfile`、`submitVerification`、`reviewVerification` |
| `catalog` | 闲置/心愿创建与状态、成色/瑕疵/故事、点赞收藏评论、举报入口 | `items`、`stories` | `createItem`、`getItem`、`likeItem`、`commentItem`、`reportTarget` |
| `feed` | 广场四流聚合、分类/校区/关键词筛选、排序、求换匹配 | 只读投影 | `getFeed`、`search`、`matchWish` |
| `chat` | 会话创建、消息、报价卡、约定卡、已读、免打扰、拉黑校验 | `conversations` | `openConversation`、`sendMessage`、`listConversations` |
| `exchange` | 交换单状态机、双方物品快照、时间地点、取消/异常 | `exchanges` | `createExchange`、`act`、`getExchange` |
| `emotion` | 感谢卡、心情标签、评价维度、纪念册、公开故事 | `exchanges.feedbacks`、`stories` | `submitFeedback`、`publishStory`、`listMemories` |
| `social` | 好友、关注、好友可见范围 | `users.friends`、`follows` | `addFriend`、`follow`、`listFriends` |
| `notify` | 站内通知与未读数 | `notifications` | `push`、`list`、`markRead` |
| `surprise` | 主题惊喜换活动、参与、神秘卡 | `themes` | `listThemes`、`joinTheme` |
| `admin` | 认证审核、内容审核、举报处置、交换异常、指标看板、审计日志 | `reports`、`auditLogs` | `overview`、`moderate`、`resolveReport` |
| `store`（基础设施） | 加载/种子/事务/原子落盘/备份/索引重建 | `data/mycampuscircle.json` | `get`、`find`、`insert`、`update`、`transaction` |
| `scheduler`（基础设施） | 惰性定时：请求到达时结算到期任务（机器人回复、交换推进） | `scheduled` | `schedule`、`flushDue` |

> 集合归属意味着：只有该模块能写这些集合；其他模块需要变更时调用其域函数。

---

## 5. 数据层（JSON）设计

### 5.1 文件与目录

```
MyCampusCircle/data/
  mycampuscircle.json      唯一事实源（单文件，全部集合）
  mycampuscircle.bak.json  每次成功落盘前的上一版（保留 1 份）
  uploads/                 学生证明材料/聊天图片预留（首版仅存文件名占位）
```

### 5.2 集合与关键字段

```jsonc
{
  "version": 1,
  "meta": { "seededAt": "...", "weekAnchor": "..." },
  "users": [{
    "id": "u1", "nickname": "林小满", "avatar": "🍊", "avatarBg": "gradient",
    "realName": "（仅后台可见）", "studentNo": "（仅后台可见）",
    "school": "南山大学", "campus": "东校区", "college": "中文系", "grade": "大二",
    "bio": "", "interests": ["旧书"],
    "verification": { "status": "none|pending|verified|rejected", "email": "", "material": "", "submittedAt": "", "reviewedAt": "", "validUntil": "" },
    "exchangeCount": 3, "thanksCount": 5,
    "friends": ["u3"], "messagePolicy": "all|friends|none", "blocked": ["u5"],
    "joinedAt": ""
  }],
  "items": [{
    "id": "i1", "kind": "item|wish", "ownerId": "u3",
    "title": "", "category": "电子产品|书籍教材|衣物鞋包|生活用品|运动户外|兴趣好物",
    "condition": "9成新", "flaws": "", "story": "",
    "want": "", "openToOther": true,
    "timeSlot": "", "campus": "东校区", "surprise": false, "themeId": null,
    "art": { "emoji": "📖", "from": "#E9D9C6", "to": "#D3B393" },
    "status": "available|reserved|exchanged",
    "likes": ["u1"], "favorites": [], "comments": [{ "id": "", "userId": "", "text": "", "createdAt": "" }],
    "review": "approved|pending|hidden", "reportCount": 0, "createdAt": ""
  }],
  "stories": [{ "id": "s1", "userId": "u3", "exchangeId": "e1", "mood": "认识新朋友",
    "title": "", "content": "", "art": {}, "likes": [], "comments": [], "review": "approved", "createdAt": "" }],
  "conversations": [{ "id": "c1", "users": ["u1","u3"], "itemId": "i1", "exchangeId": null,
    "messages": [{ "id": "m1", "senderId": "u1", "type": "text|offer|meet|system|image", "text": "", "payload": {}, "createdAt": "" }],
    "readBy": { "u1": "" }, "mutedBy": [], "createdAt": "", "updatedAt": "" }],
  "exchanges": [{ "id": "e1", "conversationId": "c1", "requesterId": "u1", "responderId": "u3",
    "itemId": "i4", "offerItemId": "i7",
    "snapshot": { "requester": { "title": "", "art": {}, "condition": "", "flaws": "", "ownerId": "" },
                  "responder": { "..." : "" } },
    "meetTime": "", "meetPlace": "",
    "status": "requested|agreed|confirmed|completed|cancelled|abnormal",
    "agreedBy": [], "confirmedBy": [], "completedBy": [],
    "timeline": [{ "at": "", "text": "", "actorId": "" }],
    "feedbacks": { "u1": { "moods": [], "ratings": [], "card": "", "public": true, "at": "" } },
    "publicStoryId": null, "abnormalReason": null, "createdAt": "", "nextAuto": null }],
  "notifications": [{ "id": "n1", "userId": "u1", "type": "like|comment|wishMatch|exchange|thanks|system|friend", "text": "", "link": {}, "read": false, "createdAt": "" }],
  "reports": [{ "id": "r1", "reporterId": "u4", "targetType": "item|user|story|exchange", "targetId": "", "reason": "", "detail": "", "status": "open|resolved", "resolution": "", "createdAt": "" }],
  "themes": [{ "id": "th1", "name": "一本未知的惊喜书", "emoji": "📦", "desc": "", "rule": "", "joins": 46, "deadline": "" }],
  "verifications": [], "follows": [], "scheduled": [], "auditLogs": [],
  "adminTokens": []
}
```

### 5.3 存储规则（基础设施层实现）

| 规则 | 说明 |
| --- | --- |
| 单写 | 单进程串行写入；`transaction(fn)` 内同步修改，结束后统一标记脏 |
| 落盘 | 脏标记后 150ms 合并写；先写 `mycampuscircle.json.tmp` → `fsync` → `rename`；写前把旧文件复制为 `mycampuscircle.bak.json` |
| 启动 | `mycampuscircle.json` 存在则加载并重建内存索引；损坏则回退 `.bak.json`；都不存在则用种子数据 |
| 索引 | 内存 Map：`userById`、`itemById`、`convByUser`、`exchangeById`、`unreadCount`；启动时重建 |
| 恢复 | 管理后台「重置演示数据」调 `reseed()`（仅本地演示模式开放） |
| 容量 | 试点规模（≤500 用户/2000 物品）下数据文件预计 < 2MB，可接受；不做分片 |
| 演进 | 所有读写经 `store`，将来替换 SQLite 只需重写 `store` 实现，domain 与 API 不变 |

### 5.4 幂等与并发

- 写接口需带 `Idempotency-Key`（客户端用 UUID）；服务端在内存窗口内去重，防误触重复发布/重复发起交换。
- 交换单动作使用**状态前置校验**（乐观并发）：动作不匹配当前状态时返回 `CONFLICT_STATE` 并附最新状态，前端刷新。

---

## 6. 接口边界

### 6.1 约定

- 前缀：`/api/v1`
- 鉴权：请求头 `x-mcc-user`（演示态登录，换取当前用户）；管理端 `x-mcc-admin`
- 请求/响应：`application/json`，响应信封
  ```json
  { "ok": true, "data": {} }
  { "ok": false, "error": { "code": "NEED_VERIFY", "message": "完成学生认证后即可发布" } }
  ```
- 统一错误码：`UNAUTHENTICATED` `NEED_VERIFY` `FORBIDDEN` `NOT_FOUND` `VALIDATION` `CONFLICT_STATE` `RATE_LIMIT` `BLOCKED`
- 分页：`?cursor=&limit=`，返回 `{ items, nextCursor }`；首版 feed 用 `limit` 足够，但契约预留 cursor
- 时间：ISO 8601 字符串；服务端生成，客户端只做展示

### 6.2 接口清单（按模块归属）

**identity**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/auth/login` | 演示账号登录，返回 user + token |
| POST | `/auth/logout` | 退出 |
| GET | `/me` | 我的完整资料（含隐私字段标记） |
| PATCH | `/me` | 昵称/头像/兴趣/简介/消息权限 |
| POST | `/verification` | 提交学生认证（邮箱+证明材料） |
| GET | `/verification` | 我的认证状态 |
| GET | `/users/:id` | 他人公开主页（不返回真名/学号/邮箱） |
| POST | `/me/block` | 拉黑 / 解除 |
| POST | `/me/deactivate` | 注销申请 |

**catalog / feed**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/feed?tab=recommend\|items\|wishes\|stories&category=&campus=&q=&sort=` | 广场聚合流 |
| GET | `/items/:id` | 详情（含物主、评论、我的赞/藏） |
| POST | `/items` | 发布闲置/心愿（需认证） |
| PATCH | `/items/:id` | 编辑/下架（仅本人） |
| POST | `/items/:id/like` | 点赞/取消 |
| POST | `/items/:id/favorite` | 收藏/取消 |
| POST | `/items/:id/comments` | 评论 |
| POST | `/reports` | 举报（物品/用户/故事/交换） |
| GET | `/categories` | 分类与数量（探索页） |

**chat**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/conversations` | 会话列表（含未读、最新消息、物品卡） |
| POST | `/conversations` | 由物品/心愿进入聊天（存在则复用） |
| GET | `/conversations/:id` | 会话详情 + 消息 + 已读结算 |
| POST | `/conversations/:id/messages` | 发送文字/图片/报价卡/约定卡 |
| POST | `/conversations/:id/read` | 已读 |
| POST | `/conversations/:id/mute` | 免打扰 |

**exchange**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/exchanges` | 发起交换单（物品快照 + 时间地点 + 报价物品） |
| GET | `/exchanges/:id` | 交换单详情 + 时间线 + 我的可执行动作 |
| POST | `/exchanges/:id/actions` | `agree｜proposeMeet｜confirm｜complete｜cancel｜reportAbnormal` |
| GET | `/exchanges?role=requester\|responder&status=` | 我的交换单列表 |

**emotion / social / notify / surprise**
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/exchanges/:id/feedback` | 感谢卡 + 心情 + 评价 + 是否公开 |
| POST | `/exchanges/:id/story` | 把本次交换公开为广场故事 |
| GET | `/memories` | 我的交换纪念册 |
| POST | `/users/:id/friend` | 一键加好友（交换后） |
| POST | `/users/:id/follow` | 关注新闲置 |
| GET | `/friends` | 好友列表 |
| GET | `/notifications` | 通知列表 + 未读数 |
| POST | `/notifications/read` | 全部/单条已读 |
| GET | `/themes` | 惊喜换主题 |
| POST | `/themes/:id/join` | 参加（创建带主题的惊喜物品） |
| POST | `/bot/tick` | 仅演示：结算到期机器人动作（前端轮询兜底） |

**admin**（`x-mcc-admin`）
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/admin/login` | 口令登录换 token |
| GET | `/admin/overview` | 北极星指标 + 待办 + 漏斗 |
| GET | `/admin/verifications?status=` | 认证审核队列 |
| POST | `/admin/verifications/:id/review` | 通过 / 驳回（含理由） |
| GET | `/admin/items?review=pending` | 内容审核队列 |
| POST | `/admin/items/:id/review` | 通过 / 下架 |
| GET | `/admin/reports?status=` | 举报队列 |
| POST | `/admin/reports/:id/resolve` | 处置结果 |
| GET | `/admin/exchanges?status=` | 交换异常查询 |
| POST | `/admin/reseed` | 重置演示数据（演示模式） |

### 6.3 关键副作用矩阵（避免各 Agent 各自造轮子）

| 触发 | 副作用 |
| --- | --- |
| 发布闲置/心愿 | 若为心愿 → 同分类下可用物品的物主收到 `wishMatch` 通知 |
| 点赞/评论 | 物主收到通知（自己操作自己不发） |
| 进入聊天 | 会话复用；未读数按 `readBy` 计算 |
| 发送报价卡 | 消息入库，附物品快照，对端通知 |
| 发起交换 | 物品标记 `reserved`；双方收到通知；会话插入系统消息；写入 `nextAuto`（演示） |
| 同意/确认/完成 | 写 `agreedBy/confirmedBy/completedBy`；双方时间线 + 通知；双方完成 → `completed` 且计数 +1 |
| 提交感谢 | `thanksCount` +1（被感谢方）；`公共=true` 可生成故事；写入纪念册投影 |
| 举报 | `reportCount` +1；达到阈值自动置 `review=pending` 待人工 |
| 认证通过 | 解锁发布/聊天/交换权限；发通知 |

---

## 7. 交换单状态机（核心，必须唯一实现）

状态：`requested → agreed → confirmed → completed`，旁支 `cancelled` / `abnormal`。

| 动作 | 允许角色 | 前置状态 | 结果 | 备注 |
| --- | --- | --- | --- | --- |
| `create` | requester | — | `requested` | 生成双方物品快照（标题/图/成色/瑕疵），物品置 `reserved` |
| `agree` | responder | requested | `agreed` | 幂等：重复同意不重复记 |
| `proposeMeet` | 双方 | requested/agreed | 状态不变 | 修改时间地点会清空 `confirmedBy`，需重新确认 |
| `confirm` | 双方 | agreed | 双方都确认 → `confirmed` | 单方确认仅追加数组 |
| `complete` | 双方 | confirmed | 双方都完成 → `completed` | 解锁感谢卡；双方 `exchangeCount` +1；物品置 `exchanged` |
| `cancel` | 双方 | requested/agreed/confirmed | `cancelled` | 需理由；物品回 `available` |
| `reportAbnormal` | 双方 | agreed/confirmed | `abnormal` | 进入后台异常队列；物品保持 `reserved` 待人工 |
| `feedback` | 双方 | completed | 状态不变 | 每方一份；可公开为故事 |

规则：
1. 同一对用户、同一物品，未结束的交换单只能有一张。
2. 任何动作都由服务端校验 `actorId` 与角色，不信任前端。
3. 时间线文案由服务端生成，前端只展示。

---

## 8. 演示机器人策略（需你确认）

单用户演示要能走完闭环，建议：**对端为种子演示账号时，自动响应**。

- 聊天：发出消息后 3–6s，对端按上下文返回一句自然回复（报价/时间/感谢不同话术）。
- 交换：发起后对端自动「同意」；我方确认后对端自动「确认」；我方完成 1 次后对端自动完成。
- 实现：**惰性定时**——写入 `nextAuto { at, action, actorId }`，任意 API 请求到达时结算到期项，无后台常驻定时器，重启不丢。
- 开关：`DEMO_BOT=1`（默认开），管理后台可查「演示模式」标识。真实上线时关掉即可。

如果你希望演示时**手动切换两个账号**来模拟双方，这块可以整体去掉（各页面仍支持账号切换）。

---

## 9. Agent 分工与依赖顺序

### 9.1 文件归属（并行不冲突的前提）

| Agent | 角色 | 独占文件（相对 `MyCampusCircle/`） | 交付物 |
| --- | --- | --- | --- |
| **A0（我）** | 架构 / 契约 / 集成 | `docs/*`、`server.js`、`server/router.js`、`server/seed/mycampuscircle.seed.js`、`package.json`、`tests/e2e/*` | 契约冻结、种子数据、路由装配、端到端验收 |
| **A1** | 后端基础 + 身份认证 | `server/lib/*`、`server/domain/identity.js`、`server/domain/admin.js`、`server/routes/identity.js`、`server/routes/admin.js` | 存储/事务/调度、登录、认证提交与审核、管理后台 API |
| **A2** | 物品 / 广场 / 搜索 / 惊喜换 | `server/domain/catalog.js`、`feed.js`、`surprise.js`、`server/routes/catalog.js`、`feed.js`、`surprise.js` | 发布、详情、点赞收藏评论、聚合流、搜索、主题活动 |
| **A3** | 聊天 + 交换单状态机 | `server/domain/chat.js`、`exchange.js`、`server/routes/chat.js`、`exchange.js` | 会话/消息/报价卡/约定卡、状态机全部动作、通知副作用 |
| **A4** | 情绪反馈 + 好友 + 通知 + 纪念册 | `server/domain/emotion.js`、`social.js`、`notify.js`、`server/routes/emotion.js`、`social.js`、`notify.js` | 感谢卡、纪念册、好友、通知、公开故事 |
| **A5** | 前端骨架 + 设计系统 + 广场/搜索/详情/发布/我的/认证/通知 | `public/index.html`、`manifest.webmanifest`、`sw.js`、`public/css/tokens.css`、`base.css`、`components.css`、`public/css/pages/{home,explore,item,publish,me,verify,notifications}.css`、`public/js/core/*`、`public/js/app.js`、`public/js/pages/{home,explore,item,publish,me,verify,notifications}.js` | 可运行壳、MCC 组件库、上述页面 |
| **A6** | 前端 聊天/交换单/感谢卡/好友/纪念册/惊喜换/设置 | `public/css/pages/{messages,chat,exchange,thanks,friends,memories,surprise,settings,profile}.css`、`public/js/pages/{messages,chat,exchange,thanks,friends,memories,surprise,settings,profile}.js` | 交换闭环前端 |
| **A7** | 管理后台 | `public/admin.html`、`public/css/admin.css`、`public/js/admin.js` | 认证审核、内容审核、举报、交换异常、指标看板 |
| **A8** | 质量与适配 | `docs/test-plan.md`、`tests/e2e/mcc-*.test.mjs`、`docs/qa-report.md` | Android/桌面适配检查、8 条闭环用例、缺陷清单 |

> 冲突规避：`server.js` 与 `js/app.js` 只由 A0/A5 维护；其余 Agent 以「路由模块导出 routes 数组由 server 自动装配」「页面文件自注册」的方式接入，**不改公共文件**。命名统一遵循 §1.1（`mcc-` 前缀、`x-mcc-*` 头、`MCC_*` 环境变量）。

### 9.2 依赖顺序（阶段制，非时间估算）

```
P0 契约冻结（A0）
     ├─ 数据模型 + API 清单 + 错误码 + 页面契约 + 种子数据规格
     ▼
P1 基础设施与身份（A1）            ← 所有后端的前置
     ├─ store/事务/原子写/索引/惰性调度
     ├─ 登录、认证提交与审核
     └─ /api/v1 骨架可跑通 + 种子数据加载
     │
     ├────────────┬────────────┬────────────┐
     ▼            ▼            ▼            ▼
P2  A2 物品/广场   A3 聊天/交换   A4 情绪/社交   A7 管理后台
     （依赖 P1）     （依赖 P1）    （依赖 P1+A3）  （依赖 P1+A2）
     │
P2' A5 前端骨架 + 首屏（可先接 P1 的 seed 数据，不等 A2–A4）
     ▼
P3  A6 交换闭环前端（依赖 A5 设计系统 + A3/A4 接口就绪）
     ▼
P4  集成（A0）：路由装配、跨域副作用核对、端到端 8 条用例
     ▼
P5  质量与适配（A8）：Android 真机/模拟器、桌面浏览器、PWA 安装、异常分支
     ▼
P6  预览部署：启动服务 + 桌面浏览器标签页 + 手机同一局域网地址
```

**可并行窗口**：A2/A3/A4/A7 四路并行；A5 在 P1 后即可开工（先用种子数据），A6 等 A5 的 `core/ui.js` 与 tokens 落地后再并行。

### 9.3 交接纪律

1. 任何 Agent 不得修改他人独占文件；需要变更契约 → 提交给 A0，由 A0 更新文档并广播。
2. 每个后端 Agent 交付时必须附：接口自测 curl 用例 + 覆盖的错误码。
3. 每个前端 Agent 交付时必须附：页面截图/关键交互说明 + 空态/加载态/错误态处理。
4. A0 在 P4 统一跑 `tests/e2e`，不通过则退回对应 Agent。

---

## 10. 端到端验收用例（P4/P5 必须全绿）

1. 未认证用户浏览广场 → 点「我想要」→ 被拦截并引导认证 → 提交材料 → 后台通过 → 恢复操作。
2. 发布闲置（含故事/瑕疵/想换什么）→ 广场可见 → 他人点赞评论 → 物主收到通知。
3. 发布心愿 → 同分类物品物主收到「求换匹配」通知。
4. 从物品详情进入聊天 → 发报价卡 → 约定时间地点 → 发起交换单。
5. 交换单：对方同意 → 双方确认 → 双方完成 → 物品状态变 `exchanged`，双方计数 +1。
6. 完成后提交感谢卡（心情+评价+留言）→ 生成纪念卡 → 加入纪念册 → 一键加好友。
7. 举报物品/用户 → 后台举报队列可见 → 处置后状态更新；交换异常单在后台可查。
8. Android Chrome（360–430px）与桌面浏览器完整走通上述 1–6，无横向滚动、无遮挡、点击区达标。

---

## 11. 风险与对策

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| JSON 单文件并发写 | 数据损坏 | 单写事务 + tmp/rename + bak + 启动校验；域名逻辑禁止直接写文件 |
| 多 Agent 并行冲突 | 代码互踩 | 文件独占矩阵 + 契约冻结 + 自动装配路由 |
| 演示机器人被误当真实功能 | 交付歧义 | 环境变量开关 + 后台「演示模式」标识 |
| 无真实图床 | 视觉廉价 | 统一「渐变+emoji+噪点」生成器，视觉一致 |
| 手机访问不到 localhost | 演示失败 | 服务监听 `0.0.0.0`，输出局域网地址 + 桌面标签页预览 |
| 认证前置把演示卡死 | 无法体验 | 种子账号含「已认证」与「待认证」各一，并保留后台一键通过 |

---

## 12. 待你确认的 5 个决策

1. **客户端形态**：确认用「响应式 PWA（Android 浏览器可安装）」一套代码覆盖手机+浏览器？若必须出 APK，再加 Capacitor 壳（会增加构建链，架构预留但不默认做）。
2. **演示机器人**：是否采用 §8 的「对端自动同意/回复」（推荐，便于单人演示）？还是只保留手动切换账号？
3. **认证门槛**：发布/聊天/交换是否都强制学生认证（与文档一致）？还是允许「浏览+聊天」先放开，仅发布与交换强制？
4. **管理后台入口**：演示用固定口令 + 简易 token 是否可接受（不做账号体系）？
5. **配色方向**：视觉骨架按闲鱼（吸顶搜索 / 双列瀑布流 / 底部凸起发布 / 详情双 CTA），品牌色用**松绿 `#0F6B58` + 柿子橙 `#F2683C` + 纸白 `#F7F4EE`**（明确避开闲鱼黄）。是否按此落地？也可换「梅子紫 + 抹茶绿」或「靛蓝 + 杏色」，只需改 `tokens.css`。

确认后我按 P0→P6 派发任务并开始实现。
