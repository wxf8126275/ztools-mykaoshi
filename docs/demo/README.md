# 在线考试系统 · 可点击交互 Demo

对应 `docs/product/design.md` v1.1 的 **13.2 交互 Demo 走查脚本（W-01 ~ W-23）**，用于闭合条件项 **C-4**（`AC-DEMO-01~06` 的落点）。

## 打开方式

**方式一（推荐，最简单）**：直接双击 `index.html`，用浏览器打开即可。

> 为保证 `file://` 协议下双击可打开，全部脚本使用**传统 `<script>` 标签**而非 ES module（ES module 在 `file://` 下会被 CORS 策略阻断）。这也是 `AC-DEMO-01`「可在浏览器直接打开、无需后端服务」的实现前提。

**方式二（本地静态服务）**：

```bash
cd docs/demo
python3 -m http.server 8123
# 浏览器访问 http://localhost:8123/
```

## 它是什么 / 不是什么

| 是 | 不是 |
| --- | --- |
| 纯静态可点击原型，无后端、无构建、无第三方依赖 | 不是可交付的产品代码，不接数据库、不发真实请求 |
| 判分、倒计时、错题本、任务完成率由 9.1–9.4 的规则函数**真实计算** | 不是「界面示意」——分数不是写死的数字，是算出来的 |
| 演示数据全部虚构（`AC-DEMO-05`） | 不含任何真实姓名、学号、手机号 |
| 覆盖 18 个必含页面 + 4 个补充页面 | 不覆盖真实并发、性能、权限后端校验 |

## 目录结构

```
docs/demo/
├── index.html                  入口（4 个 script 标签，按序加载）
├── css/app.css                 样式层：8.10 断点、8.9 状态徽标、8.4 答题卡
├── js/
│   ├── data.js                 演示数据（全部虚构，固定 NOW 保证可复现）
│   ├── rules.js                第 9 章规则的真实实现（判分/计时/错题本/任务）
│   ├── views.js                视图层（纯字符串模板 + 事件委托）
│   └── app.js                  路由 / 状态 / 交互 / 演示面板
├── evidence/
│   └── walkthrough-v1.md       13.2 走查记录（W-01~W-23 逐条）
├── test-rules.js               规则层自检
├── test-views.js               视图层冒烟
├── test-e2e.js                 jsdom 端到端
└── audit-walkthrough.js        13.2 判据探针
```

## 走查入口：演示面板

页面右下角的 **☰** 按钮打开演示面板，内含：

- **身份切换**：成员 / 组长 / 管理员 / 群主 —— 用于 W-07、W-12、W-17、W-19、W-23 等角色相关判据；
- **走查步骤**：W-01 ~ W-23 一键跳转到对应页面并预置状态，每条附有该步的判据提示；
- **重置演示数据**：刷新页面即可恢复初始状态。

## 复跑验证

Demo 自带 4 个脚本，评审可原样执行（仅 `test-e2e.js` 需要 `jsdom`，Demo 本身不需要）：

```bash
cd docs/demo

node test-rules.js          # 规则层：通过 60   失败 0
node test-views.js          # 视图层：通过 297  失败 0
npm i jsdom
node test-e2e.js            # 端到端：通过 255  失败 0
node audit-walkthrough.js   # 判据探针：HIT 14 / PARTIAL 9 / MISS 0
```

`audit-walkthrough.js` 的等级由检查结果**自动推导**（不是手写结论），存在 MISS 时以退出码 1 结束，可用作 CI 卡口。

## 规则层的实现范围

`js/rules.js` 是第 9 章的**真实实现**，不是示意：

| 规则 | 函数 | 覆盖用例 |
| --- | --- | --- |
| 9.1 判分 | `gradeQuestion` / `gradePaper` / `normalizeText` | G-01~G-16 + 标准化 + 及格判定 |
| 9.2 计时 | `computeDeadline` / `resolveSubmit` / `resolveTimeoutStatus` / `fmtHMS` | T-01~T-10 |
| 9.3 错题本 | `applyWrongBook` | 错误计数、连续答对转已掌握、手动标记 |
| 9.4 任务与计分 | `computeEffectiveScore` / `evaluateAssignment` / `completionRate` | 最高分取值、三类任务判定 |

关键口径：

- `server_deadline = min(startedAt + durationMinutes × 60, exam.endAt)`；
- 成绩取 `computeEffectiveScore`：多 attempt **取最高分**、同分取最早、VOID 排除——不是「最新一次」也不是「第一次」；
- `DR-TIME-05` 收口分支：`deadline + 5min < endAt` → `TIMEOUT`；`endAt ≤ deadline + 5min` → `FORCED`；
- `9.9` 判重仅在**同一 bank_id 内**生效，跨库同题面**不去重**（演示数据里 `q_tcp_a` / `q_tcp_b` 就是为此构造的）。

## 边界与已知限制

1. **无后端**：所有判分在前端完成，真实产品中判分必须在服务端事务内重做（见 design.md 8.6 / 12.x 的口径说明）。
2. **时间可控**：演示数据固定 `NOW = 2026-12-08T16:30:00+08:00`，回答页的「演示：倒计时归零」会把模拟时钟推进到 deadline，用于演示自动交卷，不影响真实系统时间。
3. **需人工确认的部分**：断点布局（375 / 768 / 1024 / 1440）、颜色观感、拖拽手感、多步点击流程——这些脚本无法替代，已在走查记录第 4 节标注为 PARTIAL，并在第 5 节列出未覆盖项。
4. **未覆盖**：真实浏览器交叉测试、移动端真机触控、键盘 Tab 序完整核对、对比度实测、真实 xlsx 往返幂等（属条件项 C-6）、9.9 覆盖/跳过策略的业务确认（属条件项 C-5）。

## 与规格的已知差异

`13.2` 的 W-08 写「顶部**红**条出现」，而 `8.5` 状态机规定 `UNSYNCED` 为**橙**条、`ERROR` 才为红条。Demo 按 8.5 实现，因此 W-08 走查时会**先出现橙条、约 2 秒后转红条**。此差异已在 `evidence/walkthrough-v1.md` 第 7 节登记，Demo 侧不擅自改口径——若确认应改，需修改规格而非 Demo。
