#!/usr/bin/env node
/**
 * 小红书舆情监控 - 飞书推送
 * 
 * 功能：
 * 1. 读取报告数据
 * 2. 格式化为飞书消息
 * 3. 发送到飞书用户
 */

const fs = require('fs');
const path = require('path');
const CONFIG = require('./config');
const { getToday } = require('./daily-report');

/**
 * 格式化飞书推送消息
 */
function formatPushMessage(report) {
  const { date, summary, negativeItems } = report;
  
  let message = `📕 **小红书舆情日报 - ${CONFIG.brand}**\n\n`;
  message += `📅 ${date} ${new Date().toLocaleString('zh-CN')}\n`;
  message += `🔍 平台：小红书\n`;
  message += `📊 一周内负面：${summary?.withinOneWeek || negativeItems?.length || 0} 条\n\n`;
  
  if (negativeItems && negativeItems.length > 0) {
    message += `**🚨 负面内容 TOP ${Math.min(negativeItems.length, 10)}**\n\n`;
    
    negativeItems.slice(0, 10).forEach((item, idx) => {
      const title = item.title?.substring(0, 40) || '无标题';
      const url = item.url || `https://www.xiaohongshu.com/explore/${item.noteId}`;
      const author = item.author || '匿名';
      const likes = item.likes || '0';
      const comments = item.comments || '0';
      const collects = item.collects || '0';
      
      message += `${idx + 1}. **${title}${item.title?.length > 40 ? '...' : ''}**\n`;
      message += `   👤 ${author} | ❤️ ${likes}赞 | 💬 ${comments}评 | ⭐ ${collects}收藏\n`;
      message += `   🔗 ${url}\n`;
      if (item.matchedKeywords?.length > 0) {
        message += `   🏷️ ${item.matchedKeywords.slice(0, 5).join(', ')}\n`;
      }
      message += `\n`;
    });
    
    if (negativeItems.length > 10) {
      message += `... 还有 ${negativeItems.length - 10} 条负面内容\n\n`;
    }
  } else {
    message += `✅ 今日未发现明显负面舆情\n\n`;
  }
  
  message += `**💡 问题分类**\n`;
  const categories = {};
  negativeItems?.forEach(item => {
    const type = item.type || '其他';
    categories[type] = (categories[type] || 0) + 1;
  });
  Object.entries(categories).forEach(([type, count]) => {
    message += `- ${type}: ${count}条\n`;
  });
  
  message += `\n---\n`;
  message += `🤖 小红书舆情监控 | 每晚 ${CONFIG.pushTime} 自动推送\n`;
  
  return message;
}

/**
 * 保存推送内容到文件
 */
function savePushContent(date, content) {
  const filePath = path.join(CONFIG.dataDir, `xhs_push_${date}.txt`);
  fs.mkdirSync(CONFIG.dataDir, { recursive: true });
  fs.writeFileSync(filePath, content, 'utf-8');
  return filePath;
}

/**
 * 发送飞书消息
 */
async function sendFeishuMessage(message, targetUser = CONFIG.feishuUser) {
  // 使用 OpenClaw 的 message 工具发送
  // 注意：这里只是示例，实际发送需要在 OpenClaw 环境中调用
  console.log(`[飞书推送] 目标用户: ${targetUser}`);
  console.log(`[飞书推送] 消息内容预览:\n${message.substring(0, 500)}...`);
  
  // 实际调用方式（需要在 OpenClaw 环境中）：
  // await message({ action: 'send', target: targetUser, message });
  
  return { success: true, target: targetUser };
}

/**
 * 执行推送
 */
async function push(reportPath) {
  console.log('='.repeat(60));
  console.log('小红书舆情监控 - 飞书推送');
  console.log('='.repeat(60));
  
  // 读取报告
  let report;
  if (reportPath && fs.existsSync(reportPath)) {
    report = JSON.parse(fs.readFileSync(reportPath, 'utf-8'));
  } else {
    // 查找今日报告
    const today = getToday();
    const defaultPath = path.join(CONFIG.dataDir, `xhs_report_${today}.json`);
    if (fs.existsSync(defaultPath)) {
      report = JSON.parse(fs.readFileSync(defaultPath, 'utf-8'));
    } else {
      console.error('未找到报告文件');
      return { success: false };
    }
  }
  
  // 格式化消息
  const message = formatPushMessage(report);
  
  // 保存到文件
  const pushFile = savePushContent(report.date, message);
  console.log(`[保存] 推送内容: ${pushFile}`);
  
  // 发送飞书消息
  const result = await sendFeishuMessage(message);
  
  console.log('\n推送完成！');
  return { success: true, message, pushFile };
}

// 如果直接运行
if (require.main === module) {
  const reportPath = process.argv[2];
  push(reportPath).catch(console.error);
}

module.exports = { push, formatPushMessage };