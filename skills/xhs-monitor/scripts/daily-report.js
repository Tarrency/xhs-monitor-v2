#!/usr/bin/env node
/**
 * 小红书舆情监控 - 日报生成
 * 
 * 根据抓取的数据生成结构化报告
 */

const fs = require('fs');
const path = require('path');
const CONFIG = require('./config');

/**
 * 获取今日日期（Asia/Shanghai，与 generatedAt 一致）
 */
function getToday() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

/**
 * 确保目录存在
 */
function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

/**
 * 生成报告
 */
function generateReport(negativeItems) {
  const today = getToday();
  
  // 按严重度排序
  const sortedItems = negativeItems.sort((a, b) => {
    const severityOrder = { high: 3, medium: 2, low: 1 };
    return (severityOrder[b.severity] || 0) - (severityOrder[a.severity] || 0);
  });
  
  // 统计问题类型
  const typeStats = {};
  sortedItems.forEach(item => {
    const type = item.type || '其他';
    typeStats[type] = (typeStats[type] || 0) + 1;
  });
  
  const report = {
    date: today,
    generatedAt: new Date().toLocaleString('zh-CN'),
    source: "小红书网页版（Chrome实时抓取）",
    platform: "小红书",
    filter: "一周内",
    monitorTarget: CONFIG.brand,
    summary: {
      totalKeywords: CONFIG.keywords.length,
      keywordsUsed: CONFIG.keywords,
      negativeFound: sortedItems.length,
      withinOneWeek: sortedItems.filter(i => i.isWithinWeek).length,
      typeStats
    },
    negativeItems: sortedItems,
    updateTime: new Date().toLocaleString('zh-CN')
  };
  
  return report;
}

/**
 * 保存报告
 */
function saveReport(report) {
  ensureDir(CONFIG.dataDir);
  const filePath = path.join(CONFIG.dataDir, `xhs_report_${report.date}.json`);
  fs.writeFileSync(filePath, JSON.stringify(report, null, 2), 'utf-8');
  console.log(`[保存] 报告: ${filePath}`);
  return filePath;
}

/**
 * 创建示例数据（用于测试）
 */
function createExampleData() {
  return [
    {
      rank: 1,
      title: `避雷${CONFIG.brand}`,
      author: "小红薯643CAEC5",
      createTime: "1小时前",
      location: "北京",
      isWithinWeek: true,
      noteId: "69b14e540000000022032f23",
      url: "https://www.xiaohongshu.com/explore/69b14e540000000022032f23",
      content: `使用${CONFIG.brand}频繁报错，客服响应慢...`,
      matchedKeywords: ["避雷", "报错"],
      severity: "high",
      type: "功能/体验问题",
      product: CONFIG.brand,
      likes: "2",
      comments: "0",
      collects: "0"
    }
  ];
}

/**
 * 主函数
 */
function main() {
  console.log('='.repeat(60));
  console.log(`小红书舆情日报 - ${CONFIG.brand}`);
  console.log(`时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log('='.repeat(60));
  
  // 这里应该传入实际抓取的数据
  // 示例：使用测试数据
  const testData = createExampleData();
  
  const report = generateReport(testData);
  const reportPath = saveReport(report);
  
  console.log('\n报告生成完成！');
  console.log(`负面笔记: ${report.summary.negativeFound} 条`);
  console.log(`问题类型: ${Object.keys(report.summary.typeStats).join(', ')}`);
  
  return { report, reportPath };
}

// 如果直接运行
if (require.main === module) {
  main();
}

module.exports = { generateReport, saveReport, getToday };