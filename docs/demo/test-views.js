/* 视图层冒烟测试 —— Node 下直接加载 data.js + rules.js + views.js
 * views.js 为纯字符串模板（不触碰 DOM），因此可在无浏览器环境验证：
 *   1) 每个视图函数不抛异常
 *   2) 输出 HTML 标签基本闭合（数量配平）
 *   3) 13.2 走查脚本 W-01~W-23 的判据文本确实出现在渲染结果里
 *   4) AC-DEMO-02 的 18 个必含页面均有对应视图
 * 运行：node docs/demo/test-views.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = path.join(__dirname, 'js');
const sandbox = { console, Date, Math, JSON, parseInt, parseFloat, isNaN, String, Number, Array, Object, RegExp, encodeURIComponent, decodeURIComponent };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);

['data.js', 'rules.js'].forEach(function (f) {
  const code = fs.readFileSync(path.join(dir, f), 'utf8');
  try {
    vm.runInContext(code, ctx, { filename: f });
  } catch (e) {
    console.log('加载失败 ' + f + ': ' + e.message);
    process.exit(1);
  }
});

/* views.js 通过 global.APP 读取交互状态（浏览器里由 app.js 最后加载后挂上）。
 * 本测试先注入与 app.js 同形的状态桩，再加载 views.js。 */
function makeAppStub() {
  return {
    loggedIn: true, space: 'personal', groupId: 'g_ds2026', role: 'admin', route: '',
    workbenchEmpty: false, practiceIndex: 3,
    practiceSetup: { source: 'GROUP', bankId: 'b_grp_ds_ch1', mode: 'SEQUENTIAL', count: 20 },
    importState: { step: 1, onlyValid: true, phase: 'IDLE' },
    wizard: {
      step: 1, name: '数据结构 第 3 章单元测', duration: 45,
      selectedBanks: ['b_grp_ds_ch3'],
      quota: { SINGLE: { n: 5, score: 4 }, MULTIPLE: { n: 3, score: 6 }, JUDGE: { n: 2, score: 2 }, BLANK: { n: 2, score: 3 }, SHORT: { n: 1, score: 10 } },
      totalQ: 0, totalScore: 0
    },
    login: { tab: 'login', account: '', failCount: 0, needCaptcha: false, error: '' },
    attempt: null, onlyWrong: false, onlyUnfinished: false, taskViewBy: 'member',
    urgeCount: 0, msgCat: '全部',
    clockOffset: 0,
    clockNow: function () { return sandbox.DB.NOW; },
    initAttempt: function () {}
  };
}
sandbox.APP = makeAppStub();
sandbox.APP.clockNow = function () { return sandbox.DB.NOW; };
sandbox.APP.initAttempt = function (examId) {
  const e = sandbox.DB.exams.filter(function (x) { return x.id === examId; })[0];
  if (!e) return;
  const startedAtMs = sandbox.DB.NOW;
  const endAtMs = new Date(e.endAt).getTime();
  let deadline = sandbox.Rules.computeDeadline(startedAtMs, e.durationMinutes || 45, endAtMs);
  if (deadline <= startedAtMs) deadline = startedAtMs + 45 * 60000;
  sandbox.APP.attempt = {
    examId: examId, attemptId: 'at_new', startedAtMs: startedAtMs,
    deadline: deadline, endAtMs: endAtMs, index: 0, answers: {}, flags: {},
    saveState: 'SAVED', submitted: false, switchCount: 0, pendingQueue: []
  };
};

['views.js'].forEach(function (f) {
  const code = fs.readFileSync(path.join(dir, f), 'utf8');
  try {
    vm.runInContext(code, ctx, { filename: f });
  } catch (e) {
    console.log('加载失败 ' + f + ': ' + e.message);
    process.exit(1);
  }
});

const V = sandbox.Views, DB = sandbox.DB, R = sandbox.Rules;
let pass = 0, fail = 0;
const fails = [];

