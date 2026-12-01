// 把数据库读出的月份、场次转成接口对象（编码计划 §4.2、§4.3）。访客对象不含人数、上限、姓名、手机号。
import { bjParts, toIso8, period } from './domain/time.js';
import { visitorStatus } from './domain/status.js';

export function sessionInfo(s) {
  const a = bjParts(s.startsAt);
  const b = bjParts(s.endsAt);
  return {
    id: s.id,
    month: s.month,
    index: s.index,
    date: a.date,
    startTime: a.time,
    endTime: b.time,
    startsAt: toIso8(s.startsAt),
    endsAt: toIso8(s.endsAt),
    location: s.location,
  };
}

export function publicSession(s, now) {
  return {
    ...sessionInfo(s),
    status: visitorStatus({ startsAt: s.startsAt, count: s.regCount, capacity: s.capacity }, now),
  };
}

export function publicMonth(m, now) {
  return {
    month: m.month,
    bookTitle: m.bookTitle,
    bookAuthor: m.bookAuthor,
    period: period(m.month, now),
    sessions: m.sessions.map((s) => publicSession(s, now)),
  };
}

export function monthSummary(m, now) {
  return {
    month: m.month,
    bookTitle: m.bookTitle,
    bookAuthor: m.bookAuthor,
    period: period(m.month, now),
    sessionCount: m.sessions.length,
  };
}

export function adminSession(s, now) {
  return {
    ...publicSession(s, now),
    capacity: s.capacity,
    registrationCount: s.regCount,
    full: s.regCount >= s.capacity,
    started: now.getTime() >= s.startsAt.getTime(),
    attendedCount: s.attendedRegCount + s.walkinCount,
    walkinCount: s.walkinCount,
  };
}

export function adminMonth(m, now) {
  return {
    month: m.month,
    bookTitle: m.bookTitle,
    bookAuthor: m.bookAuthor,
    status: m.status,
    period: period(m.month, now),
    sessions: m.sessions.map((s) => adminSession(s, now)),
  };
}

export function rosterStats(s) {
  return {
    registrationCount: s.regCount,
    capacity: s.capacity,
    attendedCount: s.attendedRegCount + s.walkinCount,
    attendedRegisteredCount: s.attendedRegCount,
    walkinCount: s.walkinCount,
    noShowCount: s.regCount - s.attendedRegCount,
  };
}
