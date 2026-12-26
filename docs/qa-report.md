# MyCampusCircle · A8 QA 验收报告

> 角色：A8「质量、适配与验收」
> 测试计划：`docs/test-plan.md`
> 运行入口：`node tests/e2e/run.mjs`（Node 原生 `fetch` + `assert`，零第三方依赖）
> 本报告所有数字、截图与响应片段均来自真实命令执行结果；**未用任何假 UI 或编造结果代替未交付模块**。

---

## 1. 结论先行

| 评估对象 | 结论 | 依据摘要 |
| --- | --- | --- |
| A0 基线可用性（未合并 A1–A7） | **基线本身健康** | `tests/smoke.mjs` 通过（退出码 0）；`/api/v1/health` 200，`baseline=1.0.0`、`demoBot=true` |
| A8 测试资产正确性与可重复性 | **通过（工作区外契约预言机上连续两次全绿）** | 最终版本连续两次 `run.mjs` 均 `8/8 PASS`、退出码 `0`；临时数据目录 0 残留、端口 4100 释放、工程 `data/` 零写入 |
| 纯 A0 未合并基线直跑 E2E | **失败（预期内，非测试缺陷）** | `0/8 PASS`，退出码 `1`；业务接口 404 `NOT_FOUND`，责任包为尚未合入的 A1–A4/A7；失败输出含期望/实际与响应体 |
| 已发现真实问题（基线 A0 / 契约 / 前端占位） | **记录 7 项（P1×1、P2×2、P3×4）+ 1 项测试资产自修正闭环** | 详见 §6 缺陷表。P1：`/api/v1/meta` 白名单在册但无路由返回 404（A0）。隐私与越权底线在可测范围内未发现 P0 泄露/越权问题 |
| **合并门禁建议** | **暂缓放行（Hold），待 A0 合并后在真实合并工程复跑** | 当前 A8 工作区只含 A0 基线（`server/routes/*` 除 health 外均为占位），**无法在此包内证明合并后的 `run.mjs` 全绿**。放行条件见 §9 |

---

## 2. 交付物与文件权限核验

### 2.1 A8 交付清单

- `tests/e2e/helpers.mjs`（HTTP、断言、登录缓存、`poll`、契约归一化、隐私集合工具）
- `tests/e2e/run.mjs`（4100 端口、临时 `MCC_DATA_DIR`、`MCC_DEMO_BOT=1`、health 轮询、顺序执行、汇总、清理、非零退出码）
- 8 个测试文件：`mcc-auth` / `mcc-plaza` / `mcc-wish` / `mcc-chat` / `mcc-exchange` / `mcc-thanks` / `mcc-admin` / `mcc-guard`（均为 `.test.mjs`）
- `docs/test-plan.md`、本文档
- 工作区截图目录：`docs/screens/`（含 6 张 PNG；**按 `OWNERSHIP.json` 与 `verify-return.mjs` 白名单规则，`docs/screens/**` 不进入 `returns/A8-*.zip`**，只在本报告和工作区中引用/查验，以保证回收包 100% 合规）

### 2.2 非 A8 文件零改动证明（SHA-256 对账）

使用根目录 `baseline-manifest.json`（68 个基线文件的 SHA-256）对工作区全量文件做内容哈希对账：

- **67 / 68** 个条目「路径 + SHA-256」与基线**完全一致**；
- **修改文件数 = 0**（`server/**`、`public/**`、`scripts/**`、`package.json`、`tests/smoke.mjs`、`OWNERSHIP.json` 等全部原样未动）；
- 缺失 1 项：`docs/02-共享基线包说明.md`（上传的原始压缩包内即未包含该条目内容，非本次删除）；
- **非 A8 新增文件 = 0**（排除 `tests/e2e/*.mjs`、两份 A8 文档、`docs/screens/`、`returns/` 后，除基线自带的 `AGENT_TASK.md`、`baseline-manifest.json` 和 `.gitkeep` 外无其它新增文件）；
- 权限与改动面结论：**满足 AGENT_TASK §2 独占与禁改要求**。

---

## 3. 测试执行结果

环境：Windows + PowerShell 5，Node.js v26.13.0（原生 `fetch`），本机 Chrome（`--headless=new` 用于截图/测量），服务端口 4100（E2E）/ 4188（截图），管理口令默认 `nanshan2026`。

