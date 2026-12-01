// 组织者登录（FR-021、FR-023、LF-007）。
import { el, clear, api, qs, notice, field } from '/common.js';
import { adminHeader } from '/admin/admin-common.js';

adminHeader(null);
const main = document.getElementById('main');
main.classList.add('narrow');

function safeNext() {
  const n = qs('next') || '';
  return /^\/admin(\/|\?|$)/.test(n) && !n.startsWith('//') && !n.includes('\\') ? n : '/admin';
}

function render() {
  const reason = qs('reason');
  const top = el(
    'div',
    { id: 'top-msg' },
    reason === 'auth' ? notice('warn', '报名名单、到场记录和书目管理只有组织者能查看，请先以组织者身份登录。') : null,
    reason === 'logout' ? notice('info', '你已退出登录。') : null,
  );
  const user = field({ label: '用户名', name: 'username', autocomplete: 'username' });
  const pass = field({ label: '密码', name: 'password', type: 'password', autocomplete: 'current-password' });
  const btn = el('button', { class: 'btn', type: 'submit' }, '登录');
  const form = el('form', { 'aria-label': '组织者登录', novalidate: true }, user.wrap, pass.wrap, btn);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    btn.disabled = true;
    const r = await api('POST', '/api/admin/login', { username: user.input.value, password: pass.input.value });
    btn.disabled = false;
    if (r.ok) return location.replace(safeNext());
    clear(top, notice('bad', r.data.code === 'INVALID_CREDENTIALS' ? '用户名或密码不正确，请重新输入。' : r.data.error));
    pass.input.value = '';
    pass.input.focus();
  });
  clear(
    main,
    el('h1', {}, '组织者登录'),
    top,
    el(
      'div',
      { class: 'card' },
      form,
      el('p', { class: 'hint', role: 'note' }, '组织者账号由网站开通时设好，不开放注册；忘记密码请联系其他组织者或网站管理员。'),
    ),
    el('p', { class: 'muted' }, '不是组织者？', el('a', { href: '/' }, '返回首页')),
  );
  user.input.focus();
}

render();
