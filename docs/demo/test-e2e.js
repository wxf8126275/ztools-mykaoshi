/* 端到端冒烟测试 —— 用 jsdom 真实加载 index.html + 4 个脚本
 * 目的：验证「浏览器里真的能跑」而不只是视图函数不抛异常。
 *   1) 脚本按 index.html 的顺序加载，无运行时异常、无 console.error
 *   2) 33 条路由逐条导航，DOM 有内容、无 NaN / undefined / [object Object] 泄漏
 *   3) 关键交互可点：演示面板、角色切换、W-01~W-23 走查步骤、答题选项、交卷确认、拖拽区
 * 运行：node docs/demo/test-e2e.js   （需 jsdom：npm i jsdom）
 */
'use strict';
const fs = require('fs');
const path = require('path');

let JSDOM;
try {
  JSDOM = require('jsdom').JSDOM;
} catch (e) {
  try {
    JSDOM = require('/tmp/node_modules/jsdom').JSDOM;
  } catch (e2) {
    console.log('跳过：未安装 jsdom（npm i jsdom 后重跑）');
    process.exit(0);
  }
}

const demoDir = __dirname;
let pass = 0, fail = 0;
const fails = [];
function ok(name, cond, extra) {
  if (cond) pass++;
  else { fail++; fails.push(name + (extra ? ' → ' + extra : '')); }
}

/* ---------- 启动 jsdom ---------- */
const errors = [];
const vconsole = new (require('jsdom').VirtualConsole || function () {})();
const dom = new JSDOM(fs.readFileSync(path.join(demoDir, 'index.html'), 'utf8'), {
  url: 'http://localhost/index.html',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
  virtualConsole: vconsole
});
const win = dom.window;
const doc = win.document;

win.addEventListener('error', function (ev) { errors.push('window.error: ' + ev.message); });
const origErr = console.error;
vconsole.on('jsdomError', function (e) { errors.push('jsdomError: ' + (e && e.message)); });
vconsole.on('error', function () { errors.push('console.error: ' + Array.prototype.join.call(arguments, ' ')); });

/* 按 index.html 声明顺序注入脚本 */
['js/data.js', 'js/rules.js', 'js/views.js', 'js/app.js'].forEach(function (f) {
  const code = fs.readFileSync(path.join(demoDir, f), 'utf8');
  try {
    win.eval(code);
  } catch (e) {
    errors.push('加载 ' + f + ': ' + e.message);
  }
});

ok('4 个脚本加载无异常', errors.length === 0, errors.slice(0, 3).join(' | '));
ok('全局 DB 已挂载', !!win.DB);
ok('全局 Rules 已挂载', !!win.Rules);
ok('全局 Views 已挂载', !!win.Views);
ok('全局 APP 已挂载', !!win.APP);

/* ---------- 路由逐条导航 ---------- */
const ROUTES = [
  '#/', '#/banks/mine', '#/banks/public', '#/banks/b_grp_ds_ch3',
  '#/banks/b_grp_ds_ch3/import', '#/practice/new', '#/practice/sessions/ps_001',
  '#/wrong', '#/exams', '#/exams/ex_001', '#/exams/ex_002', '#/exams/ex_003',
  '#/exams/ex_002/result/at_001b', '#/g/g_ds2026/overview', '#/g/g_ds2026/banks',
  '#/g/g_ds2026/coursewares', '#/g/g_ds2026/coursewares/cw_01',
  '#/g/g_ds2026/exams', '#/g/g_ds2026/exams/new', '#/g/g_ds2026/exams/ex_002/grades',
  '#/g/g_ds2026/tasks', '#/g/g_ds2026/tasks/tk_001', '#/g/g_ds2026/members',
  '#/g/g_ds2026/teams', '#/g/g_ds2026/evaluations', '#/me/evaluations',
  '#/me/tasks', '#/messages', '#/jobs/job_001', '#/exams/ex_not_exist/result/x'
];

function nav(hash) {
  win.location.hash = hash;
  // hashchange 事件在 jsdom 里是异步派发的，这里手动触发一次渲染
  win.dispatchEvent(new win.Event('hashchange'));
}

ROUTES.forEach(function (h) {
  const before = errors.length;
  let okNav = true;
  try { nav(h); } catch (e) { okNav = false; errors.push('导航 ' + h + ': ' + e.message); }
  const app = doc.getElementById('app');
  const text = app ? app.textContent || '' : '';
  ok('路由 ' + h + ' 渲染无异常', okNav && errors.length === before, (errors.slice(before)[0] || ''));
  ok('路由 ' + h + ' 有内容', text.trim().length > 30, 'len=' + text.trim().length);
  ok('路由 ' + h + ' 无 NaN 泄漏', !/(^|[^a-zA-Z])NaN([^a-zA-Z]|$)/.test(text));
  ok('路由 ' + h + ' 无 undefined 泄漏', text.indexOf('undefined') === -1);
  ok('路由 ' + h + ' 无 [object Object]', text.indexOf('[object Object]') === -1);
});

