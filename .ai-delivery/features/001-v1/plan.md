# 编码计划：读书会小网站（001-v1）

> 依据：已确认意图第 3 版（AC1–AC12、假设 A1–A9）；规格 `spec.md`（FR-001–FR-038、BR-1–BR-10、LF-001–LF-008、AS-1–AS-10）；已批准原型 `prototype/`（提交 3cafd6f，R1–R18 已定）；项目规范；项目宪章。
> 项目现状：仓库中只有 `README.md` 与 `.ai-delivery/`，没有系统现状 `.ai-delivery/system-current.md`，没有代码、持续集成、部署脚本或基础设施定义。本计划从零建设，不涉及修改已有行为。
> 本文件只写本次改什么。凡标“自定”的是不改变已确认产品行为的技术做法，理由写在当处。

## 0. 总体方案（一句话）

一个 Node.js 22 服务 `web`：用 Fastify 提供 JSON 接口，同时托管不经构建的静态页面（原生 HTML + ES 模块 + 原型样式），数据存 PostgreSQL（平台以容器运行的依赖 `db`）。组织者账号由应用机密 `ORGANIZER_ACCOUNTS` 注入（只存口令散列），登录状态存在数据库里的会话表中，凭 HttpOnly Cookie 识别。

为什么这样做（宪章“优先选择最简单架构”）：

- 单服务、单数据库就能满足 AC1–AC12；没有短信、邮件、支付或第三方登录（规格第 13 节“依赖：无外部系统依赖”）。
- 需要持久存储：往期月份、名单、到场记录都要保留（BR-8）。服务容器没有持久卷（部署声明只有构建、端口与健康检查），所以数据库作为依赖声明。PostgreSQL 提供行锁和唯一约束，名额不超卖（FR-015、BR-3、BR-4）直接靠数据库保证。
- 页面不用前端框架和打包：页面不到十个，交互（表单、弹窗、勾选、筛选）用原生 JS 就够，也不需要 `build` 产物。
- 组织者账号由网站管理员在网站之外设定（假设 A3、AS-4），应用机密正好就是这种做法，不需要在网站里做账号管理页面。

## 1. 范围与追溯

| 机制 | 指回 |
|---|---|
| 访客浏览接口 + 页面（首页、全部月份、月份详情） | AC1、AC2；FR-001–FR-009；LF-001–LF-003 |
| 报名接口 + 报名页 | AC3–AC6；FR-010–FR-016；LF-004 |
| 取消报名接口 + 取消页（统一回复） | AC7；FR-017–FR-020；LF-005 |
| 组织者登录 / 退出 / 后台拦截 | AC11；FR-021–FR-023；LF-007 |
| 书目与场次维护 | AC6、AC12；FR-024–FR-028 |
| 后台总览、名单、到场勾选、补记、删除补记 | AC8–AC10；FR-029–FR-034；LF-006 |
| 中文、≤4 字动词按钮、“YYYY-MM-DD HH:mm”、错误 `{error, code}` | 项目规范；FR-035、FR-036 |
| 手机和电脑都能用 | 假设 A9；FR-037；LF-008 |
| 日志不含姓名与手机号、凭据只在服务端、输入校验 | 宪章“安全与隐私”；规格第 10 节 |
| 测试时钟头与测试数据清理接口（只在测试环境开放） | 宪章“测试与质量”（每项能力要有可独立执行的验收场景）；`runtime/candidate.md`（端到端用例自造自清、可重复执行）；见 §6.3 |

不做：规格第 13 节“范围外边界”列出的全部内容，包括其中“建议，未纳入”的五项（删除或代报名者取消报名、导出、自动清除手机号、登录锁定、账号管理页）。

## 2. 改哪些文件、按什么顺序

全部为新增文件。下表就是实现顺序，每一步完成后先跑测试再在本地提交（按验收标准逐条 `git commit`）。

| 序 | 文件 | 内容 | 对应 |
|---|---|---|---|
| 1 | `package.json`、`package-lock.json`、`.nvmrc`（`22`）、`eslint.config.mjs`、`.gitignore`、`.dockerignore` | 运行时依赖：`fastify@^5`、`@fastify/static@^8`、`@fastify/cookie@^11`、`pg@^8`；开发依赖：`eslint@^9`、`@eslint/js`、`globals`、`@playwright/test`（版本见风险 R-3）。脚本：`lint`、`build`、`test:unit`、`test:integration`、`test:e2e`、`hash-password` | — |
| 2 | `src/config.js` | 只从环境变量读配置：`PORT`（默认 8080）、`AIDH_DEP_DB_*`、`AIDH_SECRET_ORGANIZER_ACCOUNTS`、`AIDH_SECRET_TEST_HOOKS_TOKEN`。缺少必需项时以 fatal 日志退出，日志里只写缺少的变量名 | §7 |
| 3 | `src/logger.js` | pino JSON 日志（Fastify 自带），`level` 输出文字（`info`/`warn`/`error`/`fatal`），消息字段 `msg`；请求日志只记 method、路由模板、状态码、耗时，**不记** URL 查询串、请求体、Cookie、`X-Test-*` 头 | 宪章；§7.3 |
| 4 | `migrations/001_init.sql`、`src/db.js` | 数据模型（§3）；启动时在事务中按文件名顺序执行未执行过的迁移（`schema_migrations` 表 + `pg_advisory_xact_lock`） | BR-1–BR-10 |
| 5 | `src/domain/validate.js`、`src/domain/time.js`、`src/domain/status.js`、`src/domain/phone.js` | 纯函数：姓名、手机号、书目、场次校验；北京时间换算与格式化；场次访客状态；手机号打码 | FR-011、FR-016、FR-026、FR-036、AS-1、§3 状态 |
| 6 | `src/auth.js`、`scripts/hash-password.mjs` | 组织者账号解析与 scrypt 口令校验；登录会话；`requireOrganizer` 前置钩子；生成口令散列的命令行脚本 | FR-021–FR-023、AC11 |
| 7 | `src/clock.js` | 统一取“当前时间”；测试时钟头（§6.3） | FR-016、FR-020 的可测性 |
| 8 | `src/routes/public.js` | 访客接口（§4.2） | AC1–AC7 |
| 9 | `src/routes/admin.js` | 组织者接口（§4.3） | AC3、AC8–AC12 |
| 10 | `src/routes/test-hooks.js` | 测试数据清理接口（§6.3），没有配置令牌时不注册路由 | 可测性 |
| 11 | `src/app.js`、`src/server.js` | `buildApp(config)` 组装路由与静态文件（便于集成测试在进程内启动）；`server.js` 监听端口、执行迁移、处理 `SIGTERM`；`/healthz` | — |
| 12 | `public/`：`style.css`（由原型 `style.css` 去掉原型条样式而来）、`common.js`（页头、接口调用、格式化、错误展示）、`index.html`、`months.html`、`month.html`、`signup.html`、`cancel.html`、`admin/login.html`、`admin/index.html`、`admin/month.html`、`admin/session.html` 及各页同名 `.js` | 页面（§5） | LF-001–LF-008 |
| 13 | `test/unit/*.test.js` | 单元测试（§8） | — |
| 14 | `test/integration/*.test.js`、`test/integration/helpers.js` | 集成测试，连 `db` 的 dev 实例，每次运行用独立 schema（§8） | — |
| 15 | `e2e/playwright.config.mjs`、`e2e/fixtures.mjs`、`e2e/*.spec.mjs` | 端到端用例（§6.5） | AC1–AC12 |
| 16 | `Dockerfile` | `node:22-alpine`；`npm ci --omit=dev`；只复制 `src/`、`public/`、`migrations/`；`USER 10001`；`EXPOSE 8080`；`CMD ["node","src/server.js"]` | §7.2 |
| 17 | `README.md`（追加“运行与部署”一节） | 本地运行、生成口令散列、机密格式 | AS-4 |

