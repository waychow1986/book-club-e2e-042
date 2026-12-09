---
id: 01M9C9J3PPMTYPZF2A419SE2FG
name: norms-1
description: 迁移自项目设置的项目规范：全文
type: conventions
owner: project-tech-lead
schema: 1
appliesTo: [spec, coding-plan, implement]
provenance: migrated
---
# 项目规范

- 界面文字用中文，按钮文字是动词，不超过四个字。
- 日期时间按 ISO 8601 存储，页面显示为“YYYY-MM-DD HH:mm”。
- 接口出错统一返回 `{ "error": 说明, "code": 机器码 }`。
