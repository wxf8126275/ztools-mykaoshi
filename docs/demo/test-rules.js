/* 规则层自检：把 design.md 9.1 的 G-01~G-16、9.3 的 W-01~W-06、9.2 的 T-01~T-10 跑一遍
 * 用法：node docs/demo/test-rules.js
 * 这不是产品代码，是 Demo 的可信度证明——走查脚本引用了这些判据，规则错了走查就没意义。
 */
'use strict';

// 以 CommonJS 方式加载浏览器全局脚本
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {}, console };
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);

['js/rules.js', 'js/data.js'].forEach(function (f) {
  const code = fs.readFileSync(path.join(__dirname, f), 'utf8');
  vm.runInContext(code, sandbox, { filename: f });
});

const R = sandbox.window.Rules;
const DB = sandbox.window.DB;

let pass = 0, fail = 0;
const failures = [];

function check(id, desc, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass++; }
  else { fail++; failures.push({ id, desc, expected: e, actual: a }); }
}

function checkTrue(id, desc, cond, extra) {
  if (cond) { pass++; }
  else { fail++; failures.push({ id, desc, expected: 'true', actual: 'false' + (extra ? ' | ' + extra : '') }); }
}

// ============ 9.1 判分用例 G-01 ~ G-16 ============
const Q = {
  single: { id: 'q', type: 'SINGLE', correct: ['A'], maxScore: 4 },
  multiStrict: { id: 'q', type: 'MULTIPLE', correct: ['A', 'B'], maxScore: 6 },
  multiLoose: { id: 'q', type: 'MULTIPLE', correct: ['A', 'B'], maxScore: 6, allowPartial: true },
  blank1: { id: 'q', type: 'BLANK', blanks: [{ no: 1, answers: ['TCP', '传输控制协议'] }], maxScore: 4 },
  blank2: { id: 'q', type: 'BLANK', blanks: [{ no: 1, answers: ['A'] }, { no: 2, answers: ['B'] }], maxScore: 6 },
  judge: { id: 'q', type: 'JUDGE', correct: ['T'], maxScore: 2 },
  short: { id: 'q', type: 'SHORT', maxScore: 10 }
};

// G-01 SINGLE A→A 满分
check('G-01', 'SINGLE 正确', R.gradeQuestion(Q.single, { selected: ['A'] }).score, 4);
// G-02 SINGLE A→B 0
check('G-02', 'SINGLE 选错', R.gradeQuestion(Q.single, { selected: ['B'] }).score, 0);
// G-03 SINGLE 未答 → 0 + 进错题本（isCorrect=false）
const g03 = R.gradeQuestion(Q.single, { selected: [] });
check('G-03', 'SINGLE 未答得分', g03.score, 0);
check('G-03b', 'SINGLE 未答 isCorrect', g03.isCorrect, false);
checkTrue('G-03c', 'SINGLE 未答标记 unanswered', g03.detail.unanswered === true);
// G-04 MULTIPLE 严格 A,B → B,A 满分（顺序无关）
check('G-04', 'MULTIPLE 顺序无关', R.gradeQuestion(Q.multiStrict, { selected: ['B', 'A'] }).score, 6);
// G-05 MULTIPLE 严格 A,B → A 漏选 0
check('G-05', 'MULTIPLE 漏选', R.gradeQuestion(Q.multiStrict, { selected: ['A'] }).score, 0);
checkTrue('G-05b', 'MULTIPLE 漏选 detail.missing', JSON.stringify(R.gradeQuestion(Q.multiStrict, { selected: ['A'] }).detail.missing) === JSON.stringify(['B']));
// G-06 MULTIPLE 严格 A,B → A,B,C 多选 0
check('G-06', 'MULTIPLE 多选', R.gradeQuestion(Q.multiStrict, { selected: ['A', 'B', 'C'] }).score, 0);
// G-07 MULTIPLE 宽松 A,B → A 半分 3
check('G-07', 'MULTIPLE 宽松漏选半分', R.gradeQuestion(Q.multiLoose, { selected: ['A'] }).score, 3);
// G-08 MULTIPLE 宽松 A,B → A,C 含错项 0
check('G-08', 'MULTIPLE 宽松含错项', R.gradeQuestion(Q.multiLoose, { selected: ['A', 'C'] }).score, 0);
// G-09 MULTIPLE → 未答 0（空集合不算漏选）
const g09 = R.gradeQuestion(Q.multiStrict, { selected: [] });
check('G-09', 'MULTIPLE 未答', g09.score, 0);
checkTrue('G-09b', 'MULTIPLE 未答不标 partial', !g09.detail.partial);
// G-10 BLANK 同义 + 大小写 → 满分
check('G-10', 'BLANK 大小写+同义 tcp', R.gradeQuestion(Q.blank1, { blanks: ['tcp'] }).score, 4);
// G-11 BLANK 同义命中
check('G-11', 'BLANK 同义命中', R.gradeQuestion(Q.blank1, { blanks: ['传输控制协议'] }).score, 4);
// G-12 BLANK 错
check('G-12', 'BLANK 错答', R.gradeQuestion(Q.blank1, { blanks: ['UDP'] }).score, 0);
// G-13 BLANK 2 空，一空未答 → 全错
check('G-13', 'BLANK 一空未答全错', R.gradeQuestion(Q.blank2, { blanks: ['A', ''] }).score, 0);
// G-14 BLANK 2 空，空白标准化 → 满分
check('G-14', 'BLANK 空白标准化', R.gradeQuestion(Q.blank2, { blanks: [' a ', 'b '] }).score, 6);
// G-15 JUDGE
check('G-15', 'JUDGE 正确', R.gradeQuestion(Q.judge, { selected: ['T'] }).score, 2);
// G-16 SHORT → null + needsManualGrading
const g16 = R.gradeQuestion(Q.short, { text: '任意作答' });
check('G-16', 'SHORT score 为 null', g16.score, null);
checkTrue('G-16b', 'SHORT 需人工批改', g16.needsManualGrading === true);

