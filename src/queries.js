// 读月份与场次（含报名、到场、补记计数）。数据量很小（一个读书会每月一两场），按月份整体读取。
const MONTH_COLS = 'm.month, m.book_title, m.book_author, m.status';

function mapSession(r) {
  return {
    id: r.id,
    month: r.month,
    index: r.idx,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    location: r.location,
    capacity: r.capacity,
    regCount: r.reg_count,
    attendedRegCount: r.att_reg,
    walkinCount: r.walkin_count,
  };
}

/**
 * 读月份及其全部场次。opts.publishedOnly 只取已发布；opts.month 只取一个月份。
 * 返回按月份从新到旧排列，场次按开始时间升序（同时刻按编号）。
 */
export async function loadMonths(db, { publishedOnly = false, month } = {}) {
  const where = [];
  const params = [];
  if (publishedOnly) where.push(`m.status = 'published'`);
  if (month) {
    params.push(month);
    where.push(`m.month = $${params.length}`);
  }
  const w = where.length ? 'where ' + where.join(' and ') : '';
  const { rows: months } = await db.query(`select ${MONTH_COLS} from months m ${w} order by m.month desc`, params);
  if (!months.length) return [];
  const { rows: sess } = await db.query(
    `select s.id, s.month, s.starts_at, s.ends_at, s.location, s.capacity,
            (row_number() over (partition by s.month order by s.starts_at, s.id))::int as idx,
            (select count(*) from registrations r where r.session_id = s.id)::int as reg_count,
            (select count(*) from registrations r where r.session_id = s.id and r.attended)::int as att_reg,
            (select count(*) from walkins k where k.session_id = s.id)::int as walkin_count
       from sessions s
      where s.month = any($1::char(7)[])
      order by s.month desc, s.starts_at, s.id`,
    [months.map((m) => m.month)],
  );
  const byMonth = new Map(
    months.map((m) => [
      m.month,
      { month: m.month, bookTitle: m.book_title, bookAuthor: m.book_author, status: m.status, sessions: [] },
    ]),
  );
  for (const r of sess) byMonth.get(r.month).sessions.push(mapSession(r));
  return [...byMonth.values()];
}

/** 读一场所在月份，返回 { month, session }；不存在（或 publishedOnly 时为草稿）返回 null。 */
export async function loadSession(db, id, { publishedOnly = false } = {}) {
  const { rows } = await db.query('select month from sessions where id = $1', [id]);
  if (!rows[0]) return null;
  const [month] = await loadMonths(db, { publishedOnly, month: rows[0].month });
  if (!month) return null;
  const session = month.sessions.find((s) => s.id === id);
  return session ? { month, session } : null;
}
