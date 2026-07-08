# 小红书舆情监控 - 快速上手指南

## 一句话说明

逐条打开小红书笔记详情页，读取完整内容后判断情感，不要只看标题！

## 关键步骤（3分钟学会）

### 1. 筛选"一周内"
```
打开小红书网页版 → 搜索关键词 → 点击"筛选" → 选择"一周内"
```

### 2. 提取笔记链接
```javascript
// 在浏览器控制台执行
const links = [...document.querySelectorAll('a[href*="/explore/"]')]
  .map(a => a.href)
  .filter((v, i, a) => a.indexOf(v) === i)
  .slice(0, 15);
console.log(JSON.stringify(links, null, 2));
```

### 3. 逐个读取内容
```javascript
// 对每条链接执行
await browser.open({ url: noteUrl });
const content = await browser.act({
  kind: 'evaluate',
  fn: `() => {
    const title = document.querySelector('h1')?.textContent?.trim();
    const content = document.querySelector('[class*="content"]')?.textContent?.trim();
    return JSON.stringify({ title, content: content?.substring(0, 500) });
  }`
});
```

### 4. 判断情感

**负面信号词**：
- 硬件：死机、闪退、黑屏、重启不了
- 软件：bug、卡顿、闪退、乱七八糟
- 服务：售后差、退货、客服不理
- 情感：卸载、后悔、被骗、避雷、吃相难看

**正面信号词**：
- 推荐、好用、满意、值得、入手
- 孩子积极性上来了、愿意主动思考

## 常见错误

| 错误做法 | 正确做法 |
|---------|---------|
| 只看标题判断 | 打开详情页读完整内容 |
| 不点"一周内" | 必须点击筛选"一周内" |
| 只看列表前5条 | 至少读15条 |
| 看到"求助"就认为是负面 | 看具体内容，可能是中性咨询 |

## 真实案例

**案例：T50笔记**
```
标题：作业帮T50 → 看似中性
内容：死机闪退还重启不了 → 实际负面
```

**案例：怎么办啊笔记**
```
标题：怎么办啊 → 看似求助
内容：有bug教材不一样乱七八糟 → 实际负面
```

## 一键执行脚本

```bash
cd skills/xhs-monitor
node scripts/crawler-firefox.js
```

## 输出位置

- 报告：`memory/reports/xhs_report_YYYY-MM-DD.json`
- 分析：`memory/reports/analysis_YYYY-MM-DD.md`

## 需要帮助？

查看完整文档：`skills/xhs-monitor/SKILL.md`