### 3.1 基线冒烟测试

命令：`node tests/smoke.mjs`（外部通过临时 `MCC_DATA_DIR` 指定隔离目录）
输出：`✓ 基线冒烟测试通过：health / 静态首页 / 种子数据加载`，退出码 **0**。

### 3.2 规范工作区（纯 A0 基线）直接执行 `node tests/e2e/run.mjs`

这是评审在本工作区直接运行命令时会看到的真实结果，完整保留如下：

- 运行器正常启动 4100 服务并等到健康检查通过：
  `✓ 服务就绪：baseline=1.0.0 users=8 items=22 exchanges=3 demoBot=true`
- 8 个测试文件**全部执行并汇总**（未因前序失败而中止），结果 **`文件：8  通过：0  失败：8`**，进程退出码 **`1`**。
- 代表性失败输出（信息含期望值、实际值、响应体与堆栈行号，可直接定位）：

```text
✗ FAIL mcc-auth.test.mjs (8ms)
  AssertionError [ERR_ASSERTION]: 未登录 /me：期望 HTTP 401，实际 404；响应：{"ok":false,"error":{"code":"NOT_FOUND","message":"接口不存在"}}
      at assertStatus (.../tests/e2e/helpers.mjs:113:10)
      at run (.../tests/e2e/mcc-auth.test.mjs:26:3)
...
 ✗ mcc-auth.test.mjs        — 未登录 /me：期望 HTTP 401，实际 404 ...
 ✗ mcc-plaza.test.mjs       — 用户 u1 登录：期望 HTTP 200，实际 404 ...
 ✗ mcc-wish.test.mjs        — 用户 u1 登录：期望 HTTP 200，实际 404 ...
 ✗ mcc-chat.test.mjs        — 用户 u1 登录：期望 HTTP 200，实际 404 ...
 ✗ mcc-exchange.test.mjs    — 用户 u1 登录：期望 HTTP 200，实际 404 ...
 ✗ mcc-thanks.test.mjs      — 用户 u1 登录：期望 HTTP 200，实际 404 ...
 ✗ mcc-admin.test.mjs       — 错误管理口令：期望 HTTP 401，实际 404 ...
 ✗ mcc-guard.test.mjs       — 无令牌管理端：期望 HTTP 401，实际 404 ...
 文件：8  通过：0  失败：8
```

- 补充说明：
  1. 失败根因是 A1–A4、A7 的路由文件在本工作区均为空占位（`module.exports = []`），业务路由未注册。A0 的 `router.js` 先匹配路由（未命中在第 130 行抛 404），再做登录检查（第 143 行），因此**未注册路由即便不带 token 也返回 404 而非 401**；合并后路由注册齐全，未登录请求会正常走到第 143 行返回 401。
  2. 运行结束后实测：`data/` 下仍只有原有的 `uploads/.gitkeep` 与 `.gitkeep`（无 `mycampuscircle.json`），`%TEMP%` 下 `mcc-e2e-*` 目录残留数为 **0**，端口 4100 无残留监听。

### 3.3 测试脚本本身的可运行性与全绿验证（工作区外契约预言机）

由于 A8 禁止修改业务代码，而又需要证明所写 8 套测试断言**自身逻辑正确、能在符合契约的实现上全绿且可重复**，在不改动本工作区任何业务文件的前提下，采取了以下一次性验证：

1. 将工程复制到系统临时目录（`%TEMP%\mcc-oracle-a8`）作为独立沙箱；
2. 在该**临时副本**内依据 `docs/03-接口契约.md`、种子结构与 `docs/05` 机器人时序，编写了一次性最小「契约预言机」（A1–A7 路由实现 + 惰性 `automation.flushDue` 机器人推进）。该预言机位于工作区之外，**不属于交付物、不进 return zip、不代表 A1–A7 官方实现**；
3. 将 A8 的 `tests/e2e/*.mjs` 拷入该副本，以完全相同的 `node tests/e2e/run.mjs`（自动拉起子进程方式，非外部 base 捷径）运行。

首轮暴露并修正了 A8 测试脚本自身的 1 处字段笔误（见 §6 T1：`theirItemId` → 契约第 221 行规定的 `theirsItemId`），并加固了未读断言的时序（机器人回复后再由 `u1` 发一条消息，避免机器人代发言更新 `readBy` 造成歧义）。修正后**对最终交付文件**连续执行两次，结果一致：