本计划已写出、实现中不改的文件（改动属于实质变化，需回到编码计划）：`docs/dependencies.json`、`docs/deployment.json`、`deploy/probe/db-probe.sh`（探测环境没有仓库，Python 部分内嵌在脚本中）、`.ai-delivery/features/001-v1/runtime/deployment.json`。

实现顺序与提交：1–7 → 8 + 报名/取消（AC3–AC7）→ 浏览（AC1、AC2）→ 登录拦截（AC11）→ 维护（AC12、AC6 上限）→ 名单与到场（AC8–AC10）→ 测试钩子与端到端用例 → Dockerfile。每条验收标准对应的单元 / 集成 / 端到端测试先写（`tdd.md`），通过后再提交。

## 3. 数据模型（`migrations/001_init.sql`）

时间一律存 `timestamptz`（ISO 8601），按北京时间（UTC+8，AS-1）换算输入与输出。

### 3.1 `months`：月份与共读书目（BR-1）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `month` | `char(7)` | 主键，`~ '^[0-9]{4}-(0[1-9]\|1[0-2])$'` | 形如 `2026-12`；一个月份一行，即一本书（FR-024） |
| `book_title` | `varchar(60)` | 非空 | 书名（AS-9） |
| `book_author` | `varchar(60)` | 非空 | 作者（AS-9） |
| `status` | `text` | `in ('draft','published')` | FR-008、R11 |
| `created_at`、`updated_at` | `timestamptz` | 非空，默认 `now()` | |

### 3.2 `sessions`：线下讨论场次

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `bigint generated always as identity` | 主键 | |
| `month` | `char(7)` | 外键 → `months.month`，`on delete cascade` | |
| `starts_at` | `timestamptz` | 非空 | “讨论开始”（R4） |
| `ends_at` | `timestamptz` | 非空，`check (ends_at > starts_at)` | |
| `location` | `varchar(100)` | 非空 | AS-9 |
| `capacity` | `int` | `check (capacity between 1 and 200)` | R16 |
| `created_at` | `timestamptz` | 默认 `now()` | |

索引：`(month, starts_at)`、`(starts_at)`。“第 N 场”不存，按同月 `starts_at, id` 排序后的序号算出。

### 3.3 `registrations`：有效报名（BR-3、BR-7、BR-10）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | `bigint identity` | 主键 | |
| `session_id` | `bigint` | 外键 → `sessions.id`，`on delete restrict` | 有报名的场次删不掉（FR-025）由数据库兜底 |
| `name` | `varchar(20)` | 非空 | 去掉首尾空格后存 |
| `phone` | `char(11)` | 非空 | |
| `registered_at` | `timestamptz` | 默认 `now()`（用 §6.3 的时钟取值写入） | R15 |
| `attended` | `boolean` | 默认 `false` | 到场勾选（FR-032） |

唯一约束 `(session_id, phone)`（BR-3）。**取消即删除这一行**（自定，理由：BR-7 只要求被取消的报名不计数、不出现；删除比软删简单，也少留一份个人信息），删除后同一手机号可重新报名（FR-014）。

### 3.4 `walkins`：未报名到场者（FR-033、FR-034）

| 字段 | 类型 | 约束 |
|---|---|---|
| `id` | `bigint identity` | 主键 |
| `session_id` | `bigint` | 外键 → `sessions.id`，`on delete cascade` |
| `name` | `varchar(20)` | 非空 |
| `phone` | `char(11)` | 可空 |
| `recorded_at` | `timestamptz` | 默认 `now()` |

### 3.5 `organizer_sessions`：组织者登录状态

| 字段 | 类型 | 说明 |
|---|---|---|
| `token_hash` | `char(64)` 主键 | Cookie 中随机令牌（32 字节）的 SHA-256；库里不存令牌原文 |
| `username` | `varchar(40)` | |
| `expires_at` | `timestamptz` | 登录后 12 小时（自定：覆盖一场讨论当天的使用时长） |

### 3.6 派生规则（服务端计算，页面不自行判断）

- 有效报名人数 = 该场 `registrations` 行数。
- 访客状态：`now >= starts_at` → `ended`；否则人数 ≥ `capacity` → `full`；否则 `open`（规格第 3 节、BR-9、A8）。
- 到场人数 = `attended = true` 的报名数 + `walkins` 行数；报了名没来 = 报名数 − 勾选到场的报名数（BR-5）。
- 本月 / 预告 / 往期：按当前北京时间所在自然月比较 `month`（规格第 3 节）。

### 3.7 并发与不变量

- 报名在一个事务里：`select … from sessions where id=$1 for update`（同时取月份状态）→ 校验已发布、未开始 → 统计人数 → 未满则 `insert`；唯一约束冲突转为 `ALREADY_REGISTERED`。同一场的并发报名因行锁串行，有效报名人数不会因报名超过上限（FR-015、BR-4）。
- 取消：同一事务内先锁场次行，校验未开始，再 `delete … where session_id=$1 and phone=$2`，不论删到几行，返回内容都一样（FR-018、FR-019）。
- 保存月份（新增 / 修改）在一个事务里整体生效或整体不生效（FR-026）。要删除的场次如有报名，整次回滚并返回 `SESSION_HAS_REGISTRATIONS`（FR-025）。

## 4. 接口契约

接口契约的位置：本节（本次唯一来源）；实现时在 `src/routes/*.js` 中用 Fastify JSON Schema 声明每个接口的请求体，与本节一致。

### 4.1 通用约定