/* ---------- 演示面板与走查步骤 ---------- */
nav('#/');
const fab = doc.querySelector('[data-act="toggle-demo"]');
ok('演示面板按钮存在', !!fab);
if (fab) {
  fab.click();
  const panel = doc.getElementById('demoPanel');
  ok('演示面板可展开', panel && !panel.classList.contains('hidden'));
  const items = doc.querySelectorAll('[data-act="demo-w"]');
  ok('演示面板含 23 个走查步骤', items.length === 23, 'n=' + items.length);
}

// 逐个点 W-01~W-23
const wIds = [];
for (let i = 1; i <= 23; i++) wIds.push('W-' + (i < 10 ? '0' + i : i));
wIds.forEach(function (wid) {
  const btn = doc.querySelector('[data-act="demo-w"][data-w="' + wid + '"]');
  if (!btn) { ok('走查 ' + wid + ' 步骤按钮存在', false); return; }
  const before = errors.length;
  try { btn.click(); } catch (e) { errors.push(wid + ': ' + e.message); }
  ok('走查 ' + wid + ' 执行无异常', errors.length === before, (errors.slice(before)[0] || ''));
  const app = doc.getElementById('app');
  ok('走查 ' + wid + ' 后页面有内容', app && (app.textContent || '').trim().length > 20);
});

/* W-20 走查步骤会把 APP.loggedIn 置为 false（这是它的演示意图），
 * 后续交互用例必须恢复到已登录状态，否则所有路由都会被重定向到登录页。 */
win.APP.loggedIn = true;
win.APP.role = 'admin';
win.APP.workbenchEmpty = false;
nav('#/');
ok('恢复登录态后工作台可渲染', /快捷|题库|考试|练习/.test(doc.getElementById('app').textContent));

/* ---------- 关键交互 ---------- */
// 角色切换
nav('#/g/g_ds2026/overview');
const roleBtns = doc.querySelectorAll('[data-act="demo-role"]');
ok('角色切换按钮 4 个', roleBtns.length === 4, 'n=' + roleBtns.length);
if (roleBtns.length >= 4) {
  const before = errors.length;
  roleBtns[0].click();   // member
  ok('切到成员角色无异常', errors.length === before);
  const mtxt = doc.getElementById('app').textContent;
  ok('成员角色下快捷卡减少到 5 张',
    (mtxt.match(/快捷卡显示\s*(\d+)\s*张/) || [])[1] === '5',
    'n=' + (mtxt.match(/快捷卡显示\s*(\d+)\s*张/) || [])[1]);
  // 通过面板重新切回管理员
  const adminBtn = doc.querySelector('[data-act="demo-role"][data-role="admin"]');
  if (adminBtn) adminBtn.click();
  ok('切回管理员角色快捷卡 7 张',
    (doc.getElementById('app').textContent.match(/快捷卡显示\s*(\d+)\s*张/) || [])[1] === '7');
}

// 考试作答：点选项 → 保存状态流转 → 答题卡已答
nav('#/exams/ex_002/attempt/at_new');
ok('作答页初始化 attempt', !!(win.APP.attempt && win.APP.attempt.examId === 'ex_002'));
const optBtn = doc.querySelector('[data-act="pick-option"]');
ok('作答页有选项按钮', !!optBtn);
if (optBtn) {
  const before = errors.length;
  optBtn.click();
  ok('点选项无异常', errors.length === before);
  ok('点选项后答案已记录', Object.keys(win.APP.attempt.answers).length > 0,
    'answers=' + JSON.stringify(Object.keys(win.APP.attempt.answers)));
  ok('答题卡出现「已答」格', doc.querySelectorAll('.sheet-cell.answered').length > 0);
}

// 交卷确认弹窗
const submitBtn = doc.querySelector('[data-act="submit-exam"]');
ok('交卷按钮存在', !!submitBtn);
if (submitBtn) {
  const before = errors.length;
  submitBtn.click();
  ok('交卷弹窗打开无异常', errors.length === before);
  const modal = doc.getElementById('modalHost');
  ok('交卷二次确认弹窗出现', !!modal);
  if (modal) {
    const mt = modal.textContent || '';
    ok('弹窗显示已答/未答/标记', /已答/.test(mt) && /未答/.test(mt) && /标记/.test(mt), mt.slice(0, 120));
    const cancel = modal.querySelector('[data-act="modal-cancel"]');
    if (cancel) cancel.click();
    ok('取消后弹窗关闭', !doc.getElementById('modalHost'));
  }
}