| 测试文件 | 最终第 1 次 | 最终第 2 次 | 状态 |
| --- | --- | --- | --- |
| `mcc-auth.test.mjs` | PASS（40ms） | PASS（41ms） | ✓ |
| `mcc-plaza.test.mjs` | PASS（15ms） | PASS（14ms） | ✓ |
| `mcc-wish.test.mjs` | PASS（7ms） | PASS（6ms） | ✓ |
| `mcc-chat.test.mjs` | PASS（3082ms） | PASS（3078ms） | ✓ |
| `mcc-exchange.test.mjs` | PASS（9735ms） | PASS（9770ms） | ✓ |
| `mcc-thanks.test.mjs` | PASS（8ms） | PASS（7ms） | ✓ |
| `mcc-admin.test.mjs` | PASS（3600ms） | PASS（3597ms） | ✓ |
| `mcc-guard.test.mjs` | PASS（49ms） | PASS（52ms） | ✓ |
| **汇总 / 退出码** | **8 通过 / 0 失败 · exit 0** | **8 通过 / 0 失败 · exit 0** | **连续两次一致** |

耗时结构健康：除真实机器人异步等待（聊天回复约 3s、交换 agree/confirm/complete 轮询约 9.7s）外，其余用例均为毫秒级完成，没有固定 `sleep` 拖慢。

每次运行后均核验：临时数据目录自动删除（`mcc-e2e-*` 残留 0 个）、4100 端口无监听残留、被测副本的 `data/` 未被写入。

> **重要边界**：以上全绿证明的是「A8 测试脚本和运行器在符合契约的后端行为下正确、稳定、可清理」。它**不能替代** A0 将 A1–A7 官方实现合并后的验收运行。A0 合并后必须在合并工程根目录直接执行 `node tests/e2e/run.mjs` 取得最终门禁结果；若官方实现与契约存在偏差，脚本会按具体断言报出失败并指明责任包。

### 3.4 AGENT_TASK §4.2 必测项覆盖核对

| 必测文件 | AGENT_TASK 要求项 | 本套件覆盖情况 |
| --- | --- | --- |
| `mcc-auth` | 未登录 401；u5 `NEED_VERIFY`；认证提交→管理端通过→恢复；真名/学号不出现 | ✓ 全覆盖，另加非 `.edu.cn` 400、缺材料 400、错误管理口令 401、`PublicUser` 字段级无 PII 断言 |
| `mcc-plaza` | 广场 4 tab；分类过滤；搜索 i1；发布→可见；敏感词 pending 且不可见；点赞/评论通知 | ✓ 全覆盖，另加校区过滤、收藏、管理端 pending 队列与审核通过后可见 |
| `mcc-wish` | 发心愿→同分类物主收 `wishMatch` | ✓ 覆盖，另加心愿流可见与「我也想换」开会话复用（E2E-3.3） |
| `mcc-chat` | 会话复用；文字/报价卡/约定卡；机器人 5s 内回复；未读数 | ✓ 全覆盖（机器人轮询上限遵循硬性 8s，实测约 2.8–3.1s 命中），另加免打扰 |
| `mcc-exchange` | reserved、系统消息、通知；机器人同意；双方确认；双方完成；计数与状态；越权 403/409 | ✓ 全覆盖（另加 requester `agree` 403、`Idempotency-Replay` 确认幂等、终态再 complete 409） |
| `mcc-thanks` | 未完成不能感谢；`thanksCount+1`、memories、公开故事 | ✓ 全覆盖，另加重复感谢 409、感谢通知（故事点赞评论因契约无端点未自动断言，见 D3） |
| `mcc-admin` | 错误口令 401；概览结构；认证通过；内容下架；举报处置；异常交换取消 | ✓ 全覆盖，另加无 admin token 401、C 端 `reportAbnormal`→后台可见→取消闭环、E2E-7.4 拉黑 `BLOCKED` |
| `mcc-guard` | 路径穿越、无 token 管理端、越权交换单、重复提交幂等 | ✓ 全覆盖，另加未登录 C 端 401、C 端响应+页面源码+手机号正则隐私扫描 |