- 前缀 `/api`；请求与响应都是 `application/json; charset=utf-8`。有请求体的接口要求 `Content-Type: application/json`，否则返回 415 `UNSUPPORTED_MEDIA_TYPE`。
- **出错统一**返回 `{ "error": "中文说明", "code": "机器码" }`（项目规范）。只有字段校验失败时多一个 `fields` 对象：键是字段路径，值是该字段的机器码，页面据此在对应输入项旁显示说明（FR-011、FR-026）。
- 通用错误码：400 `BAD_REQUEST`（请求体不是合法 JSON，或缺字段、类型不对）；401 `UNAUTHENTICATED`；404 `NOT_FOUND`；415 `UNSUPPORTED_MEDIA_TYPE`；500 `INTERNAL`（说明固定为“服务暂时不可用，请稍后再试”，不带内部细节）。
- 日期 `date` 形如 `2026-12-13`，时刻 `startTime`/`endTime` 形如 `14:00`，都是北京时间；完整时间点 `startsAt`/`endsAt`/`registeredAt`/`recordedAt` 是带 `+08:00` 的 ISO 8601（例 `2026-12-13T14:00:00+08:00`）。页面统一显示为 `YYYY-MM-DD HH:mm`，同一日期的结束时间只显示 `HH:mm`（FR-036）。
- 访客接口一律不返回报名人数、上限、剩余名额、姓名或手机号（FR-006、规格第 10 节）；草稿月份及其场次对访客一律按 `NOT_FOUND` 处理（FR-008、AS-10）。

**字段校验码**（`fields` 的值）：

| 码 | 条件 | 页面说明（大意） |
|---|---|---|
| `NAME_REQUIRED` | 姓名去掉首尾空格后为空 | 请填写姓名 |
| `NAME_TOO_LONG` | 超过 20 个字（按 Unicode 码点计） | 姓名最多 20 个字 |
| `PHONE_REQUIRED` | 手机号为空 | 请填写手机号 |
| `PHONE_INVALID` | 不匹配 `^1[3-9][0-9]{9}$` | 请填写有效的 11 位手机号码 |
| `REQUIRED` | 书名、作者、日期、开始时间、结束时间、地点为空 | 必填 |
| `TOO_LONG` | 书名、作者超过 60 字，地点超过 100 字 | 最多 N 个字 |
| `INVALID_FORMAT` | 月份、日期、时刻格式不对 | 格式不正确 |
| `END_BEFORE_START` | 结束时间不晚于开始时间 | 结束时间须晚于开始时间 |
| `CAPACITY_RANGE` | 人数上限不是 1–200 的整数 | 人数上限须为 1–200 的整数 |
| `SESSIONS_REQUIRED` | 一场也没有（仅新增月份时） | 至少添加一场 |

### 4.2 访客接口（不需要登录）

对象定义：

```
PublicSession = {
  id: number,               // 场次编号
  month: "2026-12",
  index: number,            // 同月第几场（1 起）
  date: "2026-12-13", startTime: "14:00", endTime: "16:30",
  startsAt: string, endsAt: string,
  location: string,
  status: "open" | "full" | "ended"   // 公开观察点，见 §6.4
}
PublicMonth = {
  month: "2026-12",
  bookTitle: string, bookAuthor: string,
  period: "current" | "upcoming" | "past",
  sessions: PublicSession[]          // 按 startsAt 升序
}
MonthSummary = { month, bookTitle, bookAuthor, period, sessionCount: number }
NextSession = PublicSession & { bookTitle, bookAuthor, alternative: PublicSession | null }
```

| 方法与路径 | 请求 | 成功响应 | 错误 |
|---|---|---|---|
| `GET /api/home` | — | 200 `{ currentMonth: "2026-12", next: NextSession \| null, current: PublicMonth \| null, others: MonthSummary[] }`。`next`：已发布月份中 `startsAt > now` 且最早的一场（FR-001）；它为 `full` 时 `alternative` 为其余未开始场次中最早一场 `open` 的，没有则 `null`。`current`：当前自然月已发布时给出（FR-002），否则 `null`（FR-003）。`others`：除本月外的已发布月份，从新到旧（FR-004） | — |
| `GET /api/months` | — | 200 `{ months: MonthSummary[] }`，全部已发布月份，从新到旧（FR-004、R17） | — |
| `GET /api/months/:month` | `:month` 形如 `2026-12` | 200 `PublicMonth`（FR-005） | 404 `MONTH_NOT_FOUND`（不存在、草稿或格式不对，说明“这个月份不存在或尚未发布”） |
| `GET /api/sessions/:id` | — | 200 `PublicSession & { bookTitle, bookAuthor, siblings: PublicSession[] }`；`siblings` 为同月其他场次（报名页已满时给出同月其他场次入口，FR-015） | 404 `SESSION_NOT_FOUND`（不存在或所属月份为草稿） |
| `GET /api/cancellable-sessions` | — | 200 `{ sessions: (PublicSession & { bookTitle })[] }`：已发布月份中 `startsAt > now` 的全部场次，按时间升序（FR-017） | — |
| `POST /api/sessions/:id/registrations` | `{ name: string, phone: string }` | 201 `{ registration: { name, maskedPhone: "138****5678", session: PublicSession & { bookTitle, bookAuthor } } }`（FR-012；返回的 `session.status` 是报名后的状态） | 400 `VALIDATION_FAILED` + `fields`（FR-011）；404 `SESSION_NOT_FOUND`；409 `SESSION_STARTED`（FR-016，说明“报名已截止”）；409 `SESSION_FULL`（FR-015，说明“这一场已经报满，不设候补”）；409 `ALREADY_REGISTERED`（FR-013，说明“该手机号已经报名过这一场”） |
| `POST /api/sessions/:id/cancellations` | `{ phone: string }` | 200 `{ outcome: "processed", maskedPhone, session: PublicSession & { bookTitle } }`。**无论该手机号是否报过这一场，响应完全相同**（FR-018、FR-019）；报过则删除该报名 | 400 `VALIDATION_FAILED` + `fields.phone`（`PHONE_REQUIRED`/`PHONE_INVALID`）；404 `SESSION_NOT_FOUND`；409 `SESSION_STARTED`（FR-020，说明“讨论已开始，不能再取消”） |

校验顺序（报名）：请求体格式 → 字段校验 → 场次存在且已发布 → 未开始 → 重复 → 已满。重复先于已满：已报过名的人在满员场次再报，看到的是“已经报名过”，这样更准确（自定）。

取消的确认弹窗是页面行为：页面先在本地校验手机号格式，再弹出确认（显示场次与打码手机号），确认后才调用接口（FR-017）。

### 4.3 组织者接口

除 `POST /api/admin/login` 外，`/api/admin/**` 都要求有效的登录 Cookie，否则 401 `UNAUTHENTICATED`（“请先以组织者身份登录”），数据不变（FR-022、AC11）。

登录 Cookie：名称 `bc_session`，值为 32 字节随机令牌的 base64url；`HttpOnly; Secure; SameSite=Lax; Path=/`；有效期 12 小时（服务端以 `organizer_sessions.expires_at` 为准）。跨站请求伪造的防护：写操作只接受 `application/json` 请求体（跨站表单发不出这种请求），加上 `SameSite=Lax`。

