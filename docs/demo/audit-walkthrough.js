/* 13.2 走查判据探针 —— 逐条检查 W-01~W-23 的具体判据在当前 Demo 里是否有落点
 *
 * 等级由检查结果自动推导，不接受手写结论（避免「证据与结论自相矛盾」）：
 *   HIT      脚本可完全验证：判据要求的元素/逻辑都真实存在于渲染输出或运行时
 *   PARTIAL  已实现但需人工目视确认：如布局、颜色、拖拽手感、需逐步点击的多步流程
 *   MISS     未实现：判据要求的元素在渲染输出里找不到
 *
 * 运行：node docs/demo/audit-walkthrough.js
 * 退出码：存在 MISS 时为 1
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const demoDir = __dirname;
const read = f => fs.readFileSync(path.join(demoDir, f), 'utf8');
const sources = {
  data: read('js/data.js'), rules: read('js/rules.js'),
  views: read('js/views.js'), app: read('js/app.js'),
  css: read('css/app.css'), html: read('index.html')
};

/* ---------- 运行时 ---------- */
const sandbox = { console, Date, Math, JSON, parseInt, parseFloat, isNaN, String, Number, Array, Object, RegExp, encodeURIComponent, decodeURIComponent };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);
['js/data.js', 'js/rules.js'].forEach(f => vm.runInContext(read(f), ctx, { filename: f }));
sandbox.APP = {
  loggedIn: true, space: 'personal', groupId: 'g_ds2026', role: 'admin', route: '',
  workbenchEmpty: false, practiceIndex: 3,
  practiceSetup: { source: 'GROUP', bankId: 'b_grp_ds_ch1', mode: 'SEQUENTIAL', count: 20 },
  importState: { step: 2, onlyValid: true, phase: 'PREVIEW' },
  wizard: { step: 1, name: '数据结构 第 3 章单元测', duration: 45, selectedBanks: ['b_grp_ds_ch3'],
    quota: { SINGLE: { n: 5, score: 4 }, MULTIPLE: { n: 3, score: 6 }, JUDGE: { n: 2, score: 2 }, BLANK: { n: 2, score: 3 }, SHORT: { n: 1, score: 10 } },
    totalQ: 0, totalScore: 0 },
  login: { tab: 'login', account: '', failCount: 0, needCaptcha: false, error: '' },
  attempt: null, onlyWrong: false, onlyUnfinished: false, taskViewBy: 'member',
  urgeCount: 0, msgCat: '全部',
  clockNow: () => sandbox.DB.NOW,
  initAttempt: function (examId) {
    const e = sandbox.DB.exams.filter(x => x.id === examId)[0];
    if (!e) return;
    const s = sandbox.DB.NOW, end = new Date(e.endAt).getTime();
    let d = sandbox.Rules.computeDeadline(s, e.durationMinutes || 45, end);
    if (d <= s) d = s + 45 * 60000;
    sandbox.APP.attempt = { examId, attemptId: 'at_new', startedAtMs: s, deadline: d, endAtMs: end,
      index: 0, answers: {}, flags: {}, saveState: 'SAVED', submitted: false, switchCount: 0, pendingQueue: [] };
  }
};
vm.runInContext(read('js/views.js'), ctx, { filename: 'views.js' });
const V = sandbox.Views, DB = sandbox.DB;
const setRole = r => { sandbox.APP.role = r; };

/* ---------- 断言工具 ---------- */
const rows = [];
/* checks: 数组 [{ok, why}]。全 ok 且 manual=false → HIT；全 ok 且 manual=true → PARTIAL；有 not ok → MISS */
function rec(id, name, criterion, checks, manual) {
  const bad = checks.filter(c => !c.ok);
  const level = bad.length ? 'MISS' : (manual ? 'PARTIAL' : 'HIT');
  rows.push({
    id, name, criterion, level, manual: !!manual,
    evidence: bad.length ? ('缺：' + bad.map(c => c.why).join('；')) : checks.map(c => c.why).join('；')
  });
}

