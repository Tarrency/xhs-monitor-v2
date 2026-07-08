#!/usr/bin/env node
/**
 * 小红书舆情监控 - 爬虫
 * 
 * 功能：
 * 1. 通过 Chrome Browser 抓取小红书笔记
 * 2. 筛选一周内内容
 * 3. 分析负面关键词
 * 4. 生成 JSON 报告
 */

const CONFIG = require('./config');
const { getToday } = require('./daily-report');

/**
 * 分析文本情感
 */
function analyzeSentiment(title, content = '') {
  const text = (title + ' ' + content).toLowerCase();
  const matched = [];
  
  for (const kw of CONFIG.negativeKeywords) {
    if (text.includes(kw.toLowerCase())) {
      matched.push(kw);
    }
  }
  
  return {
    isNegative: matched.length > 0,
    matchedKeywords: matched,
    score: matched.length
  };
}

/**
 * 构建小红书搜索 URL（一周内）
 */
function buildSearchUrl(keyword) {
  const encoded = encodeURIComponent(keyword);
  return `https://www.xiaohongshu.com/search_result?keyword=${encoded}&sort=general&publish_time=2&type=51`;
}

/**
 * 解析笔记数据（从浏览器快照）
 */
function parseNotesFromSnapshot(snapshot, keyword) {
  const notes = [];
  
  // 从 snapshot 中提取笔记列表
  // 注意：这里需要根据实际的 aria 结构来解析
  // 示例数据结构，实际使用时根据 browser snapshot 调整
  
  return notes;
}

/**
 * 抓取单个关键词
 */
async function crawlKeyword(browser, keyword) {
  console.log(`[抓取] 关键词: ${keyword}`);
  
  const url = buildSearchUrl(keyword);
  
  // 使用 browser 工具导航到搜索页
  // 注意：这里需要用户配合，确保 Chrome 已连接
  console.log(`  搜索 URL: ${url}`);
  console.log(`  提示：请确保 Chrome Browser Relay 已连接`);
  
  return {
    keyword,
    url,
    notes: [],
    crawledAt: new Date().toISOString()
  };
}

/**
 * 主抓取流程
 */
async function crawl() {
  console.log('='.repeat(60));
  console.log(`小红书舆情监控 - ${CONFIG.brand}`);
  console.log(`时间: ${new Date().toLocaleString('zh-CN')}`);
  console.log('='.repeat(60));
  
  const results = [];
  
  for (const keyword of CONFIG.keywords) {
    const result = await crawlKeyword(null, keyword);
    results.push(result);
  }
  
  return {
    date: getToday(),
    brand: CONFIG.brand,
    results,
    generatedAt: new Date().toISOString()
  };
}

// 如果直接运行
if (require.main === module) {
  crawl().then(report => {
    console.log('\n抓取完成！');
    console.log('提示：请使用 browser 工具手动抓取笔记详情');
    console.log('报告模板已生成，请根据实际抓取结果填充数据');
  }).catch(console.error);
}

module.exports = { crawl, analyzeSentiment, buildSearchUrl };