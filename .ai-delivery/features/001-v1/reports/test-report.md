# 独立测试报告：读书会小网站（001-v1）

- 步骤：第 9 步独立核验（verify），第 1 轮，全量（verificationScope = full）
- 测试环境：`AIDH_SERVICE_WEB_URL`（服务 web，candidateSha 4d0c9918），Chromium（Playwright 1.65.1），桌面 1440×900、手机 390×844
- 依据：意图第 3 版 AC1–AC12；规格 `spec.md`（FR、BR、观感检查点 LF-001–LF-008）；已批准原型 `prototype/`（第 3 轮）；接口契约与可测性约定取自编码计划 `plan.md` §4、§5.1、§6（项目尚无 system-current.md）。
- 造数方式：以测试组织者身份经公开接口 `POST /api/admin/months` 建月份（年份 ≥ 2200）；访客报名经页面或公开接口；“当前时间”用 §6.3 的测试时钟头 `X-Test-Now`（只在需要时间判断的条目使用）；测完以 §6.3 清理接口删除。未直接改库。
- 证据目录：`evidence/`（截图 `*.png`、接口返回与页面数据 `*.json`/`*.txt`，每条的操作步骤见 `evidence/<条目>-steps.md`）。

## 待判定条目

| 编号 | 考什么 | 风险 | 预期结果（测前写出） |
|---|---|---|---|
| AC1 | 首页显示当月书名、作者与每场日期时间地点，两场都显示 | 中 | 时钟拨到某测试月（两场已发布），首页“本月”区显示《书名》、“作者 著”、两张场次卡片各含 YYYY-MM-DD、HH:mm–HH:mm、地点；“下一场讨论”为最近一场 |
| AC2 | 访客查看往期与已发布后续月份 | 中 | 全部月份页列出往期、预告（标记正确），不含草稿；月份详情可打开；草稿详情显示“不存在或尚未发布” |
| AC3 | 不登录报名成功，组织者名单可见姓名与完整手机号 | 高 | 报名页填姓名、手机号 → 标题“报名成功”，手机号中间 4 位隐藏；组织者名单出现此人姓名与完整 11 位手机号 |
| AC4 | 同手机号同场重复报名不出现第二条 | 高 | 页面提示“该手机号已经报名过这一场”；名单仍 1 条；不同场次同号可报 |
| AC5 | 姓名空/手机号无效不被接受并提示 | 高 | 姓名空、超 20 字、手机空、`12345`、`12812345678`、12 位等逐类：页面出现总提示与字段旁说明，已填内容保留，名单不增加；边界 20 字、`13x`/`19x` 合法 |
| AC6 | 达到上限 N 后显示已满、不再接受报名、无候补 | 高 | N=2：报 2 人后访客页“已满”，无报名入口、无候补；页面/接口再报被拒（SESSION_FULL），名单仍 2；并发同时报名不超过 N |
| AC7 | 开始前取消 → 名单减 1、满额恢复；开始后不能取消 | 高 | 取消页选场次+手机号 → 确认弹窗（打码）→ “再想想”不取消 → “确定取消”→“已处理取消申请”；名单少此人、人数 −1，已满场恢复“可报名”；时钟过开始时间后取消被拒、取消页不列出该场 |
| AC8 | 组织者看到每场名单（姓名、手机号）、报名人数与上限 | 高 | 总览每场显示“报名数 / 上限”；名单页每人姓名、完整手机号、报名时间，按时间排序 |
| AC9 | 勾选到场后看到到场名单、到场人数，区分报名没来 | 中 | 3 人报名勾 2 人：到场 2、报名到场 2、没来 1；“到场名单（2）”“报了名没来（1）”；刷新后仍在 |
| AC10 | 补记未报名到场者计入到场人数并标明 | 中 | 只填姓名补记 → 到场名单出现、标“未报名到场”，到场 +1，报名人数不变，访客状态不变 |
| AC11 | 未登录看不到名单/手机号/到场，也不能修改 | 高 | 未登录打开后台页面转登录页且无名单数据；所有 `/api/admin/**` 读写接口 401 且数据不变；访客页面与访客接口不含人数、姓名、手机号 |
| AC12 | 组织者新增/修改书目与场次后访客页面更新 | 高 | 页面新增月份（两场已发布）→ 访客可见；修改书名、作者、地点、时间、上限并新增第三场 → 访客刷新后显示新内容；校验不通过整次不生效 |
| LF-001 | 首页“下一场讨论”卡片 | 中 | 对照原型 index.html 顶部卡片三种状态 |
| LF-002 | 首页本月部分结构，无人数/名额 | 中 | 对照原型 index.html |
| LF-003 | 全部月份列表与月份详情 | 低 | 对照原型 months.html、month.html |
| LF-004 | 报名页三种状态 | 中 | 对照原型 signup.html |
| LF-005 | 取消页、确认弹窗、统一结果 | 中 | 对照原型 cancel.html 与 FR-019 统一说法 |
| LF-006 | 组织者名单页布局 | 中 | 对照原型 admin-session.html |
| LF-007 | 后台页头与未登录拦截页 | 中 | 对照原型 admin.html 页头、login.html |
| LF-008 | 手机与电脑宽度完整显示，名单表格手机上可横向查看 | 中 | 390 宽无页面级横向滚动，名单表格容器内可横向滚动 |