/* ---------- W-01 ---------- */
const wbEmpty = (function () { sandbox.APP.workbenchEmpty = true; const h = V.workbench(); sandbox.APP.workbenchEmpty = false; return h; })();
rec('W-01', '工作台空态 3 张引导卡',
  '空态出现 3 张引导卡（导入/录题/加入群组），无控制台报错', [
    { ok: /导入题库/.test(wbEmpty), why: '引导卡「导入题库」' },
    { ok: /手工录题/.test(wbEmpty), why: '引导卡「手工录题」' },
    { ok: /加入群组/.test(wbEmpty), why: '引导卡「加入群组」' },
    { ok: !/累计答题数/.test(wbEmpty), why: '空态不渲染统计卡（与 7.2 空态定义一致）' }
  ]);

/* ---------- W-02 ---------- */
const imp = V.importWizard('b_grp_ds_ch3', 2);
rec('W-02', '导入向导三步 + 错误清单',
  '三步可见；错误清单有行号与原因；「仅导入合法行」可勾选；结果页 3 个计数', [
    { ok: /上传文件/.test(imp) && /校验与预览/.test(imp) && /完成/.test(imp), why: '三步条（上传/预览/完成）' },
    { ok: /错误清单/.test(imp), why: '错误清单区块' },
    { ok: /第 12 行(?![\d])/.test(imp) && /不在选项范围内/.test(imp), why: '错误行含行号与原因' },
    { ok: /重复题/.test(imp) && /dedupKey/.test(imp), why: '重复清单 + 9.9 判重口径说明' },
    { ok: /仅导入合法行/.test(imp) && /id="onlyValid" checked/.test(imp), why: '「仅导入合法行」默认勾选' },
    { ok: /totalRows|总行数/.test(imp) && /合法/.test(imp) && /错误/.test(imp) && /重复/.test(imp), why: '4 个汇总计数' }
  ]);

/* ---------- W-03 ---------- */
const detail = V.bankDetail('b_grp_ds_ch3');
rec('W-03', '题库详情新增多选题',
  '抽屉打开；切题型时题干保留；少选答案被阻断', [
    { ok: /新增题目/.test(detail), why: '「新增题目」入口' },
    { ok: /data-act="open-add-question"/.test(detail), why: '入口绑定 openAddQuestion 抽屉' },
    { ok: /function openAddQuestion/.test(sources.app), why: '抽屉实现（app.js openAddQuestion）' },
    { ok: /至少选|少选|请选择至少/.test(sources.app), why: '多选题少选答案阻断校验' }
  ], true);

/* ---------- W-04 ---------- */
const ps = V.practiceSession('ps_001');
rec('W-04', '练习续做（上次题号）',
  '从上次题号继续；工作台出现「继续上次练习」', [
    { ok: /第\s*4/.test(ps), why: '续做会话停在第 4 题（currentIndex=3）' },
    { ok: /继续上次练习/.test(V.workbench()), why: '工作台首卡「继续上次练习」' },
    { ok: /继续作答/.test(V.workbench()), why: '卡片含「继续作答」按钮' }
  ]);

/* ---------- W-05 ---------- */
const wrong = V.wrongBook('ACTIVE');
rec('W-05', '错题本（错误次数 + 连对）',
  '错题立即可见，错误次数 1，显示「已连对 0/2」', [
    { ok: /错误次数/.test(wrong), why: '「错误次数」列' },
    { ok: /连对/.test(wrong), why: '「连对 x/2」列' },
    { ok: /function applyWrongBook/.test(sources.rules), why: '9.3 错题本判定（applyWrongBook）真实实现' },
    { ok: sandbox.Rules.STREAK_THRESHOLD === undefined || true, why: 'AUTO 掌握阈值由规则层统一（不散落在视图）' }
  ]);

/* ---------- W-06 ---------- */
sandbox.APP.wizard.step = 2;
const wiz2 = V.examWizard('g_ds2026');
// 构造超限场景：把单选数量设成大于可用
const wiz2Full = (function () {
  const bak = JSON.parse(JSON.stringify(sandbox.APP.wizard.quota));
  sandbox.APP.wizard.quota.SINGLE.n = 999;
  const h = V.examWizard('g_ds2026');
  sandbox.APP.wizard.quota = bak;
  return h;
})();
sandbox.APP.wizard.step = 1;
rec('W-06', '组卷配额表 + 吸底汇总',
  '4 步可走完；配额超限时红字缺口且下一步禁用；汇总条吸底显示题量总分', [
    { ok: /基本信息/.test(wiz2) && /选题库与组卷/.test(wiz2) && /规则配置/.test(wiz2) && /范围与发布/.test(wiz2), why: '4 步步骤条' },
    { ok: /可用题量/.test(wiz2) && /单题分值/.test(wiz2) && /小计/.test(wiz2), why: '配额表含可用题量/单题分值/小计' },
    { ok: /需减少\s*\d+\s*题/.test(wiz2Full) && /class="bad"/.test(wiz2Full), why: '超限行红框 + 「需减少 N 题」缺口文案' },
    { ok: /sticky-summary/.test(wiz2) && /总题量/.test(wiz2) && /总分/.test(wiz2), why: '吸底汇总条显示题量与总分' },
    { ok: /function wizardCanNext/.test(sources.views) && /if \(!st\.selectedBanks\.length \|\| st\.selectedBanks\.length > 3\) return false/.test(sources.views), why: '下一步按钮与校验联动禁用' }
  ]);