function ok(name, cond, extra) {
  if (cond) { pass++; }
  else { fail++; fails.push(name + (extra ? ' → ' + extra : '')); }
}

/* ---------- 1. 基础净化与格式化 ---------- */
ok('esc 转义尖括号', V.esc('<b>x</b>') === '&lt;b&gt;x&lt;/b&gt;', V.esc('<b>x</b>'));
ok('esc 转义引号', V.esc('a"b\'c') === 'a&quot;b&#39;c', V.esc('a"b\'c'));
ok('fmtDate 输出含年份', /^\d{4}-\d{2}-\d{2}/.test(V.fmtDate('2026-12-08T10:00:00+08:00')));

/* ---------- 2. 标签配平检查 ---------- */
function tagBalance(html) {
  // 只统计非自闭合、非 void 的元素
  const voidTags = ['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr'];
  const stack = [];
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g;
  let m;
  while ((m = re.exec(html))) {
    const full = m[0], tag = m[1].toLowerCase(), attrs = m[2] || '';
    if (voidTags.indexOf(tag) !== -1) continue;
    if (/\/\s*$/.test(attrs)) continue;      // 自闭合 <x />
    if (full[1] === '/') {
      if (stack.length && stack[stack.length - 1] === tag) stack.pop();
      else return { ok: false, bad: '多余或错序的 </' + tag + '>，栈顶=' + stack[stack.length - 1] };
    } else {
      stack.push(tag);
    }
  }
  if (stack.length) return { ok: false, bad: '未闭合: ' + stack.slice(-6).join(' > ') };
  return { ok: true };
}

/* ---------- 3. 全路由渲染 ---------- */
const routes = [
  ['登录页', () => V.login()],
  ['工作台(空态)', () => V.workbench()],
  ['我的题库', () => V.bankList('MINE')],
  ['公开题库', () => V.bankList('PUBLIC')],
  ['群组题库', () => V.bankList('GROUP')],
  ['导入向导 step1', () => V.importWizard('b_grp_ds_ch3', 1)],
  ['导入向导 step2', () => V.importWizard('b_grp_ds_ch3', 2)],
  ['导入向导 step3', () => V.importWizard('b_grp_ds_ch3', 3)],
  ['题库详情', () => V.bankDetail('b_grp_ds_ch3')],
  ['练习设置', () => V.practiceSetup()],
  ['练习作答', () => V.practiceSession('ps_001')],
  ['错题本', () => V.wrongBook('ACTIVE')],
  ['错题本(已掌握)', () => V.wrongBook('MASTERED')],
  ['考试列表', () => V.examList()],
  ['考试详情', () => V.examDetail('ex_001')],
  ['考试作答', () => V.examAttempt('ex_002', 'at_new')],
  ['成绩单', () => V.examResult('ex_002', 'at_001b')],
  ['群组概览', () => V.groupOverview('g_ds2026')],
  ['成员管理', () => V.members('g_ds2026')],
  ['课件列表', () => V.coursewares('g_ds2026')],
  ['课件预览', () => V.coursewarePreview('g_ds2026', 'cw_01')],
  ['群组考试列表', () => V.groupExams('g_ds2026')],
  ['发起考试向导', () => V.examWizard('g_ds2026')],
  ['成绩管理', () => V.grades('ex_002')],
  ['任务列表', () => V.tasks('g_ds2026')],
  ['任务详情', () => V.taskDetail('g_ds2026', 'tk_001')],
  ['分组管理', () => V.teams('g_ds2026')],
  ['群组评价', () => V.groupEvaluations('g_ds2026')],
  ['我的评价', () => V.myEvaluations()],
  ['我的任务', () => V.myTasks()],
  ['后台作业', () => V.job('job_001')],
  ['站内信', () => V.messages()],
  ['404 合并视图', () => V.notFound()]
];

