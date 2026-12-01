# 系统现状

本文只记录仓库代码中已有的事实，每条标注出处（仓库相对路径，必要时带行号或符号名）。依据为交付 DLV-20261130-E1120EE5A110 V1（Feature `001-v1`）发布后的代码。

## 1. 系统概览

- 系统是一个读书会小网站，提供每月共读书目、线下讨论场次展示、访客报名与取消，以及组织者后台（书目与场次维护、报名名单、到场记录）。（出处：`package.json` `description`；`src/routes/public.js`；`src/routes/admin.js`）
- 只有一个 Node.js 服务进程，同时提供 JSON 接口（`/api/...`）、静态页面与健康检查；数据存放在 PostgreSQL。（出处：`src/app.js` `buildApp`；`src/server.js`；`docs/deployment.json` `services[0]`）
- 访客不需要账号。组织者账号来自环境变量中的机密，网站内没有注册或账号管理功能。（出处：`src/config.js` `AIDH_SECRET_ORGANIZER_ACCOUNTS`；`src/auth.js` `parseAccounts`；`README.md`“组织者账号”）
- 界面语言为中文（`lang="zh-CN"`），页面支持移动端视口。（出处：`public/index.html` 等各页面的 `<html lang="zh-CN">` 与 `<meta name="viewport">`）

## 2. 技术栈与版本

| 项 | 声明 | 锁定版本 | 出处 |
|---|---|---|---|
| Node.js | `engines.node >=22`；`.nvmrc` 为 `22`；镜像 `node:22-alpine` | — | `package.json`；`.nvmrc`；`Dockerfile` |
| 模块格式 | ES Module（`"type": "module"`） | — | `package.json` |
| Web 框架 fastify | `^5.0.0` | 5.12.8 | `package.json`；`package-lock.json` |
| @fastify/cookie | `^11.0.0` | 11.1.5 | 同上 |
| @fastify/static | `^8.0.0` | 8.3.0 | 同上 |
| PostgreSQL 客户端 pg | `^8.13.0` | 8.23.1 | 同上 |
| 日志 pino（fastify 自带） | — | 10.4.0 | `package-lock.json` |
| eslint / @eslint/js（开发） | `^9.0.0` | 9.39.5 | `package.json`；`package-lock.json` |
| globals（开发） | `^16.0.0` | 16.5.0 | 同上 |
| @playwright/test（开发） | `1.65.1`（固定） | 1.65.1 | 同上 |
| 数据库 | PostgreSQL，声明需要 14 或更高；平台容器镜像为 `postgres:16-alpine` | — | `docs/dependencies.json` `dependencies[0]` |

- 前端不打包，也没有框架：`public/` 下是原生 ES Module 脚本和一个 `style.css`，由服务按静态文件直接提供。（出处：`public/`；`src/app.js` 中注册 `fastifyStatic`；`scripts/build-check.mjs` 注释“本项目不打包”）
- 口令散列使用 Node 内置的 `crypto.scrypt`，不依赖第三方库。（出处：`src/auth.js`）

## 3. 目录与模块

