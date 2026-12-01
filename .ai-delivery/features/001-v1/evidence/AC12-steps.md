# AC12 操作步骤（脚本 /tmp/vt/ac12.mjs，用完即弃）
组织者上下文带测试时钟 2355-03-05T10:00+08:00；访客上下文同一时钟、未登录。
1. `/admin` 点“新增月份”（`AC12-new-form-empty.png`）。填月份 2355-03、书名留空、作者“维护作者”、第 1 场 2355-03-10 14:00–13:00 维护地点一 上限 0、已发布 → 保存：页面“有 3 处需要修改，保存没有成功。”，书名、结束时间、人数上限旁分别说明；接口 400 `VALIDATION_FAILED`；该月不存在（组织者 404、访客 404）（`AC12-new-form-invalid.png`、`invalidSave`）。
2. 改正（书名“维护原书名”、结束 16:00、上限 10），点“添加一场”填第 2 场 2355-03-20 19:00–21:00 维护地点二 上限 8，保存 → 总览（`AC12-after-create-admin.png`）；访客月份页显示两场（`AC12-visitor-after-create.png`、`visitorAfterCreate`）。新增页有“修改日期、时间、地点不会通知已报名的人…”说明（`noticeNew`）。
3. 访客经接口报名第 1 场 1 人。总览点“编辑”：第 1 场显示“已有 1 人报名，不能删除”、无删除按钮，第 2 场有“删除”（`editGroup1Text`、`deleteButtonsG1/G2`）。修改书名“维护新书名”、作者“维护新作者”、第 1 场 15:00–17:30 地点“维护新地点一”、第 2 场日期 2355-03-21 上限 12，添加第 3 场 2355-03-28 10:00–12:00 维护地点三 上限 6（保存前表单值 `editFormValues`）→ 保存 → 回到 `/admin?saved=2355-03`（`AC12-after-edit-admin.png`、`urlAfterEditSave`）。
4. 访客刷新月份页与首页 → 显示新书名、新作者、3 场新时间地点（`AC12-visitor-after-edit.png`、`AC12-visitor-home-after-edit.png`、`visitorAfterEdit`、`visitorHomeAfterEdit`）；组织者接口中上限为 10/12/6（`adminCapacity`）。
5. 直接调接口删除有报名的第 1 场 → 409 `SESSION_HAS_REGISTRATIONS`，3 场仍在（`deleteWithReg`）；编辑页删除无报名的第 2 场并保存 → 剩 2 场（`deleteSession2`）。
6. 再次新增 2355-03 → 页面“这个月份已经有书目，请到该月编辑”，接口 409 `MONTH_EXISTS`，原书名不变（`AC12-duplicate-month.png`、`duplicate`）。
7. 编辑页改为“草稿”保存 → 访客接口月份 404、全部月份不含 2355-03、首页本月“本月书目尚未发布”，报名保留（`draft`、`AC12-visitor-home-after-draft.png`）。手机宽度编辑页 `AC12-edit-form-mobile.png`（无横向滚动）。
数据：`AC12-data.json`。

测试工具说明：第一次运行时在点“保存”前对编辑页做了 Playwright 整页截图（fullPage），此后点击“保存”未发出请求。单独对比复现：同一流程去掉整页截图则保存成功，加上则不发请求，与报名、页面状态无关；属于驱动工具整页截图造成的现象，不是用户可触发的操作。最终证据为去掉该截图后的运行。