---

## 4. 五档截图与视觉 / 适配走查

### 4.1 截图来源与真实性声明

- 使用本机 Chrome 无头模式，通过 CDP 命令 `Emulation.setDeviceMetricsOverride` 设置精确视口宽度（DPR=1，移动档额外开启 `mobile:true` 与触摸模拟），对**本工作区 `server.js` 实际运行的服务**（独立临时 `MCC_DATA_DIR`）导航并执行 `Page.captureScreenshot` 生成 PNG。
- **被测前端现状**：`public/js/app.js` 为 A0 基线版本，注释明确写明「基线版本：只渲染『基线就绪』页……A5 交付时替换为完整 App 外壳」；`public/admin.html` 标题亦标明「管理后台（待 A7 交付）」。
- 因此，以下截图是**真实的基线占位启动页/管理占位页**，页面中的「运行中 · 8 位同学」是浏览器实际请求 `/api/v1/health` 后回填的真实状态；**不代表 A5/A6/A7 合并后的业务界面**。合并后 A8 需在同一套脚本下补拍 8 页面外壳、520px 居中栏与管理后台 5 模块截图。

### 4.2 五档截图清单（位于 `docs/screens/`）

| 档位 / 用途 | 文件（相对本报告） | 文件大小 | 页面状态 |
| --- | --- | --- | --- |
| 360×800 小屏 | `screens/360-home.png` | 52,285 B | 基线启动页（健康检查回填成功） |
| 390×844 Android Chrome 基准 | `screens/390-home.png` | 52,408 B | 基线启动页 |
| 430×932 大屏手机 | `screens/430-home.png` | 52,471 B | 基线启动页 |
| 768×1024 平板 | `screens/768-home.png` | 112,599 B | 基线启动页 |
| 1440×900 桌面 | `screens/1440-home.png` | 217,340 B | 基线启动页 |
| 1440×900 管理端 | `screens/1440-admin.png` | 240,659 B | A7 占位管理页（无业务模块） |

预览（工作区相对路径）：

![360-home](screens/360-home.png)
![390-home](screens/390-home.png)
![430-home](screens/430-home.png)
![768-home](screens/768-home.png)
![1440-home](screens/1440-home.png)
![1440-admin](screens/1440-admin.png)

### 4.3 逐档实测布局与可访问性指标

以下指标均在截图同一时刻通过 `Runtime.evaluate` 实测：

| 视口宽度 | `innerWidth` | 横向滚动（`scrollWidth > innerWidth`） | 小于 44px 的可见交互控件数 | 主标题对比度 | 主题色 meta | 品牌 token `--mcc-brand` | `viewport-fit=cover` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 360 | 360 | 无（false） | 0 | 14.0:1 | `#0F6B58` | `#0f6b58` | 有 |
| 390 | 390 | 无（false） | 0 | 14.0:1 | `#0F6B58` | `#0f6b58` | 有 |
| 430 | 430 | 无（false） | 0 | 14.0:1 | `#0F6B58` | `#0f6b58` | 有 |
| 768 | 768 | 无（false） | 0 | 14.0:1 | `#0F6B58` | `#0f6b58` | 有 |
| 1440 | 1440 | 无（false） | 0 | 14.0:1 | `#0F6B58` | `#0f6b58` | 有 |
| 1440（admin.html） | 1440 | 无（false） | 0 | 14.0:1 | `#0F6B58` | `#0f6b58` | **无（D6）** |

- **点击区**：基线占位页上的链接与按钮实测高度/宽度均 ≥44px，未触发小目标告警。但当前页面仅有 3–4 个简单链接/按钮，`#mcc-tabbar` 处于 `hidden`（A5 外壳未交付），因此「底部导航 56px + 安全区不遮挡内容」与业务页面大量按钮/图标按钮的点击区必须在合并后重测。
- **对比度问题（实测真实缺陷 D2）**：`h1` 与正文 `--mcc-ink` 对比度很高（14.0:1），但辅助文字类 `.mcc-faint` 使用 `--mcc-ink-3`，实测对比度仅 **2.44:1**（浏览器实测值），与手算完全一致：

