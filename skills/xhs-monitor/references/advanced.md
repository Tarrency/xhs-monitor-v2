# 小红书舆情监控 - 高级功能

## 多账号监控

为不同品牌或产品线配置多个监控任务：

```javascript
// config-multi.js
module.exports = {
  brands: [
    {
      name: "作业帮学习机",
      keywords: ["作业帮学习机 避雷", "作业帮T50 死机"],
      feishuGroup: "group1"
    },
    {
      name: "作业帮APP",
      keywords: ["作业帮APP 闪退", "作业帮 差评"],
      feishuGroup: "group2"
    }
  ]
};
```

## 关键词智能匹配

使用正则表达式匹配变体：

```javascript
// 扩展负面词库
negativeKeywords: [
  { pattern: /死机|卡死|崩溃/, type: "系统故障" },
  { pattern: /屏幕.+弯|弯曲/, type: "硬件损坏" },
  { pattern: /客服.+差|售后.+坑/, type: "服务问题" }
]
```

## 情感分析 API

接入第三方情感分析服务：

```javascript
const { analyzeSentiment } = require('./sentiment-api');

async function analyzeWithAPI(content) {
  const result = await analyzeSentiment(content);
  return {
    sentiment: result.sentiment, // positive/negative/neutral
    confidence: result.confidence,
    keywords: result.keywords
  };
}
```

## 数据可视化

生成图表展示舆情趋势：

```javascript
const { createChart } = require('./chart');

// 生成趋势图
const chartData = {
  dates: ['2026-03-01', '2026-03-02', ...],
  negativeCounts: [2, 5, 3, ...],
  categories: {
    '硬件问题': [1, 2, 1, ...],
    '服务问题': [1, 3, 2, ...]
  }
};

createChart(chartData, 'trend.png');
```

## 评论监控

监控笔记评论区的负面反馈：

```javascript
// 抓取笔记评论
async function crawlComments(noteId) {
  const url = `https://www.xiaohongshu.com/explore/${noteId}`;
  // 滚动加载评论区
  // 提取评论内容
  // 分析负面评论
}
```

## 竞品对比

同时监控多个品牌进行对比：

```javascript
const competitors = ["作业帮", "小猿搜题", "学而思"];

async function compareBrands() {
  const results = {};
  for (const brand of competitors) {
    results[brand] = await crawlBrand(brand);
  }
  return generateComparisonReport(results);
}
```

## 自动回复建议

基于负面内容生成回复话术：

```javascript
function generateReplySuggestion(negativeItem) {
  const templates = {
    "硬件问题": "您好，关于您反馈的${product}问题，我们建议...",
    "服务问题": "非常抱歉给您带来不好的体验，我们会..."
  };
  
  return templates[negativeItem.type]
    .replace('${product}', negativeItem.product);
}
```

## 数据导出

导出为 Excel 或 CSV：

```bash
# 导出本月数据
node scripts/export.js --format excel --month 2026-03

# 导出特定品牌
node scripts/export.js --brand "作业帮学习机" --format csv
```

## 告警机制

设置负面舆情告警阈值：

```javascript
const ALERT_THRESHOLD = {
  dailyNegative: 10,      // 单日负面超过10条
  highSeverity: 3,        // 高危负面超过3条
  viralNegative: 100      // 点赞超过100的负面
};

function checkAlert(report) {
  const alerts = [];
  if (report.summary.negativeFound > ALERT_THRESHOLD.dailyNegative) {
    alerts.push("单日负面舆情超标");
  }
  return alerts;
}
```