## 进度

- 已验：AC1–AC12、LF-001–LF-008（全部）
- 剩余：无
- 下一步：提交结果信封（已完成）

## 逐条结论

### AC1 首页显示当月书名、作者与每场日期时间地点（两场都显示）—— 达标

- 预期：时钟 2350-03-05，首页“本月”为 2350年3月，《核验共读书》“核验作者 著”，第 1 场 2350-03-13 14:00–16:30 城市书房…、第 2 场 2350-03-27 19:00–21:00 半山咖啡 后院包间，两场都显示；“下一场讨论”为第 1 场。
- 实际：与预期一致；星期（周一）经核对正确（2350-03-13、2350-03-27 均为星期一）。桌面与手机宽度均完整显示，`scrollWidth` 等于视口宽（1440/390），无横向滚动。访客卡片与 `/api/home` 返回中都没有人数、上限、名额字段。
- 证据：`evidence/AC1-AC2-steps.md`、`evidence/AC1-home-desktop.png`、`evidence/AC1-home-mobile.png`、`evidence/AC1-home-text.txt`、`evidence/AC1-api-home.json`

### AC2 访客查看往期与已发布后续月份 —— 达标

- 预期：全部月份页按从新到旧列 2350-05（预告）、2350-03（本月）、2350-01（往期），不列草稿 2350-04；详情可打开；草稿详情显示“不存在或尚未发布”且无内容。
- 实际：与预期一致。往期月份场次显示“已结束”，无报名/取消入口；预告月份可报名；草稿详情页只显示“这个月份不存在或尚未发布 / 返回首页”；访客接口对草稿月份与草稿场次返回 404，`/api/cancellable-sessions` 不含草稿场次。
- 证据：`evidence/AC1-AC2-steps.md`、`evidence/AC2-months-desktop.png`、`evidence/AC2-months-mobile.png`、`evidence/AC2-months-text.txt`、`evidence/AC2-month-2350-01-desktop.png`、`evidence/AC2-month-2350-01-mobile.png`、`evidence/AC2-month-2350-05-desktop.png`、`evidence/AC2-month-2350-04-desktop.png`、`evidence/AC2-month-2350-04-text.txt`、`evidence/AC2-api.json`

### AC3 不登录报名成功，组织者名单可见姓名与手机号 —— 达标