| 路径 | 职责 | 出处 |
|---|---|---|
| `src/server.js` | 进程入口：读取配置 → 建连接池并执行迁移 → 监听 `0.0.0.0:PORT`；收到 SIGTERM/SIGINT 时关闭应用和连接池；未捕获异常写 `fatal` 后退出 | `src/server.js` |
| `src/app.js` | 组装 Fastify：安全响应头、请求日志、统一错误出口、404、Cookie、测试入口（按配置）、`/healthz`、静态文件、访客/组织者/页面路由 | `src/app.js` |
| `src/config.js` | 只从环境变量读取配置并校验，出错时抛出只含变量名的 `ConfigError` | `src/config.js` |
| `src/db.js` | `pg` 连接池（`createPool`）、事务工具 `withTx`、启动时迁移 `migrate`；int8 转为 JS number | `src/db.js` |
| `src/auth.js` | 组织者账号解析、scrypt 散列与校验、登录会话（`organizer_sessions`）、Cookie 选项 | `src/auth.js` |
| `src/logger.js` | pino 日志选项、脱敏路径 `REDACT_PATHS`、白名单错误序列化 `safeErr` | `src/logger.js` |
| `src/errors.js` | `ApiError`、`notFound`、`validationFailed` | `src/errors.js` |
| `src/clock.js` | 统一取“当前时间”；测试时钟设置了 `req.testNow` 时用它 | `src/clock.js` |
| `src/queries.js` | `loadMonths`、`loadSession`：按月份读取月份与场次，带报名数、已到场报名数、补记数 | `src/queries.js` |
| `src/present.js` | 把数据转成接口对象：访客视图（`publicSession`/`publicMonth`/`monthSummary`/`sessionInfo`）、组织者视图（`adminSession`/`adminMonth`）、名单统计 `rosterStats` | `src/present.js` |
| `src/domain/time.js` | 北京时间（固定 UTC+8）换算、格式化、月份/日期/时刻校验、`period` 与 `currentMonth` | `src/domain/time.js` |
| `src/domain/validate.js` | 姓名、手机号、报名、补记、取消、月份保存的内容校验 | `src/domain/validate.js` |
| `src/domain/phone.js` | 手机号正则 `PHONE_RE`、中间 4 位打码 `maskPhone` | `src/domain/phone.js` |
| `src/domain/status.js` | 场次访客状态 `visitorStatus`：`ended` / `full` / `open` | `src/domain/status.js` |
| `src/routes/public.js` | 访客接口（前缀 `/api`） | `src/routes/public.js`；`src/app.js` |
| `src/routes/admin.js` | 组织者接口（前缀 `/api/admin`） | `src/routes/admin.js`；`src/app.js` |
| `src/routes/pages.js` | 页面路径到 `public/*.html` 的映射 | `src/routes/pages.js` |
| `src/test-hooks.js` | 只在测试环境挂载的测试时钟与测试数据清理入口 | `src/test-hooks.js`；`src/app.js` |
| `public/` | 访客页面与后台页面（HTML 空壳 + 模块脚本 + `style.css`） | `public/` |
| `migrations/` | SQL 迁移，目前只有 `001_init.sql` | `migrations/` |
| `scripts/build-check.mjs` | 构建检查 | `scripts/build-check.mjs` |
| `scripts/hash-password.mjs` | 生成组织者口令散列 | `scripts/hash-password.mjs` |
| `test/unit/`、`test/integration/` | `node:test` 单元测试与集成测试 | `test/` |
| `e2e/` | Playwright 端到端用例 | `e2e/` |
| `deploy/probe/db-probe.sh` | 依赖 db 的探测脚本 | `deploy/probe/db-probe.sh`；`docs/dependencies.json` `probe.path` |
| `docs/dependencies.json`、`docs/deployment.json` | 依赖声明、部署声明 | `docs/` |

## 4. 命令

| 命令 | 内容 | 出处 |
|---|---|---|
| `npm ci` | 安装依赖 | `README.md`“本地开发命令” |
| `npm start` | `node src/server.js` | `package.json` `scripts.start` |
| `npm run lint` | `eslint .`（忽略 `node_modules`、`.ai-delivery`、`test-results`、`playwright-report`） | `package.json`；`eslint.config.mjs` |
| `npm run build` | `node scripts/build-check.mjs`：对 `src/`、`public/`、`scripts/` 下的 `.js/.mjs` 执行 `node --check`；检查迁移文件从 `001_` 起连续编号；检查 HTML 引用的 `/...js`、`/...css` 文件存在 | `package.json`；`scripts/build-check.mjs` |
| `npm run test:unit` | `node --test test/unit` | `package.json` |
| `npm run test:integration` | `node --test --test-concurrency=1 test/integration`；连接 `AIDH_DEP_DB_*` 指向的数据库，每次新建 `it_<随机>` schema，在进程内 `buildApp` | `package.json`；`test/integration/helpers.js` |
| `npm run test:e2e` | `playwright test --config e2e/playwright.config.mjs`；需要 `AIDH_SERVICE_WEB_URL`、`AIDH_SECRET_E2E_ORGANIZER_USERNAME`、`AIDH_SECRET_E2E_ORGANIZER_PASSWORD`、`AIDH_SECRET_TEST_HOOKS_TOKEN`，缺少时立即失败 | `package.json`；`e2e/playwright.config.mjs` |
| `npm run hash-password` | 从终端读入口令两次（不回显），输出 `scrypt$N=16384,r=8,p=1$<盐>$<散列>` | `package.json`；`scripts/hash-password.mjs`；`src/auth.js` `hashPassword` |

## 5. 配置、依赖与部署

