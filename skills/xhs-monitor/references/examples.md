# 小红书舆情监控 - 使用示例

## 快速开始

### 1. 配置监控参数

编辑 `scripts/config.js`：

```javascript
module.exports = {
  brand: "你的品牌名",
  keywords: [
    "品牌名 避雷",
    "品牌名 差评",
    "产品型号 故障"
  ],
  feishuUser: "你的飞书用户ID"
};
```

### 2. 使用 Chrome 抓取

```bash
# 确保 Chrome Browser Relay 已连接
# 然后运行抓取脚本
node scripts/crawler.js
```

在 OpenClaw 中使用 browser 工具：

```javascript
// 搜索关键词
browser({
  action: 'navigate',
  profile: 'chrome',
  url: 'https://www.xiaohongshu.com/search_result?keyword=作业帮学习机%20避雷&publish_time=2'
});

// 获取页面内容
browser({
  action: 'snapshot',
  profile: 'chrome',
  refs: 'aria'
});
```

### 3. 生成报告

```bash
node scripts/daily-report.js
```

### 4. 推送到飞书

```bash
# 测试推送
node scripts/controller.js test

# 每日定时推送
node scripts/controller.js daily
```

## 数据结构示例

### 负面笔记条目

```json
{
  "rank": 1,
  "title": "避雷作业帮学习机",
  "author": "小红薯643CAEC5",
  "createTime": "1小时前",
  "location": "河北",
  "noteId": "69b14e540000000022032f23",
  "url": "https://www.xiaohongshu.com/explore/69b14e540000000022032f23",
  "content": "笔记正文内容...",
  "matchedKeywords": ["避雷", "垃圾"],
  "severity": "high",
  "type": "客服/售后问题",
  "product": "作业帮学习机XE",
  "likes": "2",
  "comments": "0",
  "collects": "0"
}
```

## 定时任务设置

### 方法1：HEARTBEAT.md

```markdown
# 小红书舆情监控
node skills/xhs-monitor/scripts/controller.js check
```

### 方法2：Cron

```bash
# 每晚 20:00 执行
0 20 * * * cd /path/to/workspace && node skills/xhs-monitor/scripts/controller.js daily
```

## 多品牌监控

为不同品牌创建多个配置文件：

```bash
scripts/
├── config-brand1.js
├── config-brand2.js
└── config-default.js
```

运行时指定配置：

```bash
BRAND_CONFIG=config-brand1.js node scripts/controller.js daily
```