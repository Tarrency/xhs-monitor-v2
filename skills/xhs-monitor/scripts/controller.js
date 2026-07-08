#!/usr/bin/env node
/**
 * 小红书舆情监控 - 控制器
 * 
 * 用法:
 * - node controller.js daily       # 生成日报并推送
 * - node controller.js check       # 检查是否需要推送
 * - node controller.js test        # 测试推送
 * - node controller.js crawl       # 立即执行抓取
 */

const fs = require('fs');
const path = require('path');
const CONFIG = require('./config');
const { generateReport, saveReport, getToday } = require('./daily-report');
const { push, formatPushMessage } = require('./push');

const DATA_DIR = CONFIG.dataDir;

/**
 * 加载历史记录
 */
function loadHistory() {
  const file = path.join(DATA_DIR, 'history.json');
  if (fs.existsSync(file)) {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  }
  return { records: [], lastPush: null, lastPushTime: null };
}

/**
 * 保存历史记录
 */
function saveHistory(history) {
  const file = path.join(DATA_DIR, 'history.json');
  fs.writeFileSync(file, JSON.stringify(history, null, 2), 'utf-8');
}

/**
 * 检查是否需要推送
 */
function shouldPush() {
  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const isPushWindow = hours === 20 && minutes >= 0 && minutes <= 5;
  const history = loadHistory();
  const today = getToday();
  const alreadyPushed = history.lastPush === today;
  return isPushWindow && !alreadyPushed;
}

/**
 * 标记已推送
 */
function markPushed() {
  const history = loadHistory();
  history.lastPush = getToday();
  history.lastPushTime = new Date().toLocaleString('zh-CN');
  saveHistory(history);
}

/**
 * 每日推送任务
 */
async function dailyPush() {
  console.log(`[${new Date().toLocaleString('zh-CN')}] 执行每日推送...`);
  
  // 查找今日报告
  const today = getToday();
  const reportFile = path.join(DATA_DIR, `xhs_report_${today}.json`);
  
  let report;
  if (fs.existsSync(reportFile)) {
    report = JSON.parse(fs.readFileSync(reportFile, 'utf-8'));
    console.log('使用今日抓取的真实数据');
  } else {
    console.log('未找到今日报告，请先执行抓取');
    return { success: false, reason: 'no_report' };
  }
  
  // 格式化消息
  const message = formatPushMessage(report);
  
  // 保存推送内容
  const pushFile = path.join(DATA_DIR, `xhs_push_${today}.txt`);
  fs.writeFileSync(pushFile, message, 'utf-8');
  
  console.log('\n推送内容预览：');
  console.log(message);
  console.log(`\n已保存到: ${pushFile}`);
  
  // 标记已推送
  markPushed();
  console.log('✅ 每日推送完成');
  
  return { success: true, message, report };
}

/**
 * 检查任务
 */
async function checkTask() {
  if (shouldPush()) {
    console.log(`[${new Date().toLocaleString('zh-CN')}] 到达推送时间，开始执行...`);
    return await dailyPush();
  } else {
    const history = loadHistory();
    const today = getToday();
    
    if (history.lastPush === today) {
      console.log(`[${new Date().toLocaleString('zh-CN')}] 今日已推送 (${history.lastPushTime})，跳过`);
    } else {
      console.log(`[${new Date().toLocaleString('zh-CN')}] 未到推送时间 (${CONFIG.pushTime})，跳过`);
    }
    return { success: false, reason: 'not_push_time' };
  }
}

/**
 * 测试推送
 */
async function testPush() {
  console.log('发送测试消息...');
  return await dailyPush();
}

/**
 * 立即抓取 (Chrome/Browser Relay 模式)
 */
async function crawlNow() {
  console.log('='.repeat(60));
  console.log('立即执行抓取任务...');
  console.log('提示：实际抓取需要运行 crawler.js 配合浏览器');
  console.log('关键词列表：');
  CONFIG.keywords.forEach((k, i) => {
    console.log(`  ${i + 1}. ${k}`);
  });
  console.log('='.repeat(60));
  
  console.log('\n请使用以下步骤手动抓取：');
  console.log('1. 确保 Chrome Browser Relay 已连接');
  console.log('2. 运行: node scripts/crawler.js');
  console.log('3. 根据提示使用 browser 工具抓取笔记');
  console.log('4. 运行: node scripts/daily-report.js 生成报告');
  
  return { success: true };
}

/**
 * 使用 Firefox 自动抓取
 */
async function crawlFirefox() {
  console.log('='.repeat(60));
  console.log('使用 Firefox 执行自动抓取...');
  console.log('='.repeat(60));
  
  const authFile = path.join(__dirname, '../memory/xhs-auth.json');
  if (!fs.existsSync(authFile)) {
    console.log('\n⚠️ 未找到登录态，请先登录:');
    console.log('   node scripts/login-firefox.js');
    return { success: false, reason: 'not_logged_in' };
  }
  
  console.log('正在启动 Firefox 爬虫...\n');
  const { crawl } = require('./crawler-firefox');
  const report = await crawl();
  
  return { success: true, report };
}

/**
 * 主函数
 */
async function main() {
  const command = process.argv[2] || 'check';
  
  console.log('='.repeat(60));
  console.log(`小红书舆情监控 - ${CONFIG.brand}`);
  console.log(`模式：${command} | 时间：${new Date().toLocaleString('zh-CN')}`);
  console.log('='.repeat(60));
  
  switch (command) {
    case 'daily':
      await dailyPush();
      break;
    case 'check':
      await checkTask();
      break;
    case 'test':
      await testPush();
      break;
    case 'crawl':
      await crawlNow();
      break;
    case 'crawl-firefox':
      await crawlFirefox();
      break;
    default:
      console.log('用法: node controller.js [daily|check|test|crawl|crawl-firefox]');
      console.log('  daily         - 立即执行每日推送');
      console.log('  check         - 检查是否需要推送（自动模式）');
      console.log('  test          - 发送测试消息');
      console.log('  crawl         - Chrome/Browser Relay 模式抓取');
      console.log('  crawl-firefox - Firefox 自动模式抓取');
  }
}

main().catch(console.error);