- 预期：未登录填写“核验张三 / 13912345678”提交 → 页面“报名成功”，显示姓名、场次、日期时间地点、`139****5678`、不发短信邮件与取消说明；组织者名单出现“核验张三 13912345678”、报名时间 2351-03-05 10:00。
- 实际：与预期一致（桌面与手机）。报名接口 201；组织者名单页统计“1 / 20”，行内为姓名、完整手机号、报名时间“2351-03-05 10:00”、状态“未到场”。手机宽度名单表格在容器内横向滚动，页面本身无横向滚动（scrollWidth=390）。
- 证据：`evidence/AC3-AC5-steps.md`、`evidence/AC3-signup-form-desktop.png`、`evidence/AC3-signup-success-desktop.png`、`evidence/AC3-success-text.txt`、`evidence/AC3-admin-roster-desktop.png`、`evidence/AC3-admin-roster-text.txt`、`evidence/AC3-signup-form-mobile.png`、`evidence/AC3-signup-success-mobile.png`、`evidence/AC3-admin-roster-mobile.png`、`evidence/AC3-AC4-data.json`

### AC4 同一手机号同场重复报名不出现第二条，页面告知 —— 达标

- 预期：同号再报同场 → 页面提示“该手机号已经报名过这一场”，名单仍 1 条；同号报同月另一场可以成功（A4）；并发同号也只留 1 条。
- 实际：页面显示“该手机号已经报名过这一场，不用重复报名，名单里只保留一条。如需更换姓名，请先取消再重新报名。”，已填内容保留；接口 409 `ALREADY_REGISTERED`；名单仍 1 条（姓名仍为“核验张三”）。同号报第 2 场成功。8 个并发同号请求：1 个 201、7 个 409，名单中该号只有 1 条。
- 证据：`evidence/AC3-AC5-steps.md`、`evidence/AC4-duplicate-desktop.png`、`evidence/AC4-duplicate-text.txt`、`evidence/AC4-other-session-ok-desktop.png`、`evidence/AC3-AC4-data.json`、`evidence/AC4-concurrent.json`

### AC5 姓名为空或手机号无效时报名不被接受并提示 —— 达标

- 预期：每类无效输入都不发出成功报名、页面上方“有 N 处需要修改”、对应输入项旁分别说明（请填写姓名 / 请填写手机号 / 请填写有效的 11 位手机号码），已填内容保留，名单不增加；合法边界可报。
- 实际：10 类无效输入全部被拒：页面出现总提示（如“有 2 处需要修改，报名没有提交成功。”），出错输入框 `aria-invalid=true` 并在旁显示对应说明，另一项不标错，已填内容保留；这些情况页面在本地拦下、未发出报名请求，名单人数不变。接口层面空姓名、无效手机号、21 字姓名均 400 `VALIDATION_FAILED`（`NAME_REQUIRED`/`PHONE_INVALID`/`NAME_TOO_LONG`），缺字段或类型错 400 `BAD_REQUEST`，均不入名单。合法边界（20 字姓名、19x、13x 手机号）报名成功。
- 说明：姓名、手机号输入框带输入长度上限（20、11），与原型 `signup.html` 一致，因此界面上输入不了超长姓名；超长姓名由接口拒绝（见观察 O-1）。
- 证据：`evidence/AC3-AC5-steps.md`、`evidence/AC5-both-empty-desktop.png`、`evidence/AC5-phone-12345-desktop.png`、`evidence/AC5-phone-2nd-digit-2-desktop.png`、`evidence/AC5-errors-mobile.png`、`evidence/AC5-data.json`

### AC6 达到人数上限 N 后显示已满、不再接受报名、无候补 —— 达标

