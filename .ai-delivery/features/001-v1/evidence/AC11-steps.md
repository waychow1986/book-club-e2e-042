# AC11 操作步骤（脚本 /tmp/vt/ac11.mjs，用完即弃）
数据：沿用 AC8–AC10 的 2354-03 场次（含报名者与补记者）。
1. 未登录浏览器上下文依次打开 `/admin`、`/admin/session?id=<场次>`、`/admin/month?m=2354-03`、`/admin/month?new=1` → 均转到 `/admin/login?reason=auth&next=…`，显示“报名名单、到场记录和书目管理只有组织者能查看，请先以组织者身份登录。”；导航期间收到的所有响应中都没有报名者姓名或手机号（`AC11-data.json` 的 `pages`；截图 `AC11-unauth-_admin.png`、`AC11-unauth-_admin_session_id_54.png`、`AC11-unauth-_admin_month_m_2354_03.png`、`AC11-unauth-_admin_month_new_1.png`、手机 `AC11-unauth-admin-mobile.png`）。
2. 不带 Cookie、以及带伪造的 `bc_session` Cookie，逐个调用全部组织者读写接口（读总览、读月份、读名单、新增月份、修改月份、改到场、补记、删补记、退出）→ 全部 401 `UNAUTHENTICATED`（`api`）；前后用组织者身份读取名单与月份数据完全相同（`dataUnchanged=true`），企图新增的 2354-09 不存在（404）。
3. 访客接口 `/api/home`、`/api/months`、`/api/months/2354-03`、`/api/sessions/<场次>`、`/api/cancellable-sessions` 与访客页面（首页、全部月份、月份详情、报名页、取消页）收到的所有响应中，不含报名者姓名、手机号、人数、上限或到场字段（`visitorScan`、`visitorPagesLeak=[]`）。
4. 登录页（`AC11-login-page.png`）：错误口令、空用户名、不存在的用户名 → 同一句“用户名或密码不正确，请重新输入。”（`AC11-login-wrong-password.png`、`wrongPw/emptyUser/unknownUser`）；无注册链接。
5. 正确登录 → 后台（`AC11-logged-in-header.png`），Cookie 为 HttpOnly、Secure、SameSite=Lax；点“退出”→ `/admin/login?reason=logout`“你已退出登录。”（`AC11-after-logout.png`）；再开名单页被拦到登录页；退出前的旧 Cookie 调名单接口 401（`oldCookieRoster`）。
（证据文件中不含测试口令与测试令牌，已检索确认。）
