import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkName, checkPhone, validateRegistration, validateWalkin, validateMonthInput } from '../../src/domain/validate.js';
import { bjParts, toIso8, fromBj, isValidDate, isValidTime, period } from '../../src/domain/time.js';
import { visitorStatus } from '../../src/domain/status.js';
import { maskPhone } from '../../src/domain/phone.js';

test('姓名：去首尾空格后 1–20 个字（按码点）', () => {
  assert.equal(checkName('').error, 'NAME_REQUIRED');
  assert.equal(checkName('   ').error, 'NAME_REQUIRED');
  assert.equal(checkName(undefined).error, 'NAME_REQUIRED');
  assert.equal(checkName('张').value, '张');
  assert.equal(checkName('  张三  ').value, '张三');
  assert.equal(checkName('一'.repeat(20)).value, '一'.repeat(20));
  assert.equal(checkName('一'.repeat(21)).error, 'NAME_TOO_LONG');
  assert.equal(checkName('😀'.repeat(20)).value.length, 40); // 20 个码点，40 个 UTF-16 单元
  assert.equal(checkName('😀'.repeat(21)).error, 'NAME_TOO_LONG');
});

test('手机号：中国大陆 11 位', () => {
  assert.equal(checkPhone('').error, 'PHONE_REQUIRED');
  for (const bad of ['12345', '12812345678', '1381234567', '138123456789', '23812345678', '1381234567a', '138 1234 5678', '+8613812345678']) {
    assert.equal(checkPhone(bad).error, 'PHONE_INVALID', bad);
  }
  for (const ok of ['13812345678', '19912345678', '15000000000']) assert.equal(checkPhone(ok).value, ok);
  assert.equal(checkPhone(' 13812345678 ').value, '13812345678');
  assert.equal(checkPhone('', { optional: true }).value, null);
});

test('报名与补记校验汇总字段码', () => {
  assert.deepEqual(validateRegistration({ name: '', phone: '12345' }).fields, { name: 'NAME_REQUIRED', phone: 'PHONE_INVALID' });
  assert.deepEqual(validateRegistration({ name: '张三', phone: '13812345678' }).value, { name: '张三', phone: '13812345678' });
  assert.deepEqual(validateWalkin({ name: '李四' }).value, { name: '李四', phone: null });
  assert.deepEqual(validateWalkin({ name: '李四', phone: '123' }).fields, { phone: 'PHONE_INVALID' });
});

test('月份保存校验', () => {
  const good = { date: '2026-12-13', startTime: '14:00', endTime: '16:30', location: '城市书房', capacity: 20 };
  const r = validateMonthInput({ month: '2026-12', bookTitle: ' 书 ', bookAuthor: '作者', status: 'published', sessions: [good] }, { isNew: true });
  assert.equal(r.value.bookTitle, '书');
  const bad = validateMonthInput(
    {
      month: '2026-13',
      bookTitle: '',
      bookAuthor: 'a'.repeat(61),
      status: 'draft',
      sessions: [
        { ...good, date: '2026-02-30', capacity: 0 },
        { ...good, endTime: '14:00', location: '', capacity: 1.5 },
        { ...good, startTime: '25:00', capacity: null },
      ],
    },
    { isNew: true },
  );
  assert.deepEqual(bad.fields, {
    month: 'INVALID_FORMAT',
    bookTitle: 'REQUIRED',
    bookAuthor: 'TOO_LONG',
    'sessions.0.date': 'INVALID_FORMAT',
    'sessions.0.capacity': 'CAPACITY_RANGE',
    'sessions.1.endTime': 'END_BEFORE_START',
    'sessions.1.location': 'REQUIRED',
    'sessions.1.capacity': 'CAPACITY_RANGE',
    'sessions.2.startTime': 'INVALID_FORMAT',
    'sessions.2.capacity': 'CAPACITY_RANGE',
  });
  assert.deepEqual(validateMonthInput({ month: '2026-12', bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [] }, { isNew: true }).fields, {
    sessions: 'SESSIONS_REQUIRED',
  });
  assert.ok(validateMonthInput({ bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [] }, { isNew: false }).value);
  assert.equal(validateMonthInput({ bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [{ ...good, capacity: 200 }] }, { isNew: false }).value.sessions[0].capacity, 200);
  assert.equal(validateMonthInput({ bookTitle: 'a', bookAuthor: 'b', status: 'draft', sessions: [{ ...good, capacity: 201 }] }, { isNew: false }).fields['sessions.0.capacity'], 'CAPACITY_RANGE');
});

test('北京时间换算与格式化（跨日、跨年，与运行时区无关）', () => {
  const d = fromBj('2026-12-31', '23:30');
  assert.equal(d.toISOString(), '2026-12-31T15:30:00.000Z');
  assert.equal(toIso8(d), '2026-12-31T23:30:00+08:00');
  assert.deepEqual(bjParts(new Date('2026-12-31T16:10:00Z')), { date: '2027-01-01', time: '00:10', month: '2027-01' });
  assert.ok(isValidDate('2024-02-29'));
  assert.ok(!isValidDate('2026-02-29'));
  assert.ok(!isValidDate('2026-1-01'));
  assert.ok(isValidTime('00:00') && isValidTime('23:59'));
  assert.ok(!isValidTime('24:00') && !isValidTime('9:00'));
});

test('本月 / 预告 / 往期', () => {
  const now = new Date('2026-11-30T16:30:00Z'); // 北京时间 2026-12-01 00:30
  assert.equal(period('2026-12', now), 'current');
  assert.equal(period('2027-01', now), 'upcoming');
  assert.equal(period('2026-11', now), 'past');
});

test('访客状态：开始时刻正好等于现在算已结束；上限低于人数为已满', () => {
  const startsAt = new Date('2026-12-13T06:00:00Z');
  assert.equal(visitorStatus({ startsAt, count: 0, capacity: 5 }, new Date(startsAt)), 'ended');
  assert.equal(visitorStatus({ startsAt, count: 5, capacity: 5 }, new Date(startsAt.getTime() - 1)), 'full');
  assert.equal(visitorStatus({ startsAt, count: 12, capacity: 10 }, new Date(startsAt.getTime() - 1)), 'full');
  assert.equal(visitorStatus({ startsAt, count: 4, capacity: 5 }, new Date(startsAt.getTime() - 1)), 'open');
});

test('手机号打码', () => {
  assert.equal(maskPhone('13812345678'), '138****5678');
  assert.equal(maskPhone(''), '');
});