| Token / 类 | 色值 | 在 `--mcc-bg` `#f7f4ee` 上 | 在 `--mcc-bg-deep` `#f0ebe2` 上 | 在 `--mcc-surface` `#ffffff` 上 | ≥4.5:1 标准 |
| --- | --- | --- | --- | --- | --- |
| `--mcc-ink` | `#1d2723` | 14.00 | 12.94 | 15.37 | ✓ 达标 |
| `--mcc-ink-2`（`.mcc-muted`） | `#5c6b63` | 5.12 | 4.73 | 5.62 | ✓ 达标 |
| `--mcc-ink-3`（`.mcc-faint`） | `#95a19a` | **2.44** | **2.26** | **2.68** | ✗ **不达标** |

### 4.4 质量指标抽查（docs/04 §4）

- 首屏本地脚本体积：`public/js` 下 6 个 JS 文件总计 **20,537 字节（20.1 KB）**，远低于 **≤200KB（未压缩）** 标准（注：仅基线 JS，合并 A5/A6 页面后需重测）。
- 外网依赖：`public/index.html` 中 `http(s)://` 外链数为 **0**，无外部字体/图片 CDN。

### 4.5 本次未能执行（受限项，需合并后或真机补测）

- docs/04 E2E-8.1：实体 **Android Chrome** 走通 E2E-1/4/5/6（本次以 CDP 移动设备模拟替代视口，未操作实体手机触屏链路）。
- docs/04 E2E-8.1/8.5：**微信内置浏览器**实机兼容、**PWA「添加到主屏幕」**安装体验与离线回退提示。
- docs/04 §4 兼容矩阵：Chrome / Edge / Safari 最近两个大版本实机矩阵（本次主要在 Chrome 无头内核测量）。
- docs/04 E2E-8.4：弱网/断网下错误提示、空/加载/错误态（需 A5/A6 业务页面合并后在真实数据链路上模拟断网验证）。
- docs/04 §4.4（AGENT_TASK）：桌面 1440 与 1280 管理后台 **5 个模块**的完整功能走查与截图（当前 `admin.html` 为占位页，后台能力仅能通过 API 级测试 `mcc-admin.test.mjs` 验证）。

---

## 5. 隐私与安全专项结论

| 检查面 | 方法 | 结果 |
| --- | --- | --- |
| C 端运行时响应（16 个端点，含 8 个公开、8 个登录态） | 在契约预言机上全量扫描 `hiddenNames + studentNos + emails + 手机号正则`（`/me` 仅放行本人邮箱与已脱敏学号） | **0 泄露**（用例通过） |
| `PublicUser` 字段结构 | `/users/u1` 断言不存在 `realName` / `studentNo` / `email` 键 | 通过（A0 `util.js` 序列化器本身不含这些字段） |
| 本人 `/me` 脱敏 | 含 `realNameMasked`，不回显完整真名「林嘉禾」 | 通过 |
| 前端页面源码（`public/**` 排除 `fixtures`）+ 运行时首页 HTML | 扫描全部隐私串与手机号正则 | **0 泄露**（用例通过） |
| 路径穿越与源码路径 | 7 种 payload（含 `%2f`、`%2e%2e`、`%5c` 编码及 `/server.js`、`/package.json`） | **未泄露任何服务端文件内容**（返回 SPA HTML，无 `win.ini`/源码特征） |
| 非参与方越权交换单 | `u5` 对 `e2` 读详情、执行 `agree` | 断言 403 `FORBIDDEN`（在契约实现下通过） |
| 管理端鉴权 | 无 `x-mcc-admin` 访问 `/admin/overview`、错误口令登录 | 断言 401 `UNAUTHENTICATED`（在契约实现下通过） |

---

## 6. 缺陷登记表（P0–P3，含责任包、状态与回归方法）

> 分级依据 `docs/04-acceptance.md` §5。A8 职责只允许修测试，不允许修业务代码；因此下表外部缺陷的修复动作均交由责任包完成。本报告不将「未合并导致的 404」混同为单个包的代码 bug，而单列在 §3.2 作为合并前门禁前置条件。