### 5.1 环境变量（只从环境变量读取）

| 变量 | 必需 | 说明 | 出处 |
|---|---|---|---|
| `AIDH_DEP_DB_ADDRESS` | 是 | `主机:端口`；不带端口时默认 5432；支持 `[IPv6]:端口` | `src/config.js` |
| `AIDH_DEP_DB_DATABASE`、`AIDH_DEP_DB_USER`、`AIDH_DEP_DB_PASSWORD` | 是 | 数据库名、用户、口令 | `src/config.js` |
| `AIDH_DEP_DB_SSLMODE` | 否 | `require` 时以 `ssl: { rejectUnauthorized: true }` 连接，其余值（默认 `disable`）不用 TLS | `src/config.js` |
| `AIDH_DEP_DB_AUTH_MODE` | 否 | 只支持 `credential`（默认），其他值启动失败 | `src/config.js` |
| `AIDH_SECRET_ORGANIZER_ACCOUNTS` | 是 | 组织者账号 JSON 数组 `[{username, displayName?, passwordHash}]`；`username` 去掉首尾空白后 1–40 个字符且不重复；`displayName` 为空时等于 `username`；`passwordHash` 须为 `scrypt$N=..,r=..,p=..$<base64 盐>$<base64 散列>`（N 为 2 的幂，盐 ≥ 8 字节，散列 ≥ 16 字节）；数组不能为空 | `src/config.js`；`src/auth.js` `parseAccounts`、`parseHash` |
| `AIDH_SECRET_TEST_HOOKS_TOKEN` | 否 | 只要有值就必须至少 32 位，否则启动失败；达到 32 位时挂载测试入口（见 7.4） | `src/config.js`；`src/app.js` |
| `PORT` | 否 | 监听端口，默认 8080 | `src/config.js`；`src/server.js` |

- 缺少必需变量时抛出 `CONFIG_MISSING`，说明只列变量名；格式不对抛出 `CONFIG_INVALID`。启动入口写一行 `fatal` JSON 日志后以退出码 1 退出。（出处：`src/config.js`；`src/server.js` `die`）
- 连接池最多 10 个连接，连接超时 10 秒，空闲 30 秒回收；空闲连接出错不会使进程崩溃。（出处：`src/config.js` `db.max`；`src/db.js` `createPool`）

### 5.2 外部依赖与机密声明

- 依赖 `db`（kind `postgresql`）：推荐由平台以容器运行（`postgres:16-alpine`，端口 5432，存储 2 Gi，以 70:70 运行，库名与用户名都是 `bookclub`，口令由平台生成）；dev、test 都使用真实实例；接入字段为 `ADDRESS`、`DATABASE`、`USER`、`PASSWORD`（机密）、`SSLMODE`；探测脚本 `deploy/probe/db-probe.sh`。（出处：`docs/dependencies.json` `dependencies[0]`）
- 探测脚本在没有仓库的隔离环境中用 python3 标准库完成 PostgreSQL 握手与认证（SCRAM-SHA-256 / MD5 / 明文），然后执行 `select 1`，把结果写入 `$AIDH_PROBE_RESULT`，不写口令。（出处：`deploy/probe/db-probe.sh`）
- 应用机密：`ORGANIZER_ACCOUNTS`（必需，平台为 dev、test 提供；test 值必须包含测试身份对应的账号）；`TEST_HOOKS_TOKEN`（非必需，只为 test 提供）。（出处：`docs/dependencies.json` `secrets`）

### 5.3 部署

- 部署声明只有一个服务 `web`：用仓库根目录的 `Dockerfile` 构建，端口 8080，健康检查路径 `/healthz`，对外暴露。（出处：`docs/deployment.json` `services`）
- 镜像基于 `node:22-alpine`，`NODE_ENV=production`，`npm ci --omit=dev` 只安装运行时依赖，只复制 `src/`、`public/`、`migrations/`，以 UID 10001 运行。（出处：`Dockerfile`；`.dockerignore`）
- 错误日志识别规则：`level` 为 `error`/`fatal` 时为高严重度（`app-error-log`）；`code` 为 `DB_UNAVAILABLE` 时，5 分钟内出现 3 次为中严重度（`db-unavailable`）；消息字段为 `msg`。（出处：`docs/deployment.json` `operations.errorLogRules`）
- 测试身份：`E2E_ORGANIZER_USERNAME`、`E2E_ORGANIZER_PASSWORD`，用于端到端用例、冒烟和独立核验登录后台。（出处：`docs/deployment.json` `testIdentities`）
- 正式环境上线清单（文档）：组织者账号不得包含测试账号；不得设置 `AIDH_SECRET_TEST_HOOKS_TOKEN`；上线后核对启动日志中没有 `TEST_HOOKS_ENABLED`，并核对 `DELETE /api/test/months/2200-01` 返回 404。（出处：`README.md`“正式环境上线清单”）