- 预期：N=2 报满后访客页面显示“已满”，无报名入口、无候补选项；再报（页面与接口）被拒，名单仍 N 人；提交时刚被报满的显示“最后的名额刚被报走”；并发时报名人数不超过 N；上限调低到已报人数以下时已有报名保留、显示已满（A8）。
- 实际：全部与预期一致。首页、月份详情（桌面、手机）的该场卡片标“已满”、按钮处灰色“已满”和“名额已报满，不设候补”，只保留“取消我的报名”；报名页不显示表单，只说明“这一场已经报满，不设候补，不能再报名。”并列出同月其他场次；页面上没有任何候补入口。接口再报 409 `SESSION_FULL`，名单 2/2。提交时刚满：页面提示“最后的名额刚被报走，这次报名没有成功。”，名单 2/2。20 个并发请求抢 5 个名额：恰好 5 个成功、15 个 409，名单 5/5。上限 3→2：编辑页保存前出现提示，保存后总览“3 / 2 已满”，名单 3 人保留，访客“已满”，新报名 409。
- 证据：`evidence/AC6-steps.md`、`evidence/AC6-home-full-desktop.png`、`evidence/AC6-home-full-text.txt`、`evidence/AC6-signup-full-desktop.png`、`evidence/AC6-signup-full-text.txt`、`evidence/AC6-signup-justfull-desktop.png`、`evidence/AC6-signup-justfull-text.txt`、`evidence/AC6-month-full-mobile.png`、`evidence/AC6-admin-overview-region.png`、`evidence/AC6-lower-capacity-hint-desktop.png`、`evidence/AC6-lower-capacity-saved-desktop.png`、`evidence/AC6-month-after-lower-desktop.png`、`evidence/AC6-data.json`

### AC7 开始前用手机号取消：名单减 1、已满恢复可报名；开始后不能取消 —— 达标

- 预期：确认弹窗显示场次与 `138****1234`，“再想想”不取消；“确定取消”后显示统一结果“已处理取消申请 / 如果你用这个手机号报过这一场，已经为你取消。”；名单去掉此人、人数 1→0，原已满场恢复“可报名”；没报过名的手机号看到完全相同的弹窗与结果，名单不变（FR-018/019）；开始时间（含恰好等于）之后取消被拒。
- 实际：全部与预期一致。没报过名（Q）与报过名（P）两次的弹窗文本、结果页文本、接口响应体逐字相同，结果页无“已满 / 可报名”等状态文字；Q 之后名单仍 1、场次仍已满；“再想想”不发请求、名单不变；P 确认后名单 0 人，访客月份页第 1 场恢复“可报名”。无效手机号不弹确认并提示。开始前 1 分钟可取消；恰好开始时刻接口 409 `SESSION_STARTED`、名单不变，取消页不再列出该场，场次卡片“已结束”无取消入口。
- 证据：`evidence/AC7-steps.md`、`evidence/AC7-cancel-form-desktop.png`、`evidence/AC7-dialog-not-registered.png`、`evidence/AC7-result-not-registered.png`、`evidence/AC7-dialog-think.png`、`evidence/AC7-dialog-registered.png`、`evidence/AC7-result-registered.png`、`evidence/AC7-month-after-cancel-desktop.png`、`evidence/AC7-invalid-phone-desktop.png`、`evidence/AC7-cancel-form-mobile.png`、`evidence/AC7-dialog-mobile.png`、`evidence/AC7-result-mobile.png`、`evidence/AC7-after-start-cancel-page.png`、`evidence/AC7-after-start-month.png`、`evidence/AC7-data.json`

### AC8 组织者看到每场报名名单（姓名、手机号）、报名人数与上限 —— 达标

- 预期：总览该场“3 / 4”；名单页 3 人按报名时间先后（丙 08:00、甲 09:00、乙 10:00），每人姓名、完整手机号、报名时间。
- 实际：与预期一致（提交顺序为乙、丙、甲，名单仍按报名时间排列）。手机宽度下总览与名单表格在容器内横向滚动，页面本身无横向滚动，“名单”链接可滚到并点开。
- 证据：`evidence/AC8-AC10-steps.md`、`evidence/AC8-overview-region.png`、`evidence/AC8-roster-desktop.png`、`evidence/AC8-overview-mobile.png`、`evidence/LF008-admin-overview-mobile-scrolled.png`、`evidence/LF008-admin-overview-mobile.json`、`evidence/AC8-AC10-data.json`

### AC9 勾选到场后看到到场名单与人数，区分报了名没来 —— 达标

