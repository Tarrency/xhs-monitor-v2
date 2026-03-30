---
name: xhs-monitor
description: 小红书舆情监控系统 - 用于监控品牌/产品在小红书平台的负面舆情。核心功能：1) 通过浏览器抓取小红书笔记 2) 正确筛选"一周内"内容 3) 逐条阅读笔记详情判断情感 4) 生成真实数据报告 5) 推送飞书消息。适用于品牌公关、舆情监控、竞品分析等场景。
---

# 小红书舆情监控系统

监控品牌或产品在小红书平台的负面舆情，自动抓取、分析并推送报告。

## ⚠️ 关键教训（必读）

### ❌ 常见错误
- **只看标题判断情感** - 标题可能是中性的，但内容可能是负面的
- **不点击"一周内"筛选** - 会抓取到历史内容，数据不准确
- **不读取笔记详情** - 列表页只能看到标题，必须点进去看完整内容

### ✅ 正确执行流程

```
1. 登录小红书网页版
2. 搜索关键词（如："作业帮学习机 避雷"）
3. 点击"筛选"按钮
4. 选择"一周内" ⭐ 关键步骤
5. 提取笔记列表（获取前15-20条链接）
6. 逐个打开笔记详情页 ⭐ 必须每条都点
7. 读取完整内容（标题+正文）
8. 根据内容判断情感 ⭐ 不是只看标题
9. 整理报告（具体内容+链接+判定理由）
```

### 情感判断标准

| 类型 | 判断依据 | 示例 |
|------|---------|------|
| 🔴 **负面** | 明确抱怨、故障描述、不推荐、卸载、转向竞品 | "死机闪退"、"直接卸载"、"不如去问豆包" |
| 🟢 **正面** | 推荐、好评、满意、晒单分享 | "孩子积极性上来了"、"今天刚入手" |
| ⚪ **中性** | 咨询、问题反馈、客观对比、技术分享 | "怎么选"、"求推荐"、"打开开发者模式" |

### 真实案例对比

**案例1：误判 vs 正判**
- 标题："作业帮T50" → 看似中性
- 实际内容："才买得T50不到2个月就这样子 死机闪退 还重起不了" → 🔴 负面

**案例2：误判 vs 正判**
- 标题："怎么办啊" → 看似中性求助
- 实际内容："有bug 教材不一样 搞得乱七八糟" → 🔴 负面

**案例3：误判 vs 正判**
- 标题："作业帮学习机扫描问题" → 看似问题描述
- 实际内容："扫不出来题" → 🔴 负面（功能故障）

---

## 快速开始

### 1. 配置监控参数

编辑 `tasks/xhs-monitor/config.yaml`：

```yaml
brand: "作业帮学习机"
keywords:
  - "作业帮学习机"
  - "作业帮学习机 避雷"
  - "作业帮学习机 差评"
negativeKeywords:
  - "避雷"
  - "死机"
  - "闪退"
  - "bug"
  - "退货"
  - "售后"
feishuUser: "user_xxx"
```

### 2. 执行完整监控流程

```bash
cd tasks/xhs-monitor

# 方式1：一键执行（推荐）
node crawler-full.js

# 方式2：分步执行
# Step 1: 打开浏览器并登录
node crawler-firefox.js

# Step 2: 等待登录完成后，手动选择"一周内"

# Step 3: 提取并分析笔记
node analyzer.js

# Step 4: 推送报告
node pusher.js
```

### 3. 查看报告

报告保存在 `memory/xhs-monitor/`：
- `xhs_report_YYYY-MM-DD.json` - 原始数据
- `analysis_YYYY-MM-DD.md` - 分析报告

---

## 详细执行指南

### Step 1: 打开小红书并筛选

```javascript
// 打开搜索页
await browser.open({
  url: 'https://www.xiaohongshu.com/search_result?keyword=作业帮学习机%20避雷',
  profile: 'openclaw'
});

// 点击筛选按钮
await browser.act({
  kind: 'evaluate',
  fn: '() => { /* 找筛选按钮并点击 */ }'
});

// 选择一周内
await browser.act({
  kind: 'evaluate', 
  fn: '() => { /* 找一周内并点击 */ }'
});
```

### Step 2: 获取笔记列表

```javascript
const notes = await browser.act({
  kind: 'evaluate',
  fn: `() => {
    const links = document.querySelectorAll('a[href*="/explore/"]');
    const notes = [];
    links.forEach((link, i) => {
      if (i < 15) {
        notes.push({
          url: link.href,
          title: link.textContent?.substring(0, 50) || '无标题'
        });
      }
    });
    return JSON.stringify(notes);
  }`
});
```

### Step 3: 逐个读取笔记详情 ⭐ 关键

```javascript
// 必须每条都打开读取！
for (const note of notes) {
  await browser.open({ url: note.url });
  
  const detail = await browser.act({
    kind: 'evaluate',
    fn: `() => {
      const title = document.querySelector('h1')?.textContent?.trim() || '';
      const content = document.querySelector('[class*="content"]')?.textContent?.trim() || '';
      const author = document.querySelector('[class*="author"]')?.textContent?.trim() || '';
      return JSON.stringify({ title, content: content.substring(0, 500), author });
    }`
  });
  
  // 根据完整内容判断情感
  const sentiment = analyzeSentiment(detail.title, detail.content);
}
```

### Step 4: 情感分析函数

