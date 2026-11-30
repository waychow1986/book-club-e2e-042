# AC3 / AC4 / AC5 操作步骤（脚本 /tmp/vt/ac3.mjs、ac5.mjs，用完即弃）
准备：组织者经接口建 2351-03（已发布）：第 1 场 2351-03-13 14:00–16:30 报名地点一、第 2 场 2351-03-27 19:00–21:00 报名地点二，上限各 20。浏览器带测试时钟 2351-03-05T10:00+08:00。

AC3
1. 未登录上下文打开 `/signup?session=<第1场>`（`AC3-signup-form-desktop.png`），填“核验张三 / 13912345678”，点“提交报名” → `AC3-signup-success-desktop.png`、`AC3-success-text.txt`；接口返回 201（`AC3-AC4-data.json` 的 `ac3Response`）。
2. 另一个已登录组织者的上下文打开 `/admin/session?id=<第1场>` → `AC3-admin-roster-desktop.png`、`AC3-admin-roster-text.txt`；名单接口 `ac3Roster`。
3. 手机宽度对第 2 场重复报名流程：`AC3-signup-form-mobile.png`、`AC3-signup-success-mobile.png`、组织者名单 `AC3-admin-roster-mobile.png`。
AC4
4. 再次打开第 1 场报名页，填“核验张三改名 / 13912345678”提交 → `AC4-duplicate-desktop.png`、`AC4-duplicate-text.txt`；接口 409 `ALREADY_REGISTERED`；名单仍 1 条（`ac4RosterS1`）。
5. 同号报第 2 场 → 报名成功（`AC4-other-session-ok-desktop.png`、`ac4OtherSession`）。
6. 同号第 1 场直接调接口 → 409（`ac4ApiDup`）；同一手机号 8 个并发请求报第 1 场 → 1 个 201、7 个 409，名单中该号仅 1 条（`AC4-concurrent.json`）。
AC5
7. 第 2 场报名页逐类提交无效输入（两项都空、姓名全空格、手机号空、`12345`、`12812345678`、`10812345678`、10 位、字母、非 1 开头、含空格），记录总提示、字段说明、`aria-invalid`、输入保留与是否发出报名请求 → `AC5-data.json` 的 `ui`；截图 `AC5-both-empty-desktop.png`、`AC5-phone-12345-desktop.png`、`AC5-phone-2nd-digit-2-desktop.png`、`AC5-errors-mobile.png`。
8. 合法边界：20 字姓名、`19…`、`130…` → 成功。直接调接口提交空姓名、无效手机号、21 字姓名、缺字段、类型错 → 400（`AC5-data.json` 的 `api`）。前后名单人数见 `before/afterUI/afterApi`（增加的 4 条均为合法输入：第 7 步中被输入框长度限制截断后提交的 2 次与第 8 步 2 次合法边界）。