// 额外：全角空格 / 全角字母（normalize 步骤 1、2）
check('N-01', '全角空格与全角字母标准化', R.normalizeText('　ＴＣＰ　'), 'tcp');
check('N-02', '连续空白折叠', R.normalizeText('传输   控制'), '传输 控制');

// DR-SCORE-02：及格判定用未舍入原始分（59.95 显示 60.0 仍判不及格）
checkTrue('S-01', '59.95/100 及格线 0.6 → 不及格', R.isPass(59.95, 100, 0.6) === false);
checkTrue('S-02', '60.0/100 及格线 0.6 → 及格', R.isPass(60, 100, 0.6) === true);

// ============ 9.2 时间用例 T-01 ~ T-10 ============
const M = 60000;
// T-01 duration=60min，endAt 在 40 分钟后开始 → deadline = start+40min
{
  const start = 0, endAt = 40 * M;
  check('T-01', 'deadline 受 endAt 截断', R.computeDeadline(start, 60, endAt), 40 * M);
}
// T-02 作答 10 分钟后刷新 → 剩余 50min
{
  const start = 0, dl = R.computeDeadline(start, 60, null);
  check('T-02', '刷新后剩余 50min', R.remainingMs(dl, 10 * M), 50 * M);
}
// T-05 deadline 后 20 秒 → 接受 + is_late
{
  const dl = 100 * M;
  const r = R.resolveSubmit(dl + 20000, dl, dl + 3600 * M, 'COUNT');
  check('T-05', 'deadline+20s status', r.status, 'SUBMITTED');
  check('T-05b', 'deadline+20s isLate', r.isLate, true);
  check('T-05c', 'deadline+20s 未被拒', r.rejected, false);
}
// T-06 deadline 后 10 分钟（未过 endAt）默认 COUNT → 接受
{
  const dl = 100 * M, endAt = 200 * M;
  const r = R.resolveSubmit(dl + 10 * M, dl, endAt, 'COUNT');
  check('T-06', 'COUNT 接受迟交', r.status, 'SUBMITTED');
  check('T-06b', 'COUNT 记 lateSeconds', r.lateSeconds, 600);
  const rj = R.resolveSubmit(dl + 10 * M, dl, endAt, 'REJECT');
  check('T-06c', 'REJECT 拒绝并置 TIMEOUT', rj.status, 'TIMEOUT');
  check('T-06d', 'REJECT 标记 rejected', rj.rejected, true);
}
// T-07 deadline+5min < endAt → TIMEOUT
{
  const dl = 100 * M, endAt = 200 * M;
  const r = R.resolveTimeoutStatus(dl, endAt);
  check('T-07', '先到 deadline+5min → TIMEOUT', r.status, 'TIMEOUT');
  check('T-07b', 'TIMEOUT 时点', r.atMs, dl + 5 * M);
}
// T-09 迟到进入受 endAt 截断：startAt 后 15 分钟进入，duration=60，endAt 距 startAt 尚有 45 分钟
{
  // startAt=0，endAt=45min，用户在 startAt+15min 进入 → startedAt=15min
  const entered = 15 * M, endAt = 45 * M;
  const dl = R.computeDeadline(entered, 60, endAt);
  check('T-09', '迟到进入 deadline = endAt', dl, endAt);
  check('T-09b', '剩余 = 30min', R.remainingMs(dl, entered), 30 * M);
}
// T-10 endAt ≤ deadline+5min → FORCED
{
  const dl = 40 * M, endAt = 42 * M;   // endAt 早于 deadline+5min
  const r = R.resolveTimeoutStatus(dl, endAt);
  check('T-10', '先到 endAt → FORCED', r.status, 'FORCED');
  check('T-10b', 'FORCED 时点 = endAt', r.atMs, endAt);
}