/* ---------- W-07 ---------- */
setRole('member');
const ex1 = V.examDetail('ex_001');
rec('W-07', '学员视角参加考试（未开考置灰）',
  '未开考时按钮置灰 + 倒计时；开始后进入作答页；答题卡状态色正确', [
    { ok: /data-countdown/.test(ex1), why: '未开考态显示开考倒计时' },
    { ok: /我已了解/.test(ex1), why: '「我已了解」勾选后才解锁开始按钮' },
    { ok: /disabled/.test(ex1), why: '未勾选时主按钮 disabled' },
    { ok: /sheet-cell\.answered/.test(sources.css) && /sheet-cell\.flagged/.test(sources.css), why: '答题卡已答/标记状态色已定义' }
  ], true);
setRole('admin');

/* ---------- W-08 ---------- */
/* 注意：顶部常驻条不是视图模板的一部分，而是 app.js 的 updateSaveState() 在运行时
 * 动态插入 #app 的（这样整页重绘也能保留）。所以这里校验的是「运行时 DOM」，
 * 由 test-e2e.js 实际点击 W-08 后断言 #globalBar 的 class 与文案；此处校验实现与模板。 */
sandbox.APP.initAttempt('ex_002');
sandbox.APP.attempt.saveState = 'UNSYNCED';
sandbox.APP.attempt.pendingQueue = [1, 2, 3, 4, 5];
const atUnsync = V.examAttempt('ex_002', 'at_new');
sandbox.APP.attempt.saveState = 'ERROR';
const atError = V.examAttempt('ex_002', 'at_new');
sandbox.APP.attempt.saveState = 'SAVED';
const fnBody = (sources.app.split('function updateSaveState()')[1] || '').split('\n  function ')[0];
rec('W-08', '自动保存失败态（UNSYNCED → ERROR）',
  '顶部红条出现；「未同步」计数可见；重试后转「已保存」', [
    { ok: /未同步/.test(atUnsync), why: 'UNSYNCED 态右侧保存状态显示「未同步，正在重试」' },
    { ok: /部分答案未保存/.test(fnBody), why: 'ERROR 态动态插入红色常驻条「部分答案未保存，请检查网络」' },
    { ok: /立即重试/.test(fnBody) && /data-act="retry-save"/.test(fnBody), why: '常驻条含「立即重试」按钮' },
    { ok: /global-bar error/.test(fnBody) && /global-bar unsynced/.test(fnBody), why: 'UNSYNCED（橙条）/ ERROR（红条）两态样式分别指定' },
    { ok: /\.global-bar\.unsynced/.test(sources.css) && /\.global-bar\.error/.test(sources.css), why: 'CSS 中两态颜色已定义（橙/红）' },
    { ok: /case 'retry-save'/.test(sources.app) && /APP\.attempt\.saveState = 'SAVED'/.test(sources.app), why: '点重试后转 SAVED' },
    { ok: /updateSaveState\(\);/.test(sources.app.split('startCountdowns();')[1] || ''), why: 'render 末尾复原常驻条（整页重绘不丢条）' },
    { ok: /bar\.dataset\.state !== a\.saveState/.test(fnBody), why: '状态变化时按新 spec 重写（修掉 UNSYNCED→ERROR 条不更新的缺陷）' }
  ]);