- 预期：勾 2 人 → 到场 2、其中报名到场 2、报了名没来 1；“到场名单（2）”只含甲、丙，“报了名没来（1）”只含乙；勾选立即保存，刷新后仍在。
- 实际：与预期一致；取消勾选/重新勾选统计随之变化；按手机号查找正常。
- 证据：`evidence/AC8-AC10-steps.md`、`evidence/AC9-checked-all-desktop.png`、`evidence/AC9-attended-view-desktop.png`、`evidence/AC9-noshow-view-desktop.png`、`evidence/AC9-search-phone.png`、`evidence/AC9-roster-mobile.png`、`evidence/AC8-AC10-data.json`

### AC10 补记未报名到场者，标明并计入到场人数 —— 达标

- 预期：只填姓名补记 → 出现在到场名单、标“未报名到场”，到场人数 +1（2→3），报名人数仍 3/4，访客状态不变；姓名空或手机号无效不补记。
- 实际：与预期一致；补记后仍可再报名到 4/4（补记不占名额）；删除补记有确认弹窗，删除后到场人数 −1。
- 证据：`evidence/AC8-AC10-steps.md`、`evidence/AC10-walkin-empty-error.png`、`evidence/AC10-walkin-added-desktop.png`、`evidence/AC10-attended-view-walkin.png`、`evidence/AC10-delete-walkin-dialog.png`、`evidence/AC10-after-delete.png`、`evidence/AC8-AC10-data.json`

### AC11 未登录看不到名单、手机号、到场记录，也不能修改 —— 达标

- 预期：未登录打开任何后台页面都转到登录页并说明需先登录，页面与其收到的数据中无名单信息；未登录（或伪造 Cookie）调用组织者读写接口一律 401 且数据不变；访客页面与接口不出现姓名、手机号、人数；退出后旧会话失效。
- 实际：全部与预期一致（4 个后台页面、20 次接口调用、5 个访客接口、5 个访客页面，详见步骤）。登录失败提示统一，登录页无注册入口并有账号说明。
- 证据：`evidence/AC11-steps.md`、`evidence/AC11-unauth-_admin.png`、`evidence/AC11-unauth-_admin_session_id_54.png`、`evidence/AC11-unauth-_admin_month_m_2354_03.png`、`evidence/AC11-unauth-_admin_month_new_1.png`、`evidence/AC11-unauth-admin-mobile.png`、`evidence/AC11-login-page.png`、`evidence/AC11-login-wrong-password.png`、`evidence/AC11-logged-in-header.png`、`evidence/AC11-after-logout.png`、`evidence/AC11-data.json`

### AC12 组织者新增或修改书目与场次后访客页面更新 —— 达标

- 预期：页面新增月份（两场、已发布）后访客可见；修改书名、作者、某场时间与地点、日期、人数上限并新增第三场后，访客刷新即显示新内容；校验不通过整次不生效；有报名的场次不能删除；同一月份不能新增两次；改为草稿后访客看不到。
- 实际：全部与预期一致（见步骤）。校验不通过时页面上方“有 3 处需要修改，保存没有成功。”并在书名、结束时间、人数上限旁分别说明，月份未建立。
- 说明：第一次运行中出现一次“点保存无反应”，经对比复现确认只在驱动工具做整页截图后出现，非用户可触发，详见步骤末尾；最终运行未出现。
- 证据：`evidence/AC12-steps.md`、`evidence/AC12-new-form-empty.png`、`evidence/AC12-new-form-invalid.png`、`evidence/AC12-after-create-admin.png`、`evidence/AC12-visitor-after-create.png`、`evidence/AC12-after-edit-admin.png`、`evidence/AC12-visitor-after-edit.png`、`evidence/AC12-visitor-home-after-edit.png`、`evidence/AC12-duplicate-month.png`、`evidence/AC12-visitor-home-after-draft.png`、`evidence/AC12-edit-form-mobile.png`、`evidence/AC12-data.json`