## 6. 数据模型

迁移在服务启动时自动执行：按文件名顺序执行 `migrations/NNN_*.sql` 中还没有记入 `schema_migrations` 的文件，整个过程在一个事务中，并用 `pg_advisory_xact_lock(724100231)` 让多实例串行执行。（出处：`src/db.js` `migrate`；`src/server.js`）

所有外键都是 `on delete restrict`，没有级联删除。（出处：`migrations/001_init.sql`）

| 表 | 字段与约束 | 出处 |
|---|---|---|
| `schema_migrations` | `name text` 主键，`applied_at timestamptz` 默认 `now()` | `src/db.js` `migrate` |
| `months` | `month char(7)` 主键，检查 `^[0-9]{4}-(0[1-9]\|1[0-2])$`；`book_title varchar(60)`、`book_author varchar(60)` 非空；`status` 为 `draft` 或 `published`；`created_at`、`updated_at` | `migrations/001_init.sql` |
| `sessions` | `id bigint identity` 主键；`month` 外键 → `months`；`starts_at`、`ends_at timestamptz`，检查 `ends_at > starts_at`；`location varchar(100)`；`capacity int` 检查 1–200；`created_at`；索引 `(month, starts_at)`、`(starts_at)` | `migrations/001_init.sql` |
| `registrations` | `id bigint identity` 主键；`session_id` 外键 → `sessions`；`name varchar(20)`；`phone char(11)`；`registered_at`；`attended boolean` 默认 false；唯一约束 `registrations_session_phone_key (session_id, phone)` | `migrations/001_init.sql` |
| `walkins` | `id bigint identity` 主键；`session_id` 外键 → `sessions`；`name varchar(20)` 非空；`phone char(11)` 可空；`recorded_at`；索引 `(session_id)` | `migrations/001_init.sql` |
| `organizer_sessions` | `token_hash char(64)` 主键（令牌的 SHA-256 十六进制）；`username varchar(40)`；`expires_at` | `migrations/001_init.sql`；`src/auth.js` |

派生规则（服务端计算）：

- 场次在月份内的序号 `index`：按 `starts_at, id` 排序后的行号。（出处：`src/queries.js` `loadMonths`）
- 访客状态：当前时间 ≥ 开始时间时为 `ended`；否则报名数 ≥ 上限时为 `full`；否则为 `open`。（出处：`src/domain/status.js`）
- 月份 `period`：与当前北京时间所在月份比较，相同为 `current`，更晚为 `upcoming`，更早为 `past`。（出处：`src/domain/time.js` `period`）
- 名单统计：`attendedCount` = 已到场报名数 + 补记数；`noShowCount` = 报名数 − 已到场报名数；补记不计入报名数，也不占上限。（出处：`src/present.js` `rosterStats`、`adminSession`；`src/routes/public.js` 报名时只统计 `registrations`）
- “取消报名”会物理删除 `registrations` 中的行，不保留已取消状态。（出处：`src/routes/public.js` `/sessions/:id/cancellations`）
- 所有时间都按北京时间（固定 UTC+8，与运行环境时区无关）换算；接口输出 `+08:00` 格式的 ISO 时间。（出处：`src/domain/time.js`）

## 7. 接口

### 7.1 通用约定

