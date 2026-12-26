# MyCampusCircle · A8 测试计划

> 角色：A8「质量、适配与验收」（QA / 质量工程）
> 对应规范：`AGENT_TASK.md`、`docs/03-接口契约.md`、`docs/04-验收标准.md`、`docs/05-视觉与UI规范.md`
> 交付范围：`tests/e2e/*.mjs`（运行器 + 公共工具 + 8 个测试文件）、本文档、`docs/qa-report.md`，以及工作区内截图目录 `docs/screens/`。
> 边界声明：A8 只编写测试与验证证据，**不修改任何业务代码、配置、脚本或 01–05 文档**。

---

## 1. 测试目标与范围

### 1.1 目标

1. 用一个可一键执行、零第三方依赖的脚本 `node tests/e2e/run.mjs` 证明：当 A1–A7 业务包与 A5–A7 前端包合并到 A0 基线后，`docs/04-acceptance.md` 的 8 条 E2E 业务闭环与契约约束真实可用。
2. 自动覆盖安全与质量底线：认证门槛（`NEED_VERIFY`）、学生认证审核流、交换状态机与角色限制、幂等重放、越权读取/操作、路径穿越、C 端响应与页面源码隐私（真名/学号/邮箱/手机号）。
3. 提供五档（360 / 390 / 430 / 768 / 1440）设备模拟截图与横向滚动、点击热区（≥44px）、文本对比度（≥4.5:1）等可量化测量，以及缺陷登记与回归机制。

### 1.2 范围内 / 范围外

| 类型 | 内容 |
| --- | --- |
| 范围内 | HTTP API 黑盒验收（`/api/v1/**`，仅 Node 原生 `fetch`）；会话机器人惰性结算与交换推进；管理端审核/下架/举报/异常处置；安全/越权/幂等/隐私扫描；C 端与管理端运行态页面的五档截图与布局测量 |
| 范围外（不替代） | 单元测试与代码覆盖率、长时间压测、生产数据库高可用演练；A8 对业务缺陷的直接修复（只记录并指派责任包） |
| 需人工/真机补测 | 实体 Android Chrome 安装到主屏（PWA）、微信内置浏览器实机、Safari 实机、键盘读屏等辅助技术实操（见 §7 风险） |

---

## 2. 测试环境

| 项 | 配置 |
| --- | --- |
| 被测工程 | MyCampusCircle（基线 `baseline=1.0.0`；正式验收对象为 A0 合并 A1–A7 后的工程） |
| 运行平台 | Windows（PowerShell 5 兼容）；Node.js v26（原生全局 `fetch`、`assert/strict`） |
| 服务入口 | `<project>/server.js`（运行器自动拉起子进程） |
| 监听端口 | 固定 `MCC_PORT=4100`、`MCC_HOST=127.0.0.1` |
| 数据目录 | 每次运行 `fs.mkdtempSync(os.tmpdir() + '/mcc-e2e-')` 生成**独立临时目录**，通过 `MCC_DATA_DIR` 注入，绝不读写工程内 `data/` |
| 演示机器人 | `MCC_DEMO_BOT=1`（由运行器显式开启） |
| 管理口令 | 读取环境变量 `MCC_ADMIN_PASSWORD`，默认 `nanshan2026`（与种子/契约一致） |
| 浏览器测量 | 本机 Chrome（`--headless=new`）+ Chrome DevTools Protocol（`Emulation.setDeviceMetricsOverride` + 触摸模拟 + `Page.captureScreenshot` + `Runtime.evaluate`），脚本零依赖 |

调试便利开关（不影响默认验收路径）：设置 `MCC_E2E_BASE=http://127.0.0.1:<port>` 时，`run.mjs` 会复用已启动的服务而不自行 spawn/清理；默认不传任何环境变量时严格按 §4.1 自动拉起 4100。

---

## 3. 测试架构与工具

