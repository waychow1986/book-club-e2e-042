// 后台公用：页头（标明“组织者后台”、当前组织者、退出）与登录拦截（FR-022、LF-007）。
import { el, api } from '/common.js';

export function toLogin() {
  const next = location.pathname + location.search;
  location.replace(`/admin/login?reason=auth&next=${encodeURIComponent(next)}`);
}

/** 进入后台页面先确认登录；未登录立即转到登录页，页面上不出现任何数据。 */
export async function requireOrganizer(active) {
  const r = await api('GET', '/api/admin/me');
  if (r.status === 401) {
    toLogin();
    return new Promise(() => {}); // 不再继续渲染
  }
  adminHeader(r.ok ? r.data : null, active);
  return r.data;
}

/** 后台接口调用：401 时转登录页。 */
export async function adminApi(method, url, body) {
  const r = await api(method, url, body);
  if (r.status === 401) {
    toLogin();
    return new Promise(() => {});
  }
  return r;
}

export function adminHeader(me, active) {
  document.body.classList.add('admin-ui');
  const right = me
    ? el(
        'div',
        { class: 'right' },
        el('span', {}, `组织者：${me.displayName}`),
        '·',
        el('a', { href: '/' }, '查看访客页面'),
        '·',
        el(
          'button',
          {
            class: 'linkish',
            type: 'button',
            onclick: async () => {
              await api('POST', '/api/admin/logout');
              location.replace('/admin/login?reason=logout');
            },
          },
          '退出',
        ),
      )
    : null;
  document.body.prepend(
    el(
      'header',
      { class: 'site admin' },
      el(
        'div',
        { class: 'in' },
        el('a', { class: 'logo', href: '/admin' }, '共读社 · 组织者后台'),
        me
          ? el(
              'nav',
              { 'aria-label': '后台导航' },
              el('a', { href: '/admin', class: active === 'admin' ? 'on' : null, 'aria-current': active === 'admin' ? 'page' : null }, '场次与报名'),
            )
          : null,
        right,
      ),
    ),
  );
}
