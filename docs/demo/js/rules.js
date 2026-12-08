/* 业务规则实现 —— 严格对齐 design.md 第 9 章
 * 9.1 gradeQuestion      判分函数
 * 9.2 computeDeadline    考试时长函数
 * 9.3 错题本规则          DR-WRONG-*
 * 9.4 evaluateAssignment 任务完成判定 + computeEffectiveScore
 * 这些函数不是"示意"，Demo 的判分/倒计时/完成率真实走这里，走查时才敢对判据。
 */
(function (global) {
  'use strict';

  // ==================== 9.1 标准化与判分 ====================

  /** 9.1 标准化函数 normalize / normalizeText 的 6 个步骤 */
  function normalizeText(s) {
    if (s === null || s === undefined) return '';
    s = String(s);
    // 步骤 1：去首尾空白（含全角空格 \u3000）
    s = s.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '');
    // 步骤 2：全角转半角（字母、数字、标点）
    s = s.replace(/[\uFF01-\uFF5E]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    }).replace(/\u3000/g, ' ');
    // 步骤 3：英文统一小写
    s = s.toLowerCase();
    // 步骤 4：连续空白折叠为单个空格
    s = s.replace(/\s+/g, ' ');
    return s;
  }

  function normalize(s) { return normalizeText(s); }

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var sa = a.slice().sort(), sb = b.slice().sort();
    for (var i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return false;
    return true;
  }

  function isSubset(a, b) {
    // a ⊂ b（且非空、真子集）
    if (!a.length) return false;
    for (var i = 0; i < a.length; i++) if (b.indexOf(a[i]) === -1) return false;
    return a.length < b.length;
  }

  /**
   * 9.1 gradeQuestion(questionSnapshot, userAnswer) -> {score, maxScore, isCorrect, needsManualGrading, detail}
   * userAnswer 形如 { selected: ['A','B'] } 或 { blanks: ['tcp',''] }
   */
  function gradeQuestion(q, userAnswer) {
    var maxScore = q.maxScore || 0;
    var type = q.type;
    var ua = userAnswer || {};
    var empty = isEmptyAnswer(q, ua);

    // 未作答：一律 0 分且 isCorrect=false（上游 requirement 8.2 末行）→ 进错题本
    if (empty) {
      return { score: 0, maxScore: maxScore, isCorrect: false, needsManualGrading: false,
               detail: { unanswered: true } };
    }

    if (type === 'SINGLE' || type === 'JUDGE') {
      var sel = (ua.selected || [])[0];
      var ok = normalize(sel) === normalize((q.correct || [])[0]);
      return { score: ok ? maxScore : 0, maxScore: maxScore, isCorrect: ok, needsManualGrading: false,
               detail: { selected: sel } };
    }

    if (type === 'MULTIPLE') {
      var selected = ua.selected || [];
      var correct = q.correct || [];
      if (q.allowPartial) {
        // 宽松模式（A-08 开关）：集合相等满分；selected ⊂ correct 且非空 → 半分；含错误项 → 0
        if (sameSet(selected, correct)) {
          return { score: maxScore, maxScore: maxScore, isCorrect: true, needsManualGrading: false, detail: { partial: false } };
        }
        if (isSubset(selected, correct)) {
          var half = Math.round(maxScore * 0.5 * 10) / 10;
          return { score: half, maxScore: maxScore, isCorrect: false, needsManualGrading: false,
                   detail: { partial: true, missing: correct.filter(function (k) { return selected.indexOf(k) === -1; }) } };
        }
        return { score: 0, maxScore: maxScore, isCorrect: false, needsManualGrading: false,
                 detail: { extra: selected.filter(function (k) { return correct.indexOf(k) === -1; }) } };
      }
      // 严格模式（默认）：集合完全相等满分，否则 0
      var eq = sameSet(selected, correct);
      return {
        score: eq ? maxScore : 0, maxScore: maxScore, isCorrect: eq, needsManualGrading: false,
        detail: {
          missing: correct.filter(function (k) { return selected.indexOf(k) === -1; }),
          extra: selected.filter(function (k) { return correct.indexOf(k) === -1; })
        }
      };
    }

    if (type === 'BLANK') {
      // 逐空比较；全部空正确 → 满分，否则 0（G-13：有一空未答 → 全错）
      var blanks = q.blanks || [];
      var us = ua.blanks || [];
      var results = [];
      var allOk = true;
      for (var i = 0; i < blanks.length; i++) {
        var given = normalizeText(us[i] || '');
        var hit = false;
        if (given !== '') {
          var alts = blanks[i].answers || [];
          for (var j = 0; j < alts.length; j++) {
            if (normalizeText(alts[j]) === given) { hit = true; break; }
          }
        }
        if (!hit) allOk = false;
        results.push({ no: blanks[i].no, given: us[i] || '', ok: hit });
      }
      return { score: allOk ? maxScore : 0, maxScore: maxScore, isCorrect: allOk, needsManualGrading: false,
               detail: { blankResults: results } };
    }

    if (type === 'SHORT') {
      // P1：不自动判分 → 交卷后 attempt 进入 GRADING
      return { score: null, maxScore: maxScore, isCorrect: null, needsManualGrading: true, detail: {} };
    }

    return { score: 0, maxScore: maxScore, isCorrect: false, needsManualGrading: false, detail: {} };
  }

  function isEmptyAnswer(q, ua) {
    if (q.type === 'BLANK') {
      var b = ua.blanks || [];
      for (var i = 0; i < b.length; i++) if (normalizeText(b[i]) !== '') return false;
      return true;
    }
    if (q.type === 'SHORT') return normalizeText(ua.text || '') === '';
    var s = ua.selected || [];
    return s.length === 0;
  }

  /** DR-SCORE-01：总分四舍五入到 1 位小数 */
  function round1(n) { return Math.round(n * 10) / 10; }

  /** DR-SCORE-02：及格判定用未舍入原始分比较 */
  function isPass(rawScore, paperFullScore, passLineRate) {
    var rate = (passLineRate === null || passLineRate === undefined) ? 0.6 : passLineRate;
    return rawScore >= paperFullScore * rate;
  }

  /** 整卷判分：返回 perItem 与总分 */
  function gradePaper(items, answerMap, opts) {
    opts = opts || {};
    var perItem = [];
    var total = 0, full = 0, hasManual = false;
    items.forEach(function (q) {
      var g = gradeQuestion(q, answerMap[q.id] || {});
      full += g.maxScore;
      if (g.needsManualGrading) { hasManual = true; } else { total += g.score; }
      perItem.push({ q: q, grade: g, userAnswer: answerMap[q.id] || {} });
    });
    return { perItem: perItem, total: round1(total), fullScore: full, hasManualGrading: hasManual };
  }

  // ==================== 9.2 考试时长 ====================

  /**
   * server_deadline = min( startedAt + durationMinutes*60 , exam.endAt )
   * 返回毫秒时间戳
   */
  function computeDeadline(startedAtMs, durationMinutes, endAtMs) {
    var byDuration = startedAtMs + durationMinutes * 60000;
    if (endAtMs === null || endAtMs === undefined) return byDuration;
    return Math.min(byDuration, endAtMs);
  }

  /** remaining = max(0, server_deadline − now_server) */
  function remainingMs(deadlineMs, nowMs) {
    return Math.max(0, deadlineMs - nowMs);
  }

  /**
   * 迟交与状态取值表（唯一口径）
   * 返回 { status, isLate, rejected }
   */
  function resolveSubmit(nowMs, deadlineMs, endAtMs, policy) {
    if (nowMs <= deadlineMs) return { status: 'SUBMITTED', isLate: false, rejected: false };
    if (nowMs <= deadlineMs + 30000) return { status: 'SUBMITTED', isLate: true, rejected: false };
    if (endAtMs !== null && endAtMs !== undefined && nowMs <= endAtMs) {
      if (policy === 'REJECT') return { status: 'TIMEOUT', isLate: true, rejected: true };
      return { status: 'SUBMITTED', isLate: true, rejected: false, lateSeconds: Math.round((nowMs - deadlineMs) / 1000) };
    }
    // now > endAt 且无提交
    return { status: 'FORCED', isLate: false, rejected: false };
  }

  /**
   * DR-TIME-05：无提交时的收口状态
   * 两个时点谁先到就用谁的 status
   */
  function resolveTimeoutStatus(deadlineMs, endAtMs) {
    var timeoutAt = deadlineMs + 5 * 60000;
    if (endAtMs === null || endAtMs === undefined) return { status: 'TIMEOUT', atMs: timeoutAt };
    if (timeoutAt < endAtMs) return { status: 'TIMEOUT', atMs: timeoutAt };
    return { status: 'FORCED', atMs: endAtMs };
  }

  /** 格式化 HH:MM:SS */
  function fmtHMS(ms) {
    if (ms < 0) ms = 0;
    var s = Math.floor(ms / 1000);
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
  }

  // ==================== 9.3 错题本 ====================

  /**
   * 应用一次判分到错题本（DR-WRONG-01~05）
   * 返回新的错题记录对象（或 null 表示不需要记录）
   */
  function applyWrongBook(existing, questionId, isCorrect, opts) {
    opts = opts || {};
    var threshold = opts.streakThreshold === undefined ? 2 : opts.streakThreshold;
    var nowIso = opts.nowIso || new Date().toISOString();

    if (!isCorrect) {
      if (existing) {
        return Object.assign({}, existing, {
          wrongCount: existing.wrongCount + 1,
          correctStreak: 0,
          status: 'ACTIVE',            // 若已 MASTERED 则回退为 ACTIVE（DR-WRONG-02）
          masteredBy: null,
          lastWrongAt: nowIso,
          source: opts.source || existing.source
        });
      }
      return {
        questionId: questionId, wrongCount: 1, correctStreak: 0, status: 'ACTIVE',
        lastWrongAt: nowIso, source: opts.source || '练习', bankId: opts.bankId || null
      };
    }

    // 答对
    if (!existing) return null;                 // 没进过错题本，答对不产生记录
    if (existing.status !== 'ACTIVE') return existing;  // 已掌握，答对无变化
    var streak = existing.correctStreak + 1;
    if (streak >= threshold) {
      return Object.assign({}, existing, { correctStreak: streak, status: 'MASTERED', masteredBy: 'AUTO', masteredAt: nowIso });
    }
    return Object.assign({}, existing, { correctStreak: streak });
  }

  // ==================== 9.4 任务判定 ====================

  /**
   * DR-TASK-00 computeEffectiveScore(attempts)
   * 多 attempt 取最高分，同分取最早；VOID 排除
   */
  function computeEffectiveScore(attempts) {
    var valid = (attempts || []).filter(function (a) {
      return a.status !== 'VOID' && a.score !== null && a.score !== undefined;
    });
    if (!valid.length) return null;
    var best = null;
    valid.forEach(function (a) {
      if (best === null) { best = a; return; }
      if (a.score > best.score) { best = a; }
      else if (a.score === best.score && new Date(a.submittedAt) < new Date(best.submittedAt)) { best = a; }
    });
    return { score: best.score, attemptId: best.id, submittedAt: best.submittedAt };
  }

  /**
   * evaluateAssignment(assignment, task, ctx) -> {isDone, state, reason}
   * 幂等（DR-TASK-01）
   */
  function evaluateAssignment(assignment, task, ctx) {
    ctx = ctx || {};
    var now = ctx.now || Date.now();

    if (task.type === 'PRACTICE') {
      var count = assignment.completedQuestionCount || 0;
      var need = task.targetCount === 'ALL' ? (ctx.bankQuestionCount || 0) : task.targetCount;
      var enough = count >= need;
      var rateOk = true;
      if (task.passRate !== null && task.passRate !== undefined) {
        rateOk = (assignment.correctRate || 0) >= task.passRate;
      }
      var done = enough && rateOk;
      return {
        isDone: done,
        state: done ? (assignment.doneAt && new Date(assignment.doneAt) > new Date(task.endAt) ? 'OVERDUE_DONE' : 'DONE')
                    : (now > new Date(task.endAt).getTime() ? 'OVERDUE' : (count > 0 ? 'IN_PROGRESS' : 'NOT_STARTED')),
        reason: done ? null : (!enough ? '题量未达标 ' + count + '/' + need : '正确率未达标 ' + Math.round((assignment.correctRate || 0) * 100) + '%')
      };
    }

    if (task.type === 'EXAM') {
      // 存在有效 attempt（SUBMITTED/TIMEOUT/FORCED 且已判分）即完成，分数不设门槛
      var attempts = assignment.attempts || [];
      var valid = attempts.filter(function (a) {
        return ['SUBMITTED', 'TIMEOUT', 'FORCED'].indexOf(a.status) !== -1 && a.score !== null && a.score !== undefined;
      });
      var hasOne = valid.length > 0;
      var passOk = true;
      if (task.examPassLine !== null && task.examPassLine !== undefined && hasOne) {
        var eff = computeEffectiveScore(attempts);
        passOk = eff && eff.score >= task.examPassLine;
      }
      var d2 = hasOne && passOk;
      return {
        isDone: d2,
        state: d2 ? 'DONE' : (now > new Date(task.endAt).getTime() ? 'OVERDUE' : 'NOT_STARTED'),
        reason: d2 ? null : (hasOne ? '未达及格线' : '无有效交卷记录')
      };
    }

    if (task.type === 'STUDY') {
      var secs = assignment.totalSeconds || 0;
      var needSecs = (task.minMinutes || 0) * 60;
      if (task.studyMode === 'MANUAL') {
        return { isDone: !!assignment.manualConfirmed, state: assignment.manualConfirmed ? 'DONE' : 'IN_PROGRESS', reason: null };
      }
      var d3 = secs >= needSecs;
      return {
        isDone: d3,
        state: d3 ? 'DONE' : (now > new Date(task.endAt).getTime() ? 'OVERDUE' : (secs > 0 ? 'IN_PROGRESS' : 'NOT_STARTED')),
        reason: d3 ? null : '学习时长未达标 ' + Math.floor(secs / 60) + '/' + task.minMinutes + ' 分钟'
      };
    }

    return { isDone: false, state: 'NOT_STARTED', reason: '未知任务类型' };
  }

  /** 完成率：已完成 / 应完成，四舍五入到整数（8.9 C-09） */
  function completionRate(done, total) {
    if (!total) return 0;
    return Math.round(done / total * 100);
  }

  // ==================== 导出 ====================
  global.Rules = {
    normalize: normalize,
    normalizeText: normalizeText,
    gradeQuestion: gradeQuestion,
    gradePaper: gradePaper,
    round1: round1,
    isPass: isPass,
    computeDeadline: computeDeadline,
    remainingMs: remainingMs,
    resolveSubmit: resolveSubmit,
    resolveTimeoutStatus: resolveTimeoutStatus,
    fmtHMS: fmtHMS,
    applyWrongBook: applyWrongBook,
    computeEffectiveScore: computeEffectiveScore,
    evaluateAssignment: evaluateAssignment,
    completionRate: completionRate
  };
})(window);