### LF-001 首页“下一场讨论”卡片 —— 达标

- 对照原型 `index.html` 的三种状态：正常（日期时间、地点、书名作者、“立即报名”按钮、“取消我的报名”链接）、已满（按钮处“已满”、说明“这一场已报满，不设候补”，并给出同月另一可报名场次的链接）、没有安排（“近期还没有安排线下讨论”）。三种状态都与原型一致；下一场在之后月份时同样显示（AC12 改草稿后首页显示 2356-03 的场次）。日期按 AS-2 显示为 YYYY-MM-DD HH:mm。
- 证据：`evidence/AC1-home-desktop.png`、`evidence/AC1-home-mobile.png`、`evidence/AC6-home-full-desktop.png`、`evidence/LF001-no-schedule-desktop.png`、`evidence/LF001-no-schedule-mobile.png`、`evidence/AC12-visitor-home-after-draft.png`、`evidence/LF-steps.md`

### LF-002 首页本月部分结构，访客卡片无人数与名额 —— 达标

- 顺序为“2350年3月 共读 [本月]”、书目块（书名、作者 著）、“线下讨论（本月 2 场）”、每场一张卡片（场次名、状态标记、时间、地点、操作）、“其他月份”列表，与原型一致；卡片上没有报名人数、剩余名额或进度条，页面数据也不含这些字段。原型中“日期”“时间”两行在实现中合为一行“时间 YYYY-MM-DD HH:mm–HH:mm（周X）”，属 AS-2 的日期格式调整，信息完整。
- 证据：`evidence/AC1-home-desktop.png`、`evidence/AC1-home-mobile.png`、`evidence/AC1-api-home.json`

### LF-003 全部月份列表与月份详情 —— 达标

- 每行显示月份、书名、作者、本月/预告/往期标记、场次数与“查看”，按从新到旧；月份详情结构与首页本月部分一致。与原型 `months.html`、`month.html` 一致。
- 证据：`evidence/AC2-months-desktop.png`、`evidence/AC2-months-mobile.png`、`evidence/AC2-month-2350-01-mobile.png`、`evidence/AC2-month-2350-05-desktop.png`

### LF-004 报名页（填写 / 填写有误 / 报名成功） —— 达标

- 顶部场次摘要；表单只有“姓名 *”“手机号 *”与“提交报名”；出错时上方总提示、输入项旁具体说明；成功页大标题“报名成功”、手机号中间 4 位隐藏。与原型 `signup.html` 一致（原型中的“演示”提示属原型说明，不实现）。
- 证据：`evidence/AC3-signup-form-desktop.png`、`evidence/AC5-both-empty-desktop.png`、`evidence/AC5-errors-mobile.png`、`evidence/AC3-signup-success-desktop.png`、`evidence/AC3-signup-success-mobile.png`、`evidence/AC6-signup-full-desktop.png`

### LF-005 取消报名页、确认弹窗与统一结果页 —— 达标

- 场次选择、手机号输入、“取消报名”按钮；确认弹窗有“再想想”“确定取消”；结果页标题“已处理取消申请”、正文“如果你用这个手机号报过这一场，已经为你取消。”，报过与没报过的手机号画面逐字相同；没有“没找到”状态。布局与原型 `cancel.html` 一致。
- 证据：`evidence/AC7-cancel-form-desktop.png`、`evidence/AC7-dialog-registered.png`、`evidence/AC7-dialog-not-registered.png`、`evidence/AC7-result-registered.png`、`evidence/AC7-result-not-registered.png`、`evidence/AC7-result-mobile.png`

### LF-006 组织者名单页布局 —— 达标

- 上方一排五项统计（报名 / 人数上限、到场人数、其中报名到场、其中未报名到场、报了名没来），其下“全部 / 到场名单 / 报了名没来”切换与查找框，名单每行左侧勾选框，状态标记区分“已到场 / 未到场 / 未报名到场”，下方“补记到场”表单（姓名必填、手机号选填）。与原型 `admin-session.html` 一致。
- 证据：`evidence/AC3-admin-roster-desktop.png`、`evidence/AC10-walkin-added-desktop.png`、`evidence/AC9-roster-mobile.png`