// ============ 9.3 错题用例 W-01 ~ W-06 ============
{
  // W-01 同一 question_id 答错 2 次 → 1 条记录 wrong_count=2
  let rec = R.applyWrongBook(null, 'q_multi_1', false, { nowIso: 'T1' });
  rec = R.applyWrongBook(rec, 'q_multi_1', false, { nowIso: 'T2' });
  check('W-01', '同题错 2 次 wrongCount', rec.wrongCount, 2);
  checkTrue('W-01b', '同题错 2 次仍 1 条', rec.questionId === 'q_multi_1');

  // W-02 跨库同题面（2 个 question_id）→ 2 条记录
  let a = R.applyWrongBook(null, 'q_tcp_a', false, { nowIso: 'T1' });
  let b = R.applyWrongBook(null, 'q_tcp_b', false, { nowIso: 'T1' });
  checkTrue('W-02', '跨库同题面各自成条', a.questionId !== b.questionId && a.wrongCount === 1 && b.wrongCount === 1);

  // W-03 答对 1 次（阈值 2）→ streak=1 仍 ACTIVE
  let w03 = R.applyWrongBook({ questionId: 'x', wrongCount: 1, correctStreak: 0, status: 'ACTIVE' }, 'x', true, { streakThreshold: 2 });
  check('W-03', '连对 1 次 streak', w03.correctStreak, 1);
  check('W-03b', '连对 1 次仍 ACTIVE', w03.status, 'ACTIVE');

  // W-04 连对 2 次 → MASTERED + AUTO
  let w04 = R.applyWrongBook({ questionId: 'x', wrongCount: 1, correctStreak: 1, status: 'ACTIVE' }, 'x', true, { streakThreshold: 2 });
  check('W-04', '连对 2 次 MASTERED', w04.status, 'MASTERED');
  check('W-04b', 'MASTERED 来源 AUTO', w04.masteredBy, 'AUTO');

  // W-05 已 MASTERED 再答错 → ACTIVE + streak=0 + wrongCount+1
  let w05 = R.applyWrongBook({ questionId: 'x', wrongCount: 3, correctStreak: 2, status: 'MASTERED', masteredBy: 'AUTO' }, 'x', false, {});
  check('W-05', '已掌握再错 → ACTIVE', w05.status, 'ACTIVE');
  check('W-05b', '已掌握再错 streak 归零', w05.correctStreak, 0);
  check('W-05c', '已掌握再错 wrongCount+1', w05.wrongCount, 4);
}