对象定义：

```
AdminSession = PublicSession & {
  capacity: number,
  registrationCount: number,
  full: boolean,                 // registrationCount >= capacity
  started: boolean,              // now >= startsAt
  attendedCount: number          // 勾选到场的报名数 + 补记人数
}
AdminMonth = { month, bookTitle, bookAuthor, status: "draft" | "published", period, sessions: AdminSession[] }
SessionInput = { id?: number, date, startTime, endTime, location, capacity: number }   // 有 id 为修改，无 id 为新增
MonthInput = { bookTitle, bookAuthor, status: "draft" | "published", sessions: SessionInput[] }
RosterEntry =
  { kind: "registration", id, name, phone, registeredAt, attended: boolean }
| { kind: "walkin", id, name, phone: string | null, recordedAt }
```

| 方法与路径 | 请求 | 成功响应 | 错误 |
|---|---|---|---|
| `POST /api/admin/login` | `{ username, password }` | 200 `{ username, displayName }` + `Set-Cookie` | 401 `INVALID_CREDENTIALS`（说明固定“用户名或密码不正确”，用户名不存在、口令错误、任一项为空都一样，FR-021）；400 `BAD_REQUEST` |
| `POST /api/admin/logout` | — | 204，删除会话行并清除 Cookie（FR-023） | 401 |
| `GET /api/admin/me` | — | 200 `{ username, displayName }` | 401 |
| `GET /api/admin/months` | — | 200 `{ months: AdminMonth[] }`，含草稿，从新到旧（FR-029） | 401 |
| `GET /api/admin/months/:month` | — | 200 `AdminMonth` | 401；404 `MONTH_NOT_FOUND` |
| `POST /api/admin/months` | `MonthInput & { month: "2026-12" }`，`sessions` 不得带 `id` | 201 `AdminMonth`（FR-024） | 401；400 `VALIDATION_FAILED` + `fields`（键如 `bookTitle`、`sessions.0.capacity`）；409 `MONTH_EXISTS`（“这个月份已经有书目，请到该月编辑”） |
| `PUT /api/admin/months/:month` | `MonthInput`：`sessions` 为保存后的完整场次列表；带 `id` 的修改，没带 `id` 的新增，原有而列表中没有的删除（FR-025） | 200 `AdminMonth`（FR-028：访客接口随即返回新内容） | 401；404 `MONTH_NOT_FOUND`；400 `VALIDATION_FAILED`；400 `UNKNOWN_SESSION`（`id` 不属于该月）；409 `SESSION_HAS_REGISTRATIONS`（要删除的场次已有报名，整次不生效，`fields` 指出是哪一场） |
| `GET /api/admin/sessions/:id/roster` | — | 200 `{ session: AdminSession & { bookTitle, bookAuthor }, stats: { registrationCount, capacity, attendedCount, attendedRegisteredCount, walkinCount, noShowCount }, entries: RosterEntry[] }`；`entries` 先按 `registeredAt` 升序列出报名者，再按 `recordedAt` 列出补记的人（FR-030、R15） | 401；404 `SESSION_NOT_FOUND` |
| `PUT /api/admin/registrations/:id/attendance` | `{ attended: boolean }` | 200 `{ entry: RosterEntry, stats }`（FR-032，不限时间） | 401；404 `REGISTRATION_NOT_FOUND`（例如已被报名者取消） |
| `POST /api/admin/sessions/:id/walkins` | `{ name, phone?: string }`，`phone` 为空串或缺省视为不填 | 201 `{ entry: RosterEntry, stats }`（FR-033） | 401；404 `SESSION_NOT_FOUND`；400 `VALIDATION_FAILED` + `fields`（规则同报名） |
| `DELETE /api/admin/walkins/:id` | — | 200 `{ stats }`（FR-034） | 401；404 `WALKIN_NOT_FOUND` |

后台页面上的查找与三种视图（全部 / 到场名单 / 报了名没来）在页面内对已取到的 `entries` 过滤，不另设接口，手机号也不会出现在 URL 中（FR-031）。

### 4.4 其他

- `GET /healthz`：执行 `select 1`，成功 200 `{ "status": "ok" }`，失败 503 `{ "error": "数据库不可用", "code": "DB_UNAVAILABLE" }`。
- 静态页面路径见 §5；未知的 `/api/**` 返回 404 `NOT_FOUND`。

## 5. 页面与关键控件

画面以已批准原型为准（不含顶部深色“原型条”和“待定”标记），样式由原型 `style.css` 移植；按 AS-2 日期时间改为 `YYYY-MM-DD HH:mm`（可附星期），按 AS-3 超过四个字的按钮改为不超过四个字的动词。所有页面 `<html lang="zh-CN">`，带 `viewport`；名单表格放在可横向滚动的容器中（LF-008）。用户输入一律用 `textContent` 写入页面，不拼 HTML。

| 路径 | 页面 | 原型 | 数据来源 |
|---|---|---|---|
| `/` | 首页：下一场讨论卡片、本月共读、其他月份 | `index.html` | `GET /api/home` |
| `/months` | 全部月份 | `months.html` | `GET /api/months` |
| `/month?m=2026-12` | 月份详情 | `month.html` | `GET /api/months/:month` |
| `/signup?session=12` | 报名（填写 / 有误 / 成功 / 已满 / 刚满 / 已截止） | `signup.html` | `GET /api/sessions/:id`、`POST …/registrations` |
| `/cancel?session=12` | 取消报名（填写 / 确认弹窗 / 已处理 / 已开始） | `cancel.html`（“没找到”状态不用，“已取消”改为统一说法，LF-005） | `GET /api/cancellable-sessions`、`POST …/cancellations` |
| `/admin/login` | 组织者登录（`?reason=auth`：未登录被拦下；`?reason=logout`：已退出） | `login.html` | `POST /api/admin/login` |
| `/admin` | 场次与报名总览 | `admin.html` | `GET /api/admin/months` |
| `/admin/month?m=2026-12`、`/admin/month?new=1` | 编辑 / 新增月份 | `admin-month.html` | `GET/PUT/POST /api/admin/months…` |
| `/admin/session?id=12` | 名单与到场 | `admin-session.html` | `GET …/roster` 等 |

后台页面的 HTML 只是空壳，载入后先请求接口；收到 401 时立即转到 `/admin/login?reason=auth`，页面上不出现任何名单数据（FR-022、LF-007）。

结果页的文字：

- 报名成功（FR-012）：标题“报名成功”；姓名、月份、书名、第 N 场、日期时间、地点、打码手机号；“不会发送短信或邮件”；“去不了请在讨论开始前到‘取消报名’页取消”。
- 取消已处理（FR-019）：标题“已处理取消申请”；正文“如果你用这个手机号报过这一场，已经为你取消。”；场次信息与打码手机号。不出现“名额已释放”“这一场现在又可以报名了”之类与是否报过名有关的文字。
- 报名提交时刚满（FR-015）：页面载入时状态为 `open`、提交得到 `SESSION_FULL` → “最后的名额刚被报走，这次报名没有成功”；载入时已是 `full` → 显示“这一场已经报满，不设候补”，不显示表单，并列出同月其他场次入口。

