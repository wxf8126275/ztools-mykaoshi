/* Demo 演示数据（全部虚构，符合 AC-DEMO-05）
 * 依据 design.md 10.1 数据模型草案的字段命名，便于与规格逐项对照。
 * 所有姓名/学号/手机号均为构造数据，不含真实个人信息。
 */
(function (global) {
  'use strict';

  // 固定"当前时间"，保证演示可复现（Demo 无后端，时间需可控）
  var NOW = new Date('2026-12-08T16:30:00+08:00').getTime();

  function ago(min) { return new Date(NOW - min * 60000).toISOString(); }
  function ahead(min) { return new Date(NOW + min * 60000).toISOString(); }
  function daysAgo(d) { return ago(d * 1440); }
  function daysAhead(d) { return ahead(d * 1440); }
  /* 在某个"若干天前"的时间点上再加若干分钟（考试窗口结束时间用）。
   * 注意：不能写成 daysAgo(6) + 90 * 60000 —— 那是字符串拼接，会产出非法日期。
   */
  function plusMinutes(iso, min) { return new Date(new Date(iso).getTime() + min * 60000).toISOString(); }

  var DB = {};

  // ---------------- 用户与角色 ----------------
  // 4.3 + 4.4：个人空间 / 群组空间，群组角色 owner/admin/leader/member
  DB.me = {
    id: 'u_me', nickname: '林小满', account: 'demo_user_01',
    avatarText: '林'
  };

  // 演示可切换的身份，用于 W-07（学员）/ W-12（组长）/ W-16~W-22（管理员）
  DB.identities = {
    member: { key: 'member', label: '成员', groupRole: 'member', desc: '普通成员：无管理入口，只看可见范围内容' },
    leader: { key: 'leader', label: '组长', groupRole: 'leader', desc: '组长：仅本组范围，可催办本组' },
    admin: { key: 'admin', label: '管理员', groupRole: 'admin', desc: '管理员：群组全功能，可发起考试/管理成员' },
    owner: { key: 'owner', label: '群主', groupRole: 'owner', desc: '群主：管理员权限 + 危险区（解散/转让）' }
  };

  // ---------------- 群组 ----------------
  DB.groups = [{
    id: 'g_ds2026',
    name: '数据结构 2026 春',
    intro: '面向 2026 春季学期的数据结构课程，含线性表、树、图、排序四个章节。',
    memberCount: 38,
    bankCount: 2,
    coursewareCount: 5,
    activeTaskCount: 3,
    role: 'admin'
  }, {
    id: 'g_net',
    name: '计算机网络兴趣小组',
    intro: '协议分析、抓包实验与 RFC 选读。',
    memberCount: 12,
    bankCount: 1,
    coursewareCount: 2,
    activeTaskCount: 1,
    role: 'member'
  }];

  // ---------------- 题库（7.3 / 7.20） ----------------
  // source: PUBLIC 公开 / MINE 我的 / GROUP 群组（7.3 来源标签固定三色）
  DB.banks = [
    { id: 'b_mine_ds', name: '数据结构·我的错题整理', source: 'MINE', qCount: 46, updatedAt: daysAgo(1), owner: 'u_me',
      dist: { SINGLE: 22, MULTIPLE: 9, JUDGE: 6, BLANK: 9 } },
    { id: 'b_mine_net', name: '计算机网络·自测', source: 'MINE', qCount: 28, updatedAt: daysAgo(4), owner: 'u_me',
      dist: { SINGLE: 14, MULTIPLE: 5, JUDGE: 5, BLANK: 4 } },
    { id: 'b_mine_empty', name: '操作系统（空库，演示空态）', source: 'MINE', qCount: 0, updatedAt: daysAgo(9), owner: 'u_me',
      dist: {} },
    { id: 'b_grp_ds_ch1', name: '数据结构·第 1-2 章（线性表·栈队列）', source: 'GROUP', groupId: 'g_ds2026', qCount: 62, updatedAt: daysAgo(2),
      dist: { SINGLE: 28, MULTIPLE: 12, JUDGE: 10, BLANK: 12 } },
    { id: 'b_grp_ds_ch3', name: '数据结构·第 3 章（树与二叉树）', source: 'GROUP', groupId: 'g_ds2026', qCount: 54, updatedAt: daysAgo(3),
      dist: { SINGLE: 24, MULTIPLE: 10, JUDGE: 8, BLANK: 12 } },
    { id: 'b_grp_net', name: '计算机网络·协议基础', source: 'GROUP', groupId: 'g_net', qCount: 33, updatedAt: daysAgo(6),
      dist: { SINGLE: 15, MULTIPLE: 7, JUDGE: 6, BLANK: 5 } },
    { id: 'b_pub_algo', name: '算法与数据结构（公开·高校共享库）', source: 'PUBLIC', qCount: 320, updatedAt: daysAgo(12),
      dist: { SINGLE: 150, MULTIPLE: 60, JUDGE: 50, BLANK: 60 }, quoters: 1842, author: '开放课程共建组' },
    { id: 'b_pub_net', name: '计算机网络基础（公开）', source: 'PUBLIC', qCount: 210, updatedAt: daysAgo(20),
      dist: { SINGLE: 110, MULTIPLE: 40, JUDGE: 30, BLANK: 30 }, quoters: 967, author: '开放课程共建组' }
  ];

  // ---------------- 题目 ----------------
  // W-02 需要「同一题面存在于两个题库、question_id 不同」→ q_tcp_a / q_tcp_b
  DB.questions = {
    q_single_1: {
      id: 'q_single_1', bankId: 'b_grp_ds_ch1', type: 'SINGLE', difficulty: 2, chapter: '第 2 章 栈与队列',
      stem: '若元素 a,b,c,d,e,f 依次进栈，允许进栈、退栈交替进行，则不可能得到的出栈序列是？',
      options: [{ k: 'A', t: 'a,b,c,d,e,f' }, { k: 'B', t: 'd,c,e,b,f,a' }, { k: 'C', t: 'f,e,d,c,b,a' }, { k: 'D', t: 'c,d,e,f,a,b' }],
      correct: ['D'], maxScore: 4,
      analysis: 'D 中 c 出栈后，栈内为 a,b；此时出 d、e、f 需要将 d,e,f 依次进栈并出栈，栈内仍余 a,b，只能先出 b 再出 a，故不可能出现 a 先于 b 出栈的序列。'
    },
    q_single_2: {
      id: 'q_single_2', bankId: 'b_grp_ds_ch1', type: 'SINGLE', difficulty: 1, chapter: '第 1 章 线性表',
      stem: '在长度为 n 的顺序表中，第 i 个位置插入一个元素，平均需要移动的元素个数为？',
      options: [{ k: 'A', t: 'n/2' }, { k: 'B', t: '(n+1)/2' }, { k: 'C', t: 'n' }, { k: 'D', t: 'n-i' }],
      correct: ['A'], maxScore: 4,
      analysis: '插入位置等概率分布，平均移动 n/2 个元素；删除时平均移动 (n-1)/2 个。'
    },
    q_multi_1: {
      id: 'q_multi_1', bankId: 'b_grp_ds_ch3', type: 'MULTIPLE', difficulty: 3, chapter: '第 3 章 树与二叉树',
      stem: '关于二叉搜索树（BST），下列说法正确的有？（多选）',
      options: [
        { k: 'A', t: '中序遍历可得到有序序列' },
        { k: 'B', t: '查找、插入、删除的平均时间复杂度为 O(log n)' },
        { k: 'C', t: '任意 BST 的查找时间复杂度都是 O(log n)' },
        { k: 'D', t: 'BST 的删除操作可能改变树的高度' }
      ],
      correct: ['A', 'B', 'D'], maxScore: 6,
      analysis: 'C 错：退化为链表的 BST 查找为 O(n)。A、B、D 均正确。'
    },
    q_multi_2: {
      id: 'q_multi_2', bankId: 'b_grp_ds_ch1', type: 'MULTIPLE', difficulty: 3, chapter: '第 2 章 栈与队列',
      stem: '下列哪些场景适合使用队列结构？（多选）',
      options: [
        { k: 'A', t: '打印任务调度' },
        { k: 'B', t: '函数递归调用的返回地址保存' },
        { k: 'C', t: '广度优先搜索的节点扩展' },
        { k: 'D', t: '表达式括号匹配检查' }
      ],
      correct: ['A', 'C'], maxScore: 6,
      analysis: 'B、D 依赖后进先出，应用栈；A、C 为先进先出场景。'
    },
    q_judge_1: {
      id: 'q_judge_1', bankId: 'b_grp_ds_ch1', type: 'JUDGE', difficulty: 1, chapter: '第 1 章 线性表',
      stem: '循环队列中，队满与队空无法仅靠 front == rear 区分。',
      options: [{ k: 'T', t: '正确' }, { k: 'F', t: '错误' }],
      correct: ['T'], maxScore: 2,
      analysis: 'front == rear 既可能是队空也可能是队满，需借助牺牲一个存储单元、计数器或标志位区分。'
    },
    q_blank_1: {
      id: 'q_blank_1', bankId: 'b_grp_ds_ch3', type: 'BLANK', difficulty: 3, chapter: '第 3 章 树与二叉树',
      stem: '含 n 个节点的完全二叉树，其高度为 ______ ，叶子节点数为 ______ 。',
      blanks: [
        { no: 1, answers: ['⌊log2n⌋+1', 'floor(log2n)+1'] },
        { no: 2, answers: ['⌈n/2⌉', 'ceil(n/2)'] }
      ],
      correct: null, maxScore: 6,
      analysis: '完全二叉树高度为 ⌊log2n⌋+1；叶子节点数为 ⌈n/2⌉。'
    },
    // W-02 跨库同题面：两个不同 question_id
    q_tcp_a: {
      id: 'q_tcp_a', bankId: 'b_mine_net', type: 'BLANK', difficulty: 2, chapter: '传输层',
      stem: 'TCP 协议的中文名称是 ______ 。',
      blanks: [{ no: 1, answers: ['传输控制协议'] }],
      correct: null, maxScore: 3,
      analysis: 'TCP = Transmission Control Protocol，中文为「传输控制协议」。'
    },
    q_tcp_b: {
      id: 'q_tcp_b', bankId: 'b_grp_net', type: 'BLANK', difficulty: 2, chapter: '传输层',
      stem: 'TCP 协议的中文名称是 ______ 。',
      blanks: [{ no: 1, answers: ['传输控制协议'] }],
      correct: null, maxScore: 3,
      analysis: '与 q_tcp_a 题面相同但 question_id 不同，按 DR-WRONG-01 视为不同题，错题本各自计数。'
    },
    q_single_3: {
      id: 'q_single_3', bankId: 'b_grp_ds_ch3', type: 'SINGLE', difficulty: 2, chapter: '第 3 章 树与二叉树',
      stem: '一棵有 100 个节点的完全二叉树，叶子节点的个数是？',
      options: [{ k: 'A', t: '49' }, { k: 'B', t: '50' }, { k: 'C', t: '51' }, { k: 'D', t: '52' }],
      correct: ['B'], maxScore: 4,
      analysis: '完全二叉树叶子数为 ⌈n/2⌉ = 50。'
    },
    q_short_1: {
      id: 'q_short_1', bankId: 'b_grp_ds_ch3', type: 'SHORT', difficulty: 4, chapter: '第 3 章 树与二叉树',
      stem: '简述二叉搜索树退化为链表的成因，并给出两种避免退化的方法。',
      maxScore: 10, needsManualGrading: true,
      analysis: '成因：有序数据依次插入导致单支生长。方法：随机化插入顺序、使用 AVL/红黑树等自平衡结构。'
    }
  };

  // 为简化演示：题库的可用题量按 dist 派生；实际抽题从 questions 里按题型取，不足时用占位补齐
  DB.questionPool = Object.keys(DB.questions).map(function (k) { return DB.questions[k]; });

  // ---------------- 练习会话（F3） ----------------
  DB.practiceSessions = [{
    id: 'ps_001', bankId: 'b_grp_ds_ch1', mode: 'SEQUENTIAL', modeLabel: '顺序练习',
    total: 10, currentIndex: 3, correctCount: 2, answeredCount: 3,
    startedAt: ago(46), endedAt: null, status: 'IN_PROGRESS',
    // 已有作答（用于"继续上次练习"与报告）
    answers: {
      q_single_1: { answer: ['D'], isCorrect: true, score: 4 },
      q_single_2: { answer: ['A'], isCorrect: true, score: 4 },
      q_multi_1: { answer: ['A', 'B'], isCorrect: false, score: 0 }
    },
    seq: ['q_single_1', 'q_single_2', 'q_multi_1', 'q_multi_2', 'q_judge_1', 'q_blank_1', 'q_single_3', 'q_tcp_a', 'q_tcp_b', 'q_short_1']
  }];

  // ---------------- 考试（FR-EXAM-*） ----------------
  DB.exams = [{
    id: 'ex_001', groupId: 'g_ds2026', name: '数据结构 第 3 章单元测',
    status: 'PUBLISHED',              // DRAFT / PUBLISHED / ONGOING / ENDED
    startAt: ahead(30), endAt: ahead(30 + 60),  // 30 分钟后开考，窗口 60 分钟
    durationMinutes: 45,              // 因此 deadline = startAt + 45min（不跨 endAt）
    passLineRate: 0.6,
    allowRetake: 1,
    lateSubmitPolicy: 'COUNT',
    wrongToBook: true,
    showSwitchCount: true,
    scoreRelease: 'IMMEDIATE',
    candidateCount: 38,
    submittedCount: 0,
    avgScore: null,
    myStatus: 'NOT_STARTED',          // W-07 未开考 → 按钮置灰 + 倒计时
    paperItems: ['q_single_1', 'q_single_2', 'q_multi_1', 'q_multi_2', 'q_judge_1', 'q_blank_1', 'q_single_3', 'q_short_1'],
    myAttempts: []
  }, {
    id: 'ex_002', groupId: 'g_ds2026', name: '数据结构 第 1-2 章阶段测',
    status: 'ENDED',
    startAt: daysAgo(6), endAt: plusMinutes(daysAgo(6), 90),
    durationMinutes: 60,
    passLineRate: 0.6, allowRetake: 2, lateSubmitPolicy: 'COUNT',
    wrongToBook: true, showSwitchCount: true, scoreRelease: 'IMMEDIATE',
    candidateCount: 38, submittedCount: 35, avgScore: 72.4,
    myStatus: 'GRADED',
    paperItems: ['q_single_1', 'q_single_2', 'q_multi_1', 'q_multi_2', 'q_judge_1', 'q_blank_1', 'q_single_3'],
    // 多次作答（DR-TASK-00：取最高分）
    myAttempts: [
      { id: 'at_001a', status: 'SUBMITTED', isLate: false, score: 21, fullScore: 32, submittedAt: daysAgo(6), usedMinutes: 52,
        switchCount: 0, answers: { q_single_1: ['D'], q_single_2: ['A'], q_multi_1: ['A', 'B'], q_multi_2: ['A'], q_judge_1: ['T'], q_blank_1: ['⌊log2n⌋+1', '⌈n/2⌉'], q_single_3: ['B'] } },
      { id: 'at_001b', status: 'SUBMITTED', isLate: false, score: 28, fullScore: 32, submittedAt: daysAgo(5), usedMinutes: 44,
        switchCount: 2, answers: { q_single_1: ['D'], q_single_2: ['A'], q_multi_1: ['A', 'B', 'D'], q_multi_2: ['A', 'C'], q_judge_1: ['T'], q_blank_1: ['⌊log2n⌋+1', '⌈n/2⌉'], q_single_3: ['B'] } }
    ]
  }, {
    id: 'ex_003', groupId: 'g_ds2026', name: '数据结构 期中模拟（成绩待发布）',
    status: 'ENDED',
    startAt: daysAgo(2), endAt: plusMinutes(daysAgo(2), 120),
    durationMinutes: 90,
    passLineRate: 0.6, allowRetake: 0, lateSubmitPolicy: 'COUNT',
    wrongToBook: true, showSwitchCount: false, scoreRelease: 'MANUAL',
    candidateCount: 38, submittedCount: 36, avgScore: null,
    myStatus: 'SUBMITTED_PENDING_RELEASE',   // W-14 / AC-EXAM-08 成绩待发布占位
    paperItems: ['q_single_1', 'q_multi_1', 'q_judge_1', 'q_blank_1'],
    myAttempts: [
      { id: 'at_003a', status: 'SUBMITTED', isLate: false, score: null, fullScore: 24, submittedAt: daysAgo(2), usedMinutes: 81,
        switchCount: 0, answers: { q_single_1: ['D'], q_multi_1: ['A', 'B', 'D'], q_judge_1: ['T'], q_blank_1: ['⌊log2n⌋+1', '⌈n/2⌉'] } }
    ]
  }, {
    id: 'ex_004', groupId: 'g_ds2026', name: '数据结构 第 4 章（图）预演',
    status: 'DRAFT',
    startAt: null, endAt: null, durationMinutes: 45,
    passLineRate: 0.6, allowRetake: 1, lateSubmitPolicy: 'COUNT',
    wrongToBook: true, showSwitchCount: false, scoreRelease: 'IMMEDIATE',
    candidateCount: 0, submittedCount: 0, avgScore: null,
    myStatus: 'NOT_APPLICABLE',
    paperItems: [], myAttempts: []
  }];

  // ---------------- 任务（FR-TASK-*，9.4） ----------------
  DB.tasks = [{
    id: 'tk_001', groupId: 'g_ds2026', title: '第 3 周·树与二叉树刷题',
    type: 'PRACTICE', typeLabel: '刷题任务',
    targetCount: 30, passRate: 0.7,
    startAt: daysAgo(5), endAt: daysAhead(2),
    assignScope: '全员（38 人）',
    totalCount: 38, doneCount: 26, inProgressCount: 8, notStartedCount: 3, overdueCount: 1,
    status: 'IN_PROGRESS',
    desc: '完成 30 道树与二叉树题目，正确率不低于 70%。',
    // 按分组折叠（W-11）
    byTeam: [
      { teamId: 't_01', teamName: 'A 组', total: 12, done: 11, inProgress: 1, notStarted: 0, overdue: 0 },
      { teamId: 't_02', teamName: 'B 组', total: 13, done: 9, inProgress: 3, notStarted: 1, overdue: 0 },
      { teamId: 't_03', teamName: 'C 组', total: 13, done: 6, inProgress: 4, notStarted: 2, overdue: 1 }
    ],
    members: [
      { userId: 'u_01', name: '陈嘉禾', teamId: 't_01', teamName: 'A 组', status: 'DONE', progress: '30/30', rate: 0.82, doneAt: daysAgo(1) },
      { userId: 'u_02', name: '周雨桐', teamId: 't_01', teamName: 'A 组', status: 'DONE', progress: '30/30', rate: 0.74, doneAt: daysAgo(1) },
      { userId: 'u_03', name: '许一鸣', teamId: 't_02', teamName: 'B 组', status: 'IN_PROGRESS', progress: '18/30', rate: 0.68, doneAt: null },
      { userId: 'u_04', name: '罗思远', teamId: 't_02', teamName: 'B 组', status: 'NOT_STARTED', progress: '0/30', rate: null, doneAt: null },
      { userId: 'u_05', name: '顾清和', teamId: 't_03', teamName: 'C 组', status: 'OVERDUE', progress: '4/30', rate: 0.5, doneAt: null },
      { userId: 'u_06', name: '苏亦然', teamId: 't_03', teamName: 'C 组', status: 'IN_PROGRESS', progress: '22/30', rate: 0.77, doneAt: null }
    ]
  }, {
    id: 'tk_002', groupId: 'g_ds2026', title: '第 1-2 章阶段测（考试任务）',
    type: 'EXAM', typeLabel: '考试任务',
    examId: 'ex_002', examPassLine: null,
    startAt: daysAgo(7), endAt: daysAgo(6),
    assignScope: '全员（38 人）',
    totalCount: 38, doneCount: 35, inProgressCount: 0, notStartedCount: 2, overdueCount: 1,
    status: 'DONE',
    desc: '完成「数据结构 第 1-2 章阶段测」，有已交卷记录即视为完成（分数不设门槛）。',
    byTeam: [
      { teamId: 't_01', teamName: 'A 组', total: 12, done: 12, inProgress: 0, notStarted: 0, overdue: 0 },
      { teamId: 't_02', teamName: 'B 组', total: 13, done: 13, inProgress: 0, notStarted: 0, overdue: 0 },
      { teamId: 't_03', teamName: 'C 组', total: 13, done: 10, inProgress: 0, notStarted: 2, overdue: 1 }
    ],
    members: [
      { userId: 'u_01', name: '陈嘉禾', teamId: 't_01', teamName: 'A 组', status: 'DONE', progress: '已交卷', rate: null, doneAt: daysAgo(6) },
      { userId: 'u_03', name: '许一鸣', teamId: 't_02', teamName: 'B 组', status: 'DONE', progress: '已交卷', rate: null, doneAt: daysAgo(6) },
      { userId: 'u_05', name: '顾清和', teamId: 't_03', teamName: 'C 组', status: 'OVERDUE', progress: '未交卷', rate: null, doneAt: null }
    ]
  }, {
    id: 'tk_003', groupId: 'g_ds2026', title: '第 3 周·课件学习（平衡树）',
    type: 'STUDY', typeLabel: '学习任务',
    minMinutes: 20, studyMode: 'ALL',
    startAt: daysAgo(2), endAt: daysAhead(4),
    assignScope: 'C 组（13 人）',
    totalCount: 13, doneCount: 7, inProgressCount: 4, notStartedCount: 2, overdueCount: 0,
    status: 'IN_PROGRESS',
    desc: '学习「平衡二叉树（AVL）图解.pdf」累计 ≥ 20 分钟。',
    byTeam: [{ teamId: 't_03', teamName: 'C 组', total: 13, done: 7, inProgress: 4, notStarted: 2, overdue: 0 }],
    members: [
      { userId: 'u_05', name: '顾清和', teamId: 't_03', teamName: 'C 组', status: 'IN_PROGRESS', progress: '12/20 分钟', rate: null, doneAt: null },
      { userId: 'u_06', name: '苏亦然', teamId: 't_03', teamName: 'C 组', status: 'DONE', progress: '24/20 分钟', rate: null, doneAt: daysAgo(1) }
    ]
  }];

  // ---------------- 分组（W-22 / W-23） ----------------
  DB.teams = [
    { id: 't_01', groupId: 'g_ds2026', name: 'A 组', leaderId: 'u_01', memberIds: ['u_01', 'u_02', 'u_07', 'u_08'] },
    { id: 't_02', groupId: 'g_ds2026', name: 'B 组', leaderId: 'u_03', memberIds: ['u_03', 'u_04', 'u_09'] },
    { id: 't_03', groupId: 'g_ds2026', name: 'C 组', leaderId: 'u_06', memberIds: ['u_05', 'u_06'] }
  ];

  DB.members = [
    { id: 'u_01', name: '陈嘉禾', teamId: 't_01', role: 'leader', activeAt: daysAgo(1) },
    { id: 'u_02', name: '周雨桐', teamId: 't_01', role: 'member', activeAt: daysAgo(1) },
    { id: 'u_03', name: '许一鸣', teamId: 't_02', role: 'leader', activeAt: daysAgo(2) },
    { id: 'u_04', name: '罗思远', teamId: 't_02', role: 'member', activeAt: daysAgo(5) },
    { id: 'u_05', name: '顾清和', teamId: 't_03', role: 'member', activeAt: daysAgo(3) },
    { id: 'u_06', name: '苏亦然', teamId: 't_03', role: 'leader', activeAt: daysAgo(1) },
    { id: 'u_07', name: '邓知微', teamId: 't_01', role: 'member', activeAt: daysAgo(2) },
    { id: 'u_08', name: '汤予安', teamId: 't_01', role: 'member', activeAt: daysAgo(8) },
    { id: 'u_09', name: '严栎', teamId: 't_02', role: 'member', activeAt: daysAgo(4) }
  ];

  // W-16 待审批列表
  DB.pendingJoin = [
    { id: 'pj_01', name: '吴听澜', account: 'demo_apply_01', appliedAt: ago(120), note: '同班同学，学号后四位 0421' },
    { id: 'pj_02', name: '沈砚青', account: 'demo_apply_02', appliedAt: ago(320), note: '旁听，希望加入' }
  ];

  // ---------------- 课件（7.26 P-17 / 7.21 P-29） ----------------
  DB.coursewares = [{
    id: 'cw_01', groupId: 'g_ds2026', name: '平衡二叉树（AVL）图解.pdf', type: 'pdf', sizeMB: 4.2,
    category: '第 3 章 树与二叉树', scope: 'ALL', scopeLabel: '全员',
    views: 126, status: 'READY', updatedAt: daysAgo(2),
    totalSeconds: 12 * 60, progressRate: 0.42
  }, {
    id: 'cw_02', groupId: 'g_ds2026', name: '第 2 章 栈与队列·课堂实录.mp4', type: 'mp4', sizeMB: 186.4,
    category: '第 2 章 栈与队列', scope: 'TEAM', scopeLabel: '分组 2', scopeTeamIds: ['t_01', 't_02'],
    views: 88, status: 'READY', updatedAt: daysAgo(3),
    totalSeconds: 0, progressRate: 0
  }, {
    id: 'cw_03', groupId: 'g_ds2026', name: '图的最短路径算法讲义.docx', type: 'docx', sizeMB: 2.8,
    category: '第 4 章 图', scope: 'ALL', scopeLabel: '全员',
    views: 41, status: 'TRANSCODE_FAILED', updatedAt: daysAgo(1),
    totalSeconds: 0, progressRate: 0,
    failReason: '该格式暂时无法在线预览，仅可下载'
  }, {
    id: 'cw_04', groupId: 'g_ds2026', name: '第 4 章 图·拓扑排序动画.pptx', type: 'pptx', sizeMB: 18.6,
    category: '第 4 章 图', scope: 'MEMBERS', scopeLabel: '成员 6', scopeMemberIds: ['u_01', 'u_03', 'u_05', 'u_06', 'u_07', 'u_09'],
    views: 19, status: 'TRANSCODING', updatedAt: ago(3),
    totalSeconds: 0, progressRate: 0
  }, {
    id: 'cw_05', groupId: 'g_ds2026', name: '红黑树插入过程示意图.png', type: 'png', sizeMB: 0.9,
    category: '第 3 章 树与二叉树', scope: 'ALL', scopeLabel: '全员',
    views: 203, status: 'READY', updatedAt: daysAgo(5),
    totalSeconds: 0, progressRate: 0
  }];

  DB.cwCategories = [
    { name: '第 1-2 章 线性表·栈队列', count: 1 },
    { name: '第 3 章 树与二叉树', count: 2 },
    { name: '第 4 章 图', count: 2 }
  ];

  // ---------------- 评价（W-13） ----------------
  DB.evaluations = [{
    id: 'ev_01', groupId: 'g_ds2026', targetUserId: 'u_me', targetName: '林小满',
    authorName: '陈嘉禾', authorRole: '组长', createdAt: daysAgo(2), unread: true,
    scope: 'TEAM', scopeLabel: '仅本组可见', score: 4.5,
    tags: ['进度稳定', '提问积极'],
    text: '近两周刷题完成率保持在全组前列，章节专项练习的正确率提升明显。建议在树的遍历部分再多做几道手写推演题。'
  }, {
    id: 'ev_02', groupId: 'g_ds2026', targetUserId: 'u_me', targetName: '林小满',
    authorName: '教学管理员', authorRole: '管理员', createdAt: daysAgo(9), unread: false,
    scope: 'ALL', scopeLabel: '全组可见', score: 4.0,
    tags: ['作业按时'],
    text: '阶段测成绩稳步上升，第二次作答比第一次高出 7 分，重考利用率高。'
  }, {
    id: 'ev_03', groupId: 'g_ds2026', targetUserId: 'u_02', targetName: '周雨桐',
    authorName: '陈嘉禾', authorRole: '组长', createdAt: daysAgo(1), unread: false,
    scope: 'ALL', scopeLabel: '全组可见', score: 3.5,
    tags: ['需加强练习'],
    text: '本周刷题量偏低，建议补上第 3 章的练习。'
  }];

  // ---------------- 错题本（9.3） ----------------
  DB.wrongQuestions = [{
    questionId: 'q_multi_1', wrongCount: 2, correctStreak: 0, status: 'ACTIVE',
    lastWrongAt: ago(46), source: '练习', bankId: 'b_grp_ds_ch3'
  }, {
    questionId: 'q_tcp_a', wrongCount: 1, correctStreak: 1, status: 'ACTIVE',
    lastWrongAt: daysAgo(3), source: '练习', bankId: 'b_mine_net'
  }, {
    questionId: 'q_tcp_b', wrongCount: 1, correctStreak: 0, status: 'ACTIVE',
    lastWrongAt: daysAgo(3), source: '练习', bankId: 'b_grp_net'
  }, {
    questionId: 'q_blank_1', wrongCount: 3, correctStreak: 2, status: 'MASTERED',
    lastWrongAt: daysAgo(6), source: '考试', bankId: 'b_grp_ds_ch3', masteredBy: 'AUTO'
  }];

  // ---------------- 导入任务（W-02，7.4 / 6.1） ----------------
  DB.importPreview = {
    fileName: '数据结构第3章_题库导入_v1.xlsx',
    totalRows: 48, validRows: 43, errorRows: 3, duplicateRows: 2,
    previewRows: [
      { line: 2, type: '单选', stem: '一棵有 100 个节点的完全二叉树，叶子节点的个数是？', answer: 'B', result: 'OK' },
      { line: 3, type: '单选', stem: '在长度为 n 的顺序表中，第 i 个位置插入元素平均移动多少个？', answer: 'A', result: 'OK' },
      { line: 4, type: '多选', stem: '关于二叉搜索树，下列说法正确的有？', answer: 'A,B,D', result: 'OK' },
      { line: 5, type: '判断', stem: '循环队列中 front == rear 无法区分队满与队空。', answer: '正确', result: 'OK' },
      { line: 6, type: '填空', stem: '含 n 个节点的完全二叉树高度为 ______ 。', answer: '⌊log2n⌋+1', result: 'OK' },
      { line: 12, type: '单选', stem: '下列排序算法中平均时间复杂度为 O(n log n) 的是？', answer: 'E', result: 'ERROR' },
      { line: 30, type: '多选', stem: '关于二叉搜索树，下列说法正确的有？', answer: 'A,B,D', result: 'DUP' },
      { line: 31, type: '多选', stem: '关于二叉搜索树，下列说法正确的有？', answer: 'A,B,D', result: 'DUP' }
    ],
    errors: [
      { line: 12, col: '正确答案', reason: '正确答案「E」不在选项范围内（A–D）', raw: 'E' },
      { line: 27, col: '题型', reason: '题型「连线题」不在支持的题型枚举内（单选/多选/判断/填空/简答）', raw: '连线题' },
      { line: 41, col: '题干', reason: '题干为空', raw: '' }
    ],
    duplicates: [
      { line: 30, reason: '题干与选项与库中第 4 题重复，将跳过', raw: '（同 dedupKey）' },
      { line: 31, reason: '与第 30 行重复（批内重复），将跳过', raw: '（同 dedupKey）' }
    ]
  };

  // ---------------- 消息（7.18 P-26） ----------------
  DB.messages = [
    { id: 'm_01', type: 'EXAM_PUBLISHED', cat: '考试', title: '新考试发布：数据结构 第 3 章单元测', summary: '30 分钟后开考，时长 45 分钟，请提前进入。', at: ago(25), unread: true, link: '#/exams/ex_001' },
    { id: 'm_02', type: 'EVAL_RECEIVED', cat: '群组', title: '收到一条新评价', summary: '陈嘉禾 在「数据结构 2026 春」中评价了你。', at: daysAgo(2), unread: true, link: '#/me/evaluations' },
    { id: 'm_03', type: 'TASK_ASSIGNED', cat: '任务', title: '新任务：第 3 周·树与二叉树刷题', summary: '完成 30 道题，正确率不低于 70%，截止 2 天后。', at: daysAgo(5), unread: false, link: '#/g/g_ds2026/tasks/tk_001' },
    { id: 'm_04', type: 'JOIN_APPLIED', cat: '群组', title: '2 条待审批入组申请', summary: '吴听澜、沈砚青 申请加入「数据结构 2026 春」。', at: ago(120), unread: true, link: '#/g/g_ds2026/members' },
    { id: 'm_05', type: 'IMPORT_DONE', cat: '题库', title: '导入完成', summary: '「数据结构·第 3 章（树与二叉树）」新增 43 题，跳过 5 题。', at: daysAgo(3), unread: false, link: '#/banks/b_grp_ds_ch3' },
    { id: 'm_06', type: 'SYSTEM', cat: '系统', title: '系统维护通知', summary: '本周日 02:00–04:00 例行维护，考试进行中不受影响。', at: daysAgo(4), unread: false, link: null }
  ];

  // ---------------- 后台作业（7.17 P-25） ----------------
  DB.jobs = [{
    id: 'job_001', title: '导入 3,214 行到「数据结构·第 4 章」', status: 'RUNNING',
    processed: 1980, total: 3214, stage: '正在解析第 7/12 批…'
  }, {
    id: 'job_002', title: '导出「计算机网络·自测」xlsx', status: 'DONE',
    processed: 28, total: 28, stage: '已完成，可下载'
  }];

  // ---------------- 练习报告（F3） ----------------
  DB.practiceReport = {
    sessionId: 'ps_001', total: 10, answered: 10, correct: 7,
    correctRate: 0.7, usedMinutes: 18, wrongCount: 3,
    byType: { SINGLE: { total: 3, correct: 3 }, MULTIPLE: { total: 2, correct: 0 }, JUDGE: { total: 2, correct: 2 }, BLANK: { total: 3, correct: 2 } }
  };

  DB.NOW = NOW;
  // 时间辅助函数对外暴露：视图层构造演示用的相对时间（如成绩管理的交卷时间）需要对同一基准计算
  DB.ago = ago;
  DB.ahead = ahead;
  DB.daysAgo = daysAgo;
  DB.daysAhead = daysAhead;
  DB.plusMinutes = plusMinutes;
  global.DB = DB;
})(window);