```
tests/e2e/
├── run.mjs               # 运行器：临时目录 → spawn → health 轮询 → 顺序跑 8 文件 → 汇总 → kill/清理 → 退出码
├── helpers.mjs           # 公共工具：HTTP 封装 / assert / login 缓存 / adminLogin / poll / 归一化 / 隐私集合
├── mcc-auth.test.mjs     # 1. E2E-1 认证门槛与学生认证
├── mcc-plaza.test.mjs    # 2. E2E-2 广场与发布审核
├── mcc-wish.test.mjs     # 3. E2E-3 心愿匹配
├── mcc-chat.test.mjs     # 4. E2E-4（前半）会话与消息机器人
├── mcc-exchange.test.mjs # 5. E2E-4（后半）+ E2E-5 交换状态机
├── mcc-thanks.test.mjs   # 6. E2E-6 感谢/纪念册/公开故事
├── mcc-admin.test.mjs    # 7. E2E-7 举报/异常/拉黑与管理后台
└── mcc-guard.test.mjs    # 8. E2E-8 安全/越权/幂等/隐私底线（配合视觉测量覆盖多端与适配）
```

### 3.1 `helpers.mjs` 核心约定

- `req(method, p, { body, token, adminToken, headers, idempotencyKey, raw })`：
  - 默认补 `/api/v1` 前缀；`raw:true` 时不补前缀（用于 `/`、`/server.js`、编码穿越路径等静态/攻击路径）。
  - C 端令牌放 `x-mcc-user`，管理端令牌放 `x-mcc-admin`（两者严格分离）。
  - 所有 `POST` 默认自动生成唯一 `Idempotency-Key`（模拟契约要求的前端行为），需要测幂等重放时显式传固定键。
  - 返回 `{ status, ok, text, json, data, error, headers }`，其中 `data` 为成功信封的 `data`，`error` 为失败信封的 `error`。
- `login(userId)`：走 `POST /auth/login` 换真实 token（带进程内缓存，避免重复建 session 拖慢套件）；`adminLogin()`：走 `POST /admin/login` 换独立管理 token。
- `assertStatus(r, codeOrArray, label)`、`assertCode(r, code, label)`、`expectOk(r, label)`：断言失败时抛出中文定位信息，**包含期望状态码/错误码、实际值与响应体原文片段（最多 500–800 字符）**，并附带测试文件行号堆栈。
- `poll(fn, { timeout=8000, interval=500, label })`：默认严格遵循 AGENT_TASK §4.3——机器人/异步场景**最多等 8 秒、每 500ms 轮询一次**，满足后立即返回（不做固定 `sleep(10s)`），超时抛出最后一次值与错误摘要。由于路由在每次请求前执行 `router.tick()`，高频轮询天然驱动惰性机器人结算。
- 契约允许的 WIP 返回差异归一化：`asExchange(data)`（`data.exchange` 或直接 view）、`asConversationDetail`。**仅放宽包裹形状，不放宽状态码、角色、计数、物品状态或隐私断言。**

### 3.2 运行器生命周期

1. 检查 `server.js` 存在；创建系统临时数据目录；`spawn(process.execPath, ['server.js'], { env })`。
2. 轮询 `GET http://127.0.0.1:4100/api/v1/health`（间隔 250ms，总超时 30s），要求 `ok:true` 且 `data.ok` 为真；失败时打印子进程日志尾部并退出 1（清理已启动资源）。
3. 按固定顺序依次 `import` 并 `await mod.default(state)` 执行 8 个文件；每个文件独立 `try/catch`，单文件失败**不中断后续文件**，以便一次跑出完整失败分布；结果记入 `state` 传递（仅 `completedExchangeId` 等少量产物跨文件复用）。
4. 打印逐文件通过/失败表格与总耗时；`child.kill('SIGTERM')` 终止服务并兜底强杀，递归删除临时数据目录（带 `os.tmpdir()` 前缀安全守卫）。
5. 任一文件失败则 `process.exitCode = 1`，否则 `0`。

---

## 4. 用例矩阵

执行顺序按业务状态依赖排列（认证通过 → 广场/心愿 → 聊天 → 交换完成 → 感谢 → 后台处置 → 全局安全与隐私扫描），但各套件尽量使用自建实体隔离，降低对种子可变状态的耦合。