// 模拟保存失败（W-08）
nav('#/exams/ex_002/attempt/at_new');
const sf = doc.querySelector('[data-act="toggle-save-fail"]');
ok('「模拟保存失败」按钮存在', !!sf);
if (sf) {
  const before = errors.length;
  sf.click();
  ok('模拟保存失败无异常', errors.length === before);
}

/* 倒计时归零 → 自动交卷（AC-EXAM-06 / DR-TIME-05）
 * 注意：该演示依赖 setInterval 的 tick（app.js 的 startCountdowns），
 * 必须让出事件循环等待定时器，因此下面到结尾的部分放进 async 里。 */
async function runTail() {
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* 先把前面同步执行阶段积压的 setTimeout 排空。
   * 选项点击会排 PENDING→SAVING(260ms)→SAVED(320ms) 的定时器，
   * 若不排空就在 W-08 里改 saveState，这些残留定时器会把它覆盖掉。 */
  await wait(800);

  /* W-08 全链路：UNSYNCED（橙条）→ 重试耗尽 ERROR（红条）→ 点重试转已保存
   * 这是 8.5 状态机的核心断言，曾经因 render 未复原常驻条 + 条不随状态更新而失效。 */
  win.APP.loggedIn = true; win.APP.role = 'member';
  win.location.hash = '#/';
  await wait(60);
  const w08 = doc.querySelector('[data-act="demo-w"][data-w="W-08"]');
  ok('W-08 走查按钮存在', !!w08);
  if (w08) {
    w08.click();
    await wait(200);
    let bar = doc.getElementById('globalBar');
    ok('W-08 UNSYNCED 态出现橙色常驻条', !!bar && /unsynced/.test(bar.className), bar ? bar.className : 'no bar');
    ok('W-08 UNSYNCED 条含未同步题数', !!bar && /\d+\s*题待同步/.test(bar.textContent),
      bar ? bar.textContent.trim() : '');
    const ss = doc.getElementById('saveState');
    ok('W-08 右侧保存状态显示「未同步」', !!ss && /未同步/.test(ss.textContent), ss ? ss.textContent.trim() : '');

    // 2.2s 后重试耗尽 → ERROR（红条）
    await wait(2300);
    bar = doc.getElementById('globalBar');
    ok('W-08 重试耗尽转红色常驻条', !!bar && /error/.test(bar.className), bar ? bar.className : 'no bar');
    ok('W-08 ERROR 条文案为「部分答案未保存，请检查网络」',
      !!bar && /部分答案未保存，请检查网络/.test(bar.textContent), bar ? bar.textContent.trim() : '');
    const ss2 = doc.getElementById('saveState');
    ok('W-08 右侧状态转「保存失败」', !!ss2 && /保存失败/.test(ss2.textContent), ss2 ? ss2.textContent.trim() : '');

    // 点「立即重试」→ 已保存，常驻条消失
    const rb = doc.querySelector('[data-act="retry-save"]');
    ok('W-08 常驻条含「立即重试」按钮', !!rb);
    if (rb) {
      const before = errors.length;
      rb.click();
      await wait(900);
      ok('W-08 点重试无异常', errors.length === before, (errors.slice(before)[0] || ''));
      const ss3 = doc.getElementById('saveState');
      ok('W-08 重试后转「已保存」', !!ss3 && /已保存/.test(ss3.textContent), ss3 ? ss3.textContent.trim() : '');
      ok('W-08 重试成功后常驻条移除', !doc.getElementById('globalBar'));
    }
    win.APP.clockOffset = 0;
  }

  /* 整页重绘后常驻条应复原（render 末尾必须调 updateSaveState） */
  win.APP.initAttempt('ex_002');
  win.APP.attempt.saveState = 'ERROR';
  win.dispatchEvent(new win.Event('hashchange'));
  await wait(60);
  ok('重绘后 ERROR 常驻条仍存在', !!doc.getElementById('globalBar') &&
    /error/.test(doc.getElementById('globalBar').className));
  win.APP.attempt = null;

  nav('#/exams/ex_002/attempt/at_new');
  const tu = doc.querySelector('[data-act="simulate-timeup"]');
  ok('「倒计时归零」按钮存在', !!tu);
  if (tu) {
    const before = errors.length;
    tu.click();
    ok('倒计时归零无异常', errors.length === before);
    // simulate-timeup 内部 setTimeout(render, 200)，之后 tick 每秒检查一次
    await wait(1600);
    const modal = doc.getElementById('modalHost');
    ok('归零后弹出自动交卷提示', !!modal, modal ? (modal.textContent || '').slice(0, 160) : 'no modal');
    if (modal) {
      const mt = modal.textContent || '';
      ok('自动交卷标注 DR-TIME-05 分支', /DR-TIME-05/.test(mt));
      ok('自动交卷状态取值为 TIMEOUT 或 FORCED', /TIMEOUT|FORCED/.test(mt));
      const okBtn = modal.querySelector('[data-act="modal-ok"]');
      if (okBtn) {
        const b2 = errors.length;
        okBtn.click();
        ok('确认自动交卷无异常', errors.length === b2, (errors.slice(b2)[0] || ''));
        ok('自动交卷后进入成绩单', /\/exams\/.+\/result\//.test(win.location.hash), win.location.hash);
      }
    }
  }
  // 复位演示时钟，避免影响后续用例
  win.APP.clockOffset = 0;
  win.APP.attempt = null;

  // 导入向导：点上传区 → 第 2 步
  nav('#/banks/b_grp_ds_ch3/import');
  const up = doc.querySelector('[data-act="upload-file"]');
  ok('导入向导上传区存在', !!up);
  if (up) {
    const before = errors.length;
    up.click();
    ok('点上传区无异常', errors.length === before);
  }

  // 分组拖拽区
  win.APP.role = 'admin';
  nav('#/g/g_ds2026/teams');
  const chips = doc.querySelectorAll('.member-chip[draggable="true"]');
  ok('存在可拖拽成员 chip', chips.length > 0, 'n=' + chips.length);
  ok('存在投放区', doc.querySelectorAll('[data-drop]').length > 0,
    'n=' + doc.querySelectorAll('[data-drop]').length);

  // 404 合并视图
  nav('#/exams/ex_not_exist/result/x');
  ok('404 页统一文案', /内容不存在或无权访问/.test(doc.getElementById('app').textContent));

  /* ---------- 无障碍与断点声明 ---------- */
  const css = fs.readFileSync(path.join(demoDir, 'css/app.css'), 'utf8');
  /* 8.10 断点：XS<576 / SM 576–767 / MD 768–1023 / LG 1024–1439 / XL ≥1440
   * 样式表用「max-width: 上界-1」的降级写法覆盖各档 */
  ok('CSS 含 XS 断点（max-width: 575px）', /max-width:\s*575px/.test(css));
  ok('CSS 含 MD 断点上界（max-width: 767px）', /max-width:\s*767px/.test(css));
  ok('CSS 含 LG 断点上界（max-width: 1023px）', /max-width:\s*1023px/.test(css));
  ok('CSS 含 XL 断点上界（max-width: 1439px）', /max-width:\s*1439px/.test(css));
  ok('CSS XS 下表格转卡片（data-th + ::before）', /td\[data-th\]|td::before|content:\s*attr\(data-th\)/.test(css));
  ok('CSS 状态徽标双通道（5 态齐全）',
    /st-notstarted/.test(css) && /st-inprogress/.test(css) && /st-done/.test(css) &&
    /st-overdue/.test(css) && /st-late-done/.test(css));

  const html = fs.readFileSync(path.join(demoDir, 'index.html'), 'utf8');
  ok('index.html 使用传统 script（非 module）', !/type="module"/.test(html));
  ok('index.html 按序加载 4 个脚本',
    html.indexOf('js/data.js') < html.indexOf('js/rules.js') &&
    html.indexOf('js/rules.js') < html.indexOf('js/views.js') &&
    html.indexOf('js/views.js') < html.indexOf('js/app.js'));
  ok('index.html 含 viewport meta', /name="viewport"/.test(html));
  ok('index.html 含 noscript 兜底', /<noscript>/.test(html));

  /* ---------- 汇总 ---------- */
  console.log('\n=== Demo 端到端冒烟测试（jsdom） ===');
  console.log('通过: ' + pass + '   失败: ' + fail);
  if (errors.length) {
    console.log('\n捕获到的运行时错误（去重前 5 条）：');
    Array.from(new Set(errors)).slice(0, 5).forEach(e => console.log('  ! ' + e));
  }
  if (fails.length) {
    console.log('\n失败明细：');
    fails.forEach(f => console.log('  ✗ ' + f));
    process.exit(1);
  } else {
    console.log('全部通过：' + ROUTES.length + ' 条路由真实渲染、23 个走查步骤可执行、关键交互（选项/交卷/自动交卷/拖拽）可用');
  }
  dom.window.close();
}

runTail().catch(function (e) {
  console.log('测试脚手架异常: ' + e.message);
  process.exit(1);
});