- 错误响应统一为 `{ error, code }`，校验失败时再加 `fields`（字段 → 校验码），`error` 为 `有 N 处需要修改`，状态码 400，`code` 为 `VALIDATION_FAILED`。（出处：`src/errors.js`；`src/app.js` `setErrorHandler`）
- 框架错误的对应关系：请求体不符合 JSON Schema 或 JSON 格式错误 → 400 `BAD_REQUEST`；Content-Type 不受支持 → 415 `UNSUPPORTED_MEDIA_TYPE`；请求体超过 64 KiB → 413 `PAYLOAD_TOO_LARGE`；其他未处理错误 → 500 `INTERNAL`（`服务暂时不可用，请稍后再试`）。（出处：`src/app.js` `toApiError`、`bodyLimit`）
- 写请求只接受 JSON：已移除 `text/plain` 解析器；JSON Schema 校验不做类型转换、不填默认值，并且禁止多余字段（`additionalProperties: false`）。（出处：`src/app.js`；`src/routes/public.js`、`src/routes/admin.js` 中的 schema）
- 找不到路由时：路径以 `/api/` 开头或请求不是 GET 的，返回 404 JSON `{ error: '没有这个接口', code: 'NOT_FOUND' }`；其他返回 `public/404.html`。（出处：`src/app.js` `setNotFoundHandler`）
- 所有响应都带安全头：`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: same-origin`，以及 `Content-Security-Policy: default-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`。（出处：`src/app.js` `SECURITY_HEADERS`）
- `trustProxy: true`。（出处：`src/app.js`）
- 路径中的编号只接受 1–16 位正整数（安全整数范围内），其他值按“不存在”处理。（出处：`src/routes/public.js` `parseId`）
- `GET /healthz`：执行 `select 1`，成功返回 `{ status: 'ok' }`；失败返回 503 `DB_UNAVAILABLE`，并写一条 warn 日志。（出处：`src/app.js`）

校验码：

| 字段 | 规则（去掉首尾空白后，按 Unicode 码点计长度） | 校验码 | 出处 |
|---|---|---|---|
| 姓名 | 必填，最多 20 个字符 | `NAME_REQUIRED`、`NAME_TOO_LONG` | `src/domain/validate.js` `checkName` |
| 手机号 | 必填（补记时可不填），须匹配 `^1[3-9][0-9]{9}$` | `PHONE_REQUIRED`、`PHONE_INVALID` | `src/domain/validate.js` `checkPhone`；`src/domain/phone.js` |
| 月份 `month`（只在新增时） | 必填，格式 `YYYY-MM` | `REQUIRED`、`INVALID_FORMAT` | `src/domain/validate.js` `validateMonthInput` |
| 书名、作者 | 必填，最多 60 个字符 | `REQUIRED`、`TOO_LONG` | 同上 |
| 场次列表 | 新增月份时至少一场；最多 20 场（schema） | `SESSIONS_REQUIRED` | 同上；`src/routes/admin.js` `monthInput` |
| 场次 `date` / `startTime` / `endTime` | 日期 `YYYY-MM-DD` 且为真实日期；时刻 `HH:MM`；结束须晚于开始（同一天） | `REQUIRED`、`INVALID_FORMAT`、`END_BEFORE_START` | 同上 |
| 场次 `location` | 必填，最多 100 个字符 | `REQUIRED`、`TOO_LONG` | 同上 |
| 场次 `capacity` | 1–200 的整数 | `CAPACITY_RANGE` | 同上 |

- 场次字段的键名为 `sessions.<下标>.<字段>`。代码不校验场次日期是否落在所保存的月份内。（出处：`src/domain/validate.js` `validateMonthInput`）

### 7.2 访客接口（前缀 `/api`，不需要登录）

访客接口不返回报名人数、上限、姓名或手机号；草稿月份及其场次按不存在处理。（出处：`src/routes/public.js` 文件头；`src/present.js` `publicSession`）