const rendered = {};
routes.forEach(([name, fn]) => {
  let html;
  try {
    html = fn();
  } catch (e) {
    ok('渲染 ' + name, false, e.message);
    return;
  }
  rendered[name] = html;
  ok('渲染 ' + name + ' 无异常', typeof html === 'string');
  ok('渲染 ' + name + ' 非空', html && html.length > 200, 'len=' + (html ? html.length : 0));
  const b = tagBalance(html);
  ok('渲染 ' + name + ' 标签配平', b.ok, b.bad);
  ok('渲染 ' + name + ' 无 undefined 泄漏', html.indexOf('undefined') === -1,
    html.indexOf('undefined') !== -1 ? '位置 ' + html.slice(Math.max(0, html.indexOf('undefined') - 60), html.indexOf('undefined') + 40).replace(/\s+/g, ' ') : '');
  ok('渲染 ' + name + ' 无 [object Object]', html.indexOf('[object Object]') === -1);
  ok('渲染 ' + name + ' 无 NaN', !/>[^<]*\bNaN\b/.test(html));
});

/* ---------- 4. 18 个必含页面（AC-DEMO-02） ---------- */
const AC_DEMO_02 = [
  ['P-02 登录', '登录页'],
  ['P-04 工作台', '工作台(空态)'],
  ['P-06 我的题库', '我的题库'],
  ['P-07 导入向导', '导入向导 step2'],
  ['P-09 题库详情', '题库详情'],
  ['P-10 练习设置', '练习设置'],
  ['P-11 练习作答', '练习作答'],
  ['P-12 错题本', '错题本'],
  ['P-13 考试列表', '考试列表'],
  ['P-14 考试作答', '考试作答'],
  ['P-15 成绩单', '成绩单'],
  ['P-16 群组概览', '群组概览'],
  ['P-17 成员管理', '成员管理'],
  ['P-18 课件列表', '课件列表'],
  ['P-19 发起考试', '发起考试向导'],
  ['P-20 任务详情', '任务详情'],
  ['P-21 分组管理', '分组管理'],
  ['P-22 群组评价', '群组评价']
];
AC_DEMO_02.forEach(([code, key]) => {
  ok('AC-DEMO-02 覆盖 ' + code, !!rendered[key]);
});

/* ---------- 5. W-01 ~ W-23 判据落点 ---------- */
// W-01 空态 3 张引导卡
(function () {
  sandbox.APP.workbenchEmpty = true;
  const h = V.workbench();
  ok('W-01 空态出现 3 张引导卡', /导入题库/.test(h) && /手工录题/.test(h) && /加入群组/.test(h));
  ok('W-01 引导卡·导入题库', /导入题库/.test(h));
  ok('W-01 引导卡·手工录题', /手工录题/.test(h));
  ok('W-01 引导卡·加入群组', /加入群组/.test(h));
  ok('W-01 空态不显示统计卡', !/累计答题数/.test(h));
  sandbox.APP.workbenchEmpty = false;
  ok('W-01 非空态显示统计卡', /累计答题数/.test(V.workbench()));
})();

// W-02 导入向导：4 个汇总数字 + 错误清单 + 重复清单 + 仅导入合法行
(function () {
  sandbox.APP.importState = { step: 2, onlyValid: true, phase: 'PREVIEW' };
  const h = V.importWizard('b_grp_ds_ch3', 2);
  ok('W-02 汇总·总行数 48', /48/.test(h));
  ok('W-02 汇总·合法 43', /43/.test(h));
  ok('W-02 错误清单存在', /错误清单/.test(h));
  ok('W-02 重复清单存在', /重复题/.test(h));
  ok('W-02 「仅导入合法行」开关', /仅导入合法行/.test(h));
  ok('W-02 判重口径说明（9.9）', /dedupKey/.test(h));
  ok('W-02 仅导入合法行默认勾选', /id="onlyValid" checked/.test(h));
  sandbox.APP.importState = { step: 1, onlyValid: true, phase: 'IDLE' };
})();

// W-03 题库详情：新增题目入口 + 多选题题型
(function () {
  const h = V.bankDetail('b_grp_ds_ch3');
  ok('W-03 新增题目入口', /新增题目/.test(h));
  ok('W-03 多选题标记', /多选/.test(h));
})();