### 5.1 可测性：关键控件的无障碍角色与可见名称

端到端用例与独立核验按下表定位（Playwright `getByRole` / `getByLabel`）。页面上不能再出现同角色同名称的第二个控件（同类多个时放在有名称的容器里）。

| 页面 | 控件 | 角色 | 可见名称 / 定位 |
|---|---|---|---|
| 全站访客页头 | 导航 | `navigation` “网站导航” | 链接“本月共读”“全部月份”“取消报名”“组织者登录” |
| 首页 | 下一场讨论卡片 | `region` | 名称“下一场讨论”（`aria-labelledby` 指向标题） |
| 首页 / 月份详情 | 本月书目 | `heading` | 书名，形如“《额尔古纳河右岸》”；作者文字“迟子建 著” |
| 首页 / 月份详情 | 每一场卡片 | `article` | 名称“第 N 场”（`aria-labelledby` 指向卡片标题）；卡片内状态文字“可报名 / 已满 / 已结束”；链接“报名”（下一场卡片中为“立即报名”）、链接“取消我的报名” |
| 首页 | 本月未发布、无安排 | 文字 | “本月书目尚未发布”“近期还没有安排线下讨论” |
| 全部月份 | 每一行 | `row`（表格）或 `listitem` | 含月份“2026年12月”、书名、作者、标记“本月 / 预告 / 往期”、场次数、链接“查看” |
| 报名页 | 表单 | `form` “报名表” | 文本框“姓名”、文本框“手机号”（`type=tel`）、按钮“提交报名” |
| 报名页 | 出错总提示 | `alert` | 例“有 2 处需要修改” |
| 报名页 | 字段说明 | 文本，经 `aria-describedby` 关联到输入框，输入框带 `aria-invalid="true"` | 见 §4.1 字段校验码表 |
| 报名页 | 成功 | `heading` level 1 | “报名成功” |
| 取消页 | 场次选择 | `combobox` | “要取消哪一场”；选项文字含日期时间与书名 |
| 取消页 | 手机号 | `textbox` | “报名时填写的手机号” |
| 取消页 | 提交 | `button` | “取消报名” |
| 取消页 | 确认弹窗 | `dialog`（`<dialog>`，模态） | 名称“确定取消报名吗？”；按钮“再想想”“确定取消” |
| 取消页 | 结果 | `heading` level 1 | “已处理取消申请” |
| 登录页 | 输入 | 用 `getByLabel` | “用户名”“密码”；按钮“登录”；错误 `alert` “用户名或密码不正确” |
| 后台页头 | 退出 | `button` | “退出”；页头文字“组织者后台”“组织者：{显示名}” |
| 后台总览 | 新增 | `link` | “新增月份” |
| 后台总览 | 每个月份 | `region` | 名称“{YYYY}年{M}月”；内含链接“编辑”；草稿标“访客看不到” |
| 后台总览 | 每一场 | `row` | 含“报名人数 / 上限”文字（如“12 / 20”，满时“已满”）、到场人数、链接“名单” |
| 编辑月份 | 字段 | `getByLabel` | “月份”“书名”“作者”；每一场放在 `group`（`fieldset`）“第 N 场”中，内含“日期”“开始时间”“结束时间”“地点”“人数上限”；按钮“删除”（该场组内） |
| 编辑月份 | 发布状态 | `radio` | “草稿”“已发布” |
| 编辑月份 | 操作 | `button` | “添加一场”“保存”；链接“取消” |
| 编辑月份 | 上限低于已报名提示 | `status` | 例“已有 12 人报名，上限改为 10 后不再接受新报名，已有报名保留” |
| 名单页 | 统计 | `region` “到场统计” | 每项 `data-testid`：`stat-registration`（“12 / 20”）、`stat-attended`、`stat-attended-registered`、`stat-walkin`、`stat-no-show` |
| 名单页 | 视图切换 | `button`（`aria-pressed`） | “全部”“到场名单”“报了名没来” |
| 名单页 | 查找 | `searchbox` | “按姓名或手机号查找” |
| 名单页 | 名单 | `table` “报名名单” | 每行 `row`；行内 `checkbox` 名称“{姓名} 到场”（补记的人无勾选框）；状态文字“已到场 / 未到场 / 未报名到场”；补记的人行内按钮“删除” |
| 名单页 | 补记 | `form` “补记到场” | “姓名”“手机号（选填）”；按钮“补记到场” |
| 名单页 / 编辑页 | 操作提示 | `status`（`aria-live=polite`） | 例“已记为到场：张三”“已保存” |

按钮全部为动词且不超过四个字（FR-035）：提交报名、立即报名、取消报名、再想想、确定取消、登录、退出、新增月份、编辑、添加一场、删除、保存、补记到场、返回首页（原型“返回本月共读”，AS-3）。“报名”“查看”“名单”“取消我的报名”为文字链接。

## 6. 可测性约定

### 6.1 接口契约的位置

本计划 §4。实现报告中如有自定的补充（例如 FR-038 的辅助提示文字），写进 `reports/implementation.md` 的“实现中自定的事项”。

### 6.2 造数与清理

- **造数一律走公开接口**：以测试组织者身份登录（§6.6）→ `POST /api/admin/months` 建月份与场次（可直接设为已发布）→ 访客接口 `POST /api/sessions/:id/registrations` 报名 → 组织者接口勾选到场、补记。
- “讨论已开始”的场次：组织者可以把场次时间设到过去（AS-6），或用 §6.3 的测试时钟把“现在”拨到开始时间之后，都不需要等待。
- 人数上限：上限可设为 1 或 2，报名一两次即报满（R16 允许）。
- **清理**：网站没有删除月份的产品功能（AS-7），所以清理用 §6.3 的测试专用接口；只能删除年份 ≥ 2200 的月份，测试只在这个年份范围造数。
- 不直接改库。

### 6.3 只在测试环境开放的入口

开放条件：服务的环境变量 `AIDH_SECRET_TEST_HOOKS_TOKEN` 有值（应用机密，只为 `test` 环境提供，见 §7.1）。没有值时，下面两项全部不存在：测试时钟头被忽略，清理接口不注册（返回 404 `NOT_FOUND`）。dev 与正式环境不提供这个值。

令牌比较用 `crypto.timingSafeEqual`；令牌和 `X-Test-*` 头都不进日志。

