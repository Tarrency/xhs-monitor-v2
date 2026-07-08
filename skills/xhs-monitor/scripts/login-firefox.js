#!/usr/bin/env node
/**
 * 小红书舆情监控 - Firefox 登录工具
 * 
 * 用于保存小红书登录态，供后续自动抓取使用
 */

const { firefox } = require('playwright');
const fs = require('fs');
const path = require('path');

const AUTH_FILE = path.join(__dirname, '../memory/xhs-auth.json');
const LOGIN_SIGNAL_FILE = path.join(__dirname, '../memory/.login-complete');

// 确保目录存在
const authDir = path.dirname(AUTH_FILE);
if (!fs.existsSync(authDir)) {
  fs.mkdirSync(authDir, { recursive: true });
}

async function login() {
  console.log('='.repeat(60));
  console.log('小红书登录工具 - Firefox');
  console.log('='.repeat(60));
  console.log('\n1. 将打开 Firefox 浏览器');
  console.log('2. 请使用小红书 APP 扫码登录');
  console.log('3. 登录后按回车键保存登录态\n');
  
  // 删除旧的信号文件
  if (fs.existsSync(LOGIN_SIGNAL_FILE)) {
    fs.unlinkSync(LOGIN_SIGNAL_FILE);
  }
  
  const browser = await firefox.launch({ 
    headless: false,
    args: ['--no-sandbox']
  });
  
  const context = await browser.newContext();
  const page = await context.newPage();
  
  // 网络不稳定时 goto 可能失败，但不影响后续手动登录
  try {
    await page.goto('https://www.xiaohongshu.com', {
      waitUntil: 'domcontentloaded',
      timeout: 60000
    });
  } catch (e) {
    console.log(`\n⚠️ 页面加载失败 (${e.message})，请在浏览器中手动访问 xiaohongshu.com 并登录`);
  }
  
  console.log('\n请在浏览器中完成登录...');
  console.log(`登录完成后，另开终端运行:\n  touch ${LOGIN_SIGNAL_FILE}\n`);
  
  // 等待信号文件
  const start = Date.now();
  while (!fs.existsSync(LOGIN_SIGNAL_FILE)) {
    await new Promise(r => setTimeout(r, 1000));
    if (Date.now() - start > 300000) { // 5分钟超时
      console.log('\n❌ 登录超时');
      await browser.close();
      return;
    }
  }
  
  // 删除信号文件
  fs.unlinkSync(LOGIN_SIGNAL_FILE);
  
  // 保存登录态
  const storage = await context.storageState();
  fs.writeFileSync(AUTH_FILE, JSON.stringify(storage, null, 2));
  console.log(`\n✅ 登录态已保存: ${AUTH_FILE}`);
  
  await browser.close();
  
  console.log('\n🎉 登录完成！现在可以运行爬虫了。');
}

login().catch(console.error);