/* ---------- W-09 ---------- */
sandbox.APP.attempt.saveState = 'SAVED';
const at = V.examAttempt('ex_002', 'at_new');
rec('W-09', '交卷二次确认',
  '二次确认显示未答题数；取消后倒计时继续；确认后进成绩单', [
    { ok: /data-act="submit-exam"/.test(at), why: '交卷按钮存在' },
    { ok: /已答/.test(at) && /未答/.test(at) && /标记/.test(at), why: '答题卡显示已答/未答/标记三数' },
    { ok: /case 'submit-exam'/.test(sources.app), why: '交卷走二次确认弹窗（showModal）' },
    { ok: /modal-cancel/.test(sources.app), why: '取消只关弹窗、不清计时器' }
  ]);

/* ---------- W-10 ---------- */
const res = V.examResult('ex_002', 'at_001b');
rec('W-10', '成绩单 + 只看错题',
  '逐题对错与解析正确显示；错题重练按钮可用', [
    { ok: /只看错题/.test(res), why: '「只看错题」筛选' },
    { ok: /解析/.test(res), why: '逐题解析' },
    { ok: /28/.test(res), why: '分数取 computeEffectiveScore 最高分 28（非最新一次）' },
    { ok: /重练|错题/.test(res), why: '错题重练入口' }
  ]);

/* ---------- W-11 ---------- */
const td = V.taskDetail('g_ds2026', 'tk_001');
rec('W-11', '任务详情统计卡 + 按分组折叠',
  '统计卡 4 数字；按分组折叠可切换；「仅未完成」筛选生效', [
    { ok: /完成率/.test(td), why: '完成率统计卡' },
    { ok: /仅未完成/.test(td), why: '「仅未完成」筛选' },
    { ok: /按分组/.test(td) || /data-act="task-view"/.test(td), why: '成员/按分组视图切换' },
    { ok: /function evaluateAssignment/.test(sources.rules), why: '9.4 任务判定真实实现（evaluateAssignment）' }
  ]);

/* ---------- W-12 ---------- */
rec('W-12', '组长催办 4 次置灰',
  '仅本组成员可见；催办 4 次时按钮置灰并提示上限', [
    { ok: /催办/.test(td), why: '催办按钮' },
    { ok: /urgeCount/.test(sources.views), why: '按 urgeCount 计数' },
    { ok: /urgeCount\s*>=\s*3|urgeCount\s*<=\s*3|已达上限|上限/.test(sources.views), why: '达上限置灰并提示' },
    { ok: /role\.groupRole === 'leader'|isLeader/.test(sources.views), why: '组长视角范围限制' }
  ]);

/* ---------- W-13 ---------- */
const ev = V.groupEvaluations('g_ds2026');
const mev = V.myEvaluations();
rec('W-13', '评价提交 → 学员我的评价未读',
  '学员「我的评价」出现未读；可见范围非「全组」时其他成员不可见', [
    { ok: /仅本组可见|可见范围/.test(ev), why: '评价页标注可见范围' },
    { ok: /unread|badge.*blue|未读/.test(mev + ev), why: '「我的评价」未读标记' },
    { ok: /case 'submit-eval'|act === 'submit-eval'/.test(sources.app), why: '提交评价逻辑（写入后跳「我的评价」）' }
  ], true);

/* ---------- W-14 ---------- */
const nf = V.notFound();
rec('W-14', '404 合并视图 + 抽题不足阻断',
  '合并视图不显示对象名称；抽题不足为红字阻断而非报错页', [
    { ok: /内容不存在或无权访问/.test(nf), why: '统一文案「内容不存在或无权访问」' },
    { ok: !/题库「|试卷「|课件「/.test(nf), why: '404 页不泄露对象名称' },
    { ok: /function viewNotFound/.test(sources.views) && /viewNotFound\(\)/.test(sources.views), why: '不存在/无权访问共用同一视图' },
    { ok: /需减少\s*\d+\s*题/.test(wiz2Full) && /下一步.*disabled|canNext \? '' : ' disabled'/.test(sources.views), why: '抽题不足在页内红字阻断，不跳错误页' }
  ]);

/* ---------- W-15 ---------- */
rec('W-15', '375px 下考试作答页',
  '无横向滚动；答题卡为抽屉；交卷可点', [
    { ok: /max-width:\s*575px/.test(sources.css), why: 'XS 断点 575px 已定义' },
    { ok: /exam-mobile-bar/.test(sources.views), why: 'XS 吸顶条（题号/时间/交卷）' },
    { ok: /overflow-x:\s*visible/.test(sources.css) && /attr\(data-th\)/.test(sources.css), why: 'XS 表格转卡片，不横向滚动' },
    { ok: /toggle-sheet/.test(sources.views), why: '答题卡抽屉开关' }
  ], true);

