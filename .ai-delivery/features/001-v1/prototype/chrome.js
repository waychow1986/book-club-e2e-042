/* 原型外壳：顶部深色“原型条”（不属于产品界面）+ 网站页头 */
function renderChrome(opt) {
  var states = (opt.states || []).map(function (s) {
    var on = (location.pathname.split('/').pop() + location.search) === s[1] || (opt.cur && opt.cur === s[0]);
    return '<a href="' + s[1] + '"' + (on ? ' class="on"' : '') + '>' + s[0] + '</a>';
  }).join('');
  var bar = '<div class="proto-bar"><span>原型 · 第 1 轮 · 假定今天 ' + TODAY_LABEL + '</span>' +
    '<a href="map.html">页面与状态总览</a><a href="rules.html">待定规则清单</a>' +
    (states ? '<span>本页状态：</span><span class="states">' + states + '</span>' : '') + '</div>';
  var head;
  if (opt.admin) {
    var nav = [['admin.html', '场次与报名', 'admin'], ['admin-month.html?new=1', '新增月份', 'new']];
    head = '<header class="site admin"><div class="in"><a class="logo" href="admin.html">共读社 · 组织者后台</a><nav>' +
      nav.map(function (n) { return '<a href="' + n[0] + '"' + (opt.nav === n[2] ? ' class="on"' : '') + '>' + n[1] + '</a>'; }).join('') +
      '</nav><div class="right">' + (opt.noauth ? '<a href="login.html">登录</a>' : '组织者：林老师 · <a href="index.html">查看访客页面</a> · <a href="login.html?state=loggedout">退出</a>') + '</div></div></header>';
    document.body.className = 'admin-ui';
  } else {
    var nav2 = [['index.html', '本月共读', 'index'], ['months.html', '全部月份', 'months'], ['cancel.html', '取消报名', 'cancel']];
    head = '<header class="site"><div class="in"><a class="logo" href="index.html">📖 共读社</a><nav>' +
      nav2.map(function (n) { return '<a href="' + n[0] + '"' + (opt.nav === n[2] ? ' class="on"' : '') + '>' + n[1] + '</a>'; }).join('') +
      '</nav><div class="right"><a href="login.html">组织者登录</a></div></div></header>';
  }
  document.getElementById('chrome').innerHTML = bar + head;
}

/* 访客侧：一场讨论的卡片 */
function sessionCard(sid, opts) {
  var s = SESSIONS[sid], n = regCount(sid), left = Math.max(s.cap - n, 0);
  var status, actions;
  if (s.phase === 'closed') {
    status = '<span class="tag gray">已结束</span>';
    actions = '<span class="muted">讨论已开始或已结束，报名和取消均已截止</span>' + rule('R6');
  } else if (n >= s.cap) {
    status = '<span class="tag red">已满</span>';
    actions = '<a class="btn disabled">已满</a><span class="muted">名额已报满，不设候补</span>' +
      '<a href="cancel.html?s=' + sid + '">取消我的报名</a>';
  } else {
    status = '<span class="tag green">可报名</span>';
    actions = '<a class="btn" href="signup.html?s=' + sid + '">报名</a><a href="cancel.html?s=' + sid + '">取消我的报名</a>';
  }
  var quota = s.phase === 'closed' ? '' :
    '<div class="row"><b>名额</b>已报 ' + n + ' / ' + s.cap + ' 人' + (n >= s.cap ? '' : '，还剩 <strong>' + left + '</strong> 个') + rule('R5') +
    '<div class="bar"><i style="width:' + Math.min(100, n / s.cap * 100) + '%"></i></div></div>';
  return '<div class="card session"><h3><span>' + s.name + '</span>' + status + '</h3>' +
    '<div class="row"><b>日期</b>' + s.date + '（' + s.week + '）</div>' +
    '<div class="row"><b>时间</b>' + s.time + rule('R4') + '</div>' +
    '<div class="row"><b>地点</b>' + esc(s.place) + '</div>' + quota +
    '<div class="actions">' + actions + '</div></div>';
}

function bookBlock(m, big) {
  return '<div class="book"><div class="cover">' + esc(m.book) + '</div><div>' +
    '<p class="title">《' + esc(m.book) + '》</p><p class="author">' + esc(m.author) + ' 著</p>' +
    (m.intro ? '<p class="muted">' + esc(m.intro) + rule('R10') + '</p>' : '') + '</div></div>';
}