1. **测试时钟**（理由：AC1“当月书目”、FR-001“下一场讨论”都取决于当前时间。测试环境里可能已有别人造的当月数据，测试把“现在”拨到 2200 年以后自己的月份里，就不会和真实数据或其他用例冲突，也不用等到讨论开始）：
   - 请求头 `X-Test-Token: <令牌>` + `X-Test-Now: 2345-06-10T10:00:00+08:00`（ISO 8601，必须带时区）。令牌正确时，本次请求中的“当前时间”（状态判断、本月判断、报名与取消截止、`registered_at` / `recorded_at` 写入值）都取这个值；令牌错误或格式不对时返回 400 `BAD_TEST_HEADER`。
   - Playwright 用 `browserContext.setExtraHTTPHeaders` 给页面发出的所有请求带上这两个头。
   - 登录会话的过期判断仍用真实时间（与产品行为无关，避免测试时钟导致刚登录就过期）。
2. **测试数据清理** `DELETE /api/test/months/:month`，请求头 `X-Test-Token`：删除该月份及其场次、报名、补记（同一事务）。`:month` 的年份 < 2200 时返回 403 `FORBIDDEN_MONTH`，不删任何数据。响应 204（不存在时同样 204）；令牌缺失或错误时 404 `NOT_FOUND`（和没开放时一样）。

不为测试另加其他端点。

### 6.4 公开观察点（产品有意改变行为的状态）

| 状态 | 从哪里读 | 取值 |
|---|---|---|
| 场次访客状态（随时间与报名人数变化，FR-006、BR-9） | `GET /api/sessions/:id` 的 `status`；页面上场次卡片里的状态文字 | `open`“可报名” / `full`“已满” / `ended`“已结束” |
| 月份分期 | `GET /api/months` 的 `period`；页面标记 | `current`“本月” / `upcoming`“预告” / `past`“往期” |
| 下一场讨论 | `GET /api/home` 的 `next`（`null` 表示近期没有安排）与 `next.alternative` | 见 §4.2 |
| 取消结果（统一回复，FR-018） | `POST …/cancellations` 响应的 `outcome` | 固定 `processed`；真实是否取消只能从组织者名单（`GET …/roster`）或场次 `status` 看出 |
| 名单与到场统计 | `GET /api/admin/sessions/:id/roster` 的 `stats`、`entries`；名单页 `data-testid` 统计 | §4.3 |
| 月份发布状态 | `GET /api/admin/months/:month` 的 `status` | `draft` / `published` |

### 6.5 端到端用例

位置 `e2e/*.spec.mjs`，Playwright + Chromium，对着 `AIDH_SERVICE_WEB_URL`（平台注入的 `web` 服务 HTTPS 地址）运行，不关闭证书校验。`e2e/fixtures.mjs` 提供：`testMonth()`（在 2200–9899 年随机取一个月份，同一用例内唯一）、`asOrganizer()`（用测试身份通过 `POST /api/admin/login` 取得 Cookie 的接口客户端）、`createMonth(input)`、`register(sessionId, name, phone)`、`setClock(page, iso)`，以及在 `afterEach` 中调用清理接口删除本用例造的月份；`globalSetup` 先用组织者接口列出全部月份，删除年份 ≥ 2200 的遗留测试月份（上一次中断留下的）。随机手机号用 `1` + `[3-9]` + 9 位随机数字，姓名用“测试”+随机后缀。配置：`workers: 1`、`retries: 0`（平台会自动重跑一次）、`reporter: line`，失败时保留截图与 trace 到仓库外的 `$TMPDIR`。

| 文件 | 用例 | 覆盖 |
|---|---|---|
| `browse.spec.mjs` | 当月发布两场 → 首页显示书名、作者、两场日期时间地点；“下一场讨论”是最近一场；访客卡片上没有人数与名额 | AC1；FR-001、FR-002、FR-006 |
| | 当月未发布、下个月有场次 → “本月书目尚未发布”与其他月份入口；“下一场讨论”取下个月那场 | FR-001、FR-003 |
| | 时钟拨到 9999-12-31 23:59 → “近期还没有安排线下讨论” | FR-001 |
| | 往期、预告各建一个月份 + 一个草稿 → 全部月份页有往期、预告且标记正确，没有草稿；月份详情可打开；草稿月份详情显示“不存在或尚未发布” | AC2；FR-004、FR-005、FR-008 |
| `signup.spec.mjs` | 访客填写姓名手机号提交 → “报名成功”，手机号打码；组织者名单中出现此人姓名与完整手机号 | AC3；FR-012 |
| | 同手机号再报同一场 → “该手机号已经报名过这一场”，名单仍 1 条 | AC4 |
| | 姓名空 / 手机号 `12345` → 对应输入项旁出现说明，名单不增加 | AC5 |
| | 上限 2：报 2 人 → 访客页面显示“已满”、没有报名入口与候补；直接调用报名接口得到 `SESSION_FULL`；名单仍 2 人 | AC6 |
| | 打开报名页后另一请求报满 → 提交时显示“最后的名额刚被报走” | FR-015 |
| | 时钟拨到开始之后 → 卡片“已结束”，没有报名与取消入口；接口返回 `SESSION_STARTED` | FR-016、FR-007 |
| `cancel.spec.mjs` | 已满（上限 1）场次中报名者取消：弹窗显示打码手机号 → “再想想”不变 → 再次提交选“确定取消” → “已处理取消申请”；名单不再有此人、人数减 1；访客页面恢复“可报名” | AC7；FR-017、FR-019 |
| | 用没报过名的手机号取消 → 弹窗与结果页的文字与上一条逐字相同（对比两次页面主体文本），名单不变 | FR-018 |
| | 时钟拨到开始之后 → 取消页不列出该场；接口返回 `SESSION_STARTED` | AC7；FR-020 |
| `admin-auth.spec.mjs` | 未登录打开 `/admin`、`/admin/session?id=`、`/admin/month?m=` → 转到登录页并显示需要先登录，页面中没有任何报名者姓名或手机号；未登录调用全部写接口 → 401 且数据不变 | AC11；FR-022 |
| | 错误口令、空用户名 → 同一句“用户名或密码不正确” | FR-021 |
| | 登录 → 退出 → 再开后台被拦下 | FR-023 |
| `admin-maintain.spec.mjs` | 新增月份（两场，已发布）→ 访客月份详情显示；修改书名、地点、时间、上限并新增第三场 → 访客页面显示更新后的内容 | AC12；FR-024、FR-025、FR-028 |
| | 保存时书名空、结束早于开始、上限 0 → 整次不生效，每处标明原因 | FR-026 |
| | 删除有报名的场次 → 不允许并说明；删除没报名的场次 → 成功 | FR-025 |
| | 上限改为小于已报名人数 → 保存前出现提示，保存后访客显示“已满”，已有报名保留 | FR-027；AC6 |
| | 已发布改草稿 → 访客页面看不到 | FR-028 |
| | 重复新增同一月份 → `MONTH_EXISTS` | FR-024 |
| `admin-roster.spec.mjs` | 3 人报名 → 总览显示“3 / 上限”；名单页显示 3 人的姓名、手机号、报名时间且按时间排序 | AC8；FR-029、FR-030 |
| | 勾选 2 人到场 → 统计到场 2、报了名没来 1；“到场名单”视图 2 人、“报了名没来”视图 1 人；刷新后勾选仍在 | AC9；FR-031、FR-032 |
| | 补记 1 人（只填姓名）→ 出现在到场名单并标“未报名到场”，到场人数 +1，报名人数不变，访客状态不变 | AC10；FR-033 |
| | 删除补记 → 确认后消失，到场人数 −1 | FR-034 |
| | 按手机号查找 → 只剩匹配的人 | FR-031 |
| | 手机宽度（390×844）打开首页、报名页与名单页 → 页面没有横向滚动（名单表格容器内可横向滚动） | FR-037；LF-008 |

