// 静态页面路径（编码计划 §5）。页面是空壳，载入后请求接口；后台页面收到 401 时转到登录页。
const PAGES = {
  '/': 'index.html',
  '/months': 'months.html',
  '/month': 'month.html',
  '/signup': 'signup.html',
  '/cancel': 'cancel.html',
  '/admin/login': 'admin/login.html',
  '/admin': 'admin/index.html',
  '/admin/month': 'admin/month.html',
  '/admin/session': 'admin/session.html',
};

export default async function pageRoutes(app) {
  for (const [url, file] of Object.entries(PAGES)) {
    app.get(url, (_req, reply) => reply.header('cache-control', 'no-cache').sendFile(file));
  }
}
