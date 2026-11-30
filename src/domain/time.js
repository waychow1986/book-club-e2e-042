// 北京时间（UTC+8，无夏令时，规格 AS-1）的换算与格式化。与运行环境时区无关。
const OFFSET_MS = 8 * 3600 * 1000;
const pad = (n) => String(n).padStart(2, '0');

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** 把一个时间点拆成北京时间的日期、时刻、月份。 */
export function bjParts(d) {
  const t = new Date(d.getTime() + OFFSET_MS);
  const date = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
  return { date, time: `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`, month: date.slice(0, 7) };
}

/** 带 +08:00 的 ISO 8601，例 2026-12-13T14:00:00+08:00。 */
export function toIso8(d) {
  const t = new Date(d.getTime() + OFFSET_MS);
  return (
    `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}` +
    `T${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}+08:00`
  );
}

export function isValidMonth(s) {
  return typeof s === 'string' && MONTH_RE.test(s);
}

export function isValidDate(s) {
  const m = typeof s === 'string' && DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1) return false;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function isValidTime(s) {
  return typeof s === 'string' && TIME_RE.test(s);
}

/** 北京时间的日期 + 时刻 → 时间点。调用前先校验格式。 */
export function fromBj(date, time) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - OFFSET_MS);
}

/** 本月 / 预告 / 往期：按当前北京时间所在自然月比较。 */
export function period(month, now) {
  const cur = bjParts(now).month;
  if (month === cur) return 'current';
  return month > cur ? 'upcoming' : 'past';
}

export function currentMonth(now) {
  return bjParts(now).month;
}