运行：`npx playwright test --config e2e/playwright.config.mjs`（读 `AIDH_SERVICE_WEB_URL`、`AIDH_SECRET_E2E_ORGANIZER_USERNAME`、`AIDH_SECRET_E2E_ORGANIZER_PASSWORD`、`AIDH_SECRET_TEST_HOOKS_TOKEN`；缺任一项时立即失败并说明缺哪个变量名，不输出值）。实现阶段在 Pod 内启动本地服务，设 `AIDH_SERVICE_WEB_URL=http://localhost:8080`，同样运行。

### 6.6 测试身份

写进部署声明 `testIdentities`（只注入测试环境检查与独立核验，不注入服务）：

| 名称 | 用途 |
|---|---|
| `E2E_ORGANIZER_USERNAME` | 端到端用例、冒烟与核验登录组织者后台用的测试组织者用户名 |
| `E2E_ORGANIZER_PASSWORD` | 该测试组织者的口令；它的散列必须包含在应用机密 `ORGANIZER_ACCOUNTS` 的 `test` 值中 |

测试时钟与清理用的令牌是服务必须知道的值，所以作为应用机密 `TEST_HOOKS_TOKEN`（只有 `test` 环境）声明；平台把应用机密的 `test` 值同时注入服务与测试环境的检查，测试不需要另一份同值的身份。

## 7. 依赖与部署声明

### 7.1 依赖声明 `docs/dependencies.json`（已写出）

| 依赖 | 推荐 | 接入字段（注入为 `AIDH_DEP_DB_*`） | 探测 |
|---|---|---|---|
| `db`（PostgreSQL ≥ 14） | `container`：`postgres:16-alpine`，端口 `pg` 5432，持久存储 2 GiB（数据目录为挂载点下的子目录 `pgdata`，因 PostgreSQL 要求独占数据目录），以镜像内置的 `postgres` 用户 UID/GID 70 运行，口令由平台生成（`DB_PASSWORD`）。理由：没有系统现状与客户偏好记录，数据量很小，开源组件以容器运行最简单；客户已有数据库时可改为客户提供 | `ADDRESS`（目标，`主机:端口`）、`DATABASE`、`USER`、`PASSWORD`（机密）、`SSLMODE`（`disable`/`require`） | `deploy/probe/db-probe.sh`：用 python3 标准库完成 PostgreSQL 握手与 SCRAM-SHA-256 / MD5 认证并执行 `select 1`；没有声明约束，`results` 为空 |

`realInstance`：dev 与 test 都用真实实例（宪章：Mock 不能替代验收证据）。认证方式只实现 `credential`（口令）。应用从 `AIDH_DEP_DB_ADDRESS` 拆出主机与端口，`SSLMODE=require` 时用 `ssl: { rejectUnauthorized: true }` 连接。连接池上限 10。

应用机密（`secrets`，由技术负责人在“项目设置 · 机密”中提供，注入为 `AIDH_SECRET_*`）：

| 名称 | 环境 | 用途与格式 |
|---|---|---|
| `ORGANIZER_ACCOUNTS` | dev、test（必需） | 组织者账号 JSON 数组 `[{"username","displayName","passwordHash"}]`；`passwordHash` 形如 `scrypt$N=16384,r=8,p=1$<盐 base64>$<散列 base64>`，由 `npm run hash-password` 交互读入口令后输出（口令不回显、不写文件）。服务启动时解析，格式不对则以 fatal 日志退出（日志只写“ORGANIZER_ACCOUNTS 格式不正确”）。新增、停用组织者或重置口令＝更新机密并重新部署（AS-4） |
| `TEST_HOOKS_TOKEN` | 只有 test（可选） | §6.3 的测试入口令牌 |

### 7.2 部署声明 `docs/deployment.json`（已写出）

- 服务 `web`：构建上下文 `.`，构建文件 `Dockerfile`；端口 8080；健康 `/healthz`；对外。镜像以 `USER 10001` 运行，只含运行时依赖与 `src/`、`public/`、`migrations/`（`.dockerignore` 排除 `.ai-delivery/`、`test/`、`e2e/`、`node_modules/`、`docs/`、`deploy/`）。
- 启动时执行数据库迁移（§2 序 4），迁移失败以 fatal 日志退出，平台健康检查会发现。
- 网关终止 TLS 后以 HTTP 转发：Fastify 设 `trustProxy: true`；Cookie 始终带 `Secure`（浏览器把 `http://localhost` 视为安全上下文，本地开发同样可用）。
- `testIdentities`：`E2E_ORGANIZER_USERNAME`、`E2E_ORGANIZER_PASSWORD`（§6.6）。

### 7.3 错误日志识别规则 `operations.errorLogRules`（已写出）

应用日志是 pino JSON 行，`level` 为文字，消息在 `msg`。每条规则写成扁平形式，例如 `{ "name": "app-error-log", "kind": "structured", "field": "level", "values": ["error","fatal"], "messageField": "msg", "severity": "high" }`：

| 规则 | 写法 | 识别 | 严重度 |
|---|---|---|---|
| `app-error-log` | structured：`level` ∈ {`error`,`fatal`}，消息字段 `msg` | 未处理异常（接口返回 500 时以 `error` 记录错误类型与堆栈，不记请求体）、数据库连接或迁移失败、启动配置缺失、`uncaughtException`/`unhandledRejection`（记 `fatal` 后退出） | high |
| `db-unavailable` | structured：`code` = `DB_UNAVAILABLE`，5 分钟内 3 次 | `/healthz` 查询数据库失败时以 `warn` 记一行并带 `code: "DB_UNAVAILABLE"` | medium |

业务上的预期拒绝（校验失败、已满、重复、401 等）记 `info`，不记 `error`。日志中不出现姓名、手机号、口令、令牌、Cookie（实现时在集成测试中断言：捕获一次完整报名 / 取消 / 登录过程的日志输出，其中不含所用的姓名、手机号与口令）。

## 8. 怎么证明做对：开发者命令

写在 `.ai-delivery/features/001-v1/runtime/deployment.json`（已写出）：