| ID | 级别 | 问题标题与实测证据 | 责任包 | 状态 | 复现与回归验证方式 |
| --- | --- | --- | --- | --- | --- |
| **D1** | **P1** | **`GET /api/v1/meta` 返回 404，但契约与白名单均要求存在**。契约 `docs/03-接口契约.md` 第 280 行定义 `GET /meta`（P，返回 `{school,campuses,categories,palettes,demoBot,me,unread}`）；`server/router.js` 第 24 行 `PUBLIC_ROUTES` 也包含 `'GET /api/v1/meta'`。但 A0 未在 `routes/` 实现该路由，实测返回 `{"ok":false,"error":{"code":"NOT_FOUND","message":"接口不存在"}}`。合并 A5 后前端若启动拉取 `/meta` 会直接 404，影响 App 初始化 | **A0**（路由/基线实现；如由 A2 承担需在合并说明中明确） | **待修复（合并前必须处理）** | 复现：启动服务后 `GET http://127.0.0.1:<port>/api/v1/meta`。回归：确认 HTTP 200 且 `data` 含契约 §3.1 字段，并用匿名 `fetch` 验证免登录可访问 |
| **D2** | **P2** | **辅助文字 `.mcc-faint` 对比度不达标（2.26–2.68:1）**。`public/css/tokens.css` 定义 `--mcc-ink-3: #95a19a`（第 28 行），`base.css` 第 207–208 行使 `.mcc-faint { color: var(--mcc-ink-3) }`。在页面底色 `#f7f4ee` 上实测/计算对比度 **2.44:1**（白底 2.68、深底 2.26），违反 `docs/05` §9「正文对比度 ≥ 4.5:1」。基线页中的 `/api/v1/health`、`关闭`、`BASELINE 1.0` 均使用该色，截图上肉眼可见偏淡 | **A0**（OWNERSHIP 明确 `tokens.css`、`base.css` 归 A0） | **待修复**（P2 可合并但列入修复清单，建议合并前顺手修） | 回归：将需要可读文字层级的场景改用 `--mcc-ink-2`（实测 `#5c6b63` 对比度 4.73–5.62:1 达标）或调深 ink-3；重新运行 CDP 测量脚本，确认 `contrast ≥ 4.5` |
| **D3** | **P2** | **验收要求「故事可点赞评论」，但契约未定义故事点赞/评论端点**。`docs/04` E2E-6.4 写明「广场『故事』出现该故事，可点赞评论」，种子 `stories` 也含 `likes`、`comments` 数组；但 `docs/03` §3 路由表只有 `/items/:id/like` 与 `/items/:id/comments`（作用于 `db.items`），没有任何 `/stories/...` 端点。故事存于独立 `db.stories` 集合，前端无法按契约调用点赞/评论接口 | **A0**（契约仲裁与补充冻结）→ 明确归属 **A2**（广场内容）或 **A3**（交换故事） | **待契约裁决 / 待实现** | 当前自动化只断言到「公开故事进入 `tab=stories`」。回归：A0 补充 `/stories/:id/like` 与 `/stories/:id/comments`（或明确复用机制）后，在 `mcc-thanks.test.mjs` 末尾追加点赞返回 `{liked,likes}`、评论返回 `{comment}` 及故事作者收到通知的断言 |
| **D4** | **P3** | **前端 Mock `fixtures` 含 `.edu.cn` 邮箱且可被未登录 HTTP 直接下载**。`public/fixtures/` 共 16 个 JSON，其中 **4 个文件**含 `@...edu.cn` 邮箱字符串；实测匿名请求 `GET /fixtures/me.json` 返回 **HTTP 200**（`content-type: application/json; charset=utf-8`），响应体含 `.edu.cn` 邮箱。虽属契约 §3.7 约定的演示 Mock，但部署到公网后这些静态路径无需鉴权即可抓取，易被误判为泄露真实用户资料 | **A0**（OWNERSHIP 中 `public/fixtures/*.json` 与静态服务归 A0） | **记录（不阻塞）** | 建议生产构建/静态服务屏蔽 `/fixtures/**` 或将示例邮箱统一替换为保留域名 `.invalid`。当前 `mcc-guard` 有意将 `fixtures` 排除在「实际页面源码」断言之外以免假红；回归时单独请求 `/fixtures/me.json` 确认返回 404 或无真实格式邮箱 |
| **D5** | **P3** | **路径穿越/源码探测静默回退为 200 SPA 页面，攻击特征未显式拒绝**。实测 `GET /..%2f..%2f..%2fWindows%2fwin.ini`、`GET /%2e%2e%2fserver%2ejs`、`GET /server.js` 均返回 `200`、`text/html`、内容为 SPA `index.html`（含 `<div id="mcc-app">`）。**安全结论是好的：根目录外校验有效，未读出 `win.ini` 或 `server.js` 内容**；但 HTTP 200 会让 WAF/访问日志难以区分正常页面访问与穿越探测 | **A0**（`server/lib/http.js` / 静态服务逻辑） | **记录（防护已验证有效，状态码建议优化）** | 防护有效性已纳入 `mcc-guard.test.mjs` 并在预言机上回归通过（每次跑套件自动验证不泄露内容、<500）。若后续改为对含 `%2e`/`..` 特征的非 API 路径返回 400/403/404，更新 guard 允许的状态码断言即可（当前允许 200/4xx 且不泄露即算安全通过） |
| **D6** | **P3** | **`admin.html` 缺少 `viewport-fit=cover`，且当前仅为占位页**。对比 `public/index.html` 的 `width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=5`，`public/admin.html` 第 5 行为 `width=device-width, initial-scale=1`（CDP 实测确认无 `cover`），与 `docs/05` §7 Android 安全区要求不一致；同时页面明示 A7 后台模块尚未交付 | **A7**（OWNERSHIP 中 `public/admin.html` 归 A7） | **占位待交付 + viewport 待补** | 回归：A7 交付完整后台后确认 meta 含 `viewport-fit=cover`，并补拍 1440 与 1280 五模块截图、执行管理端 UI 冒烟 |
| **D7** | **P3** | **幂等记录容量上限（200 条）可能早于 10 分钟 TTL 挤出旧键**。`server/router.js` 第 92 行设定幂等有效期为 10 分钟，但第 107 行将 `db.idempotency` 截断为最新 **200 条**。若 10 分钟内写入 POST 超过 200 次（压测、批量脚本或重度演示），第 1 批旧键会被提前清除，此后 10 分钟内的重试将绕过幂等重放再次执行业务 | **A0**（`router.js` 属 A0 冻结文件） | **记录（边缘场景，不阻塞合并）** | 常规 E2E（首写后立即重放同键）已验证 `Idempotency-Replay` 正确通过。回归建议：补充「写入 205 个不同键后再重放第 1 个键」的容量边界用例，或将裁剪策略改为按 TTL 过期淘汰而非固定条数硬截断 |
| **T1** | 测试资产内部（已闭环） | **A8 初稿把交换视图字段 `theirsItemId` 误写为 `theirItemId`**，在首轮预言机联跑中触发 `AssertionError: theirItemId 应为目标 T（actual undefined）`，导致 `mcc-exchange` 失败、`mcc-thanks` 因缺少前置完成单级联失败 | **A8 自身**（测试脚本） | **已修复并完成回归** | 对照 `docs/03` 第 221 行契约定义改为 `ex.theirsItemId`，并在最终交付文件上**连续两次完整运行 `run.mjs`** 验证 8/8 PASS（见 §3.3）。该闭环证明测试失败输出可直接定位到具体断言 |