| 方法与路径 | 行为 | 出处 |
|---|---|---|
| `GET /api/home` | 返回 `currentMonth`（当前北京时间所在月份）；`next`：已发布月份中最近一场未开始的场次（带书名、作者），该场已满时附 `alternative`（之后第一场可报名的场次）；`current`：本月月份详情（未发布时为 null）；`others`：其他已发布月份的摘要 | `src/routes/public.js` |
| `GET /api/months` | 已发布月份摘要（`month`、`bookTitle`、`bookAuthor`、`period`、`sessionCount`），按月份从新到旧 | `src/routes/public.js`；`src/queries.js` |
| `GET /api/months/:month` | 已发布月份详情，带全部场次（`id`、`month`、`index`、`date`、`startTime`、`endTime`、`startsAt`、`endsAt`、`location`、`status`）；不存在、未发布或格式不对时返回 404 `MONTH_NOT_FOUND` | `src/routes/public.js`；`src/present.js` |
| `GET /api/sessions/:id` | 单场详情，带书名、作者和同月其他场次 `siblings`；不存在或未发布时返回 404 `SESSION_NOT_FOUND` | `src/routes/public.js` |
| `GET /api/cancellable-sessions` | 已发布月份中所有未开始的场次（带书名），按开始时间升序 | `src/routes/public.js` |
| `POST /api/sessions/:id/registrations` | 请求体 `{ name, phone }`。在事务中锁定该场后依次检查：是否存在且已发布（404 `SESSION_NOT_FOUND`）→ 是否已开始（409 `SESSION_STARTED` `报名已截止`）→ 同一手机号是否已报名（409 `ALREADY_REGISTERED`）→ 是否已满（409 `SESSION_FULL` `这一场已经报满，不设候补`）。成功返回 201 `{ registration: { name, maskedPhone, session } }` | `src/routes/public.js` |
| `POST /api/sessions/:id/cancellations` | 请求体 `{ phone }`。场次不存在或未发布时返回 404；已开始时返回 409 `SESSION_STARTED` `讨论已开始，不能再取消`；否则删除该场该手机号的报名。不论原来有没有报名，都返回 `{ outcome: 'processed', maskedPhone, session }`，响应不透露是否报过名 | `src/routes/public.js` |

- 判断“已开始”的条件是当前时间 ≥ 场次开始时间。（出处：`src/routes/public.js`；`src/domain/status.js`）
- 报名名额不超卖依靠场次行锁（`for update of s`）加计数检查；同一手机号的唯一性另由唯一约束兜底（`23505` 时同样返回 `ALREADY_REGISTERED`）。（出处：`src/routes/public.js`；`migrations/001_init.sql`）
- 手机号打码格式为 `138****5678`。（出处：`src/domain/phone.js` `maskPhone`）

### 7.3 组织者接口（前缀 `/api/admin`）

除 `POST /api/admin/login` 外，每个请求都要先通过钩子检查：Cookie `bc_session` 对应一条未过期的 `organizer_sessions`，并且该用户名仍在当前账号机密中；否则返回 401 `UNAUTHENTICATED`（`请先以组织者身份登录`），不执行任何操作。（出处：`src/routes/admin.js` `onRequest`）

| 方法与路径 | 行为 | 出处 |
|---|---|---|
| `POST /api/admin/login` | 请求体 `{ username, password }`；成功时设置 Cookie 并返回 `{ username, displayName }`；任何失败都返回 401 `INVALID_CREDENTIALS`（`用户名或密码不正确`），不区分原因 | `src/routes/admin.js`；`src/auth.js` `checkLogin` |
| `POST /api/admin/logout` | 删除服务端会话、清除 Cookie，返回 204 | `src/routes/admin.js` |
| `GET /api/admin/me` | 当前组织者 `{ username, displayName }` | `src/routes/admin.js` |
| `GET /api/admin/months` | 全部月份（含草稿），每场附 `capacity`、`registrationCount`、`full`、`started`、`attendedCount`、`walkinCount`，并返回 `status` | `src/routes/admin.js`；`src/present.js` `adminMonth` |
| `GET /api/admin/months/:month` | 单个月份（组织者视图）；不存在时返回 404 `MONTH_NOT_FOUND` | `src/routes/admin.js` |
| `POST /api/admin/months` | 请求体 `{ month, bookTitle, bookAuthor, status: draft\|published, sessions: [{date,startTime,endTime,location,capacity}] }`；月份已存在时返回 409 `MONTH_EXISTS`；成功返回 201 | `src/routes/admin.js` |
| `PUT /api/admin/months/:month` | 请求体同上，但不带 `month`，场次可以带 `id`。整月覆盖保存：带 `id` 的更新，不带 `id` 的新增，请求中没有出现的已有场次删除。`id` 不属于该月或重复时返回 400 `UNKNOWN_SESSION`；要删除的场次已有报名时返回 409 `SESSION_HAS_REGISTRATIONS`，已有补记时返回 409 `SESSION_HAS_ATTENDANCE`。保存前锁定该月及其全部场次 | `src/routes/admin.js` |
| `GET /api/admin/sessions/:id/roster` | `{ session（组织者视图 + 书名作者）, stats, entries }`；`entries` 先列报名（`kind: 'registration'`，含 `name`、`phone`、`registeredAt`、`attended`，按报名时间排序），再列补记（`kind: 'walkin'`，含 `name`、`phone`、`recordedAt`）；`stats` 含 `registrationCount`、`capacity`、`attendedCount`、`attendedRegisteredCount`、`walkinCount`、`noShowCount` | `src/routes/admin.js`；`src/present.js` `rosterStats` |
| `PUT /api/admin/registrations/:id/attendance` | 请求体 `{ attended: boolean }`；报名不存在（例如已被取消）时返回 404 `REGISTRATION_NOT_FOUND`；返回 `{ entry, stats }` | `src/routes/admin.js` |
| `POST /api/admin/sessions/:id/walkins` | 请求体 `{ name, phone? }`，补记未报名到场者；返回 201 `{ entry, stats }` | `src/routes/admin.js` |
| `DELETE /api/admin/walkins/:id` | 删除一条补记；不存在时返回 404 `WALKIN_NOT_FOUND`；返回 `{ stats }` | `src/routes/admin.js` |