### LF-007 后台页头与未登录拦截页 —— 达标

- 后台页头深色、标明“共读社 · 组织者后台”，显示“组织者：{显示名}”“查看访客页面”“退出”；未登录打开后台显示登录页与“报名名单、到场记录和书目管理只有组织者能查看，请先以组织者身份登录。”。页头导航中不放“新增月份”已在实现报告“不得不偏离原型之处”申报。
- 证据：`evidence/AC11-logged-in-header.png`、`evidence/AC11-unauth-_admin.png`、`evidence/AC11-unauth-_admin_session_id_54.png`、`evidence/AC11-after-logout.png`

### LF-008 手机与电脑宽度完整显示，名单表格手机上可横向查看 —— 达标

- 390 宽下 11 个页面均无页面级横向滚动，控件都在视口内；名单表格与后台总览表格在容器内横向滚动，可滚到“名单”等列并点开；1440 宽各页完整。
- 证据：`evidence/LF-steps.md`、`evidence/LF-data.json`、`evidence/LF008-mobile-visitor-_.png`、`evidence/LF008-mobile-visitor-_signup_session_54.png`、`evidence/LF008-mobile-visitor-_cancel.png`、`evidence/LF008-mobile-admin-_admin_session_id_54.png`、`evidence/LF008-mobile-admin-_admin_month_m_2354_03.png`、`evidence/LF008-admin-overview-mobile-scrolled.png`、`evidence/AC9-roster-mobile.png`

## 未申报的自定事项

- U-1 报名成功页除“返回首页”外还有一个“取消这次报名”链接（指向取消报名页）。规格 FR-012 只要求说明如何取消，实现报告“实现中自定的事项”未列。见 `evidence/AC3-signup-success-desktop.png`、`evidence/AC3-success-text.txt`。

## 观察（不判达标与否）

- O-1 报名页姓名框的输入长度上限 20 把首尾空格也算在内（与原型 `maxlength="20"` 一致）：粘贴“  ＋20 字＋  ”会被截成 18 字后提交成功，页面不提示被截断。见 `evidence/AC5-data.json` 的 `valid-20chars`。
- O-2 手机宽度下后台总览各月表格只露出“场次、日期时间”两列，需在表格内横向滑动才看到“报名 / 上限”和“名单”入口，没有滑动提示。功能可用（见 LF-008）。见 `evidence/AC8-overview-mobile.png`。
- O-3 驱动工具对编辑页做整页截图后点击“保存”不发请求（详见 `evidence/AC12-steps.md`），用户正常操作不受影响。

## 冒烟的挑选与确认

- 本次端到端用例只给出一条整体命令（`npm ci --no-audit --no-fund && npm run test:e2e`）。按编码计划 §6.5 的运行方式，挑出覆盖主路径、可单独运行的两组：
  - 访客报名主流程（AC3–AC6）：`npm ci --no-audit --no-fund && npx playwright test --config e2e/playwright.config.mjs e2e/signup.spec.mjs`
  - 组织者名单与到场（AC8–AC10）：`npm ci --no-audit --no-fund && npx playwright test --config e2e/playwright.config.mjs e2e/admin-roster.spec.mjs`
- 实现报告没有“冒烟用例更新”；项目尚无冒烟集（`.ai-delivery/smoke/` 不存在），无更新与去掉。

## 汇总

| 编号 | 结论 |
|---|---|
| AC1–AC12 | 全部达标 |
| LF-001–LF-008 | 全部达标 |

- 不达标 0 条，无法验证 0 条；未申报的自定事项 1 条（U-1）；观察 3 条。
- 测试数据：全部建在 2350–2356 年并已用清理接口删除（`evidence/cleanup.txt`）。证据文件中不含测试口令与令牌。
