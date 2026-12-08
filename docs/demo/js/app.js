/* 应用控制层 —— 路由 / 状态 / 事件委托 / 演示面板
 * 覆盖 design.md 13.2 的 W-01 ~ W-23 走查脚本
 */
(function (global) {
  'use strict';

  var DB = global.DB, R = global.Rules, V = global.Views;

  // ==================== 应用状态 ====================
  var APP = {
    loggedIn: true,          // 演示默认已登录；W-20 可切到登录页
    space: 'personal',
    groupId: 'g_ds2026',
    role: 'admin',           // member / leader / admin / owner
    route: '',
    workbenchEmpty: false,
    practiceIndex: 0,
    practiceSetup: { source: 'GROUP', bankId: 'b_grp_ds_ch1', mode: 'SEQUENTIAL', count: 20 },
    importState: { step: 1, onlyValid: true, phase: 'IDLE' },
    wizard: {
      step: 1, name: '数据结构 第 3 章单元测', duration: 45,
      selectedBanks: ['b_grp_ds_ch3'],
      quota: {
        SINGLE: { n: 5, score: 4 }, MULTIPLE: { n: 3, score: 6 }, JUDGE: { n: 2, score: 2 },
        BLANK: { n: 2, score: 3 }, SHORT: { n: 1, score: 10 }
      },
      totalQ: 0, totalScore: 0
    },
    login: { tab: 'login', account: '', failCount: 0, needCaptcha: false, error: '' },
    attempt: null,
    onlyWrong: false,
    onlyUnfinished: false,
    taskViewBy: 'member',
    urgeCount: 0,
    msgCat: '全部',
    demoToggles: { saveFail: false, offline: false },
    clockOffset: 0,          // 演示：模拟时间推进（倒计时归零用）
    timers: [],

    /** 当前"服务端时间"：真实时间 + 偏移 */
    clockNow: function () { return Date.now() + APP.clockOffset; },

    /** 初始化一次 attempt（7.11） */
    initAttempt: function (examId) {
      var e = null;
      DB.exams.forEach(function (x) { if (x.id === examId) x; });
      e = DB.exams.filter(function (x) { return x.id === examId; })[0];
      if (!e) return;
      // 演示：把开考时间设为"刚刚"，以便立即进入作答
      var startedAtMs = APP.clockNow();
      var endAtMs = new Date(e.endAt).getTime();
      var durationMs = (e.durationMinutes || 45) * 60000;

      // T-09 场景：若开考已晚于 startAt 且受 endAt 截断，这里能真实体现
      var deadline = R.computeDeadline(startedAtMs, e.durationMinutes || 45, endAtMs);
      // 演示用：如果 deadline 已经过去（历史考试），给一个 45 分钟的窗口便于操作
      if (deadline <= APP.clockNow()) {
        deadline = APP.clockNow() + Math.min(durationMs, 45 * 60000);
      }

      var answers = {};
      APP.attempt = {
        examId: examId,
        attemptId: 'at_new',
        startedAtMs: startedAtMs,
        deadline: deadline,
        endAtMs: endAtMs,
        index: 0,
        answers: answers,
        flags: {},
        saveState: 'SAVED',
        submitted: false,
        switchCount: 0,
        pendingQueue: []
      };
    },

    goto: function (hash) {
      if (location.hash === hash) { render(); return; }
      location.hash = hash;
    }
  };
  global.APP = APP;

  // ==================== 路由 ====================
  function parseRoute() {
    var raw = location.hash.replace(/^#/, '') || '/';
    return raw;
  }

  function render() {
    clearTimers();
    var path = parseRoute();
    APP.route = path;

    // 未登录时只渲染登录页
    if (!APP.loggedIn && path !== '/login') {
      location.hash = '#/login';
      return;
    }

    var body = '';
    var nav = '';
    var chrome = true;
    var m;

    if (path === '/login' || path === '/') {
      if (path === '/login') {
        chrome = false;
        body = V.login();
      } else {
        APP.space = 'personal';
        nav = 'workbench';
        body = V.workbench();
      }
    } else if (path === '/banks/mine') {
      nav = 'banks'; body = V.bankList('MINE');
    } else if (path === '/banks/public') {
      nav = 'public'; body = V.bankList('PUBLIC');
    } else if ((m = path.match(/^\/banks\/([\w-]+)\/import$/))) {
      nav = 'banks'; body = V.importWizard(m[1], APP.importState.step);
    } else if ((m = path.match(/^\/banks\/([\w-]+)$/))) {
      nav = 'banks'; body = V.bankDetail(m[1]);
    } else if (path === '/practice/new') {
      nav = 'practice'; body = V.practiceSetup();
    } else if ((m = path.match(/^\/practice\/sessions\/([\w-]+)$/))) {
      nav = 'practice'; body = V.practiceSession(m[1]);
    } else if (path === '/wrong') {
      nav = 'wrong'; body = V.wrongBook(APP.wrongTab || 'ACTIVE');
    } else if (path === '/exams') {
      nav = 'exams'; body = V.examList();
    } else if ((m = path.match(/^\/exams\/([\w-]+)\/attempt\/([\w-]+)$/))) {
      nav = 'exams'; body = V.examAttempt(m[1], m[2]);
    } else if ((m = path.match(/^\/exams\/([\w-]+)\/result\/([\w-]+)$/))) {
      nav = 'exams'; body = V.examResult(m[1], m[2]);
    } else if ((m = path.match(/^\/exams\/([\w-]+)$/))) {
      nav = 'exams'; body = V.examDetail(m[1]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/overview$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-overview'; body = V.groupOverview(m[1]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/banks$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-banks'; body = V.bankList('GROUP');
    } else if ((m = path.match(/^\/g\/([\w-]+)\/coursewares\/([\w-]+)$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-cw'; body = V.coursewarePreview(m[1], m[2]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/coursewares$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-cw'; body = V.coursewares(m[1], APP.cwCat);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/exams\/new$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-exams'; body = V.examWizard(m[1]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/exams\/([\w-]+)\/grades$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-exams'; body = V.grades(m[2]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/exams$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-exams'; body = V.groupExams(m[1]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/tasks\/([\w-]+)$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-tasks'; body = V.taskDetail(m[1], m[2]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/tasks$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-tasks'; body = V.tasks(m[1]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/members$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-members'; body = V.members(m[1]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/teams$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-teams'; body = V.teams(m[1]);
    } else if ((m = path.match(/^\/g\/([\w-]+)\/evaluations$/))) {
      APP.space = 'group'; APP.groupId = m[1];
      nav = 'g-evals'; body = V.groupEvaluations(m[1]);
    } else if (path === '/me/evaluations') {
      nav = 'evals'; body = V.myEvaluations();
    } else if (path === '/me/tasks') {
      nav = 'tasks'; body = V.myTasks();
    } else if (path === '/messages') {
      nav = ''; body = V.messages();
    } else if ((m = path.match(/^\/jobs\/([\w-]+)$/))) {
      nav = 'banks'; body = V.job(m[1]);
    } else {
      body = V.notFound();
    }

    var html = '';
    if (chrome) {
      html += V.topbar();
      html += '<div class="shell">' + V.sidenav(nav) + '<div class="main">' + body + '</div></div>';
    } else {
      html += body;
    }
    html += '<div class="toasts" id="toasts"></div>';
    html += '<button class="demo-fab" data-act="toggle-demo" aria-label="打开演示面板" title="演示面板">☰</button>';
    html += demoPanel();
    document.getElementById('app').innerHTML = html;

    startCountdowns();
    bindDragDrop();
    updateSaveState();   // 整页重绘会清掉 #globalBar，重绘后必须按当前 saveState 复原（7.11 异常态）
    restoreFormFocus();
  }

  // 保留输入焦点（避免整页重绘丢焦点）
  var focusSnapshot = null;
  function captureFormFocus() {
    var el = document.activeElement;
    if (!el || !el.dataset || !el.dataset.act) { focusSnapshot = null; return; }
    focusSnapshot = {
      act: el.dataset.act,
      t: el.dataset.t, idx: el.dataset.idx, key: el.dataset.key,
      selStart: el.selectionStart, selEnd: el.selectionEnd,
      value: el.value
    };
  }
  function restoreFormFocus() {
    if (!focusSnapshot) return;
    var s = focusSnapshot;
    var nodes = document.querySelectorAll('[data-act="' + s.act + '"]');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (s.t && n.dataset.t !== s.t) continue;
      if (s.idx !== undefined && n.dataset.idx !== s.idx) continue;
      if (s.key !== undefined && n.dataset.key !== s.key) continue;
      n.focus();
      if (s.selStart !== null && s.selStart !== undefined && n.setSelectionRange) {
        try { n.setSelectionRange(s.selStart, s.selEnd); } catch (e) {}
      }
      break;
    }
    focusSnapshot = null;
  }

  // ==================== 倒计时（9.2 DR-TIME-01/02） ====================
  function clearTimers() {
    APP.timers.forEach(function (t) { clearInterval(t); });
    APP.timers = [];
  }

  function startCountdowns() {
    var nodes = document.querySelectorAll('[data-countdown]');
    if (!nodes.length) return;
    var tick = function () {
      var now = APP.clockNow();
      var anyExpired = false;
      Array.prototype.forEach.call(nodes, function (n) {
        if (!document.body.contains(n)) return;
        var target = parseInt(n.dataset.countdown, 10);
        var left = target - now;
        if (left <= 0) { left = 0; anyExpired = true; }
        n.textContent = R.fmtHMS(left);
        // ≤5 分钟变红（7.11）
        if (n.classList.contains('timer') || n.classList.contains('t')) {
          if (left <= 300000) n.classList.add('warn');
          else n.classList.remove('warn');
        }
      });
      // 考试作答页：倒计时归零 → 自动交卷（AC-EXAM-06）
      if (anyExpired && APP.attempt && !APP.attempt.submitted && APP.route.indexOf('/attempt/') !== -1) {
        autoSubmitOnTimeout();
      }
    };
    tick();
    APP.timers.push(setInterval(tick, 1000));
  }

  function autoSubmitOnTimeout() {
    if (!APP.attempt || APP.attempt.submitted) return;
    APP.attempt.submitted = true;
    clearTimers();
    var e = DB.exams.filter(function (x) { return x.id === APP.attempt.examId; })[0];
    // DR-TIME-05 分支判断
    var res = R.resolveTimeoutStatus(APP.attempt.deadline, APP.attempt.endAtMs);
    showModal({
      title: '时间到，正在自动交卷…',
      body: '<div class="scope">状态归属：<b>' + res.status + '</b>（DR-TIME-05：' +
        (res.status === 'TIMEOUT' ? '先到 deadline+5min' : '先到 endAt') + '，以已存答案判分）</div>' +
        '<div class="small muted">已保存的答案会被提交并判分，未作答题目按 0 分处理。</div>',
      okText: '查看成绩单',
      onOk: function () {
        // 写入 attempt 记录
        var paper = e.paperItems.map(function (id) { return DB.questions[id]; });
        var map = {};
        Object.keys(APP.attempt.answers).forEach(function (k) {
          var ans = APP.attempt.answers[k];
          var qq = DB.questions[k];
          if (!qq) return;
          if (qq.type === 'BLANK') map[k] = { blanks: ans.blanks || [] };
          else if (qq.type === 'SHORT') map[k] = { text: ans.text || '' };
          else map[k] = { selected: ans.selected || ans || [] };
        });
        var g = R.gradePaper(paper, map, {});
        var atId = 'at_' + Date.now();
        e.myAttempts.push({
          id: atId, status: res.status, isLate: false,
          score: g.total, fullScore: g.fullScore,
          submittedAt: new Date().toISOString(), usedMinutes: Math.round((Date.now() - APP.attempt.startedAtMs) / 60000),
          switchCount: APP.attempt.switchCount, answers: map
        });
        e.myStatus = e.scoreRelease === 'MANUAL' ? 'SUBMITTED_PENDING_RELEASE' : 'GRADED';
        e.submittedCount++;
        APP.attempt = null;
        APP.goto('#/exams/' + e.id + '/result/' + atId);
      }
    });
  }

  // ==================== 弹窗 / Toast ====================
  var modalState = null;
  function showModal(opt) {
    modalState = opt;
    var html = '<div class="overlay center" data-act="modal-bg"><div class="modal" role="dialog" aria-modal="true">' +
      '<div class="modal-head">' + opt.title + '</div>' +
      '<div class="modal-body">' + (opt.body || '') + '</div>' +
      '<div class="modal-foot">' +
        '<button class="btn" data-act="modal-cancel">' + (opt.cancelText || '取消') + '</button>' +
        '<button class="btn ' + (opt.danger ? 'btn-danger' : 'btn-primary') + '" data-act="modal-ok">' + (opt.okText || '确认') + '</button>' +
      '</div></div></div>';
    var d = document.createElement('div');
    d.id = 'modalHost';
    d.innerHTML = html;
    document.body.appendChild(d);
  }
  function closeModal() {
    var host = document.getElementById('modalHost');
    if (host) host.remove();
    modalState = null;
  }

  function toast(msg, kind) {
    var host = document.getElementById('toasts');
    if (!host) return;
    var d = document.createElement('div');
    d.className = 'toast' + (kind ? ' ' + kind : '');
    d.textContent = msg;
    host.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 2600);
  }

  // ==================== 抽屉 ====================
  function showDrawer(title, bodyHtml, footHtml, width) {
    var html = '<div class="overlay" data-act="drawer-bg"><div class="drawer"' +
      (width ? ' style="width:' + width + '"' : '') + ' role="dialog" aria-modal="true">' +
      '<div class="drawer-head">' + title + '<div style="margin-left:auto">' +
        '<button class="btn btn-sm btn-ghost" data-act="close-drawer">✕</button></div></div>' +
      '<div class="drawer-body">' + bodyHtml + '</div>' +
      (footHtml ? '<div class="drawer-foot">' + footHtml + '</div>' : '') +
      '</div></div>';
    var d = document.createElement('div');
    d.id = 'drawerHost';
    d.innerHTML = html;
    document.body.appendChild(d);
  }
  function closeDrawer() {
    var h = document.getElementById('drawerHost');
    if (h) h.remove();
  }

  // ==================== 事件委托 ====================
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    var act = el.dataset.act;

    // 抽屉/弹窗遮罩点击关闭
    if (act === 'drawer-bg') { if (ev.target === el) closeDrawer(); return; }
    if (act === 'modal-bg') { if (ev.target === el) closeModal(); return; }

    switch (act) {
      // ---------- 通用 ----------
      case 'noop': ev.preventDefault(); break;
      case 'toast': ev.preventDefault(); toast(el.dataset.msg || '演示操作'); break;
      case 'goto': ev.preventDefault(); APP.goto(el.dataset.href); break;
      case 'go-back': ev.preventDefault(); history.back(); break;
      case 'close-drawer': closeDrawer(); break;
      case 'modal-cancel': closeModal(); break;
      case 'modal-ok':
        var cb = modalState && modalState.onOk;
        closeModal();
        if (cb) cb();
        break;
      case 'toggle-demo':
        APP.demoOpen = !APP.demoOpen;
        document.getElementById('demoPanel').classList.toggle('hidden', !APP.demoOpen);
        break;
      case 'open-demo-panel':
        APP.demoOpen = true;
        document.getElementById('demoPanel').classList.remove('hidden');
        break;
      case 'space-switch': toggleSpaceMenu(el); break;
      case 'open-messages': APP.goto('#/messages'); break;

      // ---------- 登录（W-20） ----------
      case 'login-tab':
        APP.login.tab = el.dataset.tab; APP.login.error = ''; render(); break;

      // ---------- 工作台 ----------
      case 'toggle-workbench-empty':
        APP.workbenchEmpty = !APP.workbenchEmpty; render(); break;

      // ---------- 题库 ----------
      case 'del-bank':
        ev.preventDefault();
        confirmDialog('删除题库', '此操作不可撤销。',
          '若该题库已被考试或任务引用，删除会被阻断并列出引用来源（AC-BANK-07）。',
          function () { toast('演示环境不实际删除题库', 'ok'); });
        break;
      case 'export-bank':
        toast('演示：导出作业已创建，>1000 题会转后台作业页 P-25', 'ok'); break;
      case 'copy-public':
        confirmDialog('复制到我的题库', '将复制 320 道题到你的个人题库。', '复制后为独立副本，与公开题库不再关联。',
          function () { toast('演示：已创建复制作业'); }); break;
      case 'new-bank': toast('演示：新建题库弹窗'); break;
      case 'preview-q': ev.preventDefault(); showQuestionPreview(el.dataset.q); break;
      case 'open-add-question': openAddQuestion(el.dataset.bank); break;

      // ---------- 导入向导 ----------
      case 'upload-file':
        APP.importState.phase = 'PARSING';
        toast('正在解析第 1/5 批…');
        setTimeout(function () {
          APP.importState.step = 2;
          APP.importState.phase = 'PREVIEW';
          render();
          toast('解析完成：48 行，43 合法', 'ok');
        }, 700);
        break;
      case 'upload-csv-bad':
        toast('文件编码可能不是 UTF-8，已按 GBK 尝试解析，请核对预览内容');
        break;
      case 'goto-import-step':
        APP.importState.step = parseInt(el.dataset.step, 10); render(); break;
      case 'toggle-only-valid':
        APP.importState.onlyValid = el.checked; break;
      case 'confirm-import':
        APP.importState.step = 3; APP.importState.phase = 'DONE'; render();
        toast('导入完成：成功 43 / 失败 3 / 跳过 2', 'ok');
        break;

      // ---------- 练习 ----------
      case 'practice-src':
        APP.practiceSetup.source = el.dataset.src;
        APP.practiceSetup.bankId = '';
        render(); break;
      case 'practice-mode':
        APP.practiceSetup.mode = el.dataset.mode; render(); break;
      case 'practice-start': startPractice(); break;
      case 'practice-prev': APP.practiceIndex--; render(); break;
      case 'practice-next': APP.practiceIndex++; render(); break;
      case 'practice-check': checkPracticeAnswer(); break;
      case 'practice-finish':
        confirmDialog('结束练习', '本次练习将标记为已完成。', '已作答的记录会保留，可在报告中回看。',
          function () {
            DB.practiceSessions[0].status = 'DONE';
            APP.goto('#/practice/sessions/ps_001');
          });
        break;
      case 'pick-option': pickOption(el.dataset.key); break;

      // ---------- 错题本 ----------
      case 'wrong-tab': APP.wrongTab = el.dataset.tab; render(); break;
      case 'mark-mastered':
        DB.wrongQuestions.forEach(function (w) {
          if (w.questionId === el.dataset.q) { w.status = 'MASTERED'; w.masteredBy = 'MANUAL'; w.correctStreak = 2; }
        });
        render(); toast('已标记为已掌握（mastered_by=MANUAL）', 'ok'); break;
      case 'unmark-mastered':
        DB.wrongQuestions.forEach(function (w) {
          if (w.questionId === el.dataset.q) { w.status = 'ACTIVE'; w.correctStreak = 0; }
        });
        render(); break;

      // ---------- 考试 ----------
      case 'start-exam':
        APP.initAttempt(el.dataset.id);
        APP.goto('#/exams/' + el.dataset.id + '/attempt/at_new');
        break;
      case 'jump-q':
        APP.attempt.index = parseInt(el.dataset.i, 10); render(); break;
      case 'exam-prev': APP.attempt.index--; render(); break;
      case 'exam-next': APP.attempt.index++; render(); break;
      case 'toggle-flag':
        APP.attempt.flags[APP.attempt.index] = !APP.attempt.flags[APP.attempt.index];
        render(); break;
      case 'toggle-sheet':
        document.getElementById('answerSheet').classList.toggle('as-drawer'); break;
      case 'toggle-sheet-close':
        document.getElementById('answerSheet').classList.remove('as-drawer'); break;
      case 'submit-exam': openSubmitConfirm(); break;
      case 'toggle-save-fail':
        simulateSaveFail(); break;
      case 'retry-save':
        APP.attempt.saveState = 'SAVING'; updateSaveState();
        setTimeout(function () {
          APP.attempt.saveState = 'SAVED'; updateSaveState(); toast('已重新保存', 'ok');
        }, 600);
        break;
      case 'simulate-timeup':
        APP.clockOffset = APP.attempt.deadline - Date.now() + 500;
        toast('演示：倒计时已推进到归零');
        setTimeout(function () { render(); }, 200);
        break;
      case 'toggle-only-wrong': APP.onlyWrong = el.checked; render(); break;

      // ---------- 考试管理 ----------
      case 'open-grades': APP.goto('#/g/' + APP.groupId + '/exams/' + el.dataset.id + '/grades'); break;
      case 'wiz-next':
        if (wizardValidate()) { APP.wizard.step++; render(); }
        break;
      case 'wiz-prev': APP.wizard.step--; render(); break;
      case 'wiz-pick-bank': {
        var bid = el.dataset.id, arr = APP.wizard.selectedBanks, i = arr.indexOf(bid);
        if (i === -1) arr.push(bid); else arr.splice(i, 1);
        render(); break;
      }
      case 'wiz-publish':
        confirmDialog('发布考试', '发布后将通知 38 名参考人。', '发布后修改需要二次确认并写入审计日志（FR-EXAM-16）。',
          function () { toast('演示：考试已发布，站内信已发送', 'ok'); APP.goto('#/g/' + APP.groupId + '/exams'); });
        break;

      // ---------- 任务 ----------
      case 'toggle-unfinished': APP.onlyUnfinished = el.checked; render(); break;
      case 'task-view': APP.taskViewBy = el.dataset.v; render(); break;
      case 'urge': urgeOne(el.dataset.u); break;
      case 'urge-batch': urgeBatch(); break;

      // ---------- 分组（W-22/W-23） ----------
      case 'pick-leader': pickLeader(el.dataset.team); break;
      case 'open-batch-import': batchImport(); break;

      // ---------- 成员（W-16） ----------
      case 'open-approval': openApproval(); break;
      case 'confirm-reset-invite':
        confirmDialog('重置邀请码', '旧邀请码将立即失效。', '已通过旧码提交但未审批的申请仍然有效。',
          function () { toast('演示：邀请码已重置', 'ok'); });
        break;

      // ---------- 课件（W-18/W-19） ----------
      case 'open-upload': openUploadDrawer(); break;
      case 'cw-cat': APP.cwCat = el.dataset.cat || null; render(); break;
      case 'heartbeat':
        toast('心跳已记录：本次 +30 秒，累计学习时长已更新', 'ok'); break;

      // ---------- 评价 ----------
      case 'open-eval': openEvalDrawer(); break;
      case 'mark-all-read':
        DB.evaluations.forEach(function (e) { if (e.targetUserId === 'u_me') e.unread = false; });
        render(); toast('已全部标记已读', 'ok'); break;

      // ---------- 消息 ----------
      case 'msg-cat': APP.msgCat = el.dataset.cat; render(); break;
      case 'mark-all-msg-read':
        DB.messages.forEach(function (m) { m.unread = false; }); render(); break;
      case 'mark-read': render(); break;

      // ---------- 演示面板 ----------
      case 'demo-w': runWalkStep(el.dataset.w); break;
      case 'demo-role':
        APP.role = el.dataset.role;
        if (APP.role === 'member' || APP.role === 'leader') {
          // 成员/组长视角默认进群组空间
          APP.space = 'group';
        }
        render(); break;
      case 'demo-reset':
        location.reload(); break;
      case 'demo-toggle-login':
        APP.loggedIn = false; location.hash = '#/login'; render(); break;
      default: break;
    }
  });

  // 输入事件
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    var act = el.dataset && el.dataset.act;
    if (!act) return;
    if (act === 'wiz-name') {
      APP.wizard.name = el.value;
      var btn = document.querySelector('[data-act="wiz-next"]');
      if (btn) btn.disabled = !el.value.trim();
    } else if (act === 'quota-n' || act === 'quota-s') {
      var t = el.dataset.t;
      APP.wizard.quota[t][act === 'quota-n' ? 'n' : 'score'] = parseFloat(el.value) || 0;
      captureFormFocus();
      render();
    } else if (act === 'practice-count') {
      APP.practiceSetup.count = parseInt(el.value, 10) || 0;
      captureFormFocus();
      render();
    }
  });

  document.addEventListener('change', function (ev) {
    var el = ev.target;
    var act = el.dataset && el.dataset.act;
    if (act === 'practice-bank') {
      APP.practiceSetup.bankId = el.value; render();
    } else if (act === 'agree-rule') {
      var btn = document.querySelector('[data-act="start-exam"]');
      if (btn) btn.disabled = !el.checked;
    }
  });

  // 表单提交
  document.addEventListener('submit', function (ev) {
    var form = ev.target.closest('[data-act]');
    if (!form) return;
    ev.preventDefault();
    if (form.dataset.act === 'login-submit') doLogin(form);
    else if (form.dataset.act === 'register-submit') doRegister(form);
  });

  // ==================== 登录逻辑（7.27） ====================
  function doLogin(form) {
    var acc = (form.querySelector('[name=account]') || {}).value || '';
    var pwd = (form.querySelector('[name=password]') || {}).value || '';
    var cap = (form.querySelector('[name=captcha]') || {}).value || '';
    var st = APP.login;

    if (!acc.trim()) { st.error = '请输入账号'; render(); return; }
    if (!pwd.trim()) { st.error = '请输入密码'; render(); return; }
    if (st.needCaptcha && cap.trim().toUpperCase() !== '7F2K') {
      st.error = '验证码不正确'; render(); return;
    }

    // 演示规则：密码需 ≥8 位且含字母与数字，否则视为失败（用于演示失败计数）
    var valid = pwd.length >= 8 && /[a-zA-Z]/.test(pwd) && /\d/.test(pwd);
    if (!valid) {
      st.failCount++;
      // 登录失败统一模糊提示（不区分账号不存在与密码错误）
      if (st.failCount >= 5) {
        st.needCaptcha = true;
        st.error = '账号或密码不正确';
      } else {
        st.error = '账号或密码不正确';
      }
      render(); return;
    }

    st.failCount = 0; st.needCaptcha = false; st.error = '';
    APP.loggedIn = true;
    // 回跳原深链（4.5）
    var redirect = sessionStorage.getItem('redirect');
    sessionStorage.removeItem('redirect');
    if (redirect) { location.hash = redirect; }
    else { APP.goto('#/'); }
    toast('登录成功', 'ok');
    render();
  }

  function doRegister(form) {
    var nick = (form.querySelector('[name=nickname]') || {}).value || '';
    var acc = (form.querySelector('[name=account]') || {}).value || '';
    var pwd = (form.querySelector('[name=password]') || {}).value || '';
    var pwd2 = (form.querySelector('[name=password2]') || {}).value || '';
    var agree = (form.querySelector('[name=agree]') || {}).checked;
    var st = APP.login;

    if (!nick.trim()) { st.error = '请输入昵称'; render(); return; }
    if (!acc.trim()) { st.error = '请输入账号'; render(); return; }
    if (pwd.length < 8 || !/[a-zA-Z]/.test(pwd) || !/\d/.test(pwd)) {
      st.error = '密码需至少 8 位且包含字母和数字'; render(); return;
    }
    if (pwd !== pwd2) { st.error = '两次输入的密码不一致'; render(); return; }
    if (!agree) { st.error = '请先阅读并同意用户协议'; render(); return; }

    st.error = ''; APP.loggedIn = true;
    APP.goto('#/');
    toast('注册成功，已登录', 'ok');
  }

  // ==================== 练习逻辑（9.1） ====================
  function startPractice() {
    var st = APP.practiceSetup;
    var b = DB.banks.filter(function (x) { return x.id === st.bankId; })[0];
    if (!b) { toast('请先选择题库', 'err'); return; }
    if (b.qCount === 0) { toast('该题库还没有题目', 'err'); return; }

    // 取该题库的真实题目；不足时用已有题目轮转补齐（演示）
    var pool = DB.questionPool.filter(function (q) { return q.bankId === st.bankId; });
    if (!pool.length) pool = DB.questionPool.slice(0, 6);
    var seq = [];
    var total = st.mode === 'RANDOM' ? Math.min(st.count, Math.max(pool.length, 5)) : Math.min(10, Math.max(pool.length, 5));
    for (var i = 0; i < total; i++) seq.push(pool[i % pool.length].id);

    DB.practiceSessions[0] = {
      id: 'ps_001', bankId: b.id,
      mode: st.mode,
      modeLabel: (PRACTICE_LABEL[st.mode] || '练习'),
      total: total, currentIndex: 0, correctCount: 0, answeredCount: 0,
      startedAt: new Date().toISOString(), endedAt: null, status: 'IN_PROGRESS',
      answers: {}, seq: seq
    };
    APP.practiceIndex = 0;
    APP.goto('#/practice/sessions/ps_001');
  }
  var PRACTICE_LABEL = {
    SEQUENTIAL: '顺序练习', RANDOM: '随机练习', CHAPTER: '章节专项',
    WRONG: '错题重练', FAVORITE: '收藏练习', MOCK: '模拟考'
  };

  function pickOption(key) {
    var s = DB.practiceSessions[0];
    var qid = s.seq[APP.practiceIndex];
    var qq = DB.questions[qid];
    if (!qq) return;
    var cur = s.answers[qid];
    if (cur && cur.isCorrect !== undefined && cur.isCorrect !== null) return; // 已判定，锁定

    if (!cur) cur = s.answers[qid] = { answer: [], score: undefined };

    if (qq.type === 'SINGLE' || qq.type === 'JUDGE') {
      // 单选/判断：点击即判定
      cur.answer = [key];
      judgePractice(qid, qq, cur);
      render();
      return;
    }
    if (qq.type === 'MULTIPLE') {
      var i = cur.answer.indexOf(key);
      if (i === -1) cur.answer.push(key); else cur.answer.splice(i, 1);
      render();
      return;
    }
  }

  function checkPracticeAnswer() {
    var s = DB.practiceSessions[0];
    var qid = s.seq[APP.practiceIndex];
    var qq = DB.questions[qid];
    var cur = s.answers[qid];
    if (!cur) { cur = s.answers[qid] = { answer: [] }; }
    if (qq.type === 'BLANK') {
      var inputs = document.querySelectorAll('[data-act="fill-blank"]');
      cur.answer = Array.prototype.map.call(inputs, function (n) { return n.value; });
      if (!cur.answer.some(function (x) { return x && x.trim(); })) {
        toast('请至少填写一个空位', 'err'); return;
      }
    }
    judgePractice(qid, qq, cur);
    render();
  }

  function judgePractice(qid, qq, cur) {
    var s = DB.practiceSessions[0];
    var ua = qq.type === 'BLANK' ? { blanks: cur.answer } : { selected: cur.answer };
    var g = R.gradeQuestion(qq, ua);

    cur.isCorrect = g.isCorrect;
    cur.score = g.score;
    cur.needsManualGrading = g.needsManualGrading;
    if (g.detail && g.detail.blankResults) cur.blankResults = g.detail.blankResults;

    s.answeredCount++;
    if (g.isCorrect) s.correctCount++;

    // 错题本（9.3）：答错立即入库
    if (g.isCorrect === false) {
      var existing = null;
      DB.wrongQuestions.forEach(function (w) { if (w.questionId === qid) existing = w; });
      var updated = R.applyWrongBook(existing, qid, false, {
        nowIso: new Date().toISOString(), source: '练习', bankId: qq.bankId
      });
      if (existing) {
        Object.keys(updated).forEach(function (k) { existing[k] = updated[k]; });
      } else {
        DB.wrongQuestions.unshift(updated);
      }
    }
  }

  // ==================== 考试作答（C-05 状态机） ====================
  /**
   * 按 saveState 渲染顶部常驻条（design.md 8.5 状态机 + 7.11 异常态）
   * 注意：必须按「目标形态」重建而不是「不存在才创建」——UNSYNCED→ERROR 时
   * 旧橙条要换成红条，否则状态文案与颜色会停在上一个态。
   */
  function updateSaveState() {
    var a = APP.attempt;
    if (!a) return;
    var nodes = document.querySelectorAll('#saveState, #mSaveState');
    Array.prototype.forEach.call(nodes, function (n) {
      n.className = 'save-state ' + a.saveState;
      n.innerHTML = saveStateInner(a.saveState);
    });

    var host = document.getElementById('app');
    if (!host) return;
    var bar = document.getElementById('globalBar');

    // 目标形态：ERROR / UNSYNCED / OFFLINE 显示常驻条，其余（SAVED/SAVING/PENDING）不显示
    var spec = null;
    if (a.saveState === 'ERROR') {
      spec = {
        cls: 'global-bar error',
        html: '<span>部分答案未保存，请检查网络</span>' +
          '<button class="btn btn-sm" data-act="retry-save" style="margin-left:auto">立即重试</button>'
      };
    } else if (a.saveState === 'UNSYNCED') {
      spec = {
        cls: 'global-bar unsynced',
        html: '<span>网络异常，答案已本地暂存（' + ((a.pendingQueue && a.pendingQueue.length) || 5) + ' 题待同步）</span>' +
          '<button class="btn btn-sm" data-act="retry-save" style="margin-left:auto">立即重试</button>'
      };
    } else if (a.saveState === 'OFFLINE') {
      spec = { cls: 'global-bar offline', html: '<span>网络已断开，答案已本地暂存</span>' };
    }

    if (!spec) { if (bar) bar.remove(); return; }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'globalBar';
      host.insertBefore(bar, host.firstChild ? host.firstChild.nextSibling : null);
    }
    // 每次按 spec 重写，保证颜色/文案与当前状态一致
    if (bar.className !== spec.cls) bar.className = spec.cls;
    if (bar.dataset.state !== a.saveState) {
      bar.dataset.state = a.saveState;
      bar.innerHTML = spec.html;
    }
  }

  function saveStateInner(s) {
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

  function simulateSaveFail() {
    var a = APP.attempt;
    if (!a) return;
    a.pendingQueue = [1, 2, 3, 4, 5];
    a.saveState = 'UNSYNCED';
    updateSaveState();
    toast('演示：保存失败，答案进入本地队列（C-05 UNSYNCED）');
    setTimeout(function () {
      if (!APP.attempt) return;
      // 重试耗尽 → ERROR（C5-T3）
      APP.attempt.saveState = 'ERROR';
      updateSaveState();
    }, 1800);
  }

  function openSubmitConfirm() {
    var a = APP.attempt;
    if (!a) return;
    var e = DB.exams.filter(function (x) { return x.id === a.examId; })[0];
    var items = e.paperItems.map(function (id) { return DB.questions[id]; });
    var answered = 0, flagged = 0;
    items.forEach(function (qq, i) {
      if (isAnsweredForSubmit(qq, a.answers[qq.id])) answered++;
      if (a.flags[i]) flagged++;
    });
    var unsynced = (a.saveState === 'UNSYNCED' || a.saveState === 'ERROR');

    showModal({
      title: '确认交卷？',
      body: '<div class="scope">' +
        '<div class="between"><span>已答题数</span><b>' + answered + ' / ' + items.length + '</b></div>' +
        '<div class="between mt8"><span>未答题数</span><b class="red-text">' + (items.length - answered) + '</b></div>' +
        '<div class="between mt8"><span>标记待查</span><b>' + flagged + '</b></div>' +
        '</div>' +
        (unsynced ? '<div class="consequence">有 ' + (a.pendingQueue.length || 5) + ' 题未同步，是否仍要交卷？默认建议「重试后再交」（C5-05）</div>' : '') +
        '<div class="small muted">交卷后不可修改答案。' +
        (unsynced ? '' : '取消后倒计时会继续。') + '</div>',
      okText: unsynced ? '仍要交卷' : '确认交卷',
      danger: unsynced,
      onOk: function () { doSubmit(); }
    });
  }

  function isAnsweredForSubmit(qq, ans) {
    if (!ans) return false;
    if (qq.type === 'BLANK') {
      var b = ans.blanks || ans || [];
      if (!b.length) return false;
      return b.every(function (x) { return x && String(x).trim(); });
    }
    if (qq.type === 'SHORT') return !!(ans.text && ans.text.trim());
    var s = ans.selected || ans || [];
    return s.length > 0;
  }

  function doSubmit() {
    var a = APP.attempt;
    var e = DB.exams.filter(function (x) { return x.id === a.examId; })[0];
    var items = e.paperItems.map(function (id) { return DB.questions[id]; });

    var map = {};
    Object.keys(a.answers).forEach(function (k) {
      var ans = a.answers[k], qq = DB.questions[k];
      if (!qq) return;
      if (qq.type === 'BLANK') map[k] = { blanks: ans.blanks || ans || [] };
      else if (qq.type === 'SHORT') map[k] = { text: ans.text || '' };
      else map[k] = { selected: ans.selected || ans || [] };
    });

    var g = R.gradePaper(items, map, {});
    var res = R.resolveSubmit(APP.clockNow(), a.deadline, a.endAtMs, e.lateSubmitPolicy);
    var atId = 'at_' + Date.now();
    var usedMin = Math.max(1, Math.round((APP.clockNow() - a.startedAtMs) / 60000));

    e.myAttempts.push({
      id: atId, status: res.status, isLate: res.isLate,
      score: g.total, fullScore: g.fullScore,
      submittedAt: new Date().toISOString(), usedMinutes: usedMin,
      switchCount: a.switchCount, answers: map
    });
    e.myStatus = e.scoreRelease === 'MANUAL' ? 'SUBMITTED_PENDING_RELEASE' : 'GRADED';
    e.submittedCount++;

    // 错题入库（DR-WRONG-07：由 exam.wrong_to_book 控制）
    if (e.wrongToBook) {
      g.perItem.forEach(function (it) {
        if (it.grade.isCorrect === false && !it.grade.needsManualGrading) {
          var existing = null;
          DB.wrongQuestions.forEach(function (w) { if (w.questionId === it.q.id) existing = w; });
          var upd = R.applyWrongBook(existing, it.q.id, false, {
            nowIso: new Date().toISOString(), source: '考试', bankId: it.q.bankId
          });
          if (existing) Object.keys(upd).forEach(function (k) { existing[k] = upd[k]; });
          else DB.wrongQuestions.unshift(upd);
        }
      });
    }

    APP.attempt = null;
    clearTimers();
    APP.goto('#/exams/' + e.id + '/result/' + atId);
    toast('交卷成功' + (res.isLate ? '（超时提交，已标注）' : ''), 'ok');
  }

  // ==================== 各种弹层 ====================
  function confirmDialog(title, consequence, scope, onOk) {
    showModal({
      title: title,
      body: '<div class="consequence">' + consequence + '</div>' +
        '<div class="scope">' + scope + '</div>',
      okText: '确认', danger: true, onOk: onOk
    });
  }

  function showQuestionPreview(qid) {
    var qq = DB.questions[qid];
    if (!qq) { toast('题目已删除', 'err'); return; }
    var body = V.questionBlock(qq, null, false, 'preview') +
      '<div class="divider"></div>' +
      '<div class="small"><b>正确答案：</b>' +
        (qq.type === 'BLANK'
          ? (qq.blanks || []).map(function (b) { return '第 ' + b.no + ' 空 = ' + b.answers.join(' | '); }).join('；')
          : qq.type === 'SHORT' ? '（待人工批改）' : (qq.correct || []).join(''))
        + '</div>' +
      '<div class="small mt8"><b>解析：</b>' + V.esc(qq.analysis || '暂无') + '</div>' +
      '<div class="divider"></div>' +
      '<div class="tiny muted">题型：' + qq.type + ' · 难度 ' + qq.difficulty + ' · 满分 ' + qq.maxScore +
        ' · 所属题库：' + (DB.banks.filter(function (b) { return b.id === qq.bankId; })[0] || {}).name + '</div>';
    showDrawer('题目详情', body, '<button class="btn" data-act="close-drawer">关闭</button>');
  }

  function openAddQuestion(bankId) {
    // P-06 录题抽屉（7.5 / 6.2）
    var body = '' +
      '<div class="field"><label>题型<span class="req">*</span></label>' +
        '<div class="pill-row">' +
          ['单选', '多选', '判断', '填空', '简答(P1)'].map(function (t, i) {
            return '<button class="btn btn-sm' + (i === 0 ? ' btn-primary' : '') + '" data-act="noop">' + t + '</button>';
          }).join('') +
        '</div></div>' +
      '<div class="field"><label>题干<span class="req">*</span></label>' +
        '<textarea class="textarea" rows="3" placeholder="支持加粗、斜体、下划线、列表、图片（≤2MB/张，≤10 张）"></textarea>' +
        '<div class="hint">纯文本长度 ≥ 1 且 ≤ 5000 字（C-03）</div></div>' +
      '<div class="field"><label>选项</label>' +
        ['A', 'B', 'C', 'D'].map(function (k, i) {
          return '<div class="row mb8"><span class="badge gray">' + k + '</span>' +
            '<input class="input" placeholder="选项内容">' +
            '<button class="btn btn-sm' + (i === 0 ? ' btn-primary' : '') + '">正确</button>' +
            '<button class="btn btn-sm btn-ghost">✕</button></div>';
        }).join('') +
        '<div class="hint">选项数 2–8；单选/判断恰 1 个正确项；多选 ≥2 个正确项</div></div>' +
      '<div class="field"><label>解析</label><textarea class="textarea" rows="2"></textarea></div>' +
      '<div class="grid g3">' +
        '<div class="field"><label>章节</label><select class="select"><option>第 3 章 树与二叉树</option></select></div>' +
        '<div class="field"><label>难度</label><select class="select"><option>1 易</option><option selected>3 中</option><option>5 难</option></select></div>' +
        '<div class="field"><label>标签</label><input class="input" placeholder="选填"></div>' +
      '</div>' +
      '<div class="card card-pad" style="background:var(--c-bg)">' +
        '<div class="small muted"><b>切换题型时：</b>保留题干与解析，清空答案区并提示「答案设置已按新题型重置」（6.2）。' +
        '<br><b>未保存关闭：</b>二次确认「放弃未保存的更改？」，草稿本地暂存（A-33）。</div></div>';
    showDrawer('新增题目', body,
      '<button class="btn" data-act="close-drawer">取消</button>' +
      '<button class="btn" data-act="toast" data-msg="演示：已保存并继续新增">保存并继续新增</button>' +
      '<button class="btn btn-primary" data-act="toast" data-msg="演示：已保存">保存</button>', '720px');
  }

  function openApproval() {
    var body = '<div class="small muted mb12">待审批 ' + DB.pendingJoin.length + ' 条。' +
      '待审批状态的成员看不到群组内容（W-16）。</div>' +
      DB.pendingJoin.map(function (p) {
        return '<div class="card card-pad mb12">' +
          '<div class="row mb8"><span class="avatar">' + V.esc(p.name[0]) + '</span>' +
            '<div><div class="bold small">' + V.esc(p.name) + '</div>' +
            '<div class="tiny muted">' + V.esc(p.account) + ' · ' + V.relTime(p.appliedAt) + '</div></div></div>' +
          '<div class="small muted mb12">申请说明：' + V.esc(p.note) + '</div>' +
          '<div class="row"><button class="btn btn-sm btn-primary" data-act="approve-join" data-id="' + p.id + '">通过</button>' +
            '<button class="btn btn-sm btn-danger" data-act="reject-join" data-id="' + p.id + '">驳回</button>' +
            '<span class="tiny muted">驳回必须填原因</span></div>' +
          '</div>';
      }).join('') +
      '<div class="card card-pad" style="background:var(--c-bg)">' +
        '<div class="small muted">批量通过/驳回：勾选后可一次处理。驳回时弹出原因输入框，原因会随站内信发送给申请人（JOIN_REJECTED）。</div></div>';
    showDrawer('入组申请审批', body,
      '<button class="btn" data-act="close-drawer">关闭</button>' +
      '<button class="btn btn-primary" data-act="approve-all-join">全部通过</button>');
  }

  function openUploadDrawer() {
    // 7.26 上传抽屉
    var body = '' +
      '<div class="field"><label>文件<span class="req">*</span></label>' +
        '<div style="border:2px dashed var(--c-border-strong);border-radius:8px;padding:22px;text-align:center">' +
          '<div style="font-size:24px;opacity:.5;margin-bottom:6px">⇪</div>' +
          '<div class="small">拖拽多个文件到此处，或点击选择</div>' +
          '<div class="tiny muted mt8">白名单：pdf/ppt/pptx/doc/docx/xls/xlsx/txt、jpg/png/gif/webp、mp4/mp3（A-17）</div>' +
          '<div class="tiny muted">单文件上限 200MB（可配置）</div>' +
        '</div></div>' +
      '<div class="field"><label>上传进度</label>' +
        '<div class="up-file"><span class="fname">平衡二叉树（AVL）图解.pdf</span>' +
          '<div class="bar green"><i style="width:100%"></i></div><span class="badge green">成功</span></div>' +
        '<div class="up-file"><span class="fname">第 4 章 图·拓扑排序动画.pptx</span>' +
          '<div class="bar"><i style="width:38%"></i></div><span class="badge blue">转码中</span></div>' +
        '<div class="up-file"><span class="fname">图的最短路径算法讲义.docx</span>' +
          '<div class="bar red"><i style="width:100%"></i></div><span class="badge red">转码失败</span>' +
          '<button class="btn btn-sm">重试</button></div>' +
        '<div class="up-file"><span class="fname">网络协议栈.pdf</span>' +
          '<div class="bar"><i style="width:0%"></i></div><span class="badge gray">排队</span></div>' +
      '</div>' +
      '<div class="divider"></div>' +
      '<div class="field"><label>名称</label><input class="input" value="平衡二叉树（AVL）图解" placeholder="默认取文件名去扩展名，≤100 字"></div>' +
      '<div class="grid g2">' +
        '<div class="field"><label>分类</label><select class="select"><option>第 3 章 树与二叉树</option></select>' +
          '<div class="hint">可「+ 新建分类」内联创建</div></div>' +
        '<div class="field"><label>封面</label><select class="select"><option>取首帧 / 类型默认图标</option></select></div>' +
      '</div>' +
      '<div class="field"><label>说明</label><textarea class="textarea" rows="2" placeholder="≤500 字"></textarea></div>' +
      '<div class="field"><label>可见范围<span class="req">*</span></label>' +
        '<div class="pill-row mb8">' +
          '<label class="badge blue" style="padding:6px 12px;cursor:pointer"><input type="radio" name="scope" checked style="margin-right:5px">全员</label>' +
          '<label class="badge gray" style="padding:6px 12px;cursor:pointer"><input type="radio" name="scope" style="margin-right:5px">指定分组（多选）</label>' +
          '<label class="badge gray" style="padding:6px 12px;cursor:pointer"><input type="radio" name="scope" style="margin-right:5px">指定成员（多选）</label>' +
        '</div>' +
        '<div class="hint">可见范围为空会阻断保存并提示「请选择可见范围」；复用 C-08 成员选择器。' +
        '批量上传时支持「统一设置」与「逐个设置」切换。</div></div>' +
      '<div class="card card-pad" style="background:var(--c-bg)">' +
        '<div class="small muted"><b>校验文案：</b>类型不在白名单 → 「不支持该文件类型，允许：PDF、Word、Excel、PPT、TXT、图片、MP4、MP3」（EC-FILE-001）；' +
        '超大小 → 「文件超过 {上限}，请压缩或拆分后上传」（EC-FILE-002）。</div></div>';
    showDrawer('上传课件', body,
      '<button class="btn" data-act="close-drawer">取消</button>' +
      '<button class="btn btn-primary" data-act="toast" data-msg="演示：课件已上传，转码完成后卡片出现">开始上传</button>', '720px');
  }

  function openEvalDrawer() {
    var body = '' +
      '<div class="field"><label>被评价学员</label><select class="select">' +
        DB.members.slice(0, 6).map(function (m) { return '<option>' + V.esc(m.name) + '</option>'; }).join('') +
        '</select></div>' +
      '<div class="field"><label>快捷模板（4 条）</label>' +
        '<div class="pill-row">' +
          ['进度稳定', '提问积极', '需加强练习', '作业按时'].map(function (t) {
            return '<button class="btn btn-sm" data-act="noop">' + t + '</button>';
          }).join('') + '</div></div>' +
      '<div class="field"><label>评价内容<span class="req">*</span></label>' +
        '<textarea class="textarea" rows="4" placeholder="结合近 30 天刷题量、正确率、均分与完成率给出具体建议"></textarea></div>' +
      '<div class="field"><label>评分</label><input class="input" type="number" step="0.5" min="1" max="5" value="4.5"></div>' +
      '<div class="field"><label>可见范围<span class="req">*</span></label>' +
        '<div class="pill-row">' +
          '<label class="badge blue" style="padding:6px 12px;cursor:pointer"><input type="radio" name="ev" checked style="margin-right:5px">全组可见</label>' +
          '<label class="badge gray" style="padding:6px 12px;cursor:pointer"><input type="radio" name="ev" style="margin-right:5px">仅本组可见</label>' +
          '<label class="badge gray" style="padding:6px 12px;cursor:pointer"><input type="radio" name="ev" style="margin-right:5px">仅本人可见</label>' +
        '</div>' +
        '<div class="hint">可见范围非「全组」时，其他成员看不到这条评价（W-13 判据）。</div></div>' +
      '<div class="card card-pad" style="background:var(--c-bg)">' +
        '<div class="small muted">修改评价会保留历史时间线的前后版本（FR-EVAL-05，P1）；' +
        '被评价人已退组时历史保留但不可新增。</div></div>';
    showDrawer('写评价', body,
      '<button class="btn" data-act="close-drawer">取消</button>' +
      '<button class="btn btn-primary" data-act="submit-eval">提交评价</button>');
  }

  function pickLeader(teamId) {
    var t = DB.teams.filter(function (x) { return x.id === teamId; })[0];
    if (!t) return;
    // 组长选择器只列本组成员（W-22 判据）
    var body = '<div class="small muted mb12">选择器仅列出<b>本组 ' + t.memberIds.length + ' 名成员</b>，不会出现其他分组成员。</div>' +
      '<div class="col">' + t.memberIds.map(function (mid) {
        var m = DB.members.filter(function (x) { return x.id === mid; })[0];
        if (!m) return '';
        return '<label class="member-chip" style="cursor:pointer">' +
          '<input type="radio" name="leader" ' + (m.id === t.leaderId ? 'checked' : '') + '>' +
          '<span class="avatar" style="width:20px;height:20px;font-size:10px">' + V.esc(m.name[0]) + '</span>' +
          V.esc(m.name) + (m.id === t.leaderId ? '<span class="leader-tag">当前组长</span>' : '') + '</label>';
      }).join('') + '</div>';
    showDrawer('指定组长 · ' + t.name, body,
      '<button class="btn" data-act="close-drawer">取消</button>' +
      '<button class="btn btn-primary" data-act="toast" data-msg="演示：组长已变更">确定</button>');
  }

  function batchImport() {
    var body = '<div class="field"><label>粘贴成员列表</label>' +
      '<textarea class="textarea" rows="6" placeholder="每行一个昵称或账号，例如：\n陈嘉禾\n周雨桐\n不存在的昵称">' +
      '</textarea></div>' +
      '<div class="card card-pad" style="background:var(--c-warn-weak);border-color:#f0d9a8">' +
        '<div class="small" style="color:#8a5a00"><b>解析预览：</b>将列出「匹配成功 N 人」与「未匹配昵称 M 个」。' +
        '未匹配的昵称单独列出，不阻断其余成员的导入（7.16 P-21）。</div></div>';
    showDrawer('粘贴批量导入成员', body,
      '<button class="btn" data-act="close-drawer">取消</button>' +
      '<button class="btn btn-primary" data-act="toast" data-msg="演示：已匹配 2 人，1 个昵称未匹配">确认导入</button>');
  }

  function urgeOne(userId) {
    if (APP.urgeCount >= 3) {
      toast('今日已达催办上限（3 次），按钮置灰（W-12）', 'err');
      return;
    }
    APP.urgeCount++;
    render();
    toast('已催办，站内信已发送（TASK_URGED）· 今日第 ' + APP.urgeCount + ' 次', 'ok');
    if (APP.urgeCount >= 3) {
      setTimeout(function () { toast('已达上限，批量催办按钮将置灰', 'err'); }, 400);
    }
  }

  function urgeBatch() {
    if (APP.urgeCount >= 3) { toast('今日已达催办上限', 'err'); return; }
    APP.urgeCount++;
    render();
    toast('已批量催办未完成成员 · 今日第 ' + APP.urgeCount + ' 次', 'ok');
  }

  function wizardValidate() {
    var st = APP.wizard;
    if (st.step === 1) {
      if (!st.name.trim()) { toast('请填写考试名称', 'err'); return false; }
      return true;
    }
    if (st.step === 2) {
      if (!st.selectedBanks.length) { toast('请至少选择 1 个群组题库', 'err'); return false; }
      if (st.selectedBanks.length > 3) { toast('最多选择 3 个题库（EC-EXAM-001 变体）', 'err'); return false; }
      var avail = { SINGLE: 0, MULTIPLE: 0, JUDGE: 0, BLANK: 0, SHORT: 0 };
      st.selectedBanks.forEach(function (bid) {
        var b = DB.banks.filter(function (x) { return x.id === bid; })[0];
        if (!b) return;
        Object.keys(b.dist || {}).forEach(function (t) { avail[t] = (avail[t] || 0) + b.dist[t]; });
      });
      var totalQ = 0, bad = [];
      Object.keys(st.quota).forEach(function (t) {
        if (st.quota[t].n > avail[t]) bad.push(t + '（需 ' + st.quota[t].n + '，可用 ' + avail[t] + '）');
        totalQ += st.quota[t].n;
      });
      if (bad.length) { toast('抽题不足：' + bad.join('、'), 'err'); return false; }
      if (totalQ === 0) { toast('题量为 0，无法发布', 'err'); return false; }
      st.totalQ = totalQ;
      var ts = 0; Object.keys(st.quota).forEach(function (t) { ts += st.quota[t].n * st.quota[t].score; });
      st.totalScore = ts;
      return true;
    }
    return true;
  }

  function toggleSpaceMenu() {
    var items = [{ label: '个人空间', href: '#/' }].concat(
      DB.groups.map(function (g) { return { label: g.name, href: '#/g/' + g.id + '/overview' }; })
    );
    var body = '<div class="small muted mb12">切换空间会保持上下文（DR-NAV-01）；右侧显示我在该群组的角色。</div>' +
      '<div class="col">' + items.map(function (it) {
        return '<a class="member-chip" href="' + it.href + '" style="cursor:pointer">' +
          V.esc(it.label) + '</a>';
      }).join('') + '</div>';
    showDrawer('切换空间', body, '<button class="btn" data-act="close-drawer">关闭</button>');
  }

  // 追加的事件（抽屉内的动作）
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    var act = el.dataset.act;
    if (act === 'approve-join' || act === 'reject-join' || act === 'approve-all-join') {
      if (act === 'reject-join') {
        showModal({
          title: '驳回入组申请',
          body: '<div class="field"><label>驳回原因<span class="req">*</span></label>' +
            '<textarea class="textarea" rows="3" placeholder="例如：无法核实学号信息"></textarea>' +
            '<div class="err">驳回原因必填，不接受空原因</div></div>' +
            '<div class="small muted">原因会随站内信（JOIN_REJECTED）发送给申请人。</div>',
          okText: '确认驳回', danger: true,
          onOk: function () { closeDrawer(); toast('演示：已驳回，通知已发送', 'ok'); }
        });
        return;
      }
      if (act === 'approve-all-join') {
        DB.pendingJoin = [];
        closeDrawer(); render(); toast('演示：已全部通过审批', 'ok');
        return;
      }
      DB.pendingJoin = DB.pendingJoin.filter(function (p) { return p.id !== el.dataset.id; });
      closeDrawer(); render(); toast('演示：已通过审批，该成员现在可见群组内容', 'ok');
    } else if (act === 'submit-eval') {
      DB.evaluations.unshift({
        id: 'ev_new', groupId: 'g_ds2026', targetUserId: 'u_01', targetName: '陈嘉禾',
        authorName: DB.me.nickname, authorRole: '组长', createdAt: new Date().toISOString(),
        unread: false, scope: 'TEAM', scopeLabel: '仅本组可见', score: 4.5,
        tags: ['进度稳定'], text: '（演示新提交）近 30 天刷题稳定，建议保持。'
      });
      closeDrawer();
      toast('评价已提交', 'ok');
      APP.goto('#/me/evaluations');
    }
  });

  // ==================== 拖拽分组（W-22） ====================
  function bindDragDrop() {
    var chips = document.querySelectorAll('.member-chip[draggable="true"]');
    var zones = document.querySelectorAll('[data-drop]');
    if (!chips.length) return;

    chips.forEach(function (chip) {
      chip.addEventListener('dragstart', function (ev) {
        chip.classList.add('dragging');
        ev.dataTransfer.setData('text/plain', JSON.stringify({
          member: chip.dataset.member, from: chip.dataset.from
        }));
        ev.dataTransfer.effectAllowed = 'move';
      });
      chip.addEventListener('dragend', function () { chip.classList.remove('dragging'); });
    });

    zones.forEach(function (z) {
      z.addEventListener('dragover', function (ev) {
        ev.preventDefault();
        ev.dataTransfer.dropEffect = 'move';
        z.closest('.team-card').classList.add('dragover');
      });
      z.addEventListener('dragleave', function () {
        z.closest('.team-card').classList.remove('dragover');
      });
      z.addEventListener('drop', function (ev) {
        ev.preventDefault();
        z.closest('.team-card').classList.remove('dragover');
        var data;
        try { data = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch (e) { return; }
        var toTeam = z.dataset.drop;
        if (data.from === toTeam) return;

        // 跨组确认（W-22 判据）
        var fromT = DB.teams.filter(function (t) { return t.id === data.from; })[0];
        var toT = DB.teams.filter(function (t) { return t.id === toTeam; })[0];
        var m = DB.members.filter(function (x) { return x.id === data.member; })[0];
        showModal({
          title: '跨组移动确认',
          body: '<div class="scope">成员 <b>' + V.esc(m ? m.name : '') + '</b> 已在 <b>' + V.esc(fromT ? fromT.name : '') + '</b>，' +
            '是否移动到 <b>' + V.esc(toT ? toT.name : '') + '</b>？</div>' +
            '<div class="small muted">同一成员在群组内只能归属一个分组（同组唯一）。移动后原组的任务派发不再覆盖该成员。</div>',
          okText: '确认移动',
          onOk: function () {
            if (fromT) fromT.memberIds = fromT.memberIds.filter(function (x) { return x !== data.member; });
            if (toT) toT.memberIds.push(data.member);
            if (m) m.teamId = toTeam;
            // 原组长若被移走，清空组长
            if (fromT && fromT.leaderId === data.member) fromT.leaderId = fromT.memberIds[0] || null;
            render();
            toast('成员已移动到 ' + (toT ? toT.name : ''), 'ok');
          }
        });
      });
    });
  }

  // ==================== 演示面板（覆盖 W-01 ~ W-23） ====================
  var WALK_STEPS = [
    { id: 'W-01', t: '工作台空态 3 张引导卡', route: '#/', fn: function () { APP.workbenchEmpty = true; } },
    { id: 'W-02', t: '导入向导三步 + 错误清单', route: '#/banks/b_grp_ds_ch3/import', fn: function () { APP.importState = { step: 1, onlyValid: true, phase: 'IDLE' }; } },
    { id: 'W-03', t: '题库详情新增多选题', route: '#/banks/b_grp_ds_ch3', fn: null },
    { id: 'W-04', t: '开始练习并退出再进入（续做）', route: '#/practice/sessions/ps_001', fn: function () { APP.practiceIndex = 3; } },
    { id: 'W-05', t: '答错后进错题本（错误次数+连对）', route: '#/wrong', fn: function () { APP.wrongTab = 'ACTIVE'; } },
    { id: 'W-06', t: '群组发起考试 → 组卷配额表', route: '#/g/g_ds2026/exams/new', fn: function () { APP.wizard.step = 2; } },
    { id: 'W-07', t: '学员视角参加考试（未开考置灰）', route: '#/exams/ex_001', fn: function () { APP.role = 'member'; } },
    {
      id: 'W-08', t: '触发自动保存失败态（UNSYNCED → ERROR 递进）', route: '#/exams/ex_002/attempt/at_new',
      fn: function () {
        APP.role = 'member';
        APP.initAttempt('ex_002');
        // 8.5 状态机：UNSYNCED（橙条，重试中）→ 重试耗尽 → ERROR（红条常驻 + 立即重试）
        APP.attempt.saveState = 'UNSYNCED';
        APP.attempt.pendingQueue = [1, 2, 3, 4, 5];
        setTimeout(function () {
          if (!APP.attempt || APP.attempt.examId !== 'ex_002') return;
          APP.attempt.saveState = 'ERROR';
          updateSaveState();
          toast('演示：重试 3 次仍失败 → 转 ERROR（红条常驻）', 'err');
        }, 2200);
      }
    },
    { id: 'W-09', t: '交卷二次确认（未答题数）', route: '#/exams/ex_002/attempt/at_new', fn: function () { APP.initAttempt('ex_002'); } },
    { id: 'W-10', t: '成绩单 + 只看错题', route: '#/exams/ex_002/result/at_001b', fn: function () { APP.onlyWrong = false; } },
    { id: 'W-11', t: '任务详情（统计卡 + 按分组折叠）', route: '#/g/g_ds2026/tasks/tk_001', fn: function () { APP.role = 'admin'; APP.taskViewBy = 'team'; } },
    { id: 'W-12', t: '组长催办 → 4 次置灰', route: '#/g/g_ds2026/tasks/tk_001', fn: function () { APP.role = 'leader'; APP.taskViewBy = 'member'; APP.urgeCount = 0; } },
    { id: 'W-13', t: '提交评价 → 学员我的评价未读', route: '#/me/evaluations', fn: null },
    { id: 'W-14', t: '404 合并视图 / 抽题不足阻断', route: '#/exams/ex_not_exist/result/x', fn: null },
    { id: 'W-15', t: '375px 考试作答页（需手动缩窗）', route: '#/exams/ex_002/attempt/at_new', fn: function () { APP.initAttempt('ex_002'); } },
    { id: 'W-16', t: '入组申请审批（驳回必填原因）', route: '#/g/g_ds2026/members', fn: null },
    { id: 'W-17', t: '群组概览（快捷卡按角色裁剪）', route: '#/g/g_ds2026/overview', fn: function () { APP.role = 'admin'; } },
    { id: 'W-18', t: '管理员上传课件（逐文件进度）', route: '#/g/g_ds2026/coursewares', fn: function () { APP.role = 'admin'; } },
    { id: 'W-19', t: '成员预览课件 + 心跳 + 范围外 404', route: '#/g/g_ds2026/coursewares/cw_01', fn: function () { APP.role = 'member'; } },
    { id: 'W-20', t: '登录失败 5 次触发验证码', route: '#/login', fn: function () { APP.loggedIn = false; APP.login = { tab: 'login', account: 'demo_user_01', failCount: 4, needCaptcha: false, error: '' }; } },
    { id: 'W-21', t: '校验 Demo 数据均为虚构', route: '#/', fn: function () { APP.workbenchEmpty = false; } },
    { id: 'W-22', t: '分组管理拖拽 + 跨组确认', route: '#/g/g_ds2026/teams', fn: function () { APP.role = 'admin'; } },
    { id: 'W-23', t: '组长视角只渲染本组', route: '#/g/g_ds2026/teams', fn: function () { APP.role = 'leader'; } }
  ];

  function runWalkStep(wid) {
    var s = WALK_STEPS.filter(function (x) { return x.id === wid; })[0];
    if (!s) return;
    if (s.fn) s.fn();
    APP.demoOpen = false;
    // 引导提示
    var hints = {
      'W-01': '空态应出现 3 张引导卡：导入题库 / 手工录题 / 加入群组',
      'W-02': '点上传区 → 自动进入第 2 步；可见 4 个汇总数字、预览表、错误清单、重复清单；「仅导入合法行」默认勾选',
      'W-03': '点右上「新增题目」→ 抽屉打开；切换题型时题干保留；少选答案会被阻断',
      'W-04': '应从第 4 题继续（上次题号），顶部进度条显示 4/10',
      'W-05': '未掌握 Tab：多选题错误 2 次 1 条记录；TCP 同题面在 2 个题库各 1 条（W-02 口径）',
      'W-06': '步骤 2 可见配额表；把某题型数量改大 → 该行红框 + 吸底汇总条变红 + 下一步禁用',
      'W-07': '未开考：按钮置灰 + 倒计时；勾选「我已了解」后才可点',
      'W-08': '先出现橙色条「N 题未同步，正在重试」（8.5 UNSYNCED）→ 2 秒后重试耗尽转红色常驻条「部分答案未保存，请检查网络」+ 「立即重试」（8.5 ERROR）→ 点重试后转「已保存」',
      'W-09': '点交卷 → 弹窗显示已答/未答/标记三个数字；取消后倒计时继续',
      'W-10': '分数应为 28（两次作答取最高分，DR-TASK-00）；勾选「只看错题」过滤',
      'W-11': '4 个统计卡 + 按分组折叠（完成率低的组默认展开）+ 仅未完成筛选',
      'W-12': '连续点催办 3 次后，第 4 次按钮置灰并提示上限',
      'W-13': '填写并提交评价 → 跳「我的评价」，新评价带未读蓝点；「仅本组可见」的其他成员看不到',
      'W-14': '当前应显示 404 合并视图：不显示对象名称，文案「内容不存在或无权访问」',
      'W-15': '把浏览器窗口缩到 375px：三栏变单栏、答题卡变抽屉、吸顶条显示题号/时间/交卷',
      'W-16': '点右上「待审批」→ 弹层；点驳回 → 必填原因输入框',
      'W-17': '管理员 7 张快捷卡全显；切到成员角色后只剩 5 张（隐藏「成员」「分组」）',
      'W-18': '点「上传课件」→ 抽屉内有 4 个文件的独立进度与状态；可见范围为三选一',
      'W-19': 'PDF 预览可翻页/缩放；点「模拟 30 秒心跳」学习时长 +30 秒',
      'W-20': '账号已填，随便输个不合规密码点登录 → 失败计数到 5 出现图形验证码',
      'W-21': '全部页面均无真实姓名/学号/手机号；示例数据为构造值',
      'W-22': '把一个成员从 A 组拖到 B 组 → 弹出跨组确认；「指定组长」只列本组成员',
      'W-23': '组长视角只渲染本组，顶部有黄色提示条说明范围限制'
    };
    APP.goto(s.route);
    setTimeout(function () { toast('【' + s.id + '】' + (hints[s.id] || s.t)); }, 260);
  }

  function demoPanel() {
    var html = '<div class="demo-panel' + (APP.demoOpen ? '' : ' hidden') + '" id="demoPanel">' +
      '<h3>演示面板</h3>' +
      '<div class="dp-sub">走查脚本对应 design.md 13.2 的 W-01 ~ W-23</div>' +

      '<div class="dp-sec">当前身份（影响快捷卡/权限渲染）</div>' +
      '<div class="role-switch">' +
        Object.keys(DB.identities).map(function (k) {
          var it = DB.identities[k];
          return '<button class="' + (APP.role === k ? 'on' : '') + '" data-act="demo-role" data-role="' + k + '">' + it.label + '</button>';
        }).join('') +
      '</div>' +
      '<div class="tiny muted" style="margin-top:4px">' + V.esc(DB.identities[APP.role].desc) + '</div>' +

      '<div class="dp-sec">走查步骤</div>' +
      WALK_STEPS.map(function (s) {
        return '<div class="dp-item" data-act="demo-w" data-w="' + s.id + '" style="cursor:pointer">' +
          '<b>' + s.id + '</b>' + V.esc(s.t) + '</div>';
      }).join('') +

      '<div class="dp-sec">其它</div>' +
      '<div class="dp-item" data-act="demo-toggle-login" style="cursor:pointer">切到登录页（W-20）</div>' +
      '<div class="dp-item" data-act="demo-reset" style="cursor:pointer">重置演示数据</div>' +
      '<div class="tiny muted" style="margin-top:10px;line-height:1.6">' +
        '本 Demo 无后端，判分/倒计时/完成率均由 9.1–9.4 的规则函数真实计算。' +
        '规则自检：<code>node docs/demo/test-rules.js</code>。' +
      '</div>' +
    '</div>';
    return html;
  }

  // 键盘快捷键（DAC-10 / 7.11 无障碍：A–D 选择，←/→ 翻题）
  document.addEventListener('keydown', function (ev) {
    if (!APP.attempt || APP.route.indexOf('/attempt/') === -1) return;
    var tag = (ev.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    var k = ev.key.toUpperCase();
    if (['A', 'B', 'C', 'D', 'T', 'F'].indexOf(k) !== -1) {
      pickOption(k);
      ev.preventDefault();
    } else if (ev.key === 'ArrowRight' && APP.attempt.index < 99) {
      APP.attempt.index++;
      if (APP.attempt.index > 7) APP.attempt.index = 7;
      render(); ev.preventDefault();
    } else if (ev.key === 'ArrowLeft' && APP.attempt.index > 0) {
      APP.attempt.index--;
      render(); ev.preventDefault();
    }
  });

  // 考试作答页的选项选择需要单独处理（考试用 APP.attempt，练习用 practiceSessions）
  var origPick = pickOption;
  pickOption = function (key) {
    if (APP.route.indexOf('/attempt/') !== -1 && APP.attempt) {
      var a = APP.attempt;
      var e = DB.exams.filter(function (x) { return x.id === a.examId; })[0];
      var qq = DB.questions[e.paperItems[a.index]];
      if (!qq) return;
      if (qq.type === 'SHORT') return;

      var cur = a.answers[qq.id];
      if (qq.type === 'BLANK') return; // 填空由 input 处理

      if (!cur) cur = a.answers[qq.id] = { selected: [] };
      if (!cur.selected) cur.selected = [];

      if (qq.type === 'MULTIPLE') {
        var i = cur.selected.indexOf(key);
        if (i === -1) cur.selected.push(key); else cur.selected.splice(i, 1);
      } else {
        cur.selected = [key];
      }

      // C5-01 节流：PENDING → SAVING → SAVED（演示压缩为 400ms）
      a.saveState = 'PENDING';
      updateSaveState();
      setTimeout(function () {
        if (!APP.attempt) return;
        APP.attempt.saveState = 'SAVING';
        updateSaveState();
        setTimeout(function () {
          if (!APP.attempt) return;
          if (APP.demoToggles.saveFail) {
            APP.attempt.saveState = 'UNSYNCED';
            APP.attempt.pendingQueue = [1];
          } else {
            APP.attempt.saveState = 'SAVED';
          }
          updateSaveState();
        }, 320);
      }, 260);

      render();
      return;
    }
    origPick(key);
  };

  // 填空输入（考试作答页）
  document.addEventListener('input', function (ev) {
    var el = ev.target;
    if (!el.dataset || el.dataset.act !== 'fill-blank') return;
    if (APP.route.indexOf('/attempt/') !== -1 && APP.attempt) {
      var a = APP.attempt;
      var e = DB.exams.filter(function (x) { return x.id === a.examId; })[0];
      var qq = DB.questions[e.paperItems[a.index]];
      if (!qq) return;
      var idx = parseInt(el.dataset.idx, 10);
      var cur = a.answers[qq.id];
      if (!cur) cur = a.answers[qq.id] = { blanks: [] };
      if (!cur.blanks) cur.blanks = [];
      cur.blanks[idx] = el.value;
    }
  });

  // ==================== 启动 ====================
  function boot() {
    window.addEventListener('hashchange', render);
    if (!location.hash) location.hash = '#/';
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