### 关于「至少 3 个真实问题与回归验证」的说明

- 本报告记录的外部真实问题共 **7 个**（D1–D7，均有实测状态码/色值/哈希/源码行号证据，非凭空推测），数量远超「至少 3 个」。
- 受 A8 硬性纪律约束（**禁止修改业务代码**），D1–D7 不能由 A8 在交付工作区直接改代码修好后宣布关闭，其状态如实标为「待修复 / 待裁决 / 记录」并写清了可执行的回归验证步骤。已实际执行并闭环的回归包括：
  1. **T1 测试缺陷**修复后连续两次全绿回归（见上表）；
  2. **D5 路径穿越无泄露**、**越权 403 / 未认证 NEED_VERIFY / 管理端 401**、**C 端隐私零泄露**均已在每次 `run.mjs` 中作为自动断言反复执行并通过（最终两轮验证全绿）；
  3. 对 **D2** 给出了可量化验证过的替代 Token 对比度（`--mcc-ink-2` 实测 4.73–5.62:1），修复后即可一键复测。

---

## 7. 用例未覆盖与遗留风险汇总

1. **合并态官方实现风险（最大风险）**：8 套 E2E 在契约预言机上全绿，但 A1–A7 官方实现由不同代理编写，可能存在契约偏差（例如动作接口未包 `{exchange}`、通知 link 结构差异、机器人未在确认/完成步骤自动推进、心愿会话未放开 `kind='wish'` 等）。本套件对契约允许的「裸 view / `{exchange}`」包裹做了兼容，但对**状态机、角色 403、计数 +1、`BLOCKED`、隐私字段**不做妥协。A0 合并后首次运行若出现红项，请直接按断言中的接口、期望/实际和本表责任分工指派对应包修复，不要修改测试放水。
2. **契约缺口阻塞部分 E2E-6.4 断言**：故事点赞/评论需先由 A0 冻结端点（D3）才能纳入自动化。
3. **前端业务 UI 走查未开展**：A5/A6/A7 前端未包含在本工作区，因此业务页面的空/加载/错误态、底部导航安全区遮挡、弹层可关闭性、1440px 520 内容栏居中、管理端 5 模块 UI、PWA 安装与弱网断网表现均**未验证通过**，不得视为已覆盖。
4. **跨文件顺序依赖**：`mcc-thanks` 正向流程依赖同一轮 `mcc-exchange` 产出的已完成交换单，故应始终通过 `node tests/e2e/run.mjs` 整套执行；单独单跑 `mcc-thanks` 需先跑 `mcc-exchange`。