```javascript
function analyzeSentiment(title, content) {
  const text = (title + ' ' + content).toLowerCase();
  
  // 负面词库
  const negativeWords = [
    '死机', '闪退', '卡顿', '黑屏', '重启不了', 'bug',
    '卸载', '退货', '后悔', '被骗', '垃圾', '坑',
    '避雷', '避坑', '差评', '不建议', '千万别买',
    '吃相难看', '乱七八糟', '不如去', '直接卸载'
  ];
  
  // 正面词库
  const positiveWords = [
    '推荐', '好评', '满意', '好用', '值得', '入手',
    '积极性上来了', '愿意主动思考', '效果好'
  ];
  
  const hasNegative = negativeWords.some(w => text.includes(w));
  const hasPositive = positiveWords.some(w => text.includes(w));
  
  if (hasNegative) return 'negative';
  if (hasPositive) return 'positive';
  return 'neutral';
}
```

---

## 数据结构

### 单条笔记分析结果

```json
{
  "title": "作业帮T50",
  "url": "https://www.xiaohongshu.com/explore/xxx",
  "author": "糯糯熊",
  "publishTime": "5天前",
  "content": "啊，天塌了，才买得T50不到2个月就这样子 死机闪退...",
  "sentiment": "negative",
  "sentimentReason": "明确抱怨硬件故障（死机、闪退、无法重启），表达强烈不满",
  "matchedKeywords": ["死机", "闪退", "重启不了"],
  "likes": "赞",
  "type": "硬件质量问题"
}
```

### 完整报告

```json
{
  "date": "2026-03-12",
  "query": "作业帮学习机 避雷",
  "timeRange": "一周内",
  "totalNotes": 15,
  "negative": 4,
  "positive": 3,
  "neutral": 8,
  "negativeItems": [...],
  "positiveItems": [...],
  "neutralItems": [...]
}
```

---

## 飞书推送格式

```
📊 作业帮学习机 - 小红书最近一周舆情报告
📅 查询时间：2026-03-12
🔍 时间范围：最近一周（已筛选"一周内"）

📈 数据概况
- 抓取笔记：15 条
- 确认负面：4 条 (26.7%)
- 确认正面：3 条 (20.0%)
- 中性咨询：8 条 (53.3%)

🚨 负面内容 TOP 4

1. 作业帮T50 🔴
   👤 糯糯熊 | 5天前
   内容："才买得T50不到2个月就这样子 死机闪退 还重起不了"
   判定：硬件质量问题
   🔗 https://www.xiaohongshu.com/explore/xxx

2. 怎么办啊 🔴
   👤 太阳当空赵 | 4天前
   内容："有bug 教材不一样 搞得乱七八糟"
   判定：软件bug
   🔗 https://www.xiaohongshu.com/explore/xxx

3. 作业帮学习机扫描问题 🔴
   👤 Momo | 9小时前
   内容："扫不出来题"
   判定：功能故障
   🔗 https://www.xiaohongshu.com/explore/xxx

4. 作业帮吃相咋这么难看 🔴
   👤 梦梦 | 3天前
   内容："看个解析还要开vip 直接卸载了还不如去问豆包"
   判定：收费模式问题
   🔗 https://www.xiaohongshu.com/explore/xxx

✅ 正面内容
- 过来人的建议...（答疑笔推荐）
- 这个尺子也太逼真了吧（T50晒单）
- 今天作业帮和小猿一起的速度就是这么快

📌 主要问题分类
- 硬件质量：1条（T50死机闪退）
- 软件bug：1条（教材不匹配）
- 功能故障：1条（扫描问题）
- 收费模式：1条（解析变VIP）

🎯 舆情风险等级：🟡 中低风险
```

---

## 定时任务配置

### HEARTBEAT.md

```bash
# 每晚 20:00 自动执行舆情监控
cd /Users/zyb/.openclaw/workspace/tasks/xhs-monitor && node crawler-full.js
```

### Cron 任务

```bash
0 20 * * * cd /path/to/workspace/tasks/xhs-monitor && node crawler-full.js
```

---

## 故障排查

### 抓取不到数据
- ❓ 检查是否已登录小红书
- ❓ 确认"一周内"筛选是否生效（看页面右上角是否显示"已筛选"）
- ❓ 检查关键词是否正确

### 情感判断不准确
- ❓ 是否每条笔记都打开了详情页？
- ❓ 是否读取了完整内容而不只是标题？
- ❓ 负面词库是否覆盖到位？

### 推送失败
- ❓ 检查 feishuUser ID 是否正确
- ❓ 确认 OpenClaw 飞书插件已配置
- ❓ 检查报告文件是否生成

---

## 扩展与优化

### 1. 增加更多关键词

编辑 `config.yaml` 添加监控关键词：
```yaml
keywords:
  - "作业帮学习机"
  - "作业帮学习机 避雷"
  - "作业帮学习机 差评"
  - "作业帮T50"
  - "作业帮P60"
```

### 2. 自定义负面词库

```yaml
negativeKeywords:
  # 硬件问题
  - "死机"
  - "闪退"
  - "黑屏"
  - "重启不了"
  # 软件问题
  - "bug"
  - "卡顿"
  - "闪退"
  # 服务问题
  - "售后"
  - "退货"
  - "客服不理"
  # 情感负面
  - "避雷"
  - "避坑"
  - "后悔"
  - "被骗"
```

### 3. 多品牌监控

创建多个配置文件：
```
config-zuoyebang.yaml
config-xueersi.yaml
config-yuanfudao.yaml
```

---

## 参考资料

- 历史案例分析：`memory/xhs-monitor-lessons.md`
- 原始抓取脚本：`tasks/xhs-monitor/crawler-firefox.js`
- 数据存储目录：`memory/xhs-monitor/`

---

**版本**：v2.0  
**更新日期**：2026-03-12  
**更新内容**：修复情感判断逻辑，新增"必须读取详情页"的关键步骤
