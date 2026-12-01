# AC1 / AC2 操作步骤（脚本 /tmp/vt/ac1.mjs，用完即弃）
1. 以测试组织者经 `POST /api/admin/months` 建：2350-01（已发布，1 场，往期）、2350-03（已发布，2 场：2350-03-13 14:00–16:30 城市书房…；2350-03-27 19:00–21:00 半山咖啡 后院包间）、2350-04（草稿）、2350-05（已发布，预告）。返回见 `AC1-AC2-seed.json`。
2. 浏览器上下文带测试时钟 `X-Test-Now: 2350-03-05T10:00:00+08:00`（未登录），打开 `/`，1440 与 390 宽截图：`AC1-home-desktop.png`、`AC1-home-mobile.png`；页面文字 `AC1-home-text.txt`；页面取到的 `/api/home` 返回 `AC1-api-home.json`。
3. 打开 `/months`：`AC2-months-desktop.png`、`AC2-months-mobile.png`、`AC2-months-text.txt`。
4. 打开 `/month?m=2350-01`、`/month?m=2350-05`、`/month?m=2350-04`（草稿）：`AC2-month-*.png`、`AC2-month-*-text.txt`。
5. 访客接口：`/api/months`、`/api/months/2350-04`、`/api/sessions/{草稿场次}`、`/api/cancellable-sessions` → `AC2-api.json`。