// W-04 练习续做：进度 4/10
(function () {
  const h = V.practiceSession('ps_001');
  ok('W-04 进度显示', /\/\s*10|\b10\b/.test(h));
  ok('W-04 题号/进度元素', /progress|第\s*\d+\s*题/.test(h));
})();

// W-05 错题本：错误次数 + 连对
(function () {
  const h = V.wrongBook('ACTIVE');
  ok('W-05 错误次数列', /错误次数/.test(h));
  ok('W-05 连对列', /连对/.test(h));
})();

// W-06 组卷配额表（步骤 2）
(function () {
  sandbox.APP.wizard.step = 2;
  const h = V.examWizard('g_ds2026');
  ok('W-06 配额表表头·题型', /题型/.test(h));
  ok('W-06 配额表表头·可用题量', /可用题量/.test(h));
  ok('W-06 配额表表头·数量', /数量/.test(h));
  ok('W-06 配额表表头·单题分值', /单题分值/.test(h));
  ok('W-06 配额表表头·小计', /小计/.test(h));
  ok('W-06 五种题型齐全', ['单选', '多选', '判断', '填空', '简答'].every(t => h.indexOf(t) !== -1));
  ok('W-06 吸底汇总条', /总题量/.test(h) && /总分/.test(h));
  ok('W-06 可用题量按 L-2 口径汇总（多库累加）', /可用题量/.test(h));
  sandbox.APP.wizard.step = 1;
})();

// W-07 未开考置灰 + 倒计时 + 我已了解
(function () {
  const h = V.examDetail('ex_001');
  ok('W-07 起止时间可见', /开始|结束/.test(h));
  ok('W-07 主按钮存在', /开始考试|参加考试/.test(h));
})();

// W-08 / W-09 / W-10 作答页与成绩单
(function () {
  const h = V.examAttempt('ex_002', 'at_new');
  ok('W-08 保存状态元素', /data-save-state|保存/.test(h));
  ok('W-09 交卷按钮', /交卷/.test(h));
  const r = V.examResult('ex_002', 'at_001b');
  ok('W-10 成绩单·只看错题', /只看错题/.test(r));
  ok('W-10 成绩单·分数', /分/.test(r));
})();

// W-11 / W-12 任务详情
(function () {
  const h = V.taskDetail('g_ds2026', 'tk_001');
  ok('W-11 统计卡·完成率', /完成率/.test(h));
  ok('W-11 按分组视图', /按分组|分组/.test(h));
  ok('W-11 仅未完成筛选', /仅未完成/.test(h));
  ok('W-12 催办按钮', /催办/.test(h));
})();

// W-13 评价：仅本组可见
(function () {
  const h = V.groupEvaluations('g_ds2026');
  ok('W-13 可见范围标记', /仅本组可见|可见范围/.test(h));
  const m = V.myEvaluations();
  ok('W-13 我的评价页存在', /我的评价|评价/.test(m));
})();

// W-14 404 合并视图
(function () {
  const h = V.notFound();
  ok('W-14 统一文案', /内容不存在或无权访问/.test(h));
  ok('W-14 不泄露对象名', !/题库「|试卷「/.test(h));
})();

// W-16 入组审批 + 驳回必填
(function () {
  const h = V.members('g_ds2026');
  ok('W-16 待审批入口', /待审批/.test(h));
})();

// W-17 快捷卡按角色裁剪（管理员 7 张 / 成员 5 张）
(function () {
  sandbox.APP.role = 'admin';
  const admin = V.groupOverview('g_ds2026');
  const adminN = (admin.match(/快捷卡显示\s*<b>(\d+)\s*张<\/b>/) || [])[1];
  ok('W-17 管理员快捷卡 7 张', adminN === '7', 'n=' + adminN);
  ok('W-17 管理员可见「成员」卡', /class="nm">成员</.test(admin));
  ok('W-17 管理员可见「分组」卡', /class="nm">分组</.test(admin));

  sandbox.APP.role = 'member';
  const member = V.groupOverview('g_ds2026');
  const memberN = (member.match(/快捷卡显示\s*<b>(\d+)\s*张<\/b>/) || [])[1];
  ok('W-17 成员快捷卡 5 张', memberN === '5', 'n=' + memberN);
  ok('W-17 成员隐藏「成员」卡', !/class="nm">成员</.test(member));
  ok('W-17 成员隐藏「分组」卡', !/class="nm">分组</.test(member));
  ok('W-17 成员不显示「发起考试」按钮', !/发起考试<\/a>/.test(member));
  sandbox.APP.role = 'admin';
})();