| 顺序 / 文件 | 对应 docs/04 | 核心覆盖点与关键断言 | 主要账号 / 数据 |
| --- | --- | --- | --- |
| 1 `mcc-auth.test.mjs` | E2E-1（步骤 1–7）+ §4 隐私 | 未登录 `/me` 与 `POST /items` → 401 `UNAUTHENTICATED`；`/auth/demo-accounts` 含 u5 pending；u5 可浏览 feed/i1，发布与发起会话 → 403 `NEED_VERIFY`；非 `.edu.cn` 邮箱与缺材料 → 400 `VALIDATION`；合法提交后 `pending`；错误管理口令 → 401；管理端 pending 队列含 u5（含管理端可见 realName），通过后 u5 `verified=true`、`validUntil` 写入；u5 发布物品恢复成功；`/users/u1`、`/items/i1` 无隐私且 `PublicUser` 无 `realName/studentNo/email` 键；`/me` 有 `realNameMasked` 且无完整真名 | 匿名、`u5`、`u1`、管理端 |
| 2 `mcc-plaza.test.mjs` | E2E-2（步骤 1–4） | 4 个 tab（recommend/items/wishes/stories）均返回非空 `entries` 且类型匹配；`/categories` 分类含 name/color/count；`category=书籍教材` 与 `campus=东校区` 过滤后无串类/串校区；搜索「小王子」命中 `i1`、乱码词返回空；`u1` 完整字段发布新物品 → `approved`/`available`，详情可开且广场可搜到；`u3` 点赞（`liked:true`）、收藏（`favorited:true`）、评论（返回 `comment.id/user.id='u3'`）→ `u1` 收到 `like` 与 `comment` 通知；标题含「代购」→ `review=pending` 且广场搜索不可见 → 管理端 pending 队列存在 → `approve` 后广场可见 | `u1`、`u3`、管理端；自建唯一标题物品 |
| 3 `mcc-wish.test.mjs` | E2E-3（步骤 1–3） | `u1` 发布「想要一盏护眼台灯 …」（kind=`wish`、生活用品）→ 出现在 `tab=wishes`；动态发现同分类 available 非本人 `owner.id`（种子兜底 `u6`）→ 轮询至少一位物主收到 `type=wishMatch` 且关联该心愿/标题的通知；该物主以心愿 id 调用 `POST /conversations`（心愿卡「我也想换」）→ 会话关联该心愿且重复进入复用同一 `cid` | `u1`、物主（动态/`u6`） |
| 4 `mcc-chat.test.mjs` | E2E-4（步骤 1–2）+ 未读/免打扰 | `u1` 对 `i1`（物主 `u3`）建会话：`other.id='u3'`、item 为 `i1`，再次进入复用同一 `cid`；文字 / `offer`（`i7` 快照，含标题与 itemId）/ `meet`（含时间地点）三类消息返回对应类型与 payload；8s 内轮询到 `u3` 的非系统文字回复；机器人回复后 `u1` 再发一条文字，`u3` 列表 `unread≥1`，打开详情 + `POST .../read` 后 `unread===0`；`mute` 开关切换并同步到摘要 | `u1`、`u3`、`i1`、`i7` |
| 5 `mcc-exchange.test.mjs` | E2E-4（步骤 3–4）+ E2E-5 | 自建一对全新物品（`u3` 目标 T、`u1` 出价 O）避免与种子 e2 冲突；`u1` 建会话后发起交换：`status=requested`、`requester.id='u1'`、`responder.id='u3'`、`mineItemId=O`、`theirsItemId=T`、timeline/actions 非空；T、O 均变 `reserved`；会话有系统消息且 `u3` 收 `exchange` 通知；**requester `u1` 立即调 `agree` → 403 `FORBIDDEN`**；轮询机器人 `agree` → `agreed` 且 `agreedBy` 含 `u3`；`u1` 带固定幂等键 `confirm` 后**重放同键同体** → 200、`Idempotency-Replay: true`、`confirmedBy` 中 `u1` 仅 1 次；轮询双方确认 → `confirmed`；`u1` `complete` 后轮询机器人完成 → `completed`（`completedAt` 非空）；终态再 `complete` → 409 `CONFLICT_STATE`；T/O 变 `exchanged`、双方 `/me` `exchangeCount` 各 `+1`；timeline 节点含 `at/text` 且开放 `feedback`；把 `completedExchangeId` 写入 `state` | 新建物品、`u1`、`u3` |
| 6 `mcc-thanks.test.mjs` | E2E-6（步骤 1–4，见注） | 对未完成种子单 `e2`（agreed）提交 feedback → 409 `CONFLICT_STATE`；对 `state.completedExchangeId` 提交 `moods/ratings/card/public:true/storyTitle` → `exchange.feedbacks` 可见本人反馈且 `canFeedback===false`；同一用户重复 feedback → 409；`u3` `/me` `thanksCount` 精确 `+1` 且收到 `thanks` 通知；`GET /memories` 含该单、`other.id='u3'` 与本人留言卡；公开故事进入 `tab=stories`（`exchangeId` 或 `publicStoryId` 匹配） | `u1`、`u3`、上一步已完成单 |
| 7 `mcc-admin.test.mjs` | E2E-7（步骤 1–4） | 错误口令与无 `x-mcc-admin` → 401 `UNAUTHENTICATED`；`/admin/overview` 结构完整（`northStar.value` 数值、queue 四项数值、totals、series/funnel 数组）；pending 队列含 `u8` 且管理端行含 `realName`，通过后 `u8` 进 verified 列表且 `/me` `verified=true`；新建物品由管理端 `hide` → `review='hidden'`，匿名详情 404 `NOT_FOUND` 且广场不可见；自建物品被 `u1` 举报（`reason='描述不符'`）→ open 队列含新举报与种子 `r2` → `resolve(action='hideItem')` → resolved 列表含该举报（有 resolution）且物品详情 404；种子异常单 `e3` 在 abnormal 队列 → `resolve(action='cancel')` → `status='cancelled'` 且关联 `i14` 回 `available`；**自建独立交换单推进至 `agreed` → C 端 `reportAbnormal` → 状态变 `abnormal` 且进入后台异常队列 → 后台取消成功**；**`u1` 拉黑 `u5` 后 `u5` 在该会话发消息 → 403 `BLOCKED`**（finally 中解除拉黑恢复数据） | 管理端、`u1`、`u3`、`u5`、`u8`、`e3` |
| 8 `mcc-guard.test.mjs` | E2E-8（安全/隐私底线）+ AGENT_TASK 4.2 guard | 7 种路径穿越/源码路径（编码 `%2f`、`%2e%2e`、`%5c` 及 `/server.js`、`/package.json`）响应**不含** `win.ini` 或 Node 服务端源码特征且状态码 <500；无 token 访问 `/admin/overview` → 401；未登录 `GET /exchanges` → 401；非参与方 `u5` 读 `e2` / 对 `e2` `agree` → 403 `FORBIDDEN`；固定 `Idempotency-Key` 两次 `POST /items` → 第二次 `Idempotency-Replay: true`、返回同 `item.id`、`GET /items?kind=item` 中同名物品恰好 1 条；**C 端公开接口（8 个）与登录态接口（8 个）响应 + `public/` 页面源码（排除 `fixtures`）+ 运行时首页 HTML** 扫描无隐藏真名、学号、邮箱及手机号正则命中 | 匿名、`u5`（非参与方）、`u1` |

