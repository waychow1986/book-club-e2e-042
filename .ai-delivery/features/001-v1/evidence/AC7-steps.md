# AC7 操作步骤（脚本 /tmp/vt/ac7.mjs，用完即弃）
准备：组织者经接口建 2353-03（已发布）：A 2353-03-10 14:00 上限 1、B 2353-03-12 14:00 上限 5。经接口报名 A：取消甲 P=13800001234（A 变为已满）；B：截止乙 13700002222。浏览器带测试时钟 2353-03-05T10:00+08:00。
1. 首页导航点“取消报名”→ 取消页（`AC7-cancel-form-desktop.png`，场次下拉只列出未开始场次，`options`）。
2. 选 A，输入没报过名的 Q=13899991234（打码后与 P 相同）→ 确认弹窗（`AC7-dialog-not-registered.png`）→ 确定取消 → 结果页（`AC7-result-not-registered.png`）。名单仍 1 人、访客仍 `full`（`afterQ`）。
3. 选 A，输入 P → 弹窗点“再想想”（`AC7-dialog-think.png`）→ 未发出取消请求（`PthinkNet=0`），名单仍 1 人（`afterThink`）。
4. 再次选 A 输入 P → “确定取消” → `AC7-dialog-registered.png`、`AC7-result-registered.png`；名单 0 人、访客状态变为 `open`（`afterP`）；Q 与 P 两次的弹窗文本、结果页文本、接口响应体逐字相同（`dialogEqual/resultEqual/bodyEqual = true`）。月份页第 1 场恢复“可报名”（`AC7-month-after-cancel-desktop.png`、`cardA`）。取消后同号重新报名 201（`reRegister`）。
5. 手机号填 `12345` 点“取消报名”→ 不弹确认，提示“请填写有效的 11 位手机号码”（`AC7-invalid-phone-desktop.png`、`invalid`）。
6. 手机宽度对 B 走一遍（`AC7-cancel-form-mobile.png`、`AC7-dialog-mobile.png`、`AC7-result-mobile.png`）。
7. 截止边界（B 开始 2353-03-12 14:00）：时钟 13:59 调取消接口 → 200，名单 1→0（`cancel1359`、`afterCancel1359`）；重新报名后，时钟 14:00 调取消接口 → 409 `SESSION_STARTED`“讨论已开始，不能再取消”，名单仍 1（`cancel1400`、`afterCancel1400`）；取消页场次列表为空（`cancellableAt1400`）；页面 `/cancel?session=B` 显示“这场讨论已经开始，不能再取消报名。”（`AC7-after-start-cancel-page.png`）；月份页 B 卡片“已结束”且无取消入口（`AC7-after-start-month.png`）。
数据：`AC7-data.json`。
