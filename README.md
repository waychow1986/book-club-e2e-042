# book-club-e2e-042
AIDelivery Hub project: 读书会每月共读与线下讨论报名的小网站

## 运行与部署

一个 Node.js 22 服务（Fastify），同时提供 JSON 接口与静态页面；数据存 PostgreSQL。启动时自动执行 `migrations/` 中尚未执行的迁移。

### 配置（只从环境变量读取）

| 变量 | 必需 | 说明 |
|---|---|---|
| `AIDH_DEP_DB_ADDRESS` | 是 | PostgreSQL `主机:端口` |
| `AIDH_DEP_DB_DATABASE`、`AIDH_DEP_DB_USER`、`AIDH_DEP_DB_PASSWORD` | 是 | 数据库名、用户、口令 |
| `AIDH_DEP_DB_SSLMODE` | 否 | `disable`（默认）或 `require` |
| `AIDH_SECRET_ORGANIZER_ACCOUNTS` | 是 | 组织者账号 JSON 数组，见下 |
| `AIDH_SECRET_TEST_HOOKS_TOKEN` | 否 | **只在测试环境**提供（至少 32 位），开放测试时钟与测试数据清理入口 |
| `PORT` | 否 | 默认 8080 |

缺少必需变量或格式不对时，服务写一行 `fatal` 日志（只写变量名）后退出。

### 组织者账号

账号不在网站里注册或管理。值是 JSON 数组：

```json
[{ "username": "登录名", "displayName": "页头显示名", "passwordHash": "scrypt$N=16384,r=8,p=1$<盐>$<散列>" }]
```

用 `npm run hash-password` 生成口令散列（口令从终端读入，不回显、不写文件）。新增、停用组织者或重置口令＝更新这个机密并重启服务。

### 本地开发命令

| 命令 | 内容 |
|---|---|
| `npm ci` | 安装依赖 |
| `npm start` | 启动服务 |
| `npm run lint` | ESLint |
| `npm run build` | 构建检查（语法、迁移编号、页面引用的文件） |
| `npm run test:unit` | 单元测试 |
| `npm run test:integration` | 集成测试（连 `AIDH_DEP_DB_*` 指向的数据库，每次在独立 schema 中运行，结束即删除） |
| `npm run test:e2e` | 端到端用例（需 `AIDH_SERVICE_WEB_URL`、`AIDH_SECRET_E2E_ORGANIZER_USERNAME`、`AIDH_SECRET_E2E_ORGANIZER_PASSWORD`、`AIDH_SECRET_TEST_HOOKS_TOKEN`；只在 2200 年以后的月份造数并自行清理） |

### 正式环境上线清单

1. 网站管理员为每位真实组织者用 `npm run hash-password` 生成口令散列，拼成上面的 JSON 数组；**不得**包含端到端用例用的测试组织者账号。
2. 以机密方式向 `web` 服务注入 `AIDH_SECRET_ORGANIZER_ACCOUNTS` 与正式数据库的 `AIDH_DEP_DB_*`。
3. **不得**设置 `AIDH_SECRET_TEST_HOOKS_TOKEN`。
4. 上线后核对：
   - 一位真实组织者能登录；测试账号登录得到“用户名或密码不正确”；
   - 启动日志中没有 `TEST_HOOKS_ENABLED`；
   - `DELETE /api/test/months/2200-01`（带任意 `X-Test-Token` 头）返回 404 `NOT_FOUND`。