> **注（覆盖边界透明说明）**：
> - E2E-6 步骤 4 提到故事「可点赞评论」，但 `docs/03` 路由表只定义了 `/items/:id/like` 与 `/items/:id/comments`（面向 items 集合），未定义任何 `/stories/**` 点赞/评论端点（故事存放在独立 `stories` 集合）。为避免断言一个未冻结的接口制造假红，自动化仅断言到「公开故事进入故事流」；端点缺口已作为缺陷 D3 登记（见 `qa-report.md`），待 A0 冻结契约后补断言。
> - `mcc-thanks` 正向用例复用 `mcc-exchange` 刚完成的交换单（种子 `e1` 已带 u1 的 feedback，不能用来测首次提交）；若单独重跑 `mcc-thanks` 而未先跑 `mcc-exchange`，会以明确报错提示缺少前置已完成单。正式验收统一通过 `run.mjs` 顺序执行，无此问题。

---

## 5. 隐私断言方法（严谨性说明）

- 隐私集合动态读取工程 `server/seed/mycampuscircle.seed.js` 中用户的 `realName / studentNo / email`（失败时使用同值内置清单）。
- **区分「隐藏真名」与「公开昵称」**：种子中 `u4 周野`、`u6 顾笙`、`u7 白露` 的 `realName` 与公开 `nickname` 字面相同，这些词作为公开昵称出现在列表/评论里属正常设计，不能简单做字符串封禁。因此采用三层组合判定：
  1. **字段级断言**：`PublicUser` 不含 `realName`、`studentNo`、`email` 键；`/me` 提供 `realNameMasked`（如 `林**`）。
  2. **异名真名与全部学号/邮箱集合**：与昵称不同的真名（`林嘉禾、陈屿舟、苏念之、何知遥、罗一鸣`）在 C 端任何端点（含 `/me`）一律禁止；学号与邮箱在除本人 `/me`（允许本人邮箱与已脱敏学号）外的 C 端响应一律禁止。
  3. **手机号正则**：所有被扫响应与源码额外检查 `/(?<![0-9])1[3-9]\d{9}(?![0-9])/`，非数字边界避免误判 13 位毫秒时间戳。