// ============ 9.4 computeEffectiveScore ============
{
  const attempts = [
    { id: 'a1', score: 21, status: 'SUBMITTED', submittedAt: '2026-12-01T00:00:00Z' },
    { id: 'a2', score: 28, status: 'SUBMITTED', submittedAt: '2026-12-02T00:00:00Z' }
  ];
  const eff = R.computeEffectiveScore(attempts);
  check('E-01', '多 attempt 取最高分', eff.score, 28);

  // 同分取最早
  const tie = R.computeEffectiveScore([
    { id: 'b1', score: 20, status: 'SUBMITTED', submittedAt: '2026-12-02T00:00:00Z' },
    { id: 'b2', score: 20, status: 'SUBMITTED', submittedAt: '2026-12-01T00:00:00Z' }
  ]);
  check('E-02', '同分取最早', tie.attemptId, 'b2');

  // VOID 排除
  const v = R.computeEffectiveScore([
    { id: 'c1', score: 30, status: 'VOID', submittedAt: '2026-12-01T00:00:00Z' },
    { id: 'c2', score: 15, status: 'SUBMITTED', submittedAt: '2026-12-02T00:00:00Z' }
  ]);
  check('E-03', 'VOID 排除后取 15', v.score, 15);
}

// ============ 9.4 EXAM 任务：有已交卷即完成，分数不设门槛 ============
{
  const task = { type: 'EXAM', endAt: '2026-12-31T00:00:00Z', examPassLine: null };
  const assignment = { attempts: [{ id: 'x', status: 'SUBMITTED', score: 10 }] };
  const r = R.evaluateAssignment(assignment, task, { now: Date.parse('2026-12-10T00:00:00Z') });
  checkTrue('A-01', 'EXAM 有交卷即完成（不设门槛）', r.isDone === true);

  // 无有效交卷 → 未完成
  const r2 = R.evaluateAssignment({ attempts: [{ id: 'x', status: 'GRADING', score: null }] }, task, { now: Date.parse('2026-12-10T00:00:00Z') });
  checkTrue('A-02', 'EXAM 无有效交卷未完成', r2.isDone === false);

  // 配置了 exam_pass_line 才要求分数
  const task3 = { type: 'EXAM', endAt: '2026-12-31T00:00:00Z', examPassLine: 60 };
  const r3 = R.evaluateAssignment({ attempts: [{ id: 'x', status: 'SUBMITTED', score: 50 }] }, task3, { now: Date.parse('2026-12-10T00:00:00Z') });
  checkTrue('A-03', '配了及格线则要求达标', r3.isDone === false);
}

// ============ 9.4 PRACTICE 任务 ============
{
  const task = { type: 'PRACTICE', targetCount: 30, passRate: 0.7, endAt: '2026-12-31T00:00:00Z' };
  const ok = R.evaluateAssignment({ completedQuestionCount: 30, correctRate: 0.75 }, task, { now: Date.parse('2026-12-10T00:00:00Z') });
  checkTrue('P-01', '刷题任务达标', ok.isDone === true);
  const notEnough = R.evaluateAssignment({ completedQuestionCount: 18, correctRate: 0.8 }, task, { now: Date.parse('2026-12-10T00:00:00Z') });
  checkTrue('P-02', '题量不足未完成', notEnough.isDone === false);
  const rateBad = R.evaluateAssignment({ completedQuestionCount: 30, correctRate: 0.5 }, task, { now: Date.parse('2026-12-10T00:00:00Z') });
  checkTrue('P-03', '正确率不足未完成', rateBad.isDone === false);
}

// ============ 8.9 完成率四舍五入 ============
check('C-01', '26/38 完成率', R.completionRate(26, 38), 68);

// ============ 结果 ============
console.log('');
console.log('=== Demo 规则层自检 ===');
console.log('通过: ' + pass + '   失败: ' + fail);
if (fail) {
  console.log('');
  failures.forEach(function (f) {
    console.log('  ✗ [' + f.id + '] ' + f.desc);
    console.log('      期望: ' + f.expected);
    console.log('      实际: ' + f.actual);
  });
  process.exitCode = 1;
} else {
  console.log('全部通过：9.1 的 G-01~G-16 + 标准化 + 及格判定、9.2 的 T-01~T-10、9.3 的 W-01~W-05、9.4 的计分与任务判定');
}
