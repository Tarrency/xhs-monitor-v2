#!/usr/bin/env node
/**
 * 诊断脚本 - 查看小红书搜索结果页结构
 */

const { firefox } = require('playwright');
const fs = require('fs');
const path = require('path');
const CONFIG = require('./config');

const AUTH_FILE = path.join(__dirname, '../memory/xhs-auth.json');
const DEBUG_DIR = CONFIG.debugDir;

async function diagnose() {
  const storageState = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
  
  const browser = await firefox.launch({ 
    headless: false,
    args: ['--no-sandbox']
  });
  
  const context = await browser.newContext({ storageState });
  const page = await context.newPage();
  
  // 访问搜索结果页
  const keyword = encodeURIComponent(CONFIG.keywords[0]);
  await page.goto(`https://www.xiaohongshu.com/search_result?keyword=${keyword}`, { 
    waitUntil: 'domcontentloaded',
    timeout: 60000 
  });
  
  await page.waitForTimeout(3000);
  
  // 截图保存
  fs.mkdirSync(DEBUG_DIR, { recursive: true });
  const screenshotPath = path.join(DEBUG_DIR, 'diagnose-search.png');
  await page.screenshot({ path: screenshotPath });
  console.log(`搜索结果页已截图: ${screenshotPath}`);
  
  // 分析页面结构
  const structure = await page.evaluate(() => {
    // 查找筛选按钮
    const filterBtns = [];
    document.querySelectorAll('*').forEach(el => {
      if (el.textContent.trim() === '筛选') {
        filterBtns.push({
          tag: el.tagName,
          class: el.className,
          id: el.id,
          parentTag: el.parentElement?.tagName,
          parentClass: el.parentElement?.className
        });
      }
    });
    
    // 查找可能的面板容器
    const panels = [];
    document.querySelectorAll('div').forEach(el => {
      const className = el.className || '';
      if (className.includes('filter') || className.includes('panel') || className.includes('popup')) {
        panels.push({
          class: className,
          text: el.textContent.slice(0, 100)
        });
      }
    });
    
    return { filterBtns, panels };
  });
  
  console.log('\n筛选按钮结构:');
  console.log(JSON.stringify(structure.filterBtns, null, 2));
  
  console.log('\n可能的筛选面板:');
  console.log(JSON.stringify(structure.panels.slice(0, 5), null, 2));
  
  console.log('\n按 Ctrl+C 退出...');
  
  // 等待用户手动检查
  await new Promise(() => {});
}

diagnose().catch(console.error);