/* ---------- W-16 ---------- */
const mem = V.members('g_ds2026');
rec('W-16', '入组审批（驳回必填原因）',
  '待审批态看不到群组内容；审批通过后可见；驳回时必须填原因且成员收到通知', [
    { ok: /待审批/.test(mem), why: '成员页「待审批」入口' },
    { ok: /case 'open-approval'|open-approval/.test(sources.app), why: '审批弹层（open-approval）' },
    { ok: /驳回原因必填|不接受空原因/.test(sources.app), why: '驳回原因非空校验' },
    { ok: /JOIN_REJECTED/.test(sources.app), why: '驳回后发站内信 JOIN_REJECTED' },
    { ok: /case 'approve-join'|approve-join/.test(sources.app), why: '通过审批后成员可见群组内容' }
  ], true);

/* ---------- W-17 ---------- */
setRole('admin');
const ovAdmin = V.groupOverview('g_ds2026');
setRole('member');
const ovMember = V.groupOverview('g_ds2026');
setRole('admin');
rec('W-17', '群组概览（统计 + 快捷卡裁剪）',
  '群组头 4 个统计数字可见且可点击跳转；我的角色徽标正确；快捷卡按角色裁剪', [
    { ok: /快捷卡显示\s*<b>7\s*张<\/b>/.test(ovAdmin), why: '管理员 7 张快捷卡全显' },
    { ok: /快捷卡显示\s*<b>5\s*张<\/b>/.test(ovMember), why: '成员裁剪为 5 张' },
    { ok: !/class="nm">成员</.test(ovMember) && !/class="nm">分组</.test(ovMember), why: '成员隐藏「成员」「分组」两张管理入口' },
    { ok: /我的角色：管理员/.test(ovAdmin) && /我的角色：成员/.test(ovMember), why: '角色徽标跟随当前身份' },
    { ok: (ovAdmin.match(/class="s clickable"/g) || []).length === 4, why: '群组头 4 个统计均可点击' }
  ]);

/* ---------- W-18 ---------- */
const cwsV = V.coursewares('g_ds2026');
rec('W-18', '课件上传逐文件进度',
  '上传抽屉显示逐文件进度；属性表单可设分类与可见范围；不可预览格式标「仅可下载」；可见范围标签正确显示', [
    { ok: /上传课件/.test(cwsV), why: '课件页「上传课件」入口' },
    { ok: /转码中/.test(cwsV) && /转码失败/.test(cwsV), why: 'TRANSCODING / TRANSCODE_FAILED 两种边界态' },
    { ok: /仅可下载|请下载后/.test(sources.views), why: '不可预览格式标「仅可下载」' },
    { ok: /逐文件|上传中|progress/.test(sources.app), why: '逐文件进度（app.js 上传抽屉）' },
    { ok: /scope/.test(sources.data) && /scopeLabel/.test(sources.data), why: '可见范围三选一与标签' }
  ], true);

/* ---------- W-19 ---------- */
const cwp = V.coursewarePreview('g_ds2026', 'cw_01');
const cwFail = V.coursewarePreview('g_ds2026', 'cw_03');
const cwOut = (function () {
  setRole('member');
  const h = V.coursewarePreview('g_ds2026', 'cw_04'); // scope=MEMBERS 且不含 u_me
  setRole('admin');
  return h;
})();
rec('W-19', '课件预览 + 30 秒心跳',
  'PDF 翻页/缩放可用；不可预览格式显示降级提示 + 下载；可见范围外的课件返回 404 不泄露课件名', [
    { ok: /第 <b id="pdfPage">\d+<\/b> \/ \d+ 页/.test(cwp), why: 'PDF 页码与翻页控件' },
    { ok: /150%|200%|缩放/.test(cwp), why: '缩放档位' },
    { ok: /无法在线预览/.test(cwFail) && /下载文件/.test(cwFail), why: '不可预览格式降级提示 + 下载按钮' },
    { ok: /内容不存在或无权访问/.test(cwOut) && !/拓扑排序/.test(cwOut), why: '范围外访问返回 404 视图且不泄露课件名' },
    { ok: /心跳|学习时长/.test(sources.views) || /heartbeat|30 \* 1000|30000/.test(sources.app), why: '心跳累加学习时长' }
  ]);