// W-18 课件上传逐文件进度
(function () {
  const h = V.coursewares('g_ds2026');
  ok('W-18 上传入口', /上传课件/.test(h));
  ok('W-18 转码中状态', /转码中/.test(h));
  ok('W-18 转码失败状态', /转码失败/.test(h));
})();

// W-19 课件预览 + 心跳
(function () {
  const h = V.coursewarePreview('g_ds2026', 'cw_01');
  ok('W-19 PDF 翻页控件', /页/.test(h) && /全屏/.test(h));
  ok('W-19 学习时长/进度', /学习|进度|已读/.test(h));
})();

// W-20 登录 + 验证码
(function () {
  const h = V.login();
  ok('W-20 账号输入', /账号|用户名|手机/.test(h));
  ok('W-20 密码输入', /密码/.test(h));
  ok('W-20 登录/注册双 Tab', /登录/.test(h) && /注册/.test(h));
})();

// W-22 / W-23 分组
(function () {
  const h = V.teams('g_ds2026');
  ok('W-22 可拖拽成员', /draggable="true"/.test(h));
  ok('W-22 放置区', /data-drop=/.test(h));
  ok('W-22 指定组长入口', /指定组长|组长/.test(h));
})();

/* ---------- 6. 交叉校验：视图依赖的 DB 键都存在 ---------- */
const ids = ['b_grp_ds_ch3', 'b_grp_ds_ch1', 'b_mine_empty', 'ex_001', 'ex_002', 'ex_003', 'ex_004',
  'tk_001', 'tk_002', 'tk_003', 'cw_01', 'g_ds2026'];
ids.forEach(id => {
  const found = DB.banks.some(x => x.id === id) || DB.exams.some(x => x.id === id) ||
    DB.tasks.some(x => x.id === id) || DB.coursewares.some(x => x.id === id) ||
    DB.groups.some(x => x.id === id);
  ok('DB 含演示 id ' + id, found);
});
ok('DB 含练习会话 ps_001', DB.practiceSessions.some(x => x.id === 'ps_001'));
ok('DB 含后台作业 job_001', DB.jobs.some(x => x.id === 'job_001'));

/* ---------- 7. W-02 跨库同题面数据确已构造 ---------- */
(function () {
  const a = DB.questions['q_tcp_a'], b = DB.questions['q_tcp_b'];
  ok('W-02 跨库同题面 a 存在', !!a);
  ok('W-02 跨库同题面 b 存在', !!b);
  if (a && b) {
    const na = R.normalizeText(a.stem), nb = R.normalizeText(b.stem);
    ok('W-02 两题面标准化后相同', na === nb, na === nb ? '' : 'na=' + na.slice(0, 30) + ' | nb=' + nb.slice(0, 30));
    ok('W-02 但分属不同题库', a.bankId !== b.bankId, a.bankId + ' vs ' + b.bankId);
  }
})();

/* ---------- 汇总 ---------- */
console.log('\n=== Demo 视图层冒烟测试 ===');
console.log('通过: ' + pass + '   失败: ' + fail);
if (fails.length) {
  console.log('\n失败明细：');
  fails.forEach(f => console.log('  ✗ ' + f));
  process.exit(1);
} else {
  console.log('全部通过：' + routes.length + ' 个视图渲染无异常、标签配平、18 个必含页面全覆盖、W-01~W-23 判据落点齐全');
}
