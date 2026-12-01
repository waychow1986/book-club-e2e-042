# AC8 / AC9 / AC10 操作步骤（脚本 /tmp/vt/ac8.mjs、ovm.mjs，用完即弃）
准备：组织者经接口建 2354-03（已发布）1 场 2354-03-10 14:00–16:00，上限 4。用不同测试时钟时间经访客接口报名：名单丙 13811110003（03-03 08:00）、名单甲 13811110001（03-04 09:00）、名单乙 13811110002（03-05 10:00），提交顺序为乙、丙、甲。组织者上下文带时钟 2354-03-05T12:00+08:00。
AC8
1. 打开 `/admin`，该月区域显示“3 / 4”（`AC8-overview-region.png`、`overview`）；手机宽度 `AC8-overview-mobile.png`，表格在容器内横向滚动后可见“报名 / 上限”和“名单”链接并可点开（`LF008-admin-overview-mobile-scrolled.png`、`LF008-admin-overview-mobile.json`）。
2. 点“名单”→ 名单页（`AC8-roster-desktop.png`、`rosterTable`、`statsInitial`）：按报名时间排序丙、甲、乙，含完整手机号与报名时间。
AC9
3. 勾选“名单甲 到场”“名单丙 到场”→ 统计 到场 2 / 其中报名到场 2 / 未报名到场 0 / 报了名没来 1，标签“全部（3）到场名单（2）报了名没来（1）”（`AC9-checked-all-desktop.png`、`statsAfterCheck`、`tabsAfterCheck`）；“到场名单”视图（`AC9-attended-view-desktop.png`）、“报了名没来”视图（`AC9-noshow-view-desktop.png`）。
4. 刷新页面后勾选仍在（`afterReload`）；取消勾选丙后到场 1、再勾回到场 2（`afterUncheck`、`afterRecheck`）。按手机号 13811110002 查找只剩名单乙（`AC9-search-phone.png`、`search`）。手机宽度 `AC9-roster-mobile.png`（页面 390 无横向滚动，表格容器 620/356 可横向滚动，`mobileScroll`）。
AC10
5. 补记表单姓名留空提交 → “请填写姓名”，统计不变（`AC10-walkin-empty-error.png`、`walkinEmpty`）；姓名“补记丁”+手机号 12345 → “请填写有效的 11 位手机号码”，不变（`walkinBadPhone`）。
6. 只填姓名“补记丁”→ 提示“已补记到场：补记丁”；名单末尾出现“补记丁 / 未填 / 补记 2354-03-05 12:00 / 未报名到场”；到场 3、其中未报名到场 1、报名人数仍 3/4（`AC10-walkin-added-desktop.png`、`AC10-attended-view-walkin.png`、`walkinOk`、`statsAfterWalkin`）。访客状态仍 `open`；再经接口报第 4 人成功，变为 4/4 `full`（补记不占名额，`fourthReg`、`publicAfter4th`）。
7. 删除补记：弹窗“删除这条补记吗？”（`AC10-delete-walkin-dialog.png`）→“再想想”不删 → “确定删除”后到场 3→2（`afterDelete`、`AC10-after-delete.png`）。
数据：`AC8-AC10-data.json`。
