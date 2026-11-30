# AC6 操作步骤（脚本 /tmp/vt/ac6.mjs，用完即弃）
准备：组织者经接口建 2352-03（已发布）4 场：A 上限 2、B 上限 3、C 上限 2、D 上限 5。浏览器带测试时钟 2352-03-05T10:00+08:00。场次编号见 `AC6-data.json` 的 `ids`。
1. 访客在页面上为 A 报名 2 人（满额甲 13600000001、满额乙 13600000002）→ 第 2 次报名返回的场次状态为 `full`（`fillResponses`）。
2. 打开首页 → `AC6-home-full-desktop.png`、`AC6-home-full-text.txt`：下一场（A）卡片显示“已满 / 这一场已报满，不设候补，可以看看 2352-03-12 14:00 那一场”；第 1 场卡片“已满”，只有“取消我的报名”链接，无报名链接（`cardA`）。
3. 打开 A 的报名页 → `AC6-signup-full-desktop.png`、`AC6-signup-full-text.txt`，无报名表（`fullPageHasForm=0`），列出同月其他场次。
4. 直接调接口为 A 报第 3 人 → 409 `SESSION_FULL`（`apiFull`）；名单 2/2（`rosterA`）。
5. C 先有 1 人；访客打开 C 报名页填好表，此时另一请求报走最后一个名额，再点“提交报名” → “最后的名额刚被报走，这次报名没有成功。”（`AC6-signup-justfull-desktop.png`、`AC6-signup-justfull-text.txt`、`raceResp`），名单 2/2（`rosterC`）。
6. D（上限 5）同时发 20 个不同手机号的报名请求 → 5 个 201、15 个 409，名单 5/5，访客状态 `full`（`concurrency`）。
7. 手机宽度月份详情 `AC6-month-full-mobile.png`；组织者总览该月区域 `AC6-admin-overview-region.png`（“2 / 2 已满”等，`adminRegionText`）。
8. 降低上限（A8/FR-027）：B 经接口报 3 人；组织者在编辑页把第 2 场人数上限改为 2 → 出现提示“已有 3 人报名，上限改为 2 后不再接受新报名，已有报名保留”（`AC6-lower-capacity-hint-desktop.png`、`lowerHint`）→ 保存 → `AC6-lower-capacity-saved-desktop.png`（总览“3 / 2 已满”）；名单仍 3 人、访客状态 `full`、新报名 409（`afterLower`、`afterLowerNew`）；访客月份页 `AC6-month-after-lower-desktop.png`。
