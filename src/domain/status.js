// 场次访客状态（规格第 3 节、BR-9、A8）：开始时刻已到 → ended；否则人数 ≥ 上限 → full；否则 open。
export function visitorStatus({ startsAt, count, capacity }, now) {
  if (now.getTime() >= startsAt.getTime()) return 'ended';
  if (count >= capacity) return 'full';
  return 'open';
}
