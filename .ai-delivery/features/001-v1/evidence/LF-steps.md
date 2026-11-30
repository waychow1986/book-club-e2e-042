# 观感检查点 LF-001–LF-008 操作步骤
大部分截图来自各验收标准的运行（见各 `AC*-steps.md`）；另用 /tmp/vt/lf.mjs（用完即弃）补拍：
1. 时钟拨到 9999-12-31 23:59（没有任何未开始的已发布场次），打开首页，桌面与手机：`LF001-no-schedule-desktop.png`、`LF001-no-schedule-mobile.png`。
2. 手机宽度（390×844）依次打开访客页 `/`、`/months`、`/month?m=2354-03`、`/signup?session=…`、`/cancel`、`/admin/login`、不存在的页面，以及组织者已登录的 `/admin`、`/admin/session?id=…`、`/admin/month?m=2354-03`、`/admin/month?new=1`：每页 `scrollWidth` 等于 390，所有按钮、链接、输入框都在视口内或在可横向滚动的表格容器内（`LF-data.json` 的 `sweep`；截图 `LF008-mobile-*.png`）。
3. 原型对照：用 Chromium 打开 `prototype/*.html`（1440 宽）与实际页面逐屏对比（原型截图未存入 evidence，原型文件本身在 `prototype/`）。
4. 测完用清理接口删除全部测试月份，访客月份列表为空（`cleanup.txt`）。