- 代码没有限制按场次时间才能勾选到场或补记，也不阻止修改已开始场次的时间和上限；上限改为低于已报名人数时，已有报名保留。（出处：`src/routes/admin.js`，这些接口中没有开始时间检查；`src/domain/status.js` 用 `count >= capacity` 判断已满）

### 7.4 测试入口（只在配置了 `AIDH_SECRET_TEST_HOOKS_TOKEN` 时存在）

- 没有配置时，`src/test-hooks.js` 不会被加载，下面两个入口都不存在；配置后，启动时写一条 warn 日志 `code: TEST_HOOKS_ENABLED`。（出处：`src/app.js`；`src/test-hooks.js` `registerTestHooks`）
- 测试时钟：请求带 `X-Test-Now`（带时区的 ISO 8601）且 `X-Test-Token` 正确时，本次请求的“当前时间”取这个值；令牌不对或格式不对时返回 400 `BAD_TEST_HEADER`。（出处：`src/test-hooks.js`；`src/clock.js`）
- `DELETE /api/test/months/:month`：令牌不对时返回 404 `NOT_FOUND`；年份小于 2200 时返回 403 `FORBIDDEN_MONTH`；否则在事务中删除该月份的补记、报名、场次和月份，返回 204。（出处：`src/test-hooks.js`）
- 令牌先比较 SHA-256 摘要（`timingSafeEqual`），再比较原值。（出处：`src/test-hooks.js` `tokenOk`）

## 8. 页面

页面都是 HTML 空壳，载入后由模块脚本请求接口再渲染；服务对页面响应加 `Cache-Control: no-cache`。（出处：`src/routes/pages.js`；`public/*.html`）

| 路径 | 文件 | 内容 | 出处 |
|---|---|---|---|
| `/` | `index.html` / `index.js` | 首页：下一场讨论、本月共读、其他月份 | `public/index.js` |
| `/months` | `months.html` / `months.js` | 全部月份 | `public/months.js` |
| `/month?m=YYYY-MM` | `month.html` / `month.js` | 月份详情 | `public/month.js` |
| `/signup?session=<id>` | `signup.html` / `signup.js` | 报名：填写、有误、已报过、成功、已满、刚满、已截止 | `public/signup.js` |
| `/cancel[?session=<id>]` | `cancel.html` / `cancel.js` | 取消报名；报过和没报过名时，确认弹窗与结果页完全相同 | `public/cancel.js` |
| `/admin/login[?next=&reason=]` | `admin/login.html` / `login.js` | 组织者登录 | `public/admin/login.js` |
| `/admin[?saved=YYYY-MM]` | `admin/index.html` / `index.js` | 后台总览：场次与报名 | `public/admin/index.js` |
| `/admin/month?new=1` 或 `?m=YYYY-MM` | `admin/month.html` / `month.js` | 新增或编辑月份的书目与场次 | `public/admin/month.js` |
| `/admin/session?id=<id>` | `admin/session.html` / `session.js` | 报名名单、勾选到场、补记与删除补记 | `public/admin/session.js` |
| 其他 GET 路径 | `404.html` | 页面不存在 | `src/app.js` |

- 后台页面载入时先调用 `/api/admin/me`，收到 401 时跳转到 `/admin/login?reason=auth&next=<原路径>`，不渲染任何数据；后台接口调用收到 401 时也会跳转。（出处：`public/admin/admin-common.js` `requireOrganizer`、`adminApi`）
- 前端构造 DOM 一律使用 `textContent`，不拼接 HTML。（出处：`public/common.js` 文件头、`el`）
- 字段校验码在页面上显示的中文说明见 `FIELD_MESSAGES`。（出处：`public/common.js`）