---

## 8. 复跑操作指引（供 A0 合并后直接使用）

```bash
# 在 A0 合并 A1–A7（及 A5–A7 前端）后的工程根目录执行；无需任何参数：
node tests/e2e/run.mjs

# 合并门禁要求连续两次结果一致：
node tests/e2e/run.mjs

# 验证没有污染开发数据目录（运行前后 data/mycampuscircle.json 不存在或不因测试产生）：
ls -la data
```

- 若 4100 端口被本地其它进程占用，请先释放端口（默认严格使用 4100）。
- 管理口令若通过环境变量改过，请同时设置 `MCC_ADMIN_PASSWORD` 再运行（运行器会传给被测子进程）。
- 调试已在运行的服务时可用 `MCC_E2E_BASE=http://127.0.0.1:4100 node tests/e2e/run.mjs`（此时不自行拉起或 kill 服务）；正式门禁请不要设置该变量，让 `run.mjs` 自启自停。

---

## 9. 最终结论

1. A8 已完成责任范围内的全部代码与文档交付：`run.mjs` 满足 4100 端口、临时数据目录、`MCC_DEMO_BOT=1`、health 轮询、顺序执行、汇总、kill 与清理、非零退出码的全部要求；8 个测试文件覆盖 AGENT_TASK §4.2 全部必测项并补全 E2E-7 拉黑与异常上报细节；测试计划包含范围、环境、矩阵、通过标准与风险。
2. 测试套件自身正确性与稳定性已在隔离的契约预言机上通过**连续两次全绿（8/8 PASS、退出码 0）**验证，且确认不污染 `data/`、无进程与临时目录残留；在工作区纯 A0 基线上直跑则如实输出 8 项 404 失败并以退出码 1 结束。
3. 工作区隐私与路径安全底线验证良好（路径穿越未泄露文件、A0 序列化器不含 PII 字段、页面源码零隐私串），但发现 **1 个 P1 接口缺失（`/api/v1/meta` 404，责任 A0）**、**2 个 P2 问题（辅助文字对比度 2.44 不达标、故事点赞评论契约缺口）** 与 **4 个 P3 观察项**，均已明确指派责任包与回归方式。
4. **最终验收结论：合并门禁暂缓放行（Hold for Merge Gate）**。放行必须同时满足：
   - [ ] A0 补齐 `/api/v1/meta`（D1）或在合并说明中给出由哪个包实现并已合入的证明；
   - [ ] A0 将 A1–A7 与 A5–A7 官方包合并到真实工程；
   - [ ] 在该合并工程上连续两次执行 `node tests/e2e/run.mjs` 均 8/8 PASS、退出码 0，且不污染 `data/`；
   - [ ] 对 P2 项 D2（对比度）、D3（故事点赞评论契约）给出修复或明确裁决，并完成真机 Android Chrome（390 宽）与管理后台 5 模块的人工补测（或在本报告追补对应截图与记录）。
