// 输入校验（规格 FR-011、FR-026、FR-033；编码计划 §4.1 字段校验码）。只做内容校验；类型由路由 JSON Schema 保证。
import { PHONE_RE } from './phone.js';
import { isValidDate, isValidTime, isValidMonth } from './time.js';

const len = (s) => [...s].length; // 按 Unicode 码点计

export function checkName(raw) {
  const name = String(raw ?? '').trim();
  if (!name) return { error: 'NAME_REQUIRED' };
  if (len(name) > 20) return { error: 'NAME_TOO_LONG' };
  return { value: name };
}

export function checkPhone(raw, { optional = false } = {}) {
  const phone = String(raw ?? '').trim();
  if (!phone) return optional ? { value: null } : { error: 'PHONE_REQUIRED' };
  if (!PHONE_RE.test(phone)) return { error: 'PHONE_INVALID' };
  return { value: phone };
}

function collect(checks) {
  const fields = {};
  const value = {};
  for (const [key, r] of Object.entries(checks)) {
    if (r.error) fields[key] = r.error;
    else value[key] = r.value;
  }
  return Object.keys(fields).length ? { fields } : { value };
}

export function validateRegistration(body) {
  return collect({ name: checkName(body.name), phone: checkPhone(body.phone) });
}

export function validateWalkin(body) {
  return collect({ name: checkName(body.name), phone: checkPhone(body.phone, { optional: true }) });
}

export function validateCancel(body) {
  return collect({ phone: checkPhone(body.phone) });
}

function text(raw, max) {
  const v = String(raw ?? '').trim();
  if (!v) return { error: 'REQUIRED' };
  if (len(v) > max) return { error: 'TOO_LONG' };
  return { value: v };
}

/**
 * 月份保存的内容校验。返回 { fields } 或 { value }。
 * value.sessions 每项含 id?、date、startTime、endTime、location、capacity。
 */
export function validateMonthInput(body, { isNew }) {
  const fields = {};
  const value = { status: body.status, sessions: [] };
  if (isNew) {
    if (!String(body.month ?? '')) fields.month = 'REQUIRED';
    else if (!isValidMonth(body.month)) fields.month = 'INVALID_FORMAT';
    else value.month = body.month;
  }
  for (const [key, max] of [['bookTitle', 60], ['bookAuthor', 60]]) {
    const r = text(body[key], max);
    if (r.error) fields[key] = r.error;
    else value[key] = r.value;
  }
  const sessions = body.sessions || [];
  if (isNew && sessions.length === 0) fields.sessions = 'SESSIONS_REQUIRED';
  sessions.forEach((s, i) => {
    const p = `sessions.${i}.`;
    const out = { id: s.id };
    const date = String(s.date ?? '');
    if (!date) fields[p + 'date'] = 'REQUIRED';
    else if (!isValidDate(date)) fields[p + 'date'] = 'INVALID_FORMAT';
    else out.date = date;
    for (const k of ['startTime', 'endTime']) {
      const t = String(s[k] ?? '');
      if (!t) fields[p + k] = 'REQUIRED';
      else if (!isValidTime(t)) fields[p + k] = 'INVALID_FORMAT';
      else out[k] = t;
    }
    if (out.startTime && out.endTime && out.endTime <= out.startTime) fields[p + 'endTime'] = 'END_BEFORE_START';
    const loc = text(s.location, 100);
    if (loc.error) fields[p + 'location'] = loc.error;
    else out.location = loc.value;
    const c = s.capacity;
    if (!Number.isInteger(c) || c < 1 || c > 200) fields[p + 'capacity'] = 'CAPACITY_RANGE';
    else out.capacity = c;
    value.sessions.push(out);
  });
  return Object.keys(fields).length ? { fields } : { value };
}