## 9. 约定

### 9.1 认证与会话

- 组织者口令只以 scrypt 散列保存在账号机密中；校验时用户不存在也会对一个占位散列做一次计算，并用 `timingSafeEqual` 比较；用户名最多 40 个字符，口令最多 200 个字符。（出处：`src/auth.js` `checkLogin`、`DUMMY`）
- 登录令牌为 32 字节随机数（base64url），数据库只存它的 SHA-256；会话有效期 12 小时；每次登录时清理已过期的会话。（出处：`src/auth.js` `createSession`、`SESSION_TTL_MS`、`findSession`）
- Cookie `bc_session`：`HttpOnly`、`Secure`、`SameSite=Lax`、`Path=/`、`Max-Age` 12 小时。（出处：`src/auth.js` `cookieOptions`）
- 新增、停用组织者或重置口令的方式是更新账号机密并重启服务；已从机密中移除的账号，其旧会话立即失效。（出处：`README.md`“组织者账号”；`src/routes/admin.js` `onRequest`）
- 所有组织者权限相同，代码中没有角色区分。（出处：`src/auth.js`；`src/routes/admin.js`）

### 9.2 日志与隐私

- 日志为 pino JSON 行，`level` 输出文字，消息字段为 `msg`。（出处：`src/logger.js` `loggerOptions`；`src/server.js` 启动阶段的 `log`）
- 关闭了 Fastify 自带的请求日志，改为在 `onResponse` 中只记录方法、路由模板、状态码和耗时，不记录查询串、请求体、Cookie 和测试头。（出处：`src/app.js`）
- 脱敏路径：`req.body`、`req.headers.cookie`、`req.headers["x-test-token"]`、`req.headers["x-test-now"]`、`*.phone`、`*.name`、`*.password`、`*.detail`、`*.message`、`*.where`、`*.hint`，替换为 `[已隐藏]`。（出处：`src/logger.js` `REDACT_PATHS`）
- 错误对象只通过 `safeErr` 按白名单输出：`type`、形如错误码的 `code`、`constraint`/`table`/`column`/`routine`、栈帧行、`cause` 链，不输出 `message`。（出处：`src/logger.js` `safeErr`）
- 业务日志只记录场次编号或月份，例如 `registration created`、`cancellation processed`、`attendance updated`、`walkin recorded`、`month created/updated`、`organizer logged in`。（出处：`src/routes/public.js`；`src/routes/admin.js`）

### 9.3 其他

- 路由中只抛 `ApiError`，由统一错误出口输出。（出处：`src/errors.js` 文件头；`src/app.js`）
- 读取月份时整月读入，并在 SQL 中用子查询算出各项计数。（出处：`src/queries.js`）
- 需要一致性的写操作都在 `withTx` 事务中执行，并锁定相关场次行。（出处：`src/routes/public.js`；`src/routes/admin.js`；`src/db.js`）

## 10. 测试

| 层次 | 文件 | 说明 | 出处 |
|---|---|---|---|
| 单元 | `test/unit/domain.test.js`、`auth-config.test.js`、`safe-err.test.js` | 校验规则、北京时间换算、访客状态、账号与配置解析、`safeErr` | `test/unit/` |
| 集成 | `test/integration/browse.test.js`、`signup.test.js`、`cancel-uniform.test.js`、`admin.test.js`、`test-hooks.test.js`、`log-privacy.test.js` | 连接真实 PostgreSQL，每次运行使用独立 schema；组织者账号由测试在内存中生成 | `test/integration/`；`test/integration/helpers.js` |
| 端到端 | `e2e/browse.spec.mjs`、`signup.spec.mjs`、`cancel.spec.mjs`、`admin-auth.spec.mjs`、`admin-maintain.spec.mjs`、`admin-roster.spec.mjs`、`ui-text.spec.mjs` | Playwright（Desktop Chrome，视口 1366×900，`zh-CN`，单 worker，不重试），针对 `AIDH_SERVICE_WEB_URL` 运行；只在 2200 年以后的月份中造数并自行清理；运行前确认测试时钟可用，并清理之前残留的测试月份 | `e2e/playwright.config.mjs`；`e2e/global-setup.mjs`；`e2e/fixtures.mjs` |