| 类别 | 命令 | 内容 | 全量一次大致用时 |
|---|---|---|---|
| `developerSetupCommands` | `npm ci --no-audit --no-fund` | 安装依赖 | 约 30 秒 |
| `staticAnalysis` | `npm run lint` | `eslint .`（`@eslint/js` 推荐规则，Node 与浏览器两套 globals） | 约 5 秒 |
| `build` | `npm run build` | `node scripts/build-check.mjs`：对 `src/`、`public/`、`scripts/` 下全部 `.js/.mjs` 执行 `node --check`，校验 `migrations/*.sql` 按序编号、`public/*.html` 引用的脚本与样式文件存在。本项目不打包，这是唯一的构建检查 | 约 3 秒 |
| `developerTests` | `npm run test:unit` | `node --test test/unit`：校验（姓名边界 0/1/20/21 字、含首尾空格、手机号各种无效形式）、状态计算（开始时刻正好等于现在算已结束、上限低于人数）、北京时间换算与格式化（跨日、跨年、浏览器时区无关）、本月/预告/往期、手机号打码、口令散列与校验、`ORGANIZER_ACCOUNTS` 解析、测试时钟头解析、“第 N 场”序号 | 约 5 秒 |
| `integrationTests` | `npm run test:integration` | `node --test --test-concurrency=1 test/integration`：用 `AIDH_DEP_DB_*`（dev 实例）在进程内 `buildApp`，每次运行建独立 schema `it_<随机>` 并设 `search_path`，结束时删除；测试自己生成组织者账号（随机口令，只在内存中）。覆盖 §4 每个接口的成功与每个错误码；20 个并发报名争 5 个名额 → 恰好 5 条；同手机号并发报名 → 恰好 1 条；取消对“报过 / 没报过”返回逐字节相同的响应体；删除有报名的场次整次回滚；未登录调用每个 `/api/admin/**` 都 401 且数据不变；测试入口在没有令牌时不存在、年份 < 2200 拒绝清理；日志不含个人信息（§7.3） | 约 40 秒 |
| `functionalTests` | `npm ci --no-audit --no-fund && npm run test:e2e` | `playwright test --config e2e/playwright.config.mjs`，对测试环境运行 §6.5 全部用例 | 约 4 分钟 |

验收标准与证据的对应：每条 AC 至少一个端到端用例（§6.5 表），以及至少一个集成测试覆盖它的接口规则。

## 9. 风险与待验证假设

| 编号 | 风险 / 假设 | 证据与影响 | 验证方式与后备做法 |
|---|---|---|---|
| R-1 | 已按平台检查结论修正：`errorLogRules` 每条规则写成扁平形式 `{ name, kind: "structured", field, values, messageField?, severity?, threshold? }`（按正则匹配的规则写成 `{ name, kind: "pattern", pattern, … }`）。上一版写成嵌套的 `structured: { … }`，被部署声明校验拒收 | 已改正，识别内容不变 | 交接时由部署声明校验确认 |
| R-2 | 待验证假设：应用机密的 `test` 值同时注入测试环境中的服务容器和 `functionalTests`。`catalog-facts.md` 写的是“应用机密按环境注入”，`candidate.md` 写明会注入 `functionalTests` | `TEST_HOOKS_TOKEN` 没注入服务时，测试时钟与清理入口不开放，AC1（当月）和“下一场讨论”的端到端用例就无法隔离数据 | 第 8 步端到端用例一开始先请求一次带令牌的测试时钟，失败就报错并写明原因。后备做法：用 `asks` 请技术负责人决定是否改为部署声明中的其他注入方式 |
| R-3 | `@playwright/test` 的版本要和 Pod 预装的 Chromium 一致。在本计划会话的环境里没找到预装的 Playwright | 版本不一致时浏览器启动失败 | 实现开始时先用 `npx playwright --version` 或全局 `node_modules` 查到预装版本，在 `package.json` 中精确锁定（不带 `^`）。查不到时用 `npx playwright install chromium`（需要网络），并在实现报告中写明 |
| R-4 | 假设构建（ACR Tasks）和 Pod 都能访问 npm 公共源 | 访问不了时 `npm ci` 失败 | 当作平台问题交技术负责人；运行时依赖只有 4 个直接依赖，影响面小 |
| R-5 | 规格没有规定场次日期必须落在所属月份内（FR-024 只说“该月一场或多场”） | 组织者可能把 12 月书目的场次填成 1 月的日期，访客页面照常按所属月份显示 | 本计划不加这条校验（规格没有这条规则，加上就改变了产品行为）。如需要，请技术负责人在批准时退回规格补充 |
| R-6 | 取消报名的统一回复：报过和没报过两种情况，响应体逐字节相同（集成测试断言），但耗时可能差几毫秒（多一次删除） | 理论上能靠计时推测是否报过名；规格第 10 节已接受“知道手机号可替人取消”的更大风险 | 两条路径都在同一事务里先锁行、再执行删除语句（没报过时删除 0 行），耗时差别降到最小；不另做防护 |
| R-7 | 测试入口误开到正式环境 | 测试时钟可以改变“当前时间” | 只看 `TEST_HOOKS_TOKEN` 有没有值，这个机密只声明了 `test` 环境；清理接口只能删 2200 年以后的月份，即使误开也删不到真实数据 |
| R-8 | 在测试环境中，端到端用例运行期间“全部月份”里会短暂出现 2200 年以后的测试月份 | 独立核验同时浏览时可能看到 | `afterEach` 与 `globalSetup` 清理；核验在端到端用例跑完后进行 |

本计划没有削弱任何体验要求：原型的全部页面与状态都实现，只有规格已改的部分不同（LF-005“没找到”改为统一回复、AS-2 日期格式、AS-3 按钮文字）。

## 10. 实现中按本计划自定的事项（不改变已确认的产品行为）

- 取消报名直接删除报名行，不做软删除（§3.3）。
- 报名的判断顺序：“已报过名”先于“已满”（§4.2）。
- 删除没有有效报名、但有补记到场者的场次时，补记记录随场次一起删除。规格 FR-025 只禁止删除有有效报名的场次。
- 组织者登录有效期 12 小时；退出时删除服务端会话。
- 后台名单的查找与视图切换在页面内完成，不新增接口。
- 组织者账号以应用机密注入，网站内不做账号管理（AS-4）。
- 姓名长度按 Unicode 码点计。

实现阶段新出现的自定事项（FR-038 的辅助提示等）写进实现报告。

## 11. 拆分建议

不拆分。全部为新建，一个服务、9 个页面、约 20 个接口，一次实现可以完成。顺序见 §2；如果中途需要分批提交，按“访客侧（AC1–AC7）→ 组织者侧（AC8–AC12）”的先后进行。

## 12. 需要决定的事项

无。R-1 已按平台检查修正；R-2、R-3 是待验证的技术假设，各自已写明后备做法，不影响本计划批准。