- 页面源码扫描范围为 `public/` 下实际页面加载的 `.html/.js/.css/.webmanifest/.svg/.json`，排除 `fixtures/`（Mock 数据目录）。`fixtures` 单独通过 HTTP 可达性评估并登记风险 D4，不用它把合并后的必跑套件刷红。

---

## 6. 通过标准（合并门禁）

同时满足以下全部条件方可判为「A8 验收通过」：

1. 在 **A0 合并 A1–A7（业务及对应前端）后的工程根目录**执行 `node tests/e2e/run.mjs`，8 个文件全部 PASS，进程退出码为 `0`。
2. **可重复性**：不修改代码、连续执行两次，结果均为 8/8 PASS（退出码均 0）；两次运行互不残留状态——临时数据目录运行后被删除、端口 4100 无残留监听、工程内 `data/` 目录不产生 `mycampuscircle.json` 等运行文件。
3. 覆盖与定位：8 个测试文件各有明确业务断言（远不止断言 HTTP 200），任何失败均能从断言消息直接看到「期望 vs 实际 + 响应体 + 文件行号」。
4. 性能与体验约束：机器人异步动作全部使用 ≤8s、500ms 间隔轮询，无固定长 `sleep` 拖慢套件；本地无第三方测试框架依赖。
5. 隐私底线：C 端响应与页面源码无真名（非公开昵称）/学号/邮箱/手机号泄露；越权 403、未登录 401、未认证 `NEED_VERIFY` 全数通过。
6. 视觉与适配：五档截图存在且为真实运行态；基线可测部分无横向滚动、点击区 ≥44px；正文对比度 ≥4.5:1。未合并前端模块导致的未覆盖项须在报告中显式列出，不得以静态页面冒充。

---

## 7. 风险与应对

| 风险 | 影响 | 应对 / 缓解 |
| --- | --- | --- |
| 当前 A8 独立工作区仅含 A0 基线（`domain/*`、`routes/*` 为占位，A5–A7 前端未合入） | 直接对未合并工程跑 `run.mjs` 会大量 404/401 失败，属**预期未合并状态**而非合并后缺陷；基线前端也无法走通真实 8 页 UI 截图与交互 | 报告严格区分「基线未合并缺口」与「真实实现缺陷」；测试正确性在工作区外的临时契约预言机上验证并保留完整日志；最终门禁明确交回 A0 合并后复跑 |
| WIP 接口返回包裹不一致（契约已提示 `actions` 可能直接返回 view） | 直接取 `data.exchange` 得到 undefined 引发误报 | `asExchange`/`asConversationDetail` 兼容包裹层，同时对状态值、字段值、错误码保持严格断言 |
| 机器人时序为惰性结算（依赖请求触发 `tick()`） | 测试发完请求后傻等而机器人未结算 | 统一用 500ms 间隔 `GET` 轮询驱动结算；轮询超时 8s 与契约一致 |
| 幂等记录 200 条上限（`router.js` 中 `slice(0, 200)`） | 10 分钟有效期内若密集写入超过 200 个键，最老键被挤出，重放旧请求可能再次执行 | 测试内幂等重放紧接首次请求完成（不受容量挤压）；容量窗口风险登记为 P3 观察项 D7 交 A0 |
| 跨套件数据依赖（如交换单/通知） | 某套件中途失败导致后续级联失败，干扰定位 | 每个套件自建带随机后缀的物品/标题；`state` 传递依赖失败时给出明确中文前置提示；管理端与 guard 不破坏种子 `e2` 状态 |
| 实体 Android、微信内置浏览器、Safari、PWA 添加到主屏与 1280/1440 完整后台 | 本次纯 CLI/无头环境无法替代真机交互 | 用 Chrome CDP 设备模拟（含移动标志与触摸）覆盖 5 档宽度；真机与 PWA/浏览器矩阵明确列为合并后人工补测项（见 qa-report §5/§7） |
