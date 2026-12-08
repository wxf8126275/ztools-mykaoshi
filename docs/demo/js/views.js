/* 视图渲染 —— 对齐 design.md 第 7 章页面规格 / 第 8 章组件规范
 * 纯字符串模板 + 事件委托，无框架依赖，file:// 可直接打开。
 */
(function (global) {
  'use strict';

  var DB = global.DB, R = global.Rules;

  // ==================== 工具 ====================
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function h(html) { return html; }
  function fmtDate(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function fmtDateShort(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function relTime(iso) {
    var diff = (DB.NOW - new Date(iso).getTime()) / 60000;
    if (diff < 1) return '刚刚';
    if (diff < 60) return Math.floor(diff) + ' 分钟前';
    if (diff < 1440) return Math.floor(diff / 60) + ' 小时前';
    return Math.floor(diff / 1440) + ' 天前';
  }
  function bank(id) { for (var i = 0; i < DB.banks.length; i++) if (DB.banks[i].id === id) return DB.banks[i]; return null; }
  function exam(id) { for (var i = 0; i < DB.exams.length; i++) if (DB.exams[i].id === id) return DB.exams[i]; return null; }
  function task(id) { for (var i = 0; i < DB.tasks.length; i++) if (DB.tasks[i].id === id) return DB.tasks[i]; return null; }
  function cw(id) { for (var i = 0; i < DB.coursewares.length; i++) if (DB.coursewares[i].id === id) return DB.coursewares[i]; return null; }
  function group(id) { for (var i = 0; i < DB.groups.length; i++) if (DB.groups[i].id === id) return DB.groups[i]; return null; }
  /* 相对时间：统一走 data.js 暴露的辅助函数，保证与 DB.NOW 同一基准 */
  function daysAgo(d) { return DB.daysAgo(d); }
  function q(id) { return DB.questions[id] || null; }

  var TYPE_LABEL = { SINGLE: '单选题', MULTIPLE: '多选题', JUDGE: '判断题', BLANK: '填空题', SHORT: '简答题' };
  var TYPE_COLOR = { SINGLE: '#2b6ef0', MULTIPLE: '#7b4bd1', JUDGE: '#17a06a', BLANK: '#e08a00', SHORT: '#d93a3a' };

  function typeBadge(t) {
    return '<span class="badge" style="background:' + (TYPE_COLOR[t] || '#888') + '1a;color:' + (TYPE_COLOR[t] || '#888') + '">' + esc(TYPE_LABEL[t] || t) + '</span>';
  }

  function srcTag(s) {
    var map = { PUBLIC: ['src-public', '公开'], MINE: ['src-mine', '我的'], GROUP: ['src-group', '群组'] };
    var m = map[s] || ['src-mine', s];
    return '<span class="src-tag ' + m[0] + '">' + m[1] + '</span>';
  }

  /** 8.9 C-09 状态徽标：颜色 + 文字双通道 */
  function statusBadge(state) {
    var map = {
      NOT_STARTED: ['st-notstarted', '○', '未开始'],
      IN_PROGRESS: ['st-inprogress', '◐', '进行中'],
      DONE: ['st-done', '●', '已完成'],
      OVERDUE: ['st-overdue', '!', '已逾期'],
      OVERDUE_DONE: ['st-late-done', '◑', '逾期完成']
    };
    var m = map[state] || ['st-notstarted', '○', state];
    return '<span class="status-badge ' + m[0] + '"><span class="ico">' + m[1] + '</span>' + m[2] + '</span>';
  }

  function examStatusBadge(s) {
    var map = {
      NOT_STARTED: ['st-notstarted', '○', '待参加'],
      ONGOING: ['st-inprogress', '◐', '进行中'],
      SUBMITTED_PENDING_RELEASE: ['st-late-done', '◑', '已交卷待发布'],
      GRADED: ['st-done', '●', '已出分'],
      MISSED: ['st-overdue', '!', '已逾期未参加'],
      NOT_APPLICABLE: ['st-notstarted', '○', '草稿']
    };
    var m = map[s] || ['st-notstarted', '○', s];
    return '<span class="status-badge ' + m[0] + '"><span class="ico">' + m[1] + '</span>' + m[2] + '</span>';
  }

  /** 7.3 题型分布迷你堆叠条 */
  function ministack(dist) {
    var total = 0;
    Object.keys(dist || {}).forEach(function (k) { total += dist[k]; });
    if (!total) return '<span class="muted tiny">暂无题目</span>';
    var html = '<div class="ministack" title="';
    var tips = [];
    Object.keys(dist).forEach(function (k) {
      tips.push(TYPE_LABEL[k] + ' ' + dist[k]);
    });
    html += esc(tips.join(' / ')) + '">';
    Object.keys(dist).forEach(function (k) {
      html += '<i style="width:' + (dist[k] / total * 100).toFixed(1) + '%;background:' + TYPE_COLOR[k] + '"></i>';
    });
    html += '</div>';
    return html;
  }

  function ring(pct, pass) {
    var r = 34, c = 2 * Math.PI * r;
    var off = c * (1 - Math.max(0, Math.min(1, pct)));
    return '<svg class="ring' + (pass ? ' pass' : '') + '" viewBox="0 0 84 84" role="img" aria-label="得分率 ' + Math.round(pct * 100) + '%">' +
      '<circle class="bg" cx="42" cy="42" r="' + r + '"></circle>' +
      '<circle class="fg" cx="42" cy="42" r="' + r + '" stroke-dasharray="' + c + '" stroke-dashoffset="' + off + '"></circle>' +
      '<text class="pct" x="42" y="47">' + Math.round(pct * 100) + '%</text></svg>';
  }

  function crumbs(items) {
    return '<div class="crumbs">' + items.map(function (it, i) {
      if (it.href && i < items.length - 1) return '<a href="' + it.href + '">' + esc(it.text) + '</a>';
      return '<span class="cur">' + esc(it.text) + '</span>';
    }).join('<span class="sep">/</span>') + '</div>';
  }

  function pageHead(title, sub, actionsHtml) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1>' +
      (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>' +
      (actionsHtml ? '<div class="actions">' + actionsHtml + '</div>' : '') + '</div>';
  }

  function emptyState(ico, title, desc, actionsHtml) {
    return '<div class="empty"><div class="ico">' + ico + '</div>' +
      '<div class="title">' + esc(title) + '</div>' +
      '<div class="desc">' + desc + '</div>' +
      (actionsHtml ? '<div class="actions">' + actionsHtml + '</div>' : '') + '</div>';
  }

  function skeletonCards(n) {
    var s = '<div class="grid g-auto">';
    for (var i = 0; i < n; i++) s += '<div class="skel skel-card"></div>';
    return s + '</div>';
  }

  // ==================== 顶栏（4.4 全局元素） ====================
  function topbar() {
    var unread = 0;
    DB.messages.forEach(function (m) { if (m.unread) unread++; });
    var role = DB.identities[global.APP.role];
    var spaceLabel = global.APP.space === 'personal' ? '个人空间' : (group(global.APP.groupId) || DB.groups[0]).name;
    return '' +
      '<div class="topbar">' +
        '<div class="brand"><i class="dot"></i><span class="txt">在线考试系统</span></div>' +
        '<button class="space-switch" data-act="space-switch" aria-label="切换空间">' +
          '<span>' + esc(spaceLabel) + '</span>' +
          '<span class="role-badge">' + esc(role.label) + '</span>' +
          '<span class="muted" style="font-size:10px">▾</span>' +
        '</button>' +
        '<div class="spacer"></div>' +
        '<button class="todo" data-act="open-messages" aria-label="消息与待办">消息' +
          (unread ? '<span class="reddot">' + unread + '</span>' : '') +
        '</button>' +
        '<button class="me" data-act="open-demo-panel" aria-label="演示面板">' +
          '<span class="avatar">' + esc(DB.me.avatarText) + '</span>' +
          '<span class="nm">' + esc(DB.me.nickname) + '</span>' +
        '</button>' +
      '</div>';
  }

  // ==================== 侧导航（4.1 导航模型） ====================
  function sidenav(active) {
    var items = [
      { sec: '个人空间', links: [
        { k: 'workbench', ico: '⌂', txt: '工作台', href: '#/' },
        { k: 'banks', ico: '▤', txt: '我的题库', href: '#/banks/mine', n: DB.banks.filter(function (b) { return b.source === 'MINE'; }).length },
        { k: 'public', ico: '◎', txt: '公开题库', href: '#/banks/public' },
        { k: 'practice', ico: '✎', txt: '练习', href: '#/practice/new' },
        { k: 'exams', ico: '◈', txt: '我的考试', href: '#/exams', n: DB.exams.filter(function (e) { return e.myStatus === 'NOT_STARTED'; }).length },
        { k: 'wrong', ico: '⚑', txt: '错题本', href: '#/wrong', n: DB.wrongQuestions.filter(function (w) { return w.status === 'ACTIVE'; }).length },
        { k: 'tasks', ico: '☑', txt: '我的任务', href: '#/me/tasks' },
        { k: 'evals', ico: '★', txt: '我的评价', href: '#/me/evaluations', n: DB.evaluations.filter(function (e) { return e.unread; }).length }
      ]}
    ];
    var g = group(global.APP.groupId);
    if (g) {
      items.push({ sec: g.name, links: [
        { k: 'g-overview', ico: '⛭', txt: '概览', href: '#/g/' + g.id + '/overview' },
        { k: 'g-banks', ico: '▤', txt: '群组题库', href: '#/g/' + g.id + '/banks' },
        { k: 'g-cw', ico: '▶', txt: '课件', href: '#/g/' + g.id + '/coursewares' },
        { k: 'g-exams', ico: '◈', txt: '考试', href: '#/g/' + g.id + '/exams' },
        { k: 'g-tasks', ico: '☑', txt: '任务', href: '#/g/' + g.id + '/tasks' },
        { k: 'g-members', ico: '⚇', txt: '成员', href: '#/g/' + g.id + '/members', n: DB.pendingJoin.length },
        { k: 'g-teams', ico: '⊞', txt: '分组', href: '#/g/' + g.id + '/teams' },
        { k: 'g-evals', ico: '★', txt: '评价', href: '#/g/' + g.id + '/evaluations' }
      ]});
    }
    var html = '<nav class="sidenav" aria-label="主导航">';
    items.forEach(function (grp) {
      html += '<div class="navgroup"><div class="label">' + esc(grp.sec) + '</div>';
      grp.links.forEach(function (l) {
        html += '<a class="navitem' + (l.k === active ? ' active' : '') + '" href="' + l.href + '">' +
          '<span class="ico">' + l.ico + '</span><span class="txt">' + esc(l.txt) + '</span>' +
          (l.n ? '<span class="count">' + l.n + '</span>' : '') + '</a>';
      });
      html += '</div>';
    });
    return html + '</nav>';
  }

  // ==================== P-01 登录（7.27） ====================
  function viewLogin() {
    var st = global.APP.login;
    return '' +
    '<div class="login-wrap"><div class="login-card">' +
      '<div class="brand-lg"><div class="logo">◈</div><h1>在线考试系统</h1>' +
        '<p>自主导入题库 · 多模式刷题 · 群组协作</p></div>' +
      '<div class="login-tabs" role="tablist">' +
        '<button role="tab" class="' + (st.tab === 'login' ? 'active' : '') + '" data-act="login-tab" data-tab="login">登录</button>' +
        '<button role="tab" class="' + (st.tab === 'register' ? 'active' : '') + '" data-act="login-tab" data-tab="register">注册</button>' +
      '</div>' +
      (st.tab === 'login' ? loginForm(st) : registerForm(st)) +
      '<div class="login-foot"><a href="#/login" data-act="noop">忘记密码</a>·<a href="#/login" data-act="noop">用户协议</a></div>' +
      '<div class="demo-note">演示提示：任意账号 + 密码（≥ 8 位含字母数字）即可登录。' +
        '连续失败 5 次会触发图形验证码（A-24）。登录成功后会回跳原深链路径。</div>' +
    '</div></div>';
  }

  function loginForm(st) {
    return '<form data-act="login-submit" novalidate>' +
      '<div class="field"><label for="lg-acc">账号</label>' +
        '<input class="input" id="lg-acc" name="account" autocomplete="username" ' +
        'value="' + esc(st.account || '') + '" placeholder="请输入账号或昵称"></div>' +
      '<div class="field"><label for="lg-pwd">密码</label>' +
        '<input class="input" id="lg-pwd" name="password" type="password" autocomplete="current-password" ' +
        'placeholder="请输入密码"></div>' +
      (st.needCaptcha ? '<div class="field"><label for="lg-cap">验证码<span class="req">*</span></label>' +
        '<div class="captcha-row">' +
          '<input class="input" id="lg-cap" name="captcha" autocomplete="off" placeholder="请完成验证码">' +
          '<div class="captcha-box" title="演示用固定验证码">7F2K</div>' +
        '</div>' +
        '<div class="hint">连续失败 ' + st.failCount + ' 次，请完成验证码后重试（A-24：连续 5 次触发）</div></div>' : '') +
      '<div class="err mb12' + (st.error ? '' : ' hidden') + '" role="alert">' + esc(st.error || '') + '</div>' +
      '<button class="btn btn-primary btn-block" type="submit">登录</button>' +
      '</form>';
  }

  function registerForm(st) {
    return '<form data-act="register-submit" novalidate>' +
      '<div class="field"><label for="rg-nick">昵称</label><input class="input" id="rg-nick" name="nickname" placeholder="2–20 个字符"></div>' +
      '<div class="field"><label for="rg-acc">账号</label><input class="input" id="rg-acc" name="account" autocomplete="username" placeholder="用于登录，注册后不可修改"></div>' +
      '<div class="field"><label for="rg-pwd">密码</label><input class="input" id="rg-pwd" name="password" type="password" placeholder="至少 8 位且包含字母与数字">' +
        '<div class="hint">密码需至少 8 位且包含字母和数字</div></div>' +
      '<div class="field"><label for="rg-pwd2">确认密码</label><input class="input" id="rg-pwd2" name="password2" type="password" placeholder="再次输入密码"></div>' +
      '<div class="field"><label style="display:flex;gap:8px;align-items:flex-start;font-weight:400">' +
        '<input type="checkbox" name="agree" style="margin-top:3px"> <span>我已阅读并同意用户协议与隐私政策</span></label></div>' +
      '<div class="err mb12' + (st.error ? '' : ' hidden') + '" role="alert">' + esc(st.error || '') + '</div>' +
      '<button class="btn btn-primary btn-block" type="submit">注册并登录</button>' +
      '</form>';
  }

  // ==================== P-02 工作台（7.2） ====================
  function viewWorkbench() {
    var ps = DB.practiceSessions[0];
    var upcoming = DB.exams.filter(function (e) { return e.myStatus === 'NOT_STARTED'; });
    // 空态判定（7.2：新用户三张引导卡）
    if (global.APP.workbenchEmpty) {
      return '<div class="page">' +
        pageHead('下午好，' + DB.me.nickname, '还没有学习记录，从下面任意一步开始') +
        '<div class="grid g3">' +
          guideCard('▤', '导入题库', '支持 .xlsx / .csv 模板批量导入，自动校验行级错误', '导入我的第一个题库', '#/banks/mine') +
          guideCard('✎', '手工录题', '从零开始录入题目，支持单选/多选/判断/填空', '新建题库并录题', '#/banks/mine') +
          guideCard('⚇', '加入群组', '用邀请码加入教学群组，接收任务与考试', '复制邀请码', 'act:toast') +
        '</div>' +
        '<div class="mt16 small muted">模板下载：' +
          '<a href="#/" data-act="toast" data-msg="演示环境不提供真实模板文件下载">bank_template_v1.xlsx</a>（含字段说明页 + 示例 3 行）</div>' +
        '</div>';
    }
    return '<div class="page">' +
      pageHead('下午好，' + DB.me.nickname, '本周已完成 3 次练习，累计答题 62 道') +
      '<div class="grid g3 mb16">' +
        '<div class="card stat"><div class="k">累计答题数</div><div class="v">126<small>道</small></div></div>' +
        '<div class="card stat"><div class="k">近 30 天正确率</div><div class="v">71.4<small>%</small></div></div>' +
        '<div class="card stat"><div class="k">待参加考试</div><div class="v">' + upcoming.length + '<small>场</small></div></div>' +
      '</div>' +
      '<div class="grid g2">' +
        '<div class="col">' +
          // 7.2：继续上次练习为第一优先卡
          '<div class="card card-pad">' +
            '<div class="between mb12"><div class="bold">继续上次练习</div>' +
              '<span class="badge blue">第 ' + (ps.currentIndex + 1) + '/' + ps.total + ' 题</span></div>' +
            '<div class="small muted mb12">' + esc(bank(ps.bankId).name) + ' · ' + ps.modeLabel +
              ' · 已答 ' + ps.answeredCount + '/' + ps.total + ' 题</div>' +
            '<div class="bar mb12"><i style="width:' + (ps.answeredCount / ps.total * 100) + '%"></i></div>' +
            '<a class="btn btn-primary" href="#/practice/sessions/' + ps.id + '">继续作答</a>' +
            ' <a class="btn" href="#/practice/new">开始新练习</a>' +
          '</div>' +
          '<div class="card"><div class="card-head">我的任务' +
            '<div class="actions"><a class="btn btn-sm btn-ghost" href="#/me/tasks">查看全部</a></div></div>' +
            '<div class="card-pad col">' +
              DB.tasks.slice(0, 2).map(function (t) {
                return '<div class="between"><div style="min-width:0">' +
                  '<div class="small bold" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(t.title) + '</div>' +
                  '<div class="tiny muted">' + esc(t.assignScope) + ' · 截止 ' + fmtDateShort(t.endAt) + '</div></div>' +
                  statusBadge(t.status) + '</div>';
              }).join('') +
            '</div></div>' +
        '</div>' +
        '<div class="col">' +
          '<div class="card"><div class="card-head">近期考试' +
            '<div class="actions"><a class="btn btn-sm btn-ghost" href="#/exams">查看全部</a></div></div>' +
            '<div class="card-pad col">' +
              (upcoming.length ? upcoming.map(function (e) {
                return '<div class="between"><div style="min-width:0">' +
                  '<div class="small bold">' + esc(e.name) + '</div>' +
                  '<div class="tiny muted">' + fmtDate(e.startAt) + ' 开考 · ' + e.durationMinutes + ' 分钟</div></div>' +
                  '<a class="btn btn-sm btn-primary" href="#/exams/' + e.id + '">去查看</a></div>';
              }).join('') : '<div class="small muted">近期没有安排考试</div>') +
            '</div></div>' +
          '<div class="card"><div class="card-head">我的群组</div>' +
            '<div class="card-pad col">' +
              DB.groups.map(function (g) {
                return '<a class="between" href="#/g/' + g.id + '/overview" style="color:inherit">' +
                  '<div><div class="small bold">' + esc(g.name) + '</div>' +
                  '<div class="tiny muted">' + g.memberCount + ' 名成员</div></div>' +
                  '<span class="badge gray">' + esc((DB.identities[global.APP.role] || {}).label || '') + '</span></a>';
              }).join('') +
            '</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="mt16"><button class="btn btn-sm" data-act="toggle-workbench-empty">演示：切换到新用户空态（W-01）</button></div>' +
    '</div>';
  }

  function guideCard(ico, title, desc, btnText, href) {
    return '<div class="card card-pad center">' +
      '<div style="font-size:30px;opacity:.6;margin-bottom:8px">' + ico + '</div>' +
      '<div class="bold mb8">' + esc(title) + '</div>' +
      '<div class="small muted mb16" style="min-height:42px">' + esc(desc) + '</div>' +
      (href.indexOf('act:') === 0
        ? '<button class="btn btn-sm" data-act="toast" data-msg="演示环境：邀请码 DEMO-2026">' + esc(btnText) + '</button>'
        : '<a class="btn btn-sm btn-primary" href="' + href + '">' + esc(btnText) + '</a>') +
      '</div>';
  }

  // ==================== P-03 我的题库列表（7.3） ====================
  function viewBankList(sourceFilter) {
    var isPublic = sourceFilter === 'PUBLIC';
    var list = DB.banks.filter(function (b) {
      if (isPublic) return b.source === 'PUBLIC';
      return b.source === 'MINE' || b.source === 'GROUP';
    });
    var title = isPublic ? '公开题库' : '我的题库';
    var actions = isPublic ? '' :
      '<a class="btn" href="#/banks/b_grp_ds_ch3/import">导入题库</a>' +
      '<button class="btn btn-primary" data-act="new-bank">新建题库</button>';
    var html = '<div class="page">' +
      pageHead(title, isPublic ? '公开题库可直接引用练习，答案与解析不下发前端（AC-BANK-09）' : '支持批量导入、手工录题、导出与删除', actions) +
      '<div class="card"><div class="card-pad" style="padding-bottom:0">' +
        '<div class="row wrap mb12">' +
          '<input class="input" style="max-width:240px" placeholder="搜索题库名称" data-act="bank-search">' +
          '<select class="select" style="max-width:150px"><option>全部分类</option><option>课程题库</option><option>错题整理</option></select>' +
        '</div>' +
      '</div>' +
      '<div class="table-wrap"><table class="tbl responsive">' +
        '<thead><tr><th>名称</th><th>来源</th><th class="num">题数</th><th>题型分布</th><th>更新时间</th><th>操作</th></tr></thead><tbody>';
    if (!list.length) {
      html += '<tr><td colspan="6">' + emptyState('▤', '还没有题库',
        '导入一份 Excel 模板，或手工录入第一道题', '<a class="btn btn-primary btn-sm" href="#/banks/b_grp_ds_ch3/import">导入题库</a>') + '</td></tr>';
    }
    list.forEach(function (b) {
      html += '<tr>' +
        '<td data-th="名称"><div class="row"><span class="bold">' + esc(b.name) + '</span></div>' +
          (b.qCount === 0 ? '<div class="tiny muted">空库</div>' : '') + '</td>' +
        '<td data-th="来源">' + srcTag(b.source) + '</td>' +
        '<td data-th="题数" class="num">' + b.qCount + '</td>' +
        '<td data-th="题型分布">' + ministack(b.dist) + '</td>' +
        '<td data-th="更新时间" class="small muted">' + fmtDate(b.updatedAt) + '</td>' +
        '<td data-th="操作">' +
          (isPublic
            ? '<a class="btn btn-sm" href="#/practice/new">引用练习</a> <button class="btn btn-sm" data-act="copy-public">复制到我的题库</button>'
            : '<a class="btn btn-sm" href="#/banks/' + b.id + '">查看</a> ' +
              '<a class="btn btn-sm" href="#/banks/' + b.id + '/import">导入</a> ' +
              '<button class="btn btn-sm" data-act="export-bank" data-id="' + b.id + '">导出</button> ' +
              '<button class="btn btn-sm btn-danger" data-act="del-bank" data-id="' + b.id + '">删除</button>') +
        '</td></tr>';
    });
    html += '</tbody></table></div></div></div>';
    return html;
  }

  // ==================== P-04 导入向导（7.4 + 6.1 + 8.2 C-02 状态机） ====================
  function viewImport(bankId, step) {
    var b = bank(bankId) || DB.banks[0];
    var st = global.APP.importState;
    var pv = DB.importPreview;
    var steps = ['上传文件', '校验与预览', '完成'];

    var html = '<div class="page">' +
      crumbs([{ text: '我的题库', href: '#/banks/mine' }, { text: b.name, href: '#/banks/' + b.id }, { text: '导入向导' }]) +
      pageHead('导入题库 · ' + b.name, '支持 .xlsx / .csv，单文件 ≤ 10MB，单次 ≤ 5000 行') +
      '<div class="steps">';
    steps.forEach(function (s, i) {
      var n = i + 1;
      var cls = st.step === n ? 'active' : (st.step > n ? 'done' : '');
      html += '<div class="step ' + cls + '"><span class="num">' + (st.step > n ? '✓' : n) + '</span><span class="lbl">' + s + '</span></div>';
      if (i < steps.length - 1) html += '<div class="line ' + (st.step > n ? 'done' : '') + '"></div>';
    });
    html += '</div>';

    if (st.step === 1) {
      html += '<div class="card card-pad">' +
        '<div class="grid g2">' +
          '<div>' +
            '<div class="bold mb8">① 下载模板</div>' +
            '<div class="small muted mb12">模板含「字段说明」与「示例 3 行」，请勿修改表头。</div>' +
            '<button class="btn" data-act="toast" data-msg="演示环境不提供真实文件下载，走查时按「已下载模板」继续">下载 bank_template_v1.xlsx</button>' +
            '<div class="hint">字段：题型 / 题干 / 选项A-D / 正确答案 / 解析 / 章节 / 难度</div>' +
          '</div>' +
          '<div>' +
            '<div class="bold mb8">② 上传文件</div>' +
            '<div class="cert-drop" style="border:2px dashed var(--c-border-strong);border-radius:8px;padding:26px;text-align:center;cursor:pointer" ' +
              'data-act="upload-file">' +
              '<div style="font-size:26px;opacity:.5;margin-bottom:6px">⇪</div>' +
              '<div class="small">拖拽文件到此处，或点击选择</div>' +
              '<div class="tiny muted mt8">仅支持 .xlsx / .csv，≤10MB</div>' +
            '</div>' +
            '<div class="row mt8"><button class="btn btn-sm" data-act="upload-csv-bad">演示：上传编码非 UTF-8 的 .csv</button></div>' +
          '</div>' +
        '</div>' +
        '<div class="divider"></div>' +
        '<div class="small muted">当前状态：<b>' + esc(st.phase || 'IDLE') + '</b>（8.2 C-02 状态机）</div>' +
      '</div>';
    } else if (st.step === 2) {
      html += '' +
      '<div class="grid g4 mb16">' +
        '<div class="card stat"><div class="k">总行数</div><div class="v">' + pv.totalRows + '</div></div>' +
        '<div class="card stat"><div class="k">合法</div><div class="v green-text">' + pv.validRows + '</div></div>' +
        '<div class="card stat"><div class="k">错误</div><div class="v red-text">' + pv.errorRows + '</div></div>' +
        '<div class="card stat"><div class="k">重复</div><div class="v" style="color:var(--c-warn)">' + pv.duplicateRows + '</div></div>' +
      '</div>' +
      '<div class="card mb16"><div class="card-head">预览（前 20 行 · 实际显示 ' + pv.previewRows.length + ' 行）</div>' +
        '<div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
        '<th>行号</th><th>题型</th><th>题干摘要</th><th>答案</th><th>校验结果</th></tr></thead><tbody>' +
        pv.previewRows.map(function (r) {
          var res = r.result === 'OK' ? '<span class="badge green">通过</span>'
            : r.result === 'ERROR' ? '<span class="badge red">错误</span>'
            : '<span class="badge orange">重复</span>';
          return '<tr' + (r.result !== 'OK' ? ' class="row-invalid"' : '') + '>' +
            '<td data-th="行号" class="num">' + r.line + '</td>' +
            '<td data-th="题型">' + esc(r.type) + '</td>' +
            '<td data-th="题干摘要">' + esc(r.stem.length > 34 ? r.stem.slice(0, 34) + '…' : r.stem) + '</td>' +
            '<td data-th="答案" class="mono tiny">' + esc(r.answer || '—') + '</td>' +
            '<td data-th="校验结果">' + res + '</td></tr>';
        }).join('') +
        '</tbody></table></div></div>' +
      '<div class="card mb16"><div class="card-head">错误清单（' + pv.errors.length + '）' +
        '<div class="actions"><button class="btn btn-sm" data-act="toast" data-msg="演示环境不提供错误报告下载">下载错误报告 xlsx</button></div></div>' +
        '<div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
        '<th>行号</th><th>列名</th><th>原因</th><th>原始值</th></tr></thead><tbody>' +
        pv.errors.map(function (e) {
          return '<tr><td data-th="行号" class="num">第 ' + e.line + ' 行</td>' +
            '<td data-th="列名">' + esc(e.col) + '</td>' +
            '<td data-th="原因" class="red-text">' + esc(e.reason) + '</td>' +
            '<td data-th="原始值" class="mono tiny">' + (e.raw ? esc(e.raw) : '（空）') + '</td></tr>';
        }).join('') +
        '</tbody></table></div></div>' +
      '<div class="card mb16"><div class="card-head">重复题（' + pv.duplicates.length + '）<span class="badge orange" style="margin-left:6px">将跳过</span></div>' +
        '<div class="card-pad col">' +
        pv.duplicates.map(function (d) {
          return '<div class="small"><span class="mono">第 ' + d.line + ' 行</span> · ' + esc(d.reason) + '</div>';
        }).join('') +
        '<div class="tiny muted">判重依据 dedupKey = sha256(题型 + 题干标准化 + 章节)，仅在同一 bank_id 内判重（9.9）。</div>' +
        '</div></div>' +
      '<div class="card card-pad">' +
        '<label class="row" style="cursor:pointer"><input type="checkbox" id="onlyValid" ' + (st.onlyValid ? 'checked' : '') + ' data-act="toggle-only-valid">' +
          '<span class="small">仅导入合法行（跳过 ' + (pv.errorRows + pv.duplicateRows) + ' 行）</span></label>' +
        '<div class="row mt16">' +
          '<button class="btn btn-primary" data-act="confirm-import">确认导入</button>' +
          '<button class="btn" data-act="goto-import-step" data-step="1">重新上传</button>' +
          '<button class="btn btn-ghost" data-act="goto-import-step" data-step="3">演示：直接看结果页</button>' +
        '</div>' +
      '</div>';
    } else {
      html += '<div class="card card-pad center" style="padding:40px">' +
        '<div style="font-size:40px;margin-bottom:10px">✓</div>' +
        '<div class="bold mb16" style="font-size:16px">导入完成</div>' +
        '<div class="grid g3 mb20" style="max-width:460px;margin:0 auto 20px">' +
          '<div><div class="v green-text bold" style="font-size:22px">43</div><div class="tiny muted">成功</div></div>' +
          '<div><div class="v red-text bold" style="font-size:22px">3</div><div class="tiny muted">失败</div></div>' +
          '<div><div class="v bold" style="font-size:22px;color:var(--c-warn)">2</div><div class="tiny muted">跳过（重复）</div></div>' +
        '</div>' +
        '<div class="row" style="justify-content:center">' +
          '<a class="btn btn-primary" href="#/banks/' + b.id + '">查看题库</a>' +
          '<button class="btn" data-act="toast" data-msg="演示环境不提供错误报告下载">下载错误报告</button>' +
          '<button class="btn btn-ghost" data-act="goto-import-step" data-step="1">继续导入</button>' +
        '</div>' +
      '</div>';
    }
    return html + '</div>';
  }

  // ==================== P-05 题库详情（7.5） ====================
  function viewBankDetail(bankId) {
    var b = bank(bankId);
    if (!b) return viewNotFound();
    var qs = DB.questionPool.filter(function (x) { return x.bankId === bankId; });
    var html = '<div class="page">' +
      crumbs([{ text: '我的题库', href: '#/banks/mine' }, { text: b.name }]) +
      pageHead(b.name, srcTag(b.source) + ' · 共 ' + b.qCount + ' 题 · 更新于 ' + fmtDate(b.updatedAt),
        '<button class="btn" data-act="open-add-question" data-bank="' + b.id + '">新增题目</button>' +
        '<a class="btn" href="#/banks/' + b.id + '/import">导入</a>' +
        '<a class="btn btn-primary" href="#/practice/new">开始练习</a>') +
      '<div class="grid" style="grid-template-columns:180px 1fr">' +
        '<div class="card card-pad"><div class="bold small mb8">章节</div><div class="cat-tree">' +
          ['全部题目', '第 1 章 线性表', '第 2 章 栈与队列', '第 3 章 树与二叉树', '传输层'].map(function (c, i) {
            return '<div class="cat' + (i === 0 ? ' active' : '') + '">' + esc(c) + '</div>';
          }).join('') +
        '</div></div>' +
        '<div class="card">' +
          '<div class="card-pad" style="padding-bottom:0"><div class="row wrap mb12">' +
            '<select class="select" style="max-width:120px"><option>全部题型</option><option>单选题</option><option>多选题</option><option>判断题</option><option>填空题</option></select>' +
            '<select class="select" style="max-width:110px"><option>全部难度</option><option>易</option><option>中</option><option>难</option></select>' +
            '<input class="input" style="max-width:200px" placeholder="搜索题干关键词">' +
          '</div></div>' +
          '<div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
          '<th style="width:34px"><input type="checkbox"></th><th>题干</th><th>题型</th><th>难度</th><th>章节</th><th>操作</th></tr></thead><tbody>';
    if (!qs.length) {
      html += '<tr><td colspan="6">' + emptyState('✎', '该题库还没有题目',
        '可以导入 Excel 模板，或手工录入第一道题',
        '<button class="btn btn-primary btn-sm" data-act="open-add-question" data-bank="' + b.id + '">新增题目</button>' +
        '<a class="btn btn-sm" href="#/banks/' + b.id + '/import">导入题库</a>') + '</td></tr>';
    }
    qs.forEach(function (x) {
      html += '<tr>' +
        '<td data-th="选择"><input type="checkbox"></td>' +
        '<td data-th="题干"><a href="#" data-act="preview-q" data-q="' + x.id + '">' + esc(x.stem.length > 40 ? x.stem.slice(0, 40) + '…' : x.stem) + '</a></td>' +
        '<td data-th="题型">' + typeBadge(x.type) + '</td>' +
        '<td data-th="难度">' + '★'.repeat(x.difficulty) + '<span class="muted">' + '☆'.repeat(5 - x.difficulty) + '</span></td>' +
        '<td data-th="章节" class="small muted">' + esc(x.chapter || '—') + '</td>' +
        '<td data-th="操作"><button class="btn btn-sm" data-act="preview-q" data-q="' + x.id + '">查看</button> ' +
          '<button class="btn btn-sm btn-danger" data-act="toast" data-msg="演示：删除需二次确认（本题已被考试引用时会阻断）">删除</button></td>' +
        '</tr>';
    });
    html += '</tbody></table></div></div></div>' +
      '<div class="mt16 small muted">说明：本页题目为演示样例，题库实际题量见列表（' + b.qCount + ' 题）。</div>' +
      '</div>';
    return html;
  }

  // ==================== P-08 练习设置（7.7） ====================
  var PRACTICE_MODES = [
    { k: 'SEQUENTIAL', ico: '≡', name: '顺序练习', desc: '按章节顺序逐题作答，支持中断续做', rec: '系统过一遍', avail: true },
    { k: 'RANDOM', ico: '⤨', name: '随机练习', desc: '从题库随机抽题，默认 20 题', rec: '快速自测', avail: true },
    { k: 'CHAPTER', ico: '⌗', name: '章节专项', desc: '按章节或题型定向突破', rec: '补薄弱章节', avail: true },
    { k: 'WRONG', ico: '⚑', name: '错题重练', desc: '只练错题本中未掌握的题', rec: '考前纠错', avail: true },
    { k: 'FAVORITE', ico: '★', name: '收藏练习', desc: '只练已收藏的题目', rec: '重点回看', avail: false },
    { k: 'MOCK', ico: '◈', name: '模拟考', desc: '按题型配比限时作答，不产生正式成绩', rec: '考前模拟', avail: true }
  ];

  function viewPracticeSetup() {
    var st = global.APP.practiceSetup;
    var selBank = st.bankId ? bank(st.bankId) : null;
    var srcTabs = [['PUBLIC', '公开题库'], ['MINE', '我的题库'], ['GROUP', '群组题库']];
    var list = DB.banks.filter(function (b) { return b.source === st.source; });

    var html = '<div class="page">' +
      pageHead('开始练习', '选择来源 → 选题库 → 选模式 → 设参数',
        '<a class="btn btn-ghost" href="#/">返回工作台</a>') +
      '<div class="card mb16"><div class="card-pad">' +
        '<div class="tabs" style="margin-bottom:12px">' +
          srcTabs.map(function (t) {
            return '<button class="tab' + (st.source === t[0] ? ' active' : '') + '" data-act="practice-src" data-src="' + t[0] + '">' + t[1] + '</button>';
          }).join('') +
        '</div>' +
        '<div class="field"><label>选择题库（单选）</label>' +
          '<select class="select" data-act="practice-bank">' +
            '<option value="">请选择题库</option>' +
            list.map(function (b) {
              return '<option value="' + b.id + '"' + (st.bankId === b.id ? ' selected' : '') + '>' +
                esc(b.name) + '（' + b.qCount + ' 题）' + (b.qCount === 0 ? ' — 空库' : '') + '</option>';
            }).join('') +
          '</select>' +
          (selBank ? '<div class="hint">已选：' + selBank.qCount + ' 题 · ' + ministackInline(selBank.dist) + '</div>' : '') +
        '</div>' +
      '</div></div>' +
      '<div class="card mb16"><div class="card-head">选择练习模式</div><div class="card-pad">' +
        '<div class="grid g3">' +
        PRACTICE_MODES.map(function (m) {
          var disabled = !m.avail || (m.k === 'WRONG' && !DB.wrongQuestions.filter(function (w) { return w.status === 'ACTIVE'; }).length);
          var on = st.mode === m.k;
          return '<div class="item-card' + (disabled ? ' ' : '') + '" style="' + (disabled ? 'opacity:.5;cursor:not-allowed' : 'cursor:pointer') +
            (on ? ';border-color:var(--c-primary);box-shadow:0 0 0 2px var(--c-primary-weak)' : '') + '"' +
            (disabled ? '' : ' data-act="practice-mode" data-mode="' + m.k + '"') + '>' +
            '<div class="top"><div style="font-size:18px">' + m.ico + '</div>' +
              '<div style="flex:1"><div class="ttl">' + m.name + '</div>' +
              '<div class="tiny muted mt4">' + m.desc + '</div></div></div>' +
            '<div class="meta"><span>推荐：' + m.rec + '</span></div>' +
            (disabled ? '<div class="tiny mt8 muted">暂不可用' + (m.k === 'FAVORITE' ? '（P1，本期不启用）' : m.k === 'WRONG' ? '（暂无错题）' : '') + '</div>' : '') +
            '</div>';
        }).join('') +
        '</div></div></div>' +
      '<div class="card mb16"><div class="card-head">参数</div><div class="card-pad">' + practiceParams(st, selBank) + '</div></div>' +
      '<div class="card card-pad between">' +
        '<div class="small muted">上次参数已恢复（本地记忆 30 天）</div>' +
        '<button class="btn btn-primary" data-act="practice-start"' +
          (practiceCanStart(st, selBank) ? '' : ' disabled') + '>开始练习</button>' +
      '</div>' +
      '<div id="startBlock" class="mt12">' + practiceBlockReason(st, selBank) + '</div>' +
      '</div>';
    return html;
  }

  function ministackInline(dist) {
    var parts = [];
    Object.keys(dist || {}).forEach(function (k) { parts.push(TYPE_LABEL[k] + ' ' + dist[k]); });
    return parts.join(' / ');
  }

  function practiceParams(st, b) {
    if (st.mode === 'RANDOM') {
      var avail = b ? b.qCount : 0;
      var over = st.count > avail;
      return '<div class="field" style="max-width:260px"><label>题量</label>' +
        '<input class="input' + (over ? ' invalid' : '') + '" type="number" value="' + st.count + '" min="1" data-act="practice-count">' +
        (over ? '<div class="err">最多可用 ' + avail + ' 题</div>' : '<div class="hint">默认 20，上限 = 可用题数（' + avail + '）</div>') +
        '</div>';
    }
    if (st.mode === 'CHAPTER') {
      return '<div class="field"><label>章节范围（多选）</label><div class="pill-row">' +
        ['第 1 章 线性表', '第 2 章 栈与队列', '第 3 章 树与二叉树', '第 4 章 图'].map(function (c, i) {
          return '<label class="badge ' + (i === 0 ? 'blue' : 'gray') + '" style="cursor:pointer;padding:5px 10px">' +
            '<input type="checkbox" ' + (i === 0 ? 'checked' : '') + ' style="margin-right:4px">' + esc(c) + '</label>';
        }).join('') + '</div></div>';
    }
    if (st.mode === 'WRONG') {
      return '<div class="grid g3"><div class="field"><label>题库</label><select class="select"><option>全部题库</option></select></div>' +
        '<div class="field"><label>时间范围</label><select class="select"><option>最近 30 天</option></select></div>' +
        '<div class="field"><label>章节</label><select class="select"><option>全部章节</option></select></div></div>';
    }
    if (st.mode === 'MOCK') {
      return '<div class="grid g2"><div class="field"><label>题型配比</label><select class="select"><option>按题库分布（默认）</option><option>自定义</option></select></div>' +
        '<div class="field"><label>时长（分钟）</label><input class="input" type="number" value="30"></div></div>' +
        '<div class="hint">模拟考不计入「我的考试」正式记录（AC-PRA-08），但可计入个人学习统计（Q-27）。</div>';
    }
    return '<div class="small muted">顺序练习按章节与题序作答，无需额外参数。中断后从上次题号继续。</div>';
  }

  function practiceBlockReason(st, b) {
    if (!b) return '';
    if (b.qCount === 0) {
      return '<div class="card card-pad" style="background:var(--c-danger-weak);border-color:#f3c3c3">' +
        '<div class="small" style="color:#a02525">该题库还没有题目，无法开始练习。' +
        ' <a href="#/banks/' + b.id + '/import">去添加题目</a>（AC-PRA-07）</div></div>';
    }
    if (st.mode === 'RANDOM' && st.count > b.qCount) {
      return '<div class="card card-pad" style="background:var(--c-danger-weak);border-color:#f3c3c3">' +
        '<div class="small" style="color:#a02525">题量 ' + st.count + ' 超过可用题数 ' + b.qCount + '，请减少题量。</div></div>';
    }
    return '';
  }

  function practiceCanStart(st, b) {
    if (!b || !st.mode) return false;
    if (b.qCount === 0) return false;
    if (st.mode === 'RANDOM' && st.count > b.qCount) return false;
    return true;
  }

  // ==================== P-09 练习作答页（7.8） ====================
  function viewPracticeSession(sid) {
    var s = null;
    DB.practiceSessions.forEach(function (x) { if (x.id === sid) s = x; });
    if (!s) return viewNotFound();
    if (s.status === 'DONE') return viewPracticeReport(s);

    var idx = global.APP.practiceIndex;
    var qid = s.seq[idx];
    var question = q(qid);
    var answered = s.answers[qid];
    var graded = !!answered;

    var html = '<div class="page">' +
      crumbs([{ text: '工作台', href: '#/' }, { text: '练习' }, { text: '第 ' + (idx + 1) + ' 题' }]) +
      '<div class="between mb12">' +
        '<div class="row"><span class="bold">' + esc(bank(s.bankId).name) + '</span>' +
          '<span class="badge gray">' + s.modeLabel + '</span></div>' +
        '<div class="row small muted"><span>第 <b>' + (idx + 1) + '</b>/' + s.total + ' 题</span>' +
          '<span>正确率 ' + pct(s.correctCount, s.answeredCount) + '</span>' +
          '<a class="btn btn-sm btn-ghost" href="#/">退出</a></div>' +
      '</div>' +
      '<div class="bar mb16"><i style="width:' + ((idx + 1) / s.total * 100) + '%"></i></div>' +
      '<div class="card card-pad mb16">' + questionBlock(question, answered, graded, 'practice') + '</div>' +
      (graded ? analysisBlock(question, answered) : '') +
      '<div class="card card-pad between">' +
        '<div class="row">' +
          '<button class="btn" data-act="practice-prev"' + (idx === 0 ? ' disabled' : '') + '>上一题</button>' +
          '<button class="btn" data-act="practice-next"' + (idx >= s.total - 1 ? ' disabled' : '') + '>下一题</button>' +
          '<button class="btn btn-ghost" data-act="toast" data-msg="演示：已收藏该题">收藏</button>' +
        '</div>' +
        '<div class="row">' +
          (!graded && (question.type === 'MULTIPLE' || question.type === 'BLANK')
            ? '<button class="btn btn-primary" data-act="practice-check">查看答案</button>' : '') +
          '<button class="btn" data-act="practice-finish">结束练习</button>' +
        '</div>' +
      '</div>' +
      '</div>';
    return html;
  }

  function pct(a, b) { return b ? Math.round(a / b * 100) + '%' : '—'; }

  /**
   * 题干 + 作答区
   * graded=true 时显示判定色（正确绿 / 错选红 / 未选灰）
   */
  function questionBlock(question, answered, graded, ctx) {
    if (!question) return '<div class="muted">题目已不可用</div>';
    var html = '<div class="row wrap mb12">' + typeBadge(question.type) +
      (question.chapter ? '<span class="badge gray">' + esc(question.chapter) + '</span>' : '') +
      '<span class="badge gray">难度 ' + question.difficulty + '</span>' +
      '<span class="badge gray">' + question.maxScore + ' 分</span>' +
      (question.type === 'SHORT' ? '<span class="badge orange">待人工批改</span>' : '') +
      '</div>' +
      '<div style="font-size:15.5px;line-height:1.7;margin-bottom:16px">' + esc(question.stem) + '</div>';

    if (question.type === 'MULTIPLE') {
      html += '<div class="hint" style="margin-bottom:10px">多选题：选完后点「查看答案」</div>';
    }

    if (question.type === 'SINGLE' || question.type === 'JUDGE' || question.type === 'MULTIPLE') {
      var selected = (answered && answered.answer) || [];
      var correct = question.correct || [];
      html += (question.options || []).map(function (o) {
        var cls = 'opt';
        var marker = '';
        if (graded) {
          cls += ' locked';
          var isSel = selected.indexOf(o.k) !== -1;
          var isCor = correct.indexOf(o.k) !== -1;
          if (isCor) { cls += ' correct'; marker = '<span class="marker">正确答案</span>'; }
          else if (isSel) { cls += ' wrong'; marker = '<span class="marker">你的选择</span>'; }
          else { cls += ' missed'; }
        } else if (selected.indexOf(o.k) !== -1) {
          cls += ' sel';
        }
        return '<div class="' + cls + '"' + (graded ? '' : ' data-act="pick-option" data-key="' + o.k + '"') +
          ' role="' + (question.type === 'MULTIPLE' ? 'checkbox' : 'radio') + '" tabindex="0"' +
          ' aria-checked="' + (selected.indexOf(o.k) !== -1) + '">' +
          '<span class="key">' + o.k + '</span><span style="flex:1">' + esc(o.t) + '</span>' + marker + '</div>';
      }).join('');
    } else if (question.type === 'BLANK') {
      html += (question.blanks || []).map(function (b, i) {
        var val = (answered && answered.answer && answered.answer[i]) || '';
        var ok = graded && answered.blankResults && answered.blankResults[i] && answered.blankResults[i].ok;
        return '<div class="blank-row"><span class="no">第 ' + b.no + ' 空</span>' +
          '<input class="input' + (graded ? (ok ? '' : ' invalid') : '') + '"' + (graded ? ' disabled' : '') +
          ' data-act="fill-blank" data-idx="' + i + '" value="' + esc(val) + '" placeholder="请输入答案">' +
          (graded ? '<span class="' + (ok ? 'green-text' : 'red-text') + ' small">' + (ok ? '✓' : '✗') + '</span>' : '') +
          '</div>';
      }).join('');
      if (graded) {
        html += '<div class="hint">参考答案：' + (question.blanks || []).map(function (b) {
          return '第 ' + b.no + ' 空 = ' + esc(b.answers.join(' | '));
        }).join('；') + '</div>';
      }
    } else if (question.type === 'SHORT') {
      html += '<textarea class="textarea" rows="5" placeholder="请输入作答内容"' + (graded ? ' disabled' : '') + '>' +
        esc((answered && answered.answer) || '') + '</textarea>' +
        '<div class="hint">简答题不自动判分，交卷后进入「待批改」，成绩单显示「部分题目待批改」（P1）。</div>';
    }
    return html;
  }

  function analysisBlock(question, answered) {
    var cls = answered.isCorrect ? 'green-text' : 'red-text';
    var txt = answered.isCorrect ? '回答正确' : '回答错误';
    if (answered.needsManualGrading) { cls = 'orange-text'; txt = '待人工批改'; }
    return '<div class="card card-pad mb16" style="background:#fafbfc">' +
      '<div class="between mb8"><span class="bold ' + cls + '">' + txt + '</span>' +
        '<span class="small muted">得分 ' + (answered.score === null ? '—' : answered.score) + ' / ' + question.maxScore + '</span></div>' +
      '<div class="small" style="line-height:1.7"><b>解析：</b>' + esc(question.analysis || '暂无解析') + '</div>' +
      '</div>';
  }

  // ==================== 练习报告 ====================
  function viewPracticeReport(s) {
    var rp = DB.practiceReport;
    return '<div class="page">' +
      pageHead('练习报告', esc(bank(s.bankId).name) + ' · ' + s.modeLabel) +
      '<div class="grid g4 mb16">' +
        '<div class="card stat"><div class="k">正确率</div><div class="v">' + rp.correctRate * 100 + '<small>%</small></div></div>' +
        '<div class="card stat"><div class="k">答对 / 已答</div><div class="v">' + rp.correct + '<small>/' + rp.answered + '</small></div></div>' +
        '<div class="card stat"><div class="k">错题数</div><div class="v red-text">' + rp.wrongCount + '</div></div>' +
        '<div class="card stat"><div class="k">用时</div><div class="v">' + rp.usedMinutes + '<small>分</small></div></div>' +
      '</div>' +
      '<div class="card mb16"><div class="card-head">分题型表现</div><div class="card-pad col">' +
        Object.keys(rp.byType).map(function (t) {
          var d = rp.byType[t];
          var rate = d.total ? d.correct / d.total : 0;
          return '<div><div class="between small mb4"><span>' + TYPE_LABEL[t] + '</span>' +
            '<span class="muted">' + d.correct + '/' + d.total + '</span></div>' +
            '<div class="bar ' + (rate >= .8 ? 'green' : rate >= .5 ? '' : 'red') + '"><i style="width:' + (rate * 100) + '%"></i></div></div>';
        }).join('') +
      '</div></div>' +
      '<div class="row"><a class="btn btn-primary" href="#/wrong">去错题本</a>' +
        '<a class="btn" href="#/practice/new">再来一次</a>' +
        '<a class="btn btn-ghost" href="#/">回工作台</a></div>' +
      '</div>';
  }

  // ==================== P-10 错题本（7.9） ====================
  function viewWrongBook(tab) {
    tab = tab || 'ACTIVE';
    var list = DB.wrongQuestions.filter(function (w) { return w.status === tab; });
    var html = '<div class="page">' +
      pageHead('错题本', '同一 question_id 不重复计数；不同题库的同一题面视为不同题（DR-WRONG-01）',
        '<a class="btn btn-primary" href="#/practice/new">错题重练</a>') +
      '<div class="tabs">' +
        '<button class="tab' + (tab === 'ACTIVE' ? ' active' : '') + '" data-act="wrong-tab" data-tab="ACTIVE">未掌握<span class="n">' +
          DB.wrongQuestions.filter(function (w) { return w.status === 'ACTIVE'; }).length + '</span></button>' +
        '<button class="tab' + (tab === 'MASTERED' ? ' active' : '') + '" data-act="wrong-tab" data-tab="MASTERED">已掌握<span class="n">' +
          DB.wrongQuestions.filter(function (w) { return w.status === 'MASTERED'; }).length + '</span></button>' +
      '</div>' +
      '<div class="card">';
    if (!list.length) {
      html += emptyState('⚑', tab === 'ACTIVE' ? '没有未掌握的错题' : '还没有已掌握的题',
        tab === 'ACTIVE' ? '答错的题会自动进入这里，连续答对 2 次后移入「已掌握」' : '连续答对 2 次后会自动移入这里');
    } else {
      html += '<div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
        '<th>题目</th><th>题型</th><th class="num">错误次数</th><th>已连对</th><th>最近错误</th><th>来源</th><th>操作</th></tr></thead><tbody>';
      list.forEach(function (w) {
        var question = q(w.questionId);
        var deleted = !question;
        html += '<tr>' +
          '<td data-th="题目">' + (deleted
            ? '<span class="muted">（题目已删除）</span>'
            : '<a href="#" data-act="preview-q" data-q="' + w.questionId + '">' + esc(question.stem.slice(0, 32)) + '…</a>') + '</td>' +
          '<td data-th="题型">' + (question ? typeBadge(question.type) : '—') + '</td>' +
          '<td data-th="错误次数" class="num red-text bold">' + w.wrongCount + '</td>' +
          '<td data-th="已连对"><span class="badge ' + (w.correctStreak >= 2 ? 'green' : 'gray') + '">已连对 ' + w.correctStreak + '/2</span></td>' +
          '<td data-th="最近错误" class="small muted">' + relTime(w.lastWrongAt) + '</td>' +
          '<td data-th="来源"><span class="badge gray">' + esc(w.source) + '</span></td>' +
          '<td data-th="操作">' + (deleted
            ? '<span class="tiny muted">不可重练</span>'
            : (w.status === 'ACTIVE'
              ? '<button class="btn btn-sm" data-act="mark-mastered" data-q="' + w.questionId + '">标记已掌握</button>'
              : '<button class="btn btn-sm" data-act="unmark-mastered" data-q="' + w.questionId + '">移回未掌握</button>')) + '</td>' +
          '</tr>';
      });
      html += '</tbody></table></div>';
    }
    html += '</div>' +
      '<div class="mt16 card card-pad small muted">' +
        '<b>演示说明：</b>本页数据直接来自 9.3 的规则实现。' +
        '第一题（多选题）错误 2 次 → 1 条记录、wrongCount=2（W-01）；' +
        '「TCP 中文名称」在「计算机网络·自测」与「群组·协议基础」各错 1 次 → 2 条独立记录（W-02）。' +
      '</div></div>';
    return html;
  }

  // ==================== P-11 我的考试 / P-12 考试详情（7.10） ====================
  function viewExamList() {
    var html = '<div class="page">' +
      pageHead('我的考试', '待参加 / 进行中 / 已结束',
        '<select class="select" style="max-width:180px"><option>全部群组</option><option>数据结构 2026 春</option></select>') +
      '<div class="tabs">' +
        '<button class="tab active">全部</button><button class="tab">待参加</button>' +
        '<button class="tab">进行中</button><button class="tab">已结束</button>' +
      '</div><div class="col">';
    DB.exams.forEach(function (e) {
      var eff = R.computeEffectiveScore(e.myAttempts);
      html += '<div class="item-card">' +
        '<div class="top"><div style="flex:1">' +
          '<div class="ttl">' + esc(e.name) + '</div>' +
          '<div class="meta mt8">' +
            '<span>' + esc((group(e.groupId) || {}).name || '') + '</span>' +
            '<span>开考 ' + fmtDate(e.startAt) + '</span>' +
            '<span>时长 ' + e.durationMinutes + ' 分钟</span>' +
            '<span>参考 ' + e.candidateCount + ' 人</span>' +
          '</div>' +
        '</div>' + examStatusBadge(e.myStatus) + '</div>' +
        '<div class="foot">' +
          (eff ? '<span class="small muted">我的最高分 <b class="green-text">' + eff.score + '</b></span>' : '') +
          '<div style="margin-left:auto" class="row">' +
            (e.myStatus === 'GRADED' && eff ? '<a class="btn btn-sm" href="#/exams/' + e.id + '/result/' + eff.attemptId + '">看成绩单</a>' : '') +
            '<a class="btn btn-sm btn-primary" href="#/exams/' + e.id + '">' +
              (e.myStatus === 'NOT_STARTED' ? '查看详情' : e.myStatus === 'GRADED' ? '查看详情' : '进入') + '</a>' +
          '</div>' +
        '</div>' +
      '</div>';
    });
    return html + '</div></div>';
  }

  function viewExamDetail(examId) {
    var e = exam(examId);
    if (!e) return viewNotFound();
    var now = DB.NOW;
    var startMs = e.startAt ? new Date(e.startAt).getTime() : null;
    var notStarted = startMs !== null && now < startMs;
    var leftToStart = notStarted ? startMs - now : 0;

    var html = '<div class="page">' +
      crumbs([{ text: '我的考试', href: '#/exams' }, { text: e.name }]) +
      pageHead(e.name, esc((group(e.groupId) || {}).name || '') + ' · ' + examStatusBadge(e.myStatus)) +
      '<div class="card card-pad mb16">' +
        '<div class="bold mb12">考试规则</div>' +
        '<div class="col small">' +
          ruleRow('○', '不可暂停：进入作答后计时持续进行，中途退出不停止计时') +
          ruleRow('○', '到时自动交卷：倒计时归零后系统自动提交已保存答案') +
          ruleRow('○', '可重考次数：' + (e.allowRetake || 0) + ' 次' + (e.allowRetake ? '（成绩取最高分，见 DR-TASK-00）' : '')) +
          ruleRow('○', '出分方式：' + (e.scoreRelease === 'IMMEDIATE' ? '交卷后立即出分' : '教师手动发布')) +
          ruleRow('○', '时长：' + e.durationMinutes + ' 分钟（若开考较晚，以考试结束时间为准截断）') +
          ruleRow('○', '及格线：' + Math.round(e.passLineRate * 100) + '%') +
          ruleRow('○', '错题入库：' + (e.wrongToBook ? '是' : '否')) +
        '</div>' +
      '</div>' +
      '<div class="card card-pad">' +
        (notStarted
          ? '<div class="between wrap"><div>' +
              '<div class="bold mb8">距开考还有</div>' +
              '<div class="timer" data-countdown="' + startMs + '">' + R.fmtHMS(leftToStart) + '</div>' +
              '<div class="hint mt8">未开考时「开始考试」按钮置灰（W-07）</div>' +
            '</div>' +
            '<div class="col">' +
              '<label class="row small" style="cursor:pointer"><input type="checkbox" id="agreeRule" data-act="agree-rule">' +
                '<span>我已了解以上规则（DP-08）</span></label>' +
              '<button class="btn btn-primary" data-act="start-exam" data-id="' + e.id + '" disabled>开始考试</button>' +
            '</div>' +
          '</div>'
          : '<div class="row wrap">' +
              '<a class="btn btn-primary" href="#/exams/' + e.id + '/attempt/at_new">' + (e.myStatus === 'GRADED' ? '再考一次' : '开始考试') + '</a>' +
              '<span class="small muted">已开考，点击进入作答页</span>' +
            '</div>') +
      '</div>' +
      '<div class="mt16 small muted">当前时间：' + fmtDate(new Date(now).toISOString()) +
        '；开考时间：' + fmtDate(e.startAt) + '；结束时间：' + fmtDate(e.endAt) + '</div>' +
      '</div>';
    return html;
  }

  function ruleRow(ico, txt) {
    return '<div class="row" style="align-items:flex-start"><span class="muted">' + ico + '</span><span>' + esc(txt) + '</span></div>';
  }

  // ==================== P-13 考试作答页（7.11，最重） ====================
  function viewExamAttempt(examId, attemptId) {
    var e = exam(examId);
    if (!e) return viewNotFound();
    var A = global.APP.attempt;

    // 首次进入：初始化 attempt
    if (!A || A.examId !== examId) {
      global.APP.initAttempt(examId);
    }
    A = global.APP.attempt;

    var items = e.paperItems.map(q);
    var myAnswers = A.answers;
    var deadline = A.deadline;
    var remaining = R.remainingMs(deadline, nowSim());

    // 答题卡计数（8.4：已答 = 有非空答案；填空需全部空位非空才算已答，A-37）
    var answeredCount = 0, flaggedCount = 0;
    items.forEach(function (question, i) {
      if (isAnswered(question, myAnswers[question.id])) answeredCount++;
      if (A.flags[i]) flaggedCount++;
    });

    var html = '<div class="page" style="max-width:none">' +
      // XS 吸顶条（7.11 移动端）
      '<div class="exam-mobile-bar">' +
        '<span>第 <b id="mqIdx">' + (A.index + 1) + '</b>/' + items.length + ' 题</span>' +
        '<span class="t" id="mTimer" data-countdown="' + deadline + '">' + R.fmtHMS(remaining) + '</span>' +
        '<span class="save-state" id="mSaveState"></span>' +
        '<button class="btn btn-sm" data-act="toggle-sheet">答题卡</button>' +
        '<button class="btn btn-sm btn-danger" data-act="submit-exam">交卷</button>' +
      '</div>' +
      '<div class="exam-shell">' +
        // 左：答题卡（8.4）
        '<div class="exam-left" id="answerSheet">' +
          '<div class="card card-pad">' +
            '<div class="between mb8"><span class="bold small">答题卡</span>' +
              '<button class="btn btn-sm btn-ghost" data-act="toggle-sheet-close" style="display:none">收起</button></div>' +
            '<div class="sheet-grid">' +
              items.map(function (question, i) {
                var cls = 'sheet-cell';
                if (isAnswered(question, myAnswers[question.id])) cls += ' answered';
                if (A.flags[i]) cls += ' flagged';
                if (i === A.index) cls += ' current';
                return '<button class="' + cls + '" data-act="jump-q" data-i="' + i + '">' + (i + 1) + '</button>';
              }).join('') +
            '</div>' +
            '<div class="sheet-legend">' +
              '<span class="lg"><i class="sw"></i>未答</span>' +
              '<span class="lg"><i class="sw a"></i>已答</span>' +
              '<span class="lg"><span style="color:var(--c-flag)">⚑</span>标记</span>' +
            '</div>' +
            '<div class="small muted mb12">已答 <b>' + answeredCount + '</b> / 未答 <b>' + (items.length - answeredCount) + '</b> / 标记 <b>' + flaggedCount + '</b></div>' +
            '<button class="btn btn-danger btn-block" data-act="submit-exam">交卷</button>' +
          '</div>' +
        '</div>' +
        // 中：题干与作答区
        '<div class="exam-mid">' +
          '<div class="card card-pad mb12">' +
            '<div class="between mb12"><span class="small muted">第 ' + (A.index + 1) + ' / ' + items.length + ' 题</span>' +
              '<div class="row">' +
                '<button class="btn btn-sm" data-act="toggle-flag">' + (A.flags[A.index] ? '⚑ 已标记' : '⚐ 标记待查') + '</button>' +
              '</div></div>' +
            questionBlock(items[A.index], myAnswers[items[A.index].id], false, 'exam') +
          '</div>' +
          '<div class="card card-pad between">' +
            '<div class="row">' +
              '<button class="btn" data-act="exam-prev"' + (A.index === 0 ? ' disabled' : '') + '>上一题</button>' +
              '<button class="btn" data-act="exam-next"' + (A.index >= items.length - 1 ? ' disabled' : '') + '>下一题</button>' +
            '</div>' +
            '<div class="row">' +
              '<button class="btn" data-act="toggle-save-fail">演示：模拟保存失败</button>' +
              '<button class="btn" data-act="simulate-timeup">演示：倒计时归零</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        // 右：计时器 + 保存状态（C-05）
        '<div class="exam-right">' +
          '<div class="card card-pad center">' +
            '<div class="small muted mb8">剩余时间</div>' +
            '<div class="timer" id="examTimer" data-countdown="' + deadline + '">' + R.fmtHMS(remaining) + '</div>' +
            '<div class="hint mt8" id="timerHint">' + (remaining <= 300000 ? '即将结束' : '到时将自动交卷') + '</div>' +
          '</div>' +
          '<div class="card card-pad mt12">' +
            '<div class="small muted mb8">答案保存</div>' +
            '<div class="save-state ' + A.saveState + '" id="saveState">' + saveStateHtml(A.saveState) + '</div>' +
            '<button class="btn btn-sm btn-block mt12" data-act="retry-save">立即重试</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '</div>';
    return html;
  }

  function nowSim() { return global.APP.clockNow(); }

  function isAnswered(question, ans) {
    if (!ans) return false;
    if (question.type === 'BLANK') {
      var b = ans.blanks || [];
      for (var i = 0; i < b.length; i++) if (b[i] && String(b[i]).trim()) return false; // 需全部非空
      // 全部非空才算已答
      if (!b.length) return false;
      for (var j = 0; j < b.length; j++) if (!b[j] || !String(b[j]).trim()) return false;
      return true;
    }
    if (question.type === 'SHORT') return !!(ans.text && ans.text.trim());
    return (ans.selected || []).length > 0;
  }

  function saveStateHtml(s) {
    var map = {
      SAVED: ['✓', '已保存'],
      SAVING: ['', '保存中…'],
      PENDING: ['·', '待保存'],
      UNSYNCED: ['⟳', '未同步，正在重试'],
      ERROR: ['!', '保存失败，请检查网络'],
      OFFLINE: ['⊘', '网络已断开，答案已本地暂存']
    };
    var m = map[s] || map.SAVED;
    return (s === 'SAVING' ? '<span class="spinner"></span>' : '<span>' + m[0] + '</span>') +
      '<span>' + m[1] + '</span>';
  }

  // ==================== P-14 成绩单（7.12） ====================
  function viewExamResult(examId, attemptId) {
    var e = exam(examId);
    if (!e) return viewNotFound();

    // 成绩待发布占位（AC-EXAM-08 / 7.12 状态分支）
    if (e.scoreRelease === 'MANUAL' && e.myStatus === 'SUBMITTED_PENDING_RELEASE') {
      return '<div class="page">' +
        crumbs([{ text: '我的考试', href: '#/exams' }, { text: e.name }]) +
        '<div class="card card-pad center" style="padding:56px 20px">' +
          '<div style="font-size:44px;opacity:.4;margin-bottom:12px">◷</div>' +
          '<div class="bold mb8" style="font-size:17px">成绩待发布</div>' +
          '<div class="small muted mb20">你已于 ' + fmtDate(e.myAttempts[0].submittedAt) + ' 交卷，教师尚未发布成绩。</div>' +
          '<button class="btn" data-act="toast" data-msg="演示：已订阅成绩发布通知（站内信 EXAM_GRADED）">发布后将消息通知我</button>' +
          '<div class="mt20"><a class="btn btn-ghost btn-sm" href="#/exams">返回我的考试</a></div>' +
        '</div></div>';
    }

    var at = null;
    e.myAttempts.forEach(function (x) { if (x.id === attemptId) at = x; });
    if (!at) at = e.myAttempts[e.myAttempts.length - 1];

    // 判分：走 9.1 的 gradePaper，真实计算
    var items = e.paperItems.map(q);
    var graded = R.gradePaper(items, at.answers || {}, {});
    var useScore = at.score !== null ? at.score : graded.total;
    var full = at.fullScore || graded.fullScore;
    var pass = R.isPass(useScore, full, e.passLineRate);
    var onlyWrong = global.APP.onlyWrong;

    var html = '<div class="page">' +
      crumbs([{ text: '我的考试', href: '#/exams' }, { text: e.name }, { text: '成绩单' }]) +
      pageHead('成绩单 · ' + e.name, '本次为第 ' + (e.myAttempts.indexOf(at) + 1) + ' 次作答') +
      '<div class="card mb16"><div class="score-hero">' +
        '<div>' +
          '<div class="score-big">' + useScore + '<small>/ ' + full + '</small></div>' +
          '<div class="mt8">' +
            '<span class="badge ' + (pass ? 'green' : 'red') + '">' + (pass ? '及格' : '不及格') + '</span>' +
            (at.isLate ? '<span class="badge orange" style="margin-left:6px">超时提交</span>' : '') +
            (graded.hasManualGrading ? '<span class="badge orange" style="margin-left:6px">部分题目待批改</span>' : '') +
            (at.switchCount ? '<span class="badge gray" style="margin-left:6px">切屏 ' + at.switchCount + ' 次</span>' : '') +
          '</div>' +
        '</div>' +
        ring(useScore / full, pass) +
        '<div class="col small" style="gap:4px">' +
          '<div class="muted">用时 ' + at.usedMinutes + ' 分钟</div>' +
          '<div class="muted">交卷 ' + fmtDate(at.submittedAt) + '</div>' +
          '<div class="muted">及格线 ' + Math.round(e.passLineRate * 100) + '%（' + Math.round(full * e.passLineRate) + ' 分）</div>' +
          (e.myAttempts.length > 1 ? '<div class="muted tiny">共 ' + e.myAttempts.length + ' 次作答，成绩取最高分（DR-TASK-00）</div>' : '') +
        '</div>' +
      '</div></div>' +
      '<div class="card"><div class="card-head">逐题回顾' +
        '<div class="actions"><label class="row small" style="cursor:pointer;font-weight:400">' +
          '<input type="checkbox" ' + (onlyWrong ? 'checked' : '') + ' data-act="toggle-only-wrong"> 只看错题</label></div></div>' +
        '<div>';
    graded.perItem.forEach(function (item, i) {
      var g = item.grade;
      if (onlyWrong && g.isCorrect) return;
      var stateBadge = g.needsManualGrading
        ? '<span class="badge orange">待批改</span>'
        : (g.isCorrect ? '<span class="badge green">✓ 正确</span>' : '<span class="badge red">✗ 错误</span>');
      html += '<details class="qreview"' + (onlyWrong || !g.isCorrect ? ' open' : '') + '>' +
        '<summary><span class="no">' + (i + 1) + '</span>' +
          '<span class="stem">' + esc(item.q.stem) + '</span>' +
          stateBadge +
          '<span class="sc">' + (g.score === null ? '—' : g.score) + '/' + g.maxScore + '</span></summary>' +
        '<div class="bd">' + answerCompare(item.q, item.userAnswer, g) +
          '<div class="mt8"><b>解析：</b>' + esc(item.q.analysis || '暂无') + '</div>' +
        '</div></details>';
    });
    html += '</div></div>' +
      '<div class="row mt16">' +
        '<a class="btn btn-primary" href="#/practice/new">错题重练</a>' +
        (e.allowRetake > 0 ? '<a class="btn" href="#/exams/' + e.id + '">再考一次</a>' : '') +
        '<a class="btn btn-ghost" href="#/exams">返回我的考试</a>' +
      '</div></div>';
    return html;
  }

  function answerCompare(question, ua, g) {
    var html = '';
    if (question.type === 'BLANK') {
      var res = (g.detail && g.detail.blankResults) || [];
      html += res.map(function (r) {
        var ref = (question.blanks[r.no - 1] || {}).answers || [];
        return '<div class="ans-line"><span class="k">第 ' + r.no + ' 空</span>' +
          '我的答案 <span class="v ' + (r.ok ? 'ok' : 'bad') + '">' + (esc(r.given) || '（空）') + '</span>' +
          '，参考答案 <span class="v ok">' + esc(ref.join(' | ')) + '</span></div>';
      }).join('');
      return html;
    }
    if (question.type === 'SHORT') {
      return '<div class="ans-line"><span class="k">我的作答</span>' + esc(ua.text || '（空）') + '</div>' +
        '<div class="tiny muted">简答题需人工批改，不参与自动判分。</div>';
    }
    var mine = (ua.selected || []).join('') || '（空）';
    var corr = (question.correct || []).join('');
    var ok = (ua.selected || []).length && (ua.selected || []).slice().sort().join('') === (question.correct || []).slice().sort().join('');
    return '<div class="ans-line"><span class="k">我的答案</span><span class="v ' + (ok ? 'ok' : 'bad') + '">' + esc(mine) + '</span></div>' +
      '<div class="ans-line"><span class="k">正确答案</span><span class="v ok">' + esc(corr) + '</span></div>';
  }

  // ==================== P-15 群组概览（7.25） ====================
  function viewGroupOverview(gid) {
    var g = group(gid) || DB.groups[0];
    var role = DB.identities[global.APP.role];
    var isAdmin = role.groupRole === 'admin' || role.groupRole === 'owner';
    var isLeader = role.groupRole === 'leader';

    // 7.25 快捷卡：共 7 张，管理员 7 张全显，成员裁剪为 5 张（隐藏「成员」「分组」）
    var cards = [
      { ico: '▤', nm: '题库', n: g.bankCount, href: '#/g/' + g.id + '/banks', adminOnly: false },
      { ico: '▶', nm: '课件', n: g.coursewareCount, href: '#/g/' + g.id + '/coursewares', adminOnly: false },
      { ico: '◈', nm: '考试', n: 3, href: '#/g/' + g.id + '/exams', adminOnly: false },
      { ico: '☑', nm: '任务', n: g.activeTaskCount, href: '#/g/' + g.id + '/tasks', adminOnly: false },
      { ico: '⚇', nm: '成员', n: g.memberCount, href: '#/g/' + g.id + '/members', adminOnly: true },
      { ico: '⊞', nm: '分组', n: DB.teams.length, href: '#/g/' + g.id + '/teams', adminOnly: true },
      { ico: '★', nm: '评价', n: DB.evaluations.length, href: '#/g/' + g.id + '/evaluations', adminOnly: false }
    ];
    var visibleCards = isAdmin ? cards : cards.filter(function (c) { return !c.adminOnly; });

    var activeTasks = DB.tasks.filter(function (t) { return t.status === 'IN_PROGRESS'; });
    var upcoming = DB.exams.filter(function (e) { return e.status === 'PUBLISHED' || e.status === 'ONGOING'; })
      .filter(function (e) { return new Date(e.endAt).getTime() >= DB.NOW; }).slice(0, 3);

    var html = '<div class="page">' +
      '<div class="group-hero">' +
        '<div class="cover"></div>' +
        '<div class="body">' +
          '<div class="title-row">' +
            '<div class="logo">◈</div>' +
            '<div style="flex:1;min-width:0"><h2>' + esc(g.name) + '</h2>' +
              '<div class="small muted">' + esc(g.intro) + '</div></div>' +
            '<span class="badge blue">我的角色：' + esc(role.label) + '</span>' +
            (isAdmin ? '<a class="btn btn-sm btn-primary" href="#/g/' + g.id + '/exams/new">发起考试</a>' : '') +
          '</div>' +
          '<div class="stats">' +
            '<div class="s clickable" data-act="goto" data-href="#/g/' + g.id + '/members"><div class="n">' + g.memberCount + '</div><div class="l">成员</div></div>' +
            '<div class="s clickable" data-act="goto" data-href="#/g/' + g.id + '/banks"><div class="n">' + g.bankCount + '</div><div class="l">题库</div></div>' +
            '<div class="s clickable" data-act="goto" data-href="#/g/' + g.id + '/coursewares"><div class="n">' + g.coursewareCount + '</div><div class="l">课件</div></div>' +
            '<div class="s clickable" data-act="goto" data-href="#/g/' + g.id + '/tasks"><div class="n">' + g.activeTaskCount + '</div><div class="l">进行中任务</div></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="quickcards mb16">' +
        visibleCards.map(function (c) {
          return '<div class="quickcard" data-act="goto" data-href="' + c.href + '">' +
            '<div class="ico">' + c.ico + '</div><div class="nm">' + c.nm + '</div>' +
            '<div class="ct">' + c.n + '</div></div>';
        }).join('') +
      '</div>' +
      '<div class="grid g2">' +
        '<div class="card"><div class="card-head">进行中任务' +
          '<div class="actions"><a class="btn btn-sm btn-ghost" href="#/g/' + g.id + '/tasks">查看全部</a></div></div>' +
          '<div class="card-pad col">' +
            (activeTasks.length ? activeTasks.slice(0, 5).map(function (t) {
              var rate = R.completionRate(t.doneCount, t.totalCount);
              return '<div class="between">' +
                '<div style="min-width:0;flex:1"><div class="small bold">' + esc(t.title) + '</div>' +
                '<div class="rate-row mt8"><div class="bar"><i style="width:' + rate + '%"></i></div>' +
                '<span class="pct">' + rate + '%</span></div></div>' +
                '<a class="btn btn-sm" href="#/g/' + g.id + '/tasks/' + t.id + '">' + (isAdmin ? '查看' : '去完成') + '</a></div>';
            }).join('') : '<div class="small muted">当前没有进行中的任务</div>') +
          '</div></div>' +
        '<div class="card"><div class="card-head">近期考试' +
          '<div class="actions"><a class="btn btn-sm btn-ghost" href="#/g/' + g.id + '/exams">查看全部</a></div></div>' +
          '<div class="card-pad col">' +
            (upcoming.length ? upcoming.map(function (e) {
              return '<div class="between"><div style="min-width:0">' +
                '<div class="small bold">' + esc(e.name) + '</div>' +
                '<div class="tiny muted">' + fmtDate(e.startAt) + ' · ' + e.durationMinutes + ' 分钟</div></div>' +
                '<a class="btn btn-sm" href="#/g/' + g.id + '/exams">查看</a></div>';
            }).join('') : '<div class="small muted">近期没有安排考试</div>') +
          '</div></div>' +
      '</div>' +
      '<div class="mt16 card card-pad small muted">' +
        '<b>当前渲染说明（W-17 判据）：</b>角色 = ' + esc(role.label) + '，快捷卡显示 <b>' + visibleCards.length + ' 张</b>' +
        (isAdmin ? '（管理员 7 张全显）' : '（成员裁剪为 5 张，隐藏「成员」「分组」）') + '。' +
        '群组头 4 个统计数字均可点击跳转，且为服务端聚合值，前端不自行累加。' +
      '</div>' +
      '</div>';
    return html;
  }

  // ==================== P-16 成员管理/审批（7.13，W-16） ====================
  function viewMembers(gid) {
    var html = '<div class="page">' +
      pageHead('成员管理', '审批入组申请、调整角色、查看分组归属',
        '<button class="btn btn-primary" data-act="open-approval">待审批（' + DB.pendingJoin.length + '）</button>') +
      '<div class="card mb16"><div class="card-head">邀请码</div><div class="card-pad">' +
        '<div class="row wrap"><code class="mono" style="background:var(--c-bg);padding:6px 12px;border-radius:5px;font-size:13px">DEMO-2026-DS</code>' +
          '<button class="btn btn-sm" data-act="toast" data-msg="演示：邀请码已复制">复制</button>' +
          '<button class="btn btn-sm btn-danger" data-act="confirm-reset-invite">重置</button>' +
          '<span class="tiny muted">重置后旧码立即失效（需二次确认）</span></div>' +
      '</div></div>' +
      '<div class="card"><div class="card-head">成员（' + DB.members.length + '）</div>' +
        '<div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
        '<th>成员</th><th>角色</th><th>分组</th><th>最近活跃</th><th>操作</th></tr></thead><tbody>';
    DB.members.forEach(function (m) {
      var tm = DB.teams.filter(function (t) { return t.id === m.teamId; })[0];
      html += '<tr>' +
        '<td data-th="成员"><div class="row"><span class="avatar">' + esc(m.name[0]) + '</span>' + esc(m.name) + '</div></td>' +
        '<td data-th="角色"><span class="badge ' + (m.role === 'leader' ? 'orange' : 'gray') + '">' +
          (m.role === 'leader' ? '组长' : '成员') + '</span></td>' +
        '<td data-th="分组">' + (tm ? esc(tm.name) : '<span class="muted">未分组</span>') + '</td>' +
        '<td data-th="最近活跃" class="small muted">' + relTime(m.activeAt) + '</td>' +
        '<td data-th="操作"><button class="btn btn-sm" data-act="toast" data-msg="演示：可调整角色/移出群组（owner 才可转让群主）">管理</button></td>' +
        '</tr>';
    });
    html += '</tbody></table></div></div>' +
      '<div class="mt16 card card-pad small muted">' +
        '<b>W-16 走查要点：</b>点右上「待审批」→ 审批弹层含申请列表、批量通过/驳回，<b>驳回原因必填</b>；' +
        '待审批状态的成员看不到群组内容，审批通过后才可见。' +
      '</div></div>';
    return html;
  }

  // ==================== P-17 群组课件（7.26，W-18/W-19） ====================
  function viewCoursewares(gid, catFilter) {
    var role = DB.identities[global.APP.role];
    var isAdmin = role.groupRole === 'admin' || role.groupRole === 'owner';
    var list = DB.coursewares.filter(function (c) {
      return !catFilter || c.category === catFilter;
    });
    var html = '<div class="page">' +
      pageHead('群组课件', '左侧分类目录 · 右侧卡片列表；卡片右上角显示可见范围',
        (isAdmin ? '<button class="btn btn-primary" data-act="open-upload">上传课件</button>' : '') +
        (isAdmin ? '<button class="btn" data-act="toast" data-msg="演示：新建分类内联创建">新建分类</button>' : '')) +
      '<div class="grid" style="grid-template-columns:200px 1fr">' +
        '<div class="card card-pad"><div class="bold small mb8">分类目录</div><div class="cat-tree">' +
          '<div class="cat' + (!catFilter ? ' active' : '') + '" data-act="cw-cat" data-cat="">全部<span class="n">' + DB.coursewares.length + '</span></div>' +
          DB.cwCategories.map(function (c) {
            return '<div class="cat' + (catFilter === c.name ? ' active' : '') + '" data-act="cw-cat" data-cat="' + esc(c.name) + '">' +
              esc(c.name) + '<span class="n">' + c.count + '</span></div>';
          }).join('') +
        '</div></div>' +
        '<div>' +
          '<div class="row wrap mb12">' +
            '<input class="input" style="max-width:220px" placeholder="搜索课件名称">' +
            '<div class="row" style="margin-left:auto"><button class="btn btn-sm">卡片</button><button class="btn btn-sm btn-ghost">列表</button></div>' +
          '</div>' +
          (list.length ? '<div class="grid g-auto">' + list.map(function (c) {
            var badge = c.status === 'TRANSCODING' ? '<span class="badge orange">正在准备预览</span>'
              : c.status === 'TRANSCODE_FAILED' ? '<span class="badge gray">仅可下载</span>'
              : '<span class="badge green">可预览</span>';
            return '<div class="item-card cw-card' + (c.status === 'TRANSCODING' ? ' transcoding' : '') + '" data-act="goto" data-href="#/g/' + gid + '/coursewares/' + c.id + '">' +
              '<div class="thumb">' + cwIcon(c.type) +
                '<span class="scope-tag badge blue">' + esc(c.scopeLabel) + '</span></div>' +
              '<div class="bd"><div class="nm">' + esc(c.name) + '</div>' +
                '<div class="meta"><span>' + c.sizeMB + ' MB</span><span>' + esc(c.category) + '</span>' +
                '<span>浏览 ' + c.views + ' 人次</span></div>' +
                '<div class="mt8">' + badge + '</div></div>' +
              '</div>';
          }).join('') + '</div>'
            : emptyState('▶', '还没有课件', isAdmin ? '上传 PDF、Word、PPT、图片或音视频，成员可在可见范围内查看' : '暂无课件',
                isAdmin ? '<button class="btn btn-primary btn-sm" data-act="open-upload">上传课件</button>' : '')) +
        '</div>' +
      '</div>' +
      '<div class="mt16 card card-pad small muted">' +
        '<b>W-18 演示入口：</b>点「上传课件」可看到逐文件进度、属性表单（含可见范围三选一）；' +
        '「图的最短路径算法讲义.docx」演示<b>转码失败 → 仅可下载</b>；「拓扑排序动画.pptx」演示<b>转码中</b>。' +
      '</div></div>';
    return html;
  }

  function cwIcon(t) {
    var m = { pdf: '▤', pptx: '▣', ppt: '▣', docx: '▥', doc: '▥', xlsx: '▦', txt: '▪', png: '▨', jpg: '▨', mp4: '▶', mp3: '♪' };
    return m[t] || '▪';
  }

  // ==================== P-29 课件预览（7.21，W-19） ====================
  function viewCoursewarePreview(gid, cwid) {
    var c = cw(cwid);
    if (!c) return viewNotFound();
    var role = DB.identities[global.APP.role];

    // 可见范围校验：成员不在范围内 → 404 合并视图（不泄露课件名）
    if (role.groupRole === 'member') {
      if (c.scope === 'MEMBERS' && (c.scopeMemberIds || []).indexOf('u_me') === -1) {
        return viewNotFound('内容不存在或无权访问');
      }
      if (c.scope === 'TEAM' && !(c.scopeTeamIds || []).length) {
        return viewNotFound('内容不存在或无权访问');
      }
    }

    var html = '<div class="page" style="max-width:none">' +
      crumbs([{ text: '课件', href: '#/g/' + gid + '/coursewares' }, { text: c.name }]) +
      '<div class="between mb12 wrap">' +
        '<div><div class="bold" style="font-size:16px">' + esc(c.name) + '</div>' +
          '<div class="small muted mt4">' + c.type.toUpperCase() + ' · ' + c.sizeMB + ' MB · ' +
            '<span class="badge blue">' + esc(c.scopeLabel) + '</span></div></div>' +
        '<div class="row"><button class="btn" data-act="toast" data-msg="演示：开始下载">下载</button></div>' +
      '</div>';

    if (c.status === 'TRANSCODING') {
      html += '<div class="card card-pad center" style="padding:70px 20px">' +
        '<div class="skel" style="height:200px;max-width:480px;margin:0 auto 16px"></div>' +
        '<div class="bold mb8">正在准备预览</div><div class="small muted">预计 30 秒，可稍后刷新</div></div>';
    } else if (c.status === 'TRANSCODE_FAILED') {
      html += '<div class="card card-pad center" style="padding:70px 20px">' +
        '<div style="font-size:40px;opacity:.4;margin-bottom:12px">▥</div>' +
        '<div class="bold mb8">该格式暂时无法在线预览</div>' +
        '<div class="small muted mb20">' + esc(c.failReason || '请下载后使用本地应用打开') + '</div>' +
        '<button class="btn btn-primary" data-act="toast" data-msg="演示：开始下载 ' + esc(c.name) + '">下载文件</button>' +
        '<div class="tiny muted mt16">FR-CW-05：不可预览格式提供降级下载</div></div>';
    } else if (c.type === 'pdf') {
      html += '<div class="card" style="overflow:hidden">' +
        '<div class="between" style="padding:8px 12px;border-bottom:1px solid var(--c-border);background:#fafbfc">' +
          '<div class="row small"><button class="btn btn-sm">←</button>' +
            '<span>第 <b id="pdfPage">3</b> / 42 页</span><button class="btn btn-sm">→</button>' +
            '<select class="select" style="width:auto;padding:3px 8px;font-size:12px"><option>100%</option><option>150%</option><option>200%</option></select></div>' +
          '<div class="row small"><button class="btn btn-sm">全屏</button></div></div>' +
        '<div style="height:420px;background:#eef1f6;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px">' +
          '<div style="font-size:44px;opacity:.35">▤</div>' +
          '<div class="small muted">PDF 内嵌渲染区（演示占位）</div>' +
          '<div class="tiny muted">翻页 / 页码跳转 / 缩放 50%–300% / 全屏 / 文本选择（C-07）</div>' +
        '</div></div>';
    } else if (c.type === 'mp4') {
      html += '<div class="card" style="overflow:hidden">' +
        '<div style="height:380px;background:#1b212c;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;color:#8b93a1">' +
          '<div style="font-size:48px">▶</div><div class="small">视频播放区（演示占位）</div></div>' +
        '<div class="between" style="padding:10px 14px;border-top:1px solid var(--c-border)">' +
          '<div class="row"><button class="btn btn-sm">▶</button><span class="small mono">00:12 / 32:08</span></div>' +
          '<div class="row small"><span class="muted">音量</span><span class="badge gray">倍速 1.0x（P1）</span><button class="btn btn-sm">全屏</button></div>' +
        '</div></div>';
    } else {
      html += '<div class="card card-pad center" style="padding:60px 20px">' +
        '<div style="font-size:56px;opacity:.35">▨</div>' +
        '<div class="small muted mt12">图片预览区（演示占位）· 适配宽度 / 原尺寸 / 缩放 / 同分类切换</div></div>';
    }

    // 学习统计（7.21 / 9.4 STUDY 模式 A）
    html += '<div class="card card-pad mt16">' +
      '<div class="between wrap"><div>' +
        '<div class="small bold mb8">学习统计</div>' +
        '<div class="small muted">累计学习时长 <b id="cwSeconds">' + Math.floor(c.totalSeconds / 60) + '</b> 分钟 · ' +
          '进度 <b>' + Math.round(c.progressRate * 100) + '%</b> · 浏览 ' + c.views + ' 人次</div>' +
        '<div class="tiny muted mt8">每 30 秒心跳累加 total_seconds；progress_rate 由翻页比例或播放进度估算；离开时补一次心跳（7.21）</div>' +
      '</div>' +
      '<button class="btn btn-sm" data-act="heartbeat">演示：模拟 30 秒心跳</button></div>' +
      '</div></div>';
    return html;
  }

  // ==================== P-18 群组考试列表 / 发起考试（7.14 + 6.5） ====================
  function viewGroupExams(gid, tab) {
    var html = '<div class="page">' +
      pageHead('考试管理', '草稿 / 已发布 / 进行中 / 已结束',
        '<a class="btn btn-primary" href="#/g/' + gid + '/exams/new">发起考试</a>') +
      '<div class="tabs">' +
        ['全部', '草稿', '已发布', '进行中', '已结束'].map(function (t, i) {
          return '<button class="tab' + (i === 0 ? ' active' : '') + '">' + t + '</button>';
        }).join('') +
      '</div>' +
      '<div class="card"><div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
      '<th>考试名称</th><th>状态</th><th>时间</th><th class="num">时长</th><th class="num">参考数</th>' +
      '<th class="num">已交数</th><th class="num">平均分</th><th>操作</th></tr></thead><tbody>';
    DB.exams.forEach(function (e) {
      var stMap = { DRAFT: ['gray', '草稿'], PUBLISHED: ['blue', '已发布'], ONGOING: ['blue', '进行中'], ENDED: ['gray', '已结束'] };
      var sm = stMap[e.status] || ['gray', e.status];
      html += '<tr>' +
        '<td data-th="考试名称" class="bold">' + esc(e.name) + '</td>' +
        '<td data-th="状态"><span class="badge ' + sm[0] + '">' + sm[1] + '</span></td>' +
        '<td data-th="时间" class="small muted">' + (e.startAt ? fmtDateShort(e.startAt) + ' — ' + fmtDateShort(e.endAt) : '未设置') + '</td>' +
        '<td data-th="时长" class="num">' + e.durationMinutes + ' 分</td>' +
        '<td data-th="参考数" class="num">' + e.candidateCount + '</td>' +
        '<td data-th="已交数" class="num">' + e.submittedCount + '</td>' +
        '<td data-th="平均分" class="num">' + (e.avgScore === null ? '—' : e.avgScore) + '</td>' +
        '<td data-th="操作">' +
          (e.status === 'DRAFT' ? '<button class="btn btn-sm" data-act="toast" data-msg="演示：继续编辑草稿">编辑</button>'
            : '<button class="btn btn-sm" data-act="open-grades" data-id="' + e.id + '">成绩管理</button>') +
          ' <button class="btn btn-sm" data-act="toast" data-msg="演示：P1 功能，复制为新考试">复制</button></td>' +
        '</tr>';
    });
    html += '</tbody></table></div></div>' +
      '<div class="mt16 card card-pad small muted">' +
        '<b>W-14 演示入口：</b>点「成绩管理」可看到学员成绩表，其分数口径取 <code>computeEffectiveScore</code>（多 attempt 取最高分）；' +
        '分母排除 <code>exam_candidate.source=\'USER\'</code> 的试考行。' +
      '</div></div>';
    return html;
  }

  // 发起考试向导（6.5 F5 四步）
  function viewExamWizard(gid) {
    var st = global.APP.wizard;
    var steps = ['基本信息', '选题库与组卷', '规则配置', '范围与发布'];
    var html = '<div class="page">' +
      crumbs([{ text: '考试管理', href: '#/g/' + gid + '/exams' }, { text: '发起考试' }]) +
      pageHead('发起考试', '4 步向导：基本信息 → 选题库与组卷 → 规则配置 → 范围与发布') +
      '<div class="steps">' +
        steps.map(function (s, i) {
          var n = i + 1;
          var cls = st.step === n ? 'active' : (st.step > n ? 'done' : '');
          return '<div class="step ' + cls + '"><span class="num">' + (st.step > n ? '✓' : n) + '</span><span class="lbl">' + s + '</span></div>' +
            (i < steps.length - 1 ? '<div class="line ' + (st.step > n ? 'done' : '') + '"></div>' : '');
        }).join('') +
      '</div>';

    if (st.step === 1) {
      html += '<div class="card card-pad">' +
        '<div class="field"><label>考试名称<span class="req">*</span></label>' +
          '<input class="input" value="' + esc(st.name) + '" data-act="wiz-name" placeholder="如：数据结构 第 3 章单元测">' +
          '<div class="hint">同名允许（同群组不强制唯一，A-32）</div></div>' +
        '<div class="field"><label>考试说明</label><textarea class="textarea" placeholder="选填，学员在考试详情页可见"></textarea></div>' +
        '<label class="row small" style="cursor:pointer"><input type="checkbox" checked> 立即生成草稿（不发布）</label>' +
      '</div>';
    } else if (st.step === 2) {
      html += examWizardStep2(gid, st);
    } else if (st.step === 3) {
      html += '<div class="card card-pad"><div class="grid g2">' +
        '<div class="field"><label>开考时间</label><input class="input" type="datetime-local" value="2026-12-10T09:00"></div>' +
        '<div class="field"><label>结束时间</label><input class="input" type="datetime-local" value="2026-12-10T11:00"></div>' +
        '<div class="field"><label>时长（分钟）</label><input class="input" type="number" value="' + st.duration + '" data-act="wiz-duration">' +
          '<div class="hint">server_deadline = min(startedAt + 时长, endAt)</div></div>' +
        '<div class="field"><label>允许重考次数</label><input class="input" type="number" value="1"></div>' +
        '<div class="field"><label>出分方式</label><select class="select"><option>交卷后立即出分</option><option>考试结束后出分</option><option>教师手动发布</option></select></div>' +
        '<div class="field"><label>及格线</label><input class="input" type="number" value="60" placeholder="百分比"><div class="hint">默认 60%（A-15）</div></div>' +
        '</div><div class="col small">' +
          '<label class="row" style="cursor:pointer"><input type="checkbox" checked> 题目乱序</label>' +
          '<label class="row" style="cursor:pointer"><input type="checkbox" checked> 选项乱序</label>' +
          '<label class="row" style="cursor:pointer"><input type="checkbox" checked> 错题入库（wrong_to_book）</label>' +
          '<label class="row" style="cursor:pointer"><input type="checkbox" checked> 记录切屏次数（仅提示，不判作弊）</label>' +
        '</div></div>';
    } else {
      html += '<div class="card card-pad">' +
        '<div class="field"><label>参考范围</label>' +
          '<div class="row wrap">' +
            '<label class="badge blue" style="cursor:pointer;padding:6px 12px"><input type="radio" name="scope" checked style="margin-right:5px">全员</label>' +
            '<label class="badge gray" style="cursor:pointer;padding:6px 12px"><input type="radio" name="scope" style="margin-right:5px">分组</label>' +
            '<label class="badge gray" style="cursor:pointer;padding:6px 12px"><input type="radio" name="scope" style="margin-right:5px">指定成员</label>' +
          '</div>' +
          '<div class="hint mt8">切换为「分组」或「指定成员」时需要明细勾选（复用 C-08 成员选择器）</div>' +
        '</div>' +
        '<div class="card card-pad" style="background:var(--c-primary-weak);border-color:#cfe0fd">' +
          '<div class="small"><b>预计 38 人参考</b>（已去重）· 发布后将发送站内信通知</div></div>' +
        '<div class="mt16"><div class="small bold mb8">试卷预览</div>' +
          '<div class="card card-pad small muted">共 ' + st.totalQ + ' 题 / 满分 ' + st.totalScore + ' 分 · ' +
            '单选 ' + st.quota.SINGLE.n + ' · 多选 ' + st.quota.MULTIPLE.n + ' · 判断 ' + st.quota.JUDGE.n +
            ' · 填空 ' + st.quota.BLANK.n + ' · 简答 ' + st.quota.SHORT.n + '</div></div>' +
      '</div>';
    }

    var canNext = wizardCanNext(st);
    html += '<div class="card card-pad between mt16" style="position:sticky;bottom:0">' +
      '<button class="btn" data-act="wiz-prev"' + (st.step === 1 ? ' disabled' : '') + '>上一步</button>' +
      '<div class="row">' +
        '<button class="btn" data-act="toast" data-msg="演示：草稿已保存（exam.status=DRAFT）">保存草稿</button>' +
        (st.step < 4
          ? '<button class="btn btn-primary" data-act="wiz-next"' + (canNext ? '' : ' disabled') + '>下一步</button>'
          : '<button class="btn btn-primary" data-act="wiz-publish">发布</button>') +
      '</div>' +
    '</div>' +
    '<div class="mt12" id="wizBlock">' + wizardBlockReason(st) + '</div>' +
    '</div>';
    return html;
  }

  // 6.5 步骤 2：题库选择 + 组卷配额表（8.6 C-06）
  function examWizardStep2(gid, st) {
    var groupBanks = DB.banks.filter(function (b) { return b.source === 'GROUP' && b.groupId === gid; });
    var selected = st.selectedBanks;
    var html = '<div class="card card-pad mb16">' +
      '<div class="field"><label>选择题库（1–3 个群组题库）<span class="req">*</span></label>' +
        groupBanks.map(function (b) {
          var on = selected.indexOf(b.id) !== -1;
          return '<label class="row" style="cursor:pointer;padding:6px 0">' +
            '<input type="checkbox" ' + (on ? 'checked' : '') + ' data-act="wiz-pick-bank" data-id="' + b.id + '">' +
            '<span>' + esc(b.name) + '</span><span class="muted tiny">' + b.qCount + ' 题</span></label>';
        }).join('') +
        '<div class="hint">已选 ' + selected.length + ' 个，上限 3 个。题库数 > 3 会阻断发布并返回 EC-EXAM-001 变体「最多选择 3 个题库」。</div>' +
      '</div>' +
      '<div class="row mb12"><span class="small bold">组卷方式</span>' +
        '<div class="pill-row"><label class="badge blue" style="padding:5px 12px;cursor:pointer"><input type="radio" name="way" checked style="margin-right:4px">规则抽题</label>' +
        '<label class="badge gray" style="padding:5px 12px;cursor:pointer"><input type="radio" name="way" style="margin-right:4px">手动选题</label></div></div>' +
    '</div>';

    // 8.6 配额表
    var avail = {};
    ['SINGLE', 'MULTIPLE', 'JUDGE', 'BLANK', 'SHORT'].forEach(function (t) { avail[t] = 0; });
    if (selected.length) {
      // 「可用题量」口径（L-2）：所选全部题库中同时满足题型条件的题目总数；跨库同题面不去重
      selected.forEach(function (bid) {
        var b = bank(bid);
        if (!b) return;
        Object.keys(b.dist || {}).forEach(function (t) {
          avail[t] = (avail[t] || 0) + b.dist[t];
        });
      });
    }

    var rows = ['SINGLE', 'MULTIPLE', 'JUDGE', 'BLANK', 'SHORT'];
    html += '<div class="card"><div class="card-head">组卷配额表（C-06）</div>' +
      '<div class="table-wrap"><table class="tbl quota-tbl">' +
      '<thead><tr><th>题型</th><th style="width:96px">数量</th><th style="width:96px">单题分值</th>' +
      '<th style="width:110px">难度</th><th style="width:120px">章节范围</th><th style="width:88px">可用题量</th>' +
      '<th style="width:88px">小计</th></tr></thead><tbody>';
    rows.forEach(function (t) {
      var row = st.quota[t];
      var over = row.n > avail[t];
      var sub = row.n * row.score;
      html += '<tr class="' + (over ? 'bad' : '') + '">' +
        '<td>' + typeBadge(t) + '</td>' +
        '<td><input class="input" type="number" min="0" value="' + row.n + '" data-act="quota-n" data-t="' + t + '"></td>' +
        '<td><input class="input" type="number" min="0" step="0.5" value="' + row.score + '" data-act="quota-s" data-t="' + t + '"></td>' +
        '<td><select class="select" style="padding:4px 6px;font-size:12px"><option>不限</option><option>易</option><option>中</option><option>难</option></select></td>' +
        '<td><select class="select" style="padding:4px 6px;font-size:12px"><option>不限</option><option>第 1 章</option><option>第 2 章</option><option>第 3 章</option></select></td>' +
        '<td class="num ' + (over ? 'red-text bold' : '') + '">' + (selected.length ? avail[t] : '—') + '</td>' +
        '<td class="num">' + sub + '</td>' +
        '</tr>';
      if (over) {
        html += '<tr class="bad"><td colspan="7" class="small red-text">' +
          '可用仅 ' + avail[t] + ' 题，需减少 ' + (row.n - avail[t]) + ' 题（该行红框，下一步禁用）</td></tr>';
      }
    });
    html += '</tbody></table></div>';

    // 吸底汇总条
    var totalQ = 0, totalScore = 0;
    rows.forEach(function (t) { totalQ += st.quota[t].n; totalScore += st.quota[t].n * st.quota[t].score; });
    var badCount = 0;
    rows.forEach(function (t) { if (st.quota[t].n > avail[t]) badCount++; });
    html += '<div class="sticky-summary' + (badCount ? ' bad' : '') + '">' +
      '<span class="sm">总题量 <b>' + totalQ + '</b></span>' +
      '<span class="sm">总分 <b>' + totalScore + '</b></span>' +
      '<span class="sm">各题型：' + rows.map(function (t) { return TYPE_LABEL[t] + ' ' + st.quota[t].n; }).join(' / ') + '</span>' +
      (badCount ? '<span class="sm red-text bold">有 ' + badCount + ' 处配置需修正</span>' : '') +
      '</div>';
    html += '</div>';
    return html;
  }

  function wizardCanNext(st) {
    if (st.step === 1) return !!st.name.trim();
    if (st.step === 2) {
      if (!st.selectedBanks.length || st.selectedBanks.length > 3) return false;
      var totalQ = 0;
      var avail = {};
      ['SINGLE', 'MULTIPLE', 'JUDGE', 'BLANK', 'SHORT'].forEach(function (t) { avail[t] = 0; });
      st.selectedBanks.forEach(function (bid) {
        var b = bank(bid);
        if (!b) return;
        Object.keys(b.dist || {}).forEach(function (t) { avail[t] = (avail[t] || 0) + b.dist[t]; });
      });
      for (var t in st.quota) {
        if (st.quota[t].n > (avail[t] || 0)) return false;
        totalQ += st.quota[t].n;
      }
      if (totalQ === 0) return false;
      st.totalQ = totalQ;
      var ts = 0;
      for (var k in st.quota) ts += st.quota[k].n * st.quota[k].score;
      st.totalScore = ts;
      return true;
    }
    return true;
  }

  function wizardBlockReason(st) {
    if (st.step === 2) {
      if (!st.selectedBanks.length) {
        return '<div class="card card-pad" style="background:var(--c-warn-weak);border-color:#f0d9a8">' +
          '<div class="small" style="color:#8a5a00">至少选择 1 个群组题库。若该群组还没有题库，请先<a href="#/g/g_ds2026/banks">创建或引用</a>。</div></div>';
      }
      if (st.selectedBanks.length > 3) {
        return '<div class="card card-pad" style="background:var(--c-danger-weak);border-color:#f3c3c3">' +
          '<div class="small" style="color:#a02525"><b>红字阻断：</b>最多选择 3 个题库（当前 ' + st.selectedBanks.length + ' 个），返回 EC-EXAM-001 变体。</div></div>';
      }
    }
    return '';
  }

  // 成绩管理（7.14）
  function viewGrades(examId) {
    var e = exam(examId);
    if (!e) return viewNotFound();
    var rows = [
      { name: '陈嘉禾', team: 'A 组', attempts: 2, status: '已出分', used: 44, submittedAt: daysAgo(5), scores: [21, 28] },
      { name: '周雨桐', team: 'A 组', attempts: 1, status: '已出分', used: 51, submittedAt: daysAgo(6), scores: [25] },
      { name: '许一鸣', team: 'B 组', attempts: 3, status: '已出分', used: 47, submittedAt: daysAgo(5), scores: [19, 24, 22] },
      { name: '罗思远', team: 'B 组', attempts: 0, status: '未参加', used: null, submittedAt: null, scores: [] },
      { name: '顾清和', team: 'C 组', attempts: 1, status: '已出分', used: 58, submittedAt: daysAgo(6), scores: [16] }
    ];
    var html = '<div class="page">' +
      crumbs([{ text: '考试管理', href: '#/g/g_ds2026/exams' }, { text: e.name }, { text: '成绩管理' }]) +
      pageHead('成绩管理 · ' + e.name, '分数取 computeEffectiveScore（多 attempt 取最高分、同分取最早、VOID 排除）',
        '<button class="btn" data-act="toast" data-msg="演示：导出 xlsx">导出</button>') +
      '<div class="grid g4 mb16">' +
        '<div class="card stat"><div class="k">参考人数（排除试考）</div><div class="v">' + e.candidateCount + '</div></div>' +
        '<div class="card stat"><div class="k">已交卷</div><div class="v">' + e.submittedCount + '</div></div>' +
        '<div class="card stat"><div class="k">交卷率</div><div class="v">' + Math.round(e.submittedCount / e.candidateCount * 100) + '<small>%</small></div></div>' +
        '<div class="card stat"><div class="k">平均分</div><div class="v">' + (e.avgScore === null ? '—' : e.avgScore) + '</div></div>' +
      '</div>' +
      '<div class="card"><div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
      '<th>昵称</th><th>分组</th><th class="num">作答次数</th><th class="num">最高分</th><th>状态</th>' +
      '<th class="num">用时</th><th>交卷时间</th><th>操作</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var eff = R.computeEffectiveScore(r.scores.map(function (s, i) {
        return { id: 'a' + i, score: s, status: 'SUBMITTED', submittedAt: daysAgo(6 - i) };
      }));
      html += '<tr>' +
        '<td data-th="昵称"><div class="row"><span class="avatar">' + esc(r.name[0]) + '</span>' + esc(r.name) + '</div></td>' +
        '<td data-th="分组">' + esc(r.team) + '</td>' +
        '<td data-th="作答次数" class="num">' + r.attempts + '</td>' +
        '<td data-th="最高分" class="num bold ' + (eff && eff.score >= 25 ? 'green-text' : '') + '">' + (eff ? eff.score : '—') + '</td>' +
        '<td data-th="状态"><span class="badge ' + (r.status === '已出分' ? 'green' : 'gray') + '">' + r.status + '</span></td>' +
        '<td data-th="用时" class="num small">' + (r.used ? r.used + ' 分' : '—') + '</td>' +
        '<td data-th="交卷时间" class="small muted">' + (r.submittedAt ? fmtDateShort(r.submittedAt) : '—') + '</td>' +
        '<td data-th="操作"><button class="btn btn-sm" data-act="toast" data-msg="演示：查看该学员逐题作答">查看</button></td>' +
        '</tr>';
    });
    html += '</tbody></table></div></div>' +
      '<div class="mt16 card card-pad small muted">' +
        '「作答次数」为信息列，<b>不影响计分</b>；「最高分」列与 P-14 分数卡、P-30 统计卡、9.4 EXAM 任务判定四处同口径（DR-TASK-00），' +
        '不得取「最新一次」或「第一次」。' +
      '</div></div>';
    return html;
  }

  // ==================== P-19 / P-20 任务（7.15） ====================
  function viewTasks(gid) {
    var html = '<div class="page">' +
      pageHead('任务', '完成率进度条 + 细分 tooltip（已完成/进行中/逾期）',
        '<button class="btn btn-primary" data-act="toast" data-msg="演示：新建任务抽屉 3 步（类型 → 配置 → 对象）">新建任务</button>') +
      '<div class="tabs">' +
        ['全部', '刷题', '考试', '学习', '已截止'].map(function (t, i) {
          return '<button class="tab' + (i === 0 ? ' active' : '') + '">' + t + '</button>';
        }).join('') +
      '</div><div class="col">';
    DB.tasks.forEach(function (t) {
      var rate = R.completionRate(t.doneCount, t.totalCount);
      html += '<div class="item-card">' +
        '<div class="top"><div style="flex:1">' +
          '<div class="ttl">' + esc(t.title) + '</div>' +
          '<div class="meta mt8"><span class="badge gray">' + esc(t.typeLabel) + '</span>' +
            '<span>' + esc(t.assignScope) + '</span>' +
            '<span>截止 ' + fmtDate(t.endAt) + '</span></div>' +
        '</div>' + statusBadge(t.status) + '</div>' +
        '<div class="rate-row mt12" title="已完成 ' + t.doneCount + ' / 进行中 ' + t.inProgressCount +
          ' / 未开始 ' + t.notStartedCount + ' / 逾期 ' + t.overdueCount + '">' +
          '<div class="bar ' + (rate >= 80 ? 'green' : rate >= 50 ? '' : 'orange') + '"><i style="width:' + rate + '%"></i></div>' +
          '<span class="pct">' + rate + '%</span></div>' +
        '<div class="tiny muted mt4">已完成 ' + t.doneCount + ' · 进行中 ' + t.inProgressCount +
          ' · 未开始 ' + t.notStartedCount + ' · 逾期 <span class="red-text">' + t.overdueCount + '</span></div>' +
        '<div class="foot"><a class="btn btn-sm" href="#/g/' + gid + '/tasks/' + t.id + '">查看详情</a></div>' +
        '</div>';
    });
    return html + '</div></div>';
  }

  function viewTaskDetail(gid, taskId) {
    var t = task(taskId);
    if (!t) return viewNotFound();
    var role = DB.identities[global.APP.role];
    var isAdmin = role.groupRole === 'admin' || role.groupRole === 'owner';
    var isLeader = role.groupRole === 'leader';
    var rate = R.completionRate(t.doneCount, t.totalCount);
    var onlyUnfinished = global.APP.onlyUnfinished;
    var viewBy = global.APP.taskViewBy;   // member / team

    var members = onlyUnfinished ? t.members.filter(function (m) { return m.status !== 'DONE'; }) : t.members;

    var html = '<div class="page">' +
      crumbs([{ text: '任务', href: '#/g/' + gid + '/tasks' }, { text: t.title }]) +
      pageHead(t.title, esc(t.typeLabel) + ' · ' + esc(t.assignScope) + ' · 截止 ' + fmtDate(t.endAt), '') +
      // 统计卡 4 数字（7.15 P-20）
      '<div class="grid g4 mb16">' +
        '<div class="card stat"><div class="k">应完成</div><div class="v">' + t.totalCount + '<small>人</small></div></div>' +
        '<div class="card stat"><div class="k">已完成</div><div class="v green-text">' + t.doneCount + '<small>人</small></div></div>' +
        '<div class="card stat"><div class="k">进行中</div><div class="v">' + t.inProgressCount + '<small>人</small></div></div>' +
        '<div class="card stat"><div class="k">逾期</div><div class="v red-text">' + t.overdueCount + '<small>人</small></div></div>' +
      '</div>' +
      '<div class="card card-pad mb16">' +
        '<div class="between mb8"><span class="small bold">完成率</span><span class="small muted">' + rate + '%</span></div>' +
        '<div class="bar ' + (rate >= 80 ? 'green' : rate >= 50 ? '' : 'orange') + '" style="height:10px"><i style="width:' + rate + '%"></i></div>' +
        '<div class="hint mt8">顶部提示：完成状态由系统自动计算（9.4 evaluateAssignment，幂等重算）</div>' +
      '</div>' +
      '<div class="card"><div class="card-head">完成情况' +
        '<div class="actions">' +
          '<label class="row small" style="cursor:pointer;font-weight:400"><input type="checkbox" ' +
            (onlyUnfinished ? 'checked' : '') + ' data-act="toggle-unfinished"> 仅未完成</label>' +
          '<div class="pill-row" style="margin-left:8px">' +
            '<button class="btn btn-sm ' + (viewBy === 'member' ? 'btn-primary' : '') + '" data-act="task-view" data-v="member">按成员</button>' +
            '<button class="btn btn-sm ' + (viewBy === 'team' ? 'btn-primary' : '') + '" data-act="task-view" data-v="team">按分组</button>' +
          '</div>' +
        '</div></div>';
    if (viewBy === 'team') {
      html += '<div class="card-pad col">' +
        t.byTeam.map(function (tm) {
          var r = R.completionRate(tm.done, tm.total);
          return '<details' + (r < 80 ? ' open' : '') + '><summary style="cursor:pointer;padding:8px 0">' +
            '<span class="bold small">' + esc(tm.teamName) + '</span>' +
            '<span class="muted small" style="margin-left:10px">' + tm.done + '/' + tm.total + ' 已完成</span>' +
            '<span class="badge ' + (r >= 80 ? 'green' : 'orange') + '" style="margin-left:8px">' + r + '%</span>' +
            '</summary><div style="padding:6px 0 12px 16px" class="col">' +
            t.members.filter(function (m) { return m.teamId === tm.teamId; })
              .filter(function (m) { return !onlyUnfinished || m.status !== 'DONE'; })
              .map(function (m) { return memberRow(m, isAdmin, isLeader); }).join('') +
            '</div></details>';
        }).join('') +
      '</div>';
    } else {
      html += '<div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
        '<th>成员</th><th>分组</th><th>状态</th><th>进度</th><th>操作</th></tr></thead><tbody>' +
        (members.length ? members.map(function (m) {
          return '<tr><td data-th="成员"><div class="row"><span class="avatar">' + esc(m.name[0]) + '</span>' + esc(m.name) + '</div></td>' +
            '<td data-th="分组">' + esc(m.teamName) + '</td>' +
            '<td data-th="状态">' + statusBadge(m.status) + '</td>' +
            '<td data-th="进度" class="small">' + esc(m.progress) + '</td>' +
            '<td data-th="操作">' + (isAdmin || isLeader
              ? '<button class="btn btn-sm" data-act="urge" data-u="' + m.userId + '">催办</button>' : '—') + '</td></tr>';
        }).join('') : '<tr><td colspan="5" class="center muted" style="padding:28px">当前筛选下没有成员</td></tr>') +
        '</tbody></table></div>';
    }
    html += '</div>';

    // 催办上限（W-12：4 次时按钮置灰并提示上限）
    var urgeCount = global.APP.urgeCount;
    html += '<div class="card card-pad mt16">' +
      '<div class="between wrap"><div class="small muted">' +
        '本任务今日已催办 <b>' + urgeCount + '</b> 次（上限 3 次，第 4 次按钮置灰）' +
        (isLeader ? '；组长仅能催办本组成员' : '') +
      '</div>' +
      '<button class="btn btn-sm" data-act="urge-batch"' + (urgeCount >= 3 ? ' disabled' : '') + '>批量催办</button></div>' +
      '</div>' +
      '</div>';
    return html;
  }

  function memberRow(m, isAdmin, isLeader) {
    return '<div class="between" style="padding:4px 0"><div class="row small">' +
      '<span class="avatar" style="width:22px;height:22px;font-size:11px">' + esc(m.name[0]) + '</span>' +
      esc(m.name) + statusBadge(m.status) + '</div>' +
      '<div class="row">' +
        '<span class="tiny muted">' + esc(m.progress) + '</span>' +
        (isAdmin || isLeader ? '<button class="btn btn-sm" data-act="urge" data-u="' + m.userId + '">催办</button>' : '') +
      '</div></div>';
  }

  // ==================== P-21 分组管理（7.16，W-22/W-23） ====================
  function viewTeams(gid) {
    var role = DB.identities[global.APP.role];
    var isAdmin = role.groupRole === 'admin' || role.groupRole === 'owner';
    var isLeader = role.groupRole === 'leader';
    // W-23：组长只渲染本组
    var leaderTeamId = isLeader ? DB.teams[0].id : null;
    var teams = (isAdmin || !isLeader) ? DB.teams : DB.teams.filter(function (t) { return t.id === leaderTeamId; });

    var html = '<div class="page">' +
      pageHead('分组管理', '拖拽成员入组；同组唯一，跨组时弹出确认',
        '<button class="btn btn-primary" data-act="toast" data-msg="演示：新建分组">新建分组</button>' +
        '<button class="btn" data-act="open-batch-import">粘贴批量导入</button>') +
      (isLeader ? '<div class="card card-pad mb16" style="background:var(--c-warn-weak);border-color:#f0d9a8">' +
        '<div class="small" style="color:#8a5a00"><b>组长视角（W-23）：</b>只渲染本组（' +
        esc(teams[0] ? teams[0].name : '') + '），无法看到其他分组；派发任务时仅能选本组。</div></div>' : '') +
      '<div class="team-grid">';
    teams.forEach(function (t) {
      var leader = DB.members.filter(function (m) { return m.id === t.leaderId; })[0];
      html += '<div class="card team-card" data-team="' + t.id + '">' +
        '<div class="hd"><span class="bold small">' + esc(t.name) + '</span>' +
          '<span class="badge gray">' + t.memberIds.length + ' 人</span>' +
          '<span class="badge orange" style="margin-left:auto">组长 ' + esc(leader ? leader.name : '未指定') + '</span></div>' +
        '<div class="bd" data-drop="' + t.id + '">' +
          t.memberIds.map(function (mid) {
            var m = DB.members.filter(function (x) { return x.id === mid; })[0];
            if (!m) return '';
            return '<div class="member-chip" draggable="' + (isAdmin ? 'true' : 'false') + '" data-member="' + m.id + '" data-from="' + t.id + '">' +
              '<span class="avatar" style="width:20px;height:20px;font-size:10px">' + esc(m.name[0]) + '</span>' +
              esc(m.name) +
              (m.id === t.leaderId ? '<span class="leader-tag">组长</span>' : '') +
              '</div>';
          }).join('') +
          '<div class="tiny muted center" style="padding:8px 0">拖拽成员到此处</div>' +
        '</div>' +
        '<div class="hd" style="border-top:1px solid var(--c-border);border-bottom:none">' +
          '<button class="btn btn-sm" data-act="pick-leader" data-team="' + t.id + '">指定组长</button>' +
        '</div>' +
      '</div>';
    });
    html += '</div>' +
      '<div class="mt16 card card-pad small muted">' +
        '<b>W-22 走查要点：</b>把成员从一个组拖到另一个组时，会弹出<b>跨组确认</b>；' +
        '「指定组长」的选择器只列本组成员。' +
      '</div></div>';
    return html;
  }

  // ==================== P-22 群组评价（7.16，W-13） ====================
  function viewGroupEvaluations(gid) {
    var html = '<div class="page">' +
      pageHead('群组评价', '学员表格含近 30 天摘要与已评价次数；写评价可选用快捷模板',
        '<button class="btn btn-primary" data-act="open-eval">写评价</button>') +
      '<div class="card mb16"><div class="card-head">学员</div>' +
        '<div class="table-wrap"><table class="tbl responsive"><thead><tr>' +
        '<th>学员</th><th>近 30 天摘要</th><th class="num">已评价次数</th><th>操作</th></tr></thead><tbody>' +
        DB.members.slice(0, 6).map(function (m, i) {
          return '<tr><td data-th="学员"><div class="row"><span class="avatar">' + esc(m.name[0]) + '</span>' + esc(m.name) + '</div></td>' +
            '<td data-th="近 30 天摘要" class="small muted">刷题 ' + (40 + i * 7) + ' 道 · 正确率 ' + (62 + i * 3) + '% · 均分 ' + (70 + i * 2) + ' · 完成率 ' + (75 + i * 4) + '%</td>' +
            '<td data-th="已评价次数" class="num">' + (i % 3) + '</td>' +
            '<td data-th="操作"><button class="btn btn-sm" data-act="open-eval">写评价</button> ' +
              '<button class="btn btn-sm" data-act="toast" data-msg="演示：历史时间线抽屉（含修改前后版本）">历史</button></td></tr>';
        }).join('') +
        '</tbody></table></div></div>' +
      '<div class="card"><div class="card-head">最近评价</div><div class="card-pad col">' +
        DB.evaluations.map(function (ev) {
          return '<div class="eval-card' + (ev.unread ? ' unread' : '') + '">' +
            '<div class="who"><span class="avatar" style="width:22px;height:22px;font-size:11px">' + esc(ev.authorName[0]) + '</span>' +
              '<b>' + esc(ev.targetName) + '</b><span class="badge gray">' + esc(ev.authorRole) + '提交</span>' +
              '<span class="badge ' + (ev.scope === 'ALL' ? 'blue' : 'purple') + '">' + esc(ev.scopeLabel) + '</span>' +
              '<span class="tiny muted" style="margin-left:auto">' + relTime(ev.createdAt) + '</span></div>' +
            '<div class="txt">' + esc(ev.text) + '</div>' +
            '<div class="pill-row mt8">' + ev.tags.map(function (tg) { return '<span class="badge gray">' + esc(tg) + '</span>'; }).join('') +
              '<span class="badge orange">评分 ' + ev.score + '</span></div>' +
            '</div>';
        }).join('') +
      '</div></div>' +
      '<div class="mt16 card card-pad small muted">' +
        '<b>W-13 走查要点：</b>提交评价后切到「我的评价」应看到<b>未读蓝点</b>；' +
        '可见范围非「全组」时，其他成员看不到这条评价（下面两条是「仅本组可见」的示例）。' +
      '</div></div>';
    return html;
  }

  // ==================== P-23 我的评价 ====================
  function viewMyEvaluations() {
    var mine = DB.evaluations.filter(function (e) { return e.targetUserId === 'u_me'; });
    var unread = mine.filter(function (e) { return e.unread; }).length;
    var html = '<div class="page">' +
      pageHead('我的评价', unread ? '有 ' + unread + ' 条未读' : '暂无未读',
        '<button class="btn" data-act="mark-all-read"' + (unread ? '' : ' disabled') + '>全部标记已读</button>') +
      '<div class="mb16 row"><select class="select" style="max-width:200px"><option>全部群组</option><option>数据结构 2026 春</option></select></div>' +
      '<div class="col">' +
        mine.map(function (ev) {
          return '<div class="eval-card' + (ev.unread ? ' unread' : '') + '">' +
            '<div class="who">' +
              (ev.unread ? '<span class="unread-dot"></span>' : '') +
              '<span class="avatar" style="width:22px;height:22px;font-size:11px">' + esc(ev.authorName[0]) + '</span>' +
              '<b>' + esc(ev.authorName) + '</b><span class="badge gray">' + esc(ev.authorRole) + '</span>' +
              '<span class="badge ' + (ev.scope === 'ALL' ? 'blue' : 'purple') + '">' + esc(ev.scopeLabel) + '</span>' +
              '<span class="tiny muted" style="margin-left:auto">' + relTime(ev.createdAt) + '</span></div>' +
            '<div class="txt">' + esc(ev.text) + '</div>' +
            '<div class="pill-row mt8">' + ev.tags.map(function (tg) { return '<span class="badge gray">' + esc(tg) + '</span>'; }).join('') +
              '<span class="badge orange">评分 ' + ev.score + '</span></div></div>';
        }).join('') +
      '</div></div>';
    return html;
  }

  // ==================== P-27 我的任务 ====================
  function viewMyTasks() {
    var html = '<div class="page">' +
      pageHead('我的任务', '跨群组聚合；排序：逾期置顶 → 截止时间升序 → 无截止在后') +
      '<div class="tabs"><button class="tab active">待完成</button><button class="tab">已完成</button><button class="tab">已逾期</button></div>' +
      '<div class="col">';
    DB.tasks.forEach(function (t) {
      var overdue = new Date(t.endAt).getTime() < DB.NOW;
      html += '<div class="item-card">' +
        '<div class="top"><div style="flex:1">' +
          '<div class="ttl">' + esc(t.title) + '</div>' +
          '<div class="meta mt8"><span class="badge gray">' + esc(t.typeLabel) + '</span>' +
            '<span>' + esc((group(t.groupId) || {}).name || '') + '</span>' +
            '<span class="' + (overdue ? 'red-text' : '') + '">' + (overdue ? '已逾期 ' : '截止 ') + fmtDate(t.endAt) + '</span></div>' +
          '<div class="small muted mt8">' + esc(t.desc) + '</div>' +
        '</div>' + statusBadge(t.status) + '</div>' +
        '<div class="foot"><button class="btn btn-sm btn-primary" data-act="toast" data-msg="演示：进入对应作答页/课件页完成">去完成</button></div>' +
      '</div>';
    });
    return html + '</div></div>';
  }

  // ==================== P-25 后台作业进度 ====================
  function viewJob(jobId) {
    var j = null;
    DB.jobs.forEach(function (x) { if (x.id === jobId) j = x; });
    if (!j) return viewNotFound();
    var pctv = Math.round(j.processed / j.total * 100);
    return '<div class="page">' +
      pageHead('后台作业进度', '大文件导入/导出、题库复制等异步作业（DD-12）') +
      '<div class="card card-pad" style="max-width:560px;margin:0 auto">' +
        '<div class="bold mb12">' + esc(j.title) + '</div>' +
        (j.status === 'RUNNING' ? '<div class="bar mb12"><i style="width:' + pctv + '%"></i></div>' +
          '<div class="between small muted mb16"><span>' + j.processed.toLocaleString() + ' / ' + j.total.toLocaleString() + ' 行</span><span>' + pctv + '%</span></div>' +
          '<div class="small mb16">' + esc(j.stage) + '</div>' +
          '<div class="row"><button class="btn" data-act="toast" data-msg="演示：可离开，作业在后台继续，完成后站内信通知">在后台继续</button>' +
          '<button class="btn btn-danger" data-act="toast" data-msg="演示：作业已取消">取消作业</button></div>'
          : '<div class="badge green mb12">已完成</div><div class="small muted mb16">' + esc(j.stage) + '</div>' +
          '<button class="btn btn-primary" data-act="toast" data-msg="演示：开始下载导出文件">下载结果</button>') +
        '<div class="divider"></div>' +
        '<div class="tiny muted">同一题库同时只允许 1 个导入作业，第二个进入排队提示（7.17）。</div>' +
      '</div></div>';
  }

  // ==================== P-26 消息中心 ====================
  function viewMessages() {
    var cats = ['全部', '考试', '任务', '群组', '题库', '系统'];
    var cur = global.APP.msgCat || '全部';
    var list = cur === '全部' ? DB.messages : DB.messages.filter(function (m) { return m.cat === cur; });
    var html = '<div class="page">' +
      pageHead('消息中心', '站内信唯一落点（A-29），并聚合待办（DD-11）',
        '<button class="btn" data-act="mark-all-msg-read">全部已读</button>') +
      '<div class="grid" style="grid-template-columns:150px 1fr">' +
        '<div class="card card-pad"><div class="cat-tree">' +
          cats.map(function (c) {
            return '<div class="cat' + (cur === c ? ' active' : '') + '" data-act="msg-cat" data-cat="' + c + '">' + c + '</div>';
          }).join('') +
        '</div></div>' +
        '<div class="card">' + (list.length ? list.map(function (m) {
          return '<div class="between" style="padding:12px 16px;border-bottom:1px solid var(--c-border);cursor:pointer" ' +
            'data-act="' + (m.link ? 'goto' : 'mark-read') + '" ' + (m.link ? 'data-href="' + m.link + '"' : '') + '>' +
            '<div style="min-width:0;flex:1"><div class="row">' +
              (m.unread ? '<span class="unread-dot"></span>' : '') +
              '<b class="small">' + esc(m.title) + '</b>' +
              '<span class="badge gray">' + esc(m.cat) + '</span></div>' +
              '<div class="tiny muted mt4">' + esc(m.summary) + '</div></div>' +
            '<span class="tiny muted nowrap">' + relTime(m.at) + '</span></div>';
        }).join('') : emptyState('✉', '没有消息', '当前分类下暂无消息')) +
        '</div></div></div>';
    return html;
  }

  // ==================== P-31 系统页（7.23） ====================
  function viewNotFound(msg) {
    return '<div class="page"><div class="notfound">' +
      '<div class="code">404</div>' +
      '<h2>' + esc(msg || '内容不存在或无权访问') + '</h2>' +
      '<p>该内容可能已被删除，或你没有访问权限。<br>' +
        '为避免信息泄露，两种情况使用同一提示，且不显示对象名称（DR-AUTH-02、AC-NFR-01）。</p>' +
      '<div class="row" style="justify-content:center">' +
        '<button class="btn" data-act="go-back">返回上一页</button>' +
        '<a class="btn btn-primary" href="#/">回工作台</a>' +
      '</div></div></div>';
  }

  // ==================== 导出 ====================
  global.Views = {
    esc: esc, fmtDate: fmtDate, fmtDateShort: fmtDateShort, relTime: relTime,
    topbar: topbar, sidenav: sidenav,
    login: viewLogin,
    workbench: viewWorkbench,
    bankList: viewBankList,
    importWizard: viewImport,
    bankDetail: viewBankDetail,
    practiceSetup: viewPracticeSetup,
    practiceSession: viewPracticeSession,
    wrongBook: viewWrongBook,
    examList: viewExamList,
    examDetail: viewExamDetail,
    examAttempt: viewExamAttempt,
    examResult: viewExamResult,
    groupOverview: viewGroupOverview,
    members: viewMembers,
    coursewares: viewCoursewares,
    coursewarePreview: viewCoursewarePreview,
    groupExams: viewGroupExams,
    examWizard: viewExamWizard,
    grades: viewGrades,
    tasks: viewTasks,
    taskDetail: viewTaskDetail,
    teams: viewTeams,
    groupEvaluations: viewGroupEvaluations,
    myEvaluations: viewMyEvaluations,
    myTasks: viewMyTasks,
    job: viewJob,
    messages: viewMessages,
    notFound: viewNotFound,
    questionBlock: questionBlock,
    statusBadge: statusBadge
  };
})(window);
