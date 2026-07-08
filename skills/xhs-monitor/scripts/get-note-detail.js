#!/usr/bin/env node
/**
 * 获取单条笔记详情
 */
const { firefox } = require('playwright');
const fs = require('fs');
const path = require('path');

const AUTH_FILE = path.join(__dirname, '../memory/xhs-auth.json');

async function main() {
  const storageState = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
  
  const browser = await firefox.launch({ headless: false });
  const context = await browser.newContext({ storageState });
  const page = await context.newPage();
  
  // 访问昨天的负面笔记
  const noteUrl = 'https://www.xiaohongshu.com/explore/69ab05bb000000002202ea18';
  console.log('正在获取笔记详情:', noteUrl);
  
  await page.goto(noteUrl, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(3000);
  
  // 提取内容
  const noteData = await page.evaluate(() => {
    const titleEl = document.querySelector('h1, [class*="title"], .title');
    const contentEl = document.querySelector('.content, [class*="content"], .desc, [class*="desc"]');
    const authorEl = document.querySelector('.author, [class*="author"], .user-name');
    
    return {
      title: titleEl?.textContent?.trim() || '',
      content: contentEl?.textContent?.trim() || '',
      author: authorEl?.textContent?.trim() || ''
    };
  });
  
  console.log('\n笔记详情:');
  console.log('标题:', noteData.title);
  console.log('作者:', noteData.author);
  console.log('内容:', noteData.content);
  
  // 保存结果
  fs.writeFileSync('/tmp/note-detail.json', JSON.stringify(noteData, null, 2));
  console.log('\n已保存到 /tmp/note-detail.json');
  
  await browser.close();
}

main().catch(console.error);