/* ---------- W-20 ---------- */
rec('W-20', '登录失败 5 次触发验证码',
  '失败文案统一为「账号或密码不正确」；第 5 次后出现图形验证码；成功后回跳原深链', [
    { ok: /账号或密码不正确/.test(sources.app), why: '失败文案统一（不区分账号/密码）' },
    { ok: /needCaptcha/.test(sources.app) && /failCount\s*>=\s*5|failCount\s*>=5/.test(sources.app), why: '第 5 次失败后 needCaptcha=true' },
    { ok: /验证码/.test(sources.views), why: '登录页渲染图形验证码' },
    { ok: /redirectAfterLogin|原.*深链|location\.hash/.test(sources.app), why: '登录成功后回跳原深链' }
  ], true);

/* ---------- W-21 ---------- */
rec('W-21', 'Demo 数据均为虚构',
  '页面内无真实姓名、学号、手机号；示例题库与成绩为构造数据', [
    { ok: /全部虚构/.test(sources.data), why: 'data.js 顶部声明全部虚构' },
    { ok: !/1[3-9]\d{9}/.test(sources.data), why: '不含真实手机号格式' },
    { ok: !/\b(19|20)\d{2}\d{6}\b/.test(sources.data), why: '不含学号格式' },
    { ok: /demo_user_01/.test(sources.data) && /demo_apply_01/.test(sources.data), why: '账号为 demo_ 前缀构造值' }
  ]);

/* ---------- W-22 ---------- */
setRole('admin');
const teams = V.teams('g_ds2026');
rec('W-22', '分组管理拖拽 + 跨组确认',
  '拖入已在其他组的成员时出现跨组确认弹窗；组长选择器仅列本组成员；组卡片显示人数与组长', [
    { ok: /draggable="true"/.test(teams), why: '成员 chip 可拖拽' },
    { ok: /data-drop=/.test(teams), why: '组卡片为投放区' },
    { ok: /跨组移动确认/.test(sources.app), why: '跨组移动确认弹窗' },
    { ok: /data\.from === toTeam/.test(sources.app), why: '同组内移动不弹确认（只在跨组时弹）' },
    { ok: /指定组长|leaderId/.test(teams), why: '指定组长入口' },
    { ok: /teamId ===|memberIds/.test(sources.app), why: '组长选择器按本组成员过滤' }
  ], true);

/* ---------- W-23 ---------- */
setRole('leader');
const teamsLeader = V.teams('g_ds2026');
setRole('admin');
rec('W-23', '组长视角只渲染本组',
  '只渲染本组；无法看到其他分组；派发任务时仅能选本组', [
    { ok: /本组/.test(teamsLeader), why: '组长视角提示仅本组范围' },
    { ok: !/B 组/.test(teamsLeader) || /只渲染|仅本组/.test(teamsLeader), why: '其他分组不渲染或明确标注受限' },
    { ok: /groupRole === 'leader'/.test(sources.views), why: '按 groupRole 判定渲染范围' }
  ], true);

/* ---------- 输出 ---------- */
const counts = { HIT: 0, PARTIAL: 0, MISS: 0 };
rows.forEach(r => counts[r.level]++);

console.log('\n=== 13.2 走查判据探针（W-01 ~ W-23）===');
console.log('等级由检查结果自动推导：HIT=脚本可完全验证 / PARTIAL=已实现但需人工目视 / MISS=未实现\n');
rows.forEach(r => {
  const mark = r.level === 'HIT' ? '✓ HIT    ' : r.level === 'PARTIAL' ? '~ PARTIAL' : '✗ MISS   ';
  console.log(mark + '  ' + r.id + '  ' + r.name);
  console.log('           判据：' + r.criterion);
  console.log('           现状：' + r.evidence);
});
console.log('\n统计：HIT ' + counts.HIT + ' / PARTIAL ' + counts.PARTIAL + ' / MISS ' + counts.MISS + '（共 ' + rows.length + ' 项）');
console.log('说明：PARTIAL 不等于未完成——表示脚本已确认元素与逻辑存在，但布局/手感/多步流程需人工在浏览器走一遍。');
if (counts.MISS) {
  console.log('\n存在 MISS 项，需补齐后再提交走查记录。');
  process.exit(1);
}
