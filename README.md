# xhs-monitor-v3

小红书舆情监控 Skill — 通过 Playwright + Firefox 自动抓取小红书笔记，筛选「一周内」内容，分析负面舆情并生成报告。

> 本项目是一个 **Agent Skill 语义 Demo**：将监控流程封装为 `skills/xhs-monitor/SKILL.md`，AI Agent（如 Cursor）读取 Skill 文档后即可理解如何登录、抓取、分析并推送舆情报告。

当前 Demo 监控品牌：**海飞丝洗发露**

---

## 环境要求

- **Node.js** >= 18（推荐 v20+）
- **macOS / Linux / Windows**（需能运行 Firefox）
- 小红书账号（用于扫码登录）

---

## 安装

```bash
# 1. 克隆项目并进入 skill 目录
git clone https://github.com/Tarrency/xhs-monitor-v3.git
cd xhs-monitor-v3/skills/xhs-monitor

# 2. 安装 npm 依赖
npm install

# 3. 安装 Playwright 的 Firefox 浏览器（首次必须）
node node_modules/playwright/cli.js install firefox
```

> 若已在项目根目录，直接 `cd skills/xhs-monitor` 即可，无需再 clone。

如果 `npx playwright install firefox` 报 Permission denied，用上面的 `node node_modules/playwright/cli.js install firefox` 即可。

---

## 快速运行

### 第一步：登录小红书

```bash
cd skills/xhs-monitor
node scripts/login-firefox.js
```

1. 会自动打开 Firefox，跳转小红书首页
2. 用手机小红书 APP **扫码登录**
3. 登录成功后，**另开一个终端**执行：

```bash
touch skills/xhs-monitor/memory/.login-complete
```

登录态保存在 `skills/xhs-monitor/memory/xhs-auth.json`，后续抓取自动复用。

> 登录过期时重新跑一遍即可。

### 第二步：执行抓取

```bash
cd skills/xhs-monitor
node scripts/crawler-firefox.js
```

脚本会自动：

1. 打开 Firefox，用已保存的登录态访问小红书
2. 按关键词搜索（默认「海飞丝洗发露 避雷」）
3. 筛选「一周内」→ 点击「收起」
4. 抓取笔记列表，对疑似负面笔记点击卡片读详情
5. 情感分析，生成 JSON 报告 + 飞书推送预览

### 第三步：查看报告

报告输出目录：

```
skills/xhs-monitor/memory/reports/
├── xhs_report_2026-07-08.json   # 完整抓取数据
└── xhs_push_2026-07-08.txt      # 飞书推送预览
```

---

## 其他命令

```bash
cd skills/xhs-monitor

# 控制器（推荐）
node scripts/controller.js crawl-firefox   # Firefox 自动抓取
node scripts/controller.js daily           # 读取今日报告并推送
node scripts/controller.js test            # 测试推送预览
node scripts/controller.js check           # 检查是否到推送时间（20:00）

# 诊断工具
node scripts/diagnose.js                   # 截图分析搜索页结构（输出到 memory/debug/）
```

---

## 配置

编辑 `skills/xhs-monitor/scripts/config.js`：

```javascript
module.exports = {
  brand: "海飞丝洗发露",           // 监控品牌
  keywords: ["海飞丝洗发露 避雷"],  // 搜索关键词（可多个）
  negativeKeywords: [...],         // 负面词库
  feishuUser: "ou_xxx",            // 飞书推送用户 ID
  fetchNoteDetail: true,           // 是否点击卡片读详情
  detailFetchDelayMs: 4000,        // 点击详情间隔（防风控）
};
```

改完配置后直接重新跑 `node scripts/crawler-firefox.js`。

---

## 作为 Agent Skill 使用（语义 Demo）

本项目核心是一个可被 AI Agent 调用的 Skill：

```
skills/xhs-monitor/
├── SKILL.md              ← Agent 读取此文件理解完整流程
├── scripts/              ← 实际执行的脚本
│   ├── config.js         ← 监控配置
│   ├── login-firefox.js  ← 登录
│   ├── crawler-firefox.js← 抓取 + 分析 + 报告
│   ├── controller.js     ← 任务调度
│   └── push.js           ← 飞书推送
└── memory/
    ├── xhs-auth.json     ← 登录 Cookie
    ├── reports/          ← 报告输出
    └── debug/            ← 调试截图
```

**在 Cursor 中使用：**

1. 将 `skills/xhs-monitor/` 加入 Agent Skills
2. 对 Agent 说：「监控海飞丝洗发露的小红书舆情」
3. Agent 读取 `SKILL.md`，按文档执行登录 → 抓取 → 报告

**相关文档：**

| 文件 | 说明 |
|------|------|
| `skills/xhs-monitor/SKILL.md` | Skill 完整指南（流程、案例、数据结构） |
| `memory/xhs-monitor-lessons.md` | 踩坑经验（筛选 UI、详情弹层、路径等） |

---

## 项目结构

```
xhs-monitor-v3/
├── README.md                          # 本文件
├── memory/
│   └── xhs-monitor-lessons.md         # 经验总结
└── skills/
    └── xhs-monitor/
        ├── SKILL.md                   # Agent Skill 文档
        ├── package.json               # 依赖（playwright）
        ├── scripts/                   # 执行脚本
        └── memory/
            ├── xhs-auth.json          # 登录态（gitignore 建议忽略）
            ├── reports/               # 报告输出
            │   ├── xhs_report_*.json
            │   └── xhs_push_*.txt
            └── debug/                 # 调试截图
```

---

## 常见问题

**Q: 登录脚本卡住不动？**  
登录完成后需要 `touch memory/.login-complete`，不是按回车。

**Q: 筛选「一周内」不生效？**  
必须三步：筛选 → 一周内 → **收起**。只选「一周内」不会应用。

**Q: 详情页显示 page unavailable？**  
不要直接跳转笔记 URL，需在搜索结果页点击卡片打开弹层。

**Q: 报告在哪里？**  
`skills/xhs-monitor/memory/reports/`，不是项目根目录的 `memory/`。

**Q: 如何换监控品牌？**  
改 `scripts/config.js` 里的 `brand` 和 `keywords`，重新登录后抓取即可。

---

## License

Internal demo project.
