#!/usr/bin/env node
/**
 * 小红书舆情监控 - Firefox 爬虫
 * 
 * 功能：
 * 1. 通过 Firefox 浏览器抓取小红书笔记
 * 2. 自动筛选一周内内容
 * 3. 分析负面关键词
 * 4. 生成 JSON 报告
 */

const { firefox } = require('playwright');
const fs = require('fs');
const path = require('path');
const CONFIG = require('./config');

const AUTH_FILE = path.join(__dirname, '../memory/xhs-auth.json');
const DATA_DIR = path.join(__dirname, '../../memory/xhs-monitor');

// 确保数据目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

/**
 * 分析文本情感（改进版）
 * 更精确地识别真正的负面舆情
 */
function analyzeSentiment(title, content = '', author = '') {
  const fullText = (title + ' ' + content).toLowerCase();
  const matched = [];
  
  // 检查负面关键词
  for (const kw of CONFIG.negativeKeywords) {
    if (fullText.includes(kw.toLowerCase())) {
      matched.push(kw);
    }
  }
  
  // 排除规则
  const isOfficial = author.includes('作业帮') && (author.includes('店') || author.includes('官方') || author.includes('旗舰'));
  const isGuide = title.includes('指南') || title.includes('攻略') || title.includes('实测') || title.includes('怎么选');
  
  // 判定逻辑：
  // 1. 官方账号的推广内容（带"避坑""避雷"等标题党词汇）不算负面
  // 2. 选购指南类内容不算负面
  // 3. 有强烈负面情感词算负面
  // 4. 有产品质量问题词（死机、闪退等）算负面
  const hasStrongNegative = matched.some(kw => 
    ['后悔', '垃圾', '差', '失望', '气死', '被骗', '千万别买', '不建议', '天塌了', '翻车'].includes(kw)
  );
  
  const hasProductIssue = matched.some(kw =>
    ['死机', '闪退', '卡顿', '黑屏', '开不了机', '重启'].includes(kw)
  );
  
  // 真正的负面判定
  let isNegative = false;
  if (hasStrongNegative || hasProductIssue) {
    isNegative = true;
  } else if (matched.length > 0 && !isOfficial && !isGuide) {
    // 其他负面词（如避雷、避坑）在非官方非指南内容中也算负面
    isNegative = true;
  }
  
  return {
    isNegative: isNegative,
    matchedKeywords: matched,
    score: matched.length,
    isOfficial: isOfficial,
    isGuide: isGuide
  };
}

/**
 * 构建小红书搜索 URL（一周内）
 * 使用新版小红书的筛选参数
 */
function buildSearchUrl(keyword) {
  const encoded = encodeURIComponent(keyword);
  // 使用小红书实际的筛选参数
  // source=web_explore_feed 表示网页版探索流
  // sort=general 综合排序
  // filters=[{"name":"filter_time","options":[{"name":"last_week"}]}] 一周内
  const filters = encodeURIComponent(JSON.stringify([{"name":"filter_time","options":[{"name":"last_week"}]}]));
  return `https://www.xiaohongshu.com/search_result?keyword=${encoded}&source=web_explore_feed&sort=general&filters=${filters}`;
}

/**
 * 点击筛选一周内（备用方案）
 * 如果 URL 参数不生效，尝试点击 UI
 */
async function applyWeekFilter(page) {
  try {
    await page.waitForTimeout(2000);
    
    // 检查是否已经显示"一周内"（通过检查 URL 或页面元素）
    const currentUrl = page.url();
    const hasWeekFilter = currentUrl.includes('publish_time') || await page.evaluate(() => {
      // 检查页面上是否有"一周内"的选中状态
      const elements = document.querySelectorAll('*');
      for (const el of elements) {
        if (el.textContent === '一周内' && el.className.includes('active')) {
          return true;
        }
      }
      return false;
    });
    
    if (hasWeekFilter) {
      console.log('  ✅ URL 筛选已生效：一周内');
      return;
    }
    
    // URL 筛选未生效，尝试点击筛选按钮
    console.log('  🔘 尝试点击筛选按钮...');
    
    // 使用正确的 class 选择器
    try {
      // 在浏览器环境中点击筛选按钮（更可靠的方式）
      const filterOpened = await page.evaluate(() => {
        // 找到筛选按钮（class="filter" 的 div）
        const filterBtn = document.querySelector('div.filter');
        if (filterBtn) {
          // 模拟点击事件
          const clickEvent = new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            view: window
          });
          filterBtn.dispatchEvent(clickEvent);
          return true;
        }
        return false;
      });
      
      if (filterOpened) {
        console.log('  🔘 已点击筛选按钮 (dispatchEvent)');
        await page.waitForTimeout(3000);
        
        // 截图保存用于调试
        const screenshotPath = `./memory/debug-filter-${Date.now()}.png`;
        await page.screenshot({ path: screenshotPath });
        console.log(`  📸 已截图: ${screenshotPath}`);
        
        // 使用 evaluate 在浏览器环境中查找并点击"一周内"
        const clicked = await page.evaluate(() => {
          // 策略1: 找到筛选面板，查找其中的"一周内"选项
          const possiblePanels = [
            ...document.querySelectorAll('div[class*="panel"]'),
            ...document.querySelectorAll('div[class*="dropdown"]'),
            ...document.querySelectorAll('div[class*="menu"]'),
            ...document.querySelectorAll('div[class*="popup"]'),
            ...document.querySelectorAll('div[style*="position: absolute"]'),
            ...document.querySelectorAll('div[style*="position: fixed"]'),
          ];
          
          for (const panel of possiblePanels) {
            const text = panel.textContent || '';
            if (text.includes('一周内') || text.includes('一天内') || text.includes('一月内')) {
              const options = panel.querySelectorAll('div, span, button, a');
              for (const option of options) {
                if (option.textContent.trim() === '一周内') {
                  option.click();
                  return 'panel';
                }
              }
            }
          }
          
          // 策略2: 在整个文档中查找包含"一周内"文本的元素
          const allElements = document.querySelectorAll('*');
          for (const el of allElements) {
            if (el.children.length === 0 && el.textContent.trim() === '一周内') {
              el.parentElement.click();
              return 'text';
            }
          }
          
          // 策略3: 使用 XPath 查找
          const xpathResult = document.evaluate(
            "//*[text()='一周内']",
            document,
            null,
            XPathResult.FIRST_ORDERED_NODE_TYPE,
            null
          );
          const xpathElement = xpathResult.singleNodeValue;
          if (xpathElement) {
            xpathElement.click();
            return 'xpath';
          }
          
          return false;
        });
        
        if (clicked) {
          await page.waitForTimeout(3000);
          console.log(`  ✅ 已筛选：一周内 (${clicked})`);
        } else {
          console.log('  ⚠️ 未找到"一周内"选项');
        }
        return;
      }
    } catch (e) {
      console.log('  ⚠️ 点击筛选按钮失败:', e.message);
    }
    
    console.log('  ⚠️ 筛选按钮点击失败');
  } catch (e) {
    console.log('  ⚠️ 筛选失败:', e.message);
  }
}

/**
 * 抓取单个关键词
 */
async function crawlKeyword(page, keyword) {
  console.log(`[抓取] 关键词: ${keyword}`);
  
  const url = buildSearchUrl(keyword);
  
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(3000);
    
    // 检查是否需要登录
    const loginModal = await page.$('text=登录后查看搜索结果');
    if (loginModal) {
      console.log(`  ⚠️ 需要登录！请先登录小红书`);
      return [];
    }
    
    // 点击筛选一周内
    await applyWeekFilter(page);
    
    // 提取笔记数据
    const notes = await page.evaluate(() => {
      const items = [];
      const cards = document.querySelectorAll('[class*="note-item"], [class*="feed-card"], section, article, .note-card');
      
      cards.forEach((card, idx) => {
        if (idx >= 20) return;
        
        const titleEl = card.querySelector('a[title], .title, h3, .content span, [class*="title"], .note-title');
        const linkEl = card.querySelector('a[href*="/explore/"]');
        const authorEl = card.querySelector('.author, [class*="user"], [class*="author"], .user-name');
        const likeEl = card.querySelector('.like, [class*="count"], [class*="like"], .interaction-count');
        const timeEl = card.querySelector('[class*="time"], .date, span[class*="publish"]');
        // 尝试获取描述/摘要内容
        const descEl = card.querySelector('.desc, [class*="desc"], .content, [class*="content"], p');
        
        if (titleEl && linkEl) {
          items.push({
            title: titleEl.textContent?.trim() || '',
            url: linkEl.href || '',
            author: authorEl?.textContent?.trim() || '',
            likes: likeEl?.textContent?.trim() || '0',
            publishTime: timeEl?.textContent?.trim() || '',
            desc: descEl?.textContent?.trim() || ''
          });
        }
      });
      
      return items;
    });
    
    console.log(`  ✓ 找到 ${notes.length} 条笔记`);
    
    // 对于标题可能包含负面词的笔记，点击进入获取完整内容
    const potentialNegativeTitles = ['避雷', '避坑', '差评', '死机', '售后', '坑', '后悔', '天塌', '翻车'];
    const notesWithContent = [];
    
    for (const note of notes) {
      const hasPotentialNegative = potentialNegativeTitles.some(kw => note.title.includes(kw));
      
      if (hasPotentialNegative && note.url) {
        try {
          // 点击笔记获取详情
          await page.goto(note.url, { waitUntil: 'networkidle', timeout: 15000 });
          await page.waitForTimeout(2000);
          
          // 提取详情页内容
          const detailContent = await page.evaluate(() => {
            const contentEl = document.querySelector('.content, [class*="content"], .desc, [class*="desc"], article');
            return contentEl?.textContent?.trim() || '';
          });
          
          notesWithContent.push({
            ...note,
            desc: detailContent
          });
          
          // 返回搜索结果页
          await page.goBack({ waitUntil: 'networkidle' });
          await page.waitForTimeout(1500);
        } catch (e) {
          notesWithContent.push(note);
        }
      } else {
        notesWithContent.push(note);
      }
    }
    
    // 分析情感（使用标题+描述）
    const analyzed = notesWithContent.map(note => ({
      ...note,
      sentiment: analyzeSentiment(note.title, note.desc, note.author),
      searchedAt: new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    }));
    
    return analyzed;
    
  } catch (error) {
    console.error(`  ✗ 抓取失败: ${error.message}`);
    return [];
  }
}

/**
 * 主抓取流程
 */
async function crawl() {
  console.log('='.repeat(60));
  console.log(`小红书舆情监控 - ${CONFIG.brand}`);
  console.log(`时间: ${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`);
  console.log(`模式: Firefox 自动化`);
  console.log('='.repeat(60));
  
  let browser;
  
  try {
    // 检查是否有保存的登录态
    let storageState = null;
    if (fs.existsSync(AUTH_FILE)) {
      console.log('\n📂 使用已保存的登录态');
      storageState = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
    } else {
      console.log('\n⚠️ 未找到登录态，请先运行 login.js 登录');
      return;
    }
    
    // 启动 Firefox
    console.log('\n🚀 启动 Firefox...');
    browser = await firefox.launch({ 
      headless: false,
      args: ['--no-sandbox']
    });
    
    const context = await browser.newContext(storageState ? { storageState } : {});
    const page = await context.newPage();
    
    // 先访问小红书首页确认登录状态
    console.log('\n📱 检查登录状态...');
    await page.goto('https://www.xiaohongshu.com', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    
    // 检查是否需要登录
    const needsLogin = await page.$('text=登录后查看搜索结果') || await page.$('text=登录');
    if (needsLogin) {
      console.log('\n⚠️ 登录已过期，请重新运行 login.js 登录');
      await browser.close();
      return;
    } else {
      console.log('✅ 已登录');
    }
    
    // 抓取所有关键词
    const allResults = [];
    
    for (const keyword of CONFIG.keywords) {
      const results = await crawlKeyword(page, keyword);
      allResults.push(...results);
      await page.waitForTimeout(2000);
    }
    
    // 去重
    const uniqueResults = [];
    const seenUrls = new Set();
    
    for (const item of allResults) {
      if (!seenUrls.has(item.url)) {
        seenUrls.add(item.url);
        uniqueResults.push(item);
      }
    }
    
    // 筛选负面内容
    const negativeItems = uniqueResults.filter(r => r.sentiment.isNegative);
    
    console.log('\n' + '='.repeat(60));
    console.log('📊 抓取结果统计');
    console.log('='.repeat(60));
    console.log(`总笔记数: ${uniqueResults.length}`);
    console.log(`负面笔记: ${negativeItems.length}`);
    console.log(`负面占比: ${uniqueResults.length > 0 ? ((negativeItems.length / uniqueResults.length) * 100).toFixed(1) : 0}%`);
    
    // 生成报告
    const report = {
      date: new Date().toISOString().split('T')[0],
      brand: CONFIG.brand,
      generatedAt: new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' }),
      summary: {
        total: uniqueResults.length,
        negative: negativeItems.length,
        keywords: CONFIG.keywords
      },
      negativeItems: negativeItems.sort((a, b) => b.sentiment.score - a.sentiment.score),
      allItems: uniqueResults
    };
    
    // 保存报告
    const reportPath = path.join(DATA_DIR, `xhs_report_${report.date}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`\n💾 报告已保存: ${reportPath}`);
    
    // 生成飞书推送内容
    const pushContent = generatePushContent(report);
    const pushPath = path.join(DATA_DIR, `xhs_push_${report.date}.txt`);
    fs.writeFileSync(pushPath, pushContent);
    console.log(`💬 推送内容已保存: ${pushPath}`);
    
    console.log('\n' + '='.repeat(60));
    console.log('📤 飞书推送内容预览:');
    console.log('='.repeat(60));
    console.log(pushContent);
    
    await browser.close();
    
    return report;
    
  } catch (error) {
    console.error('\n❌ 运行出错:', error.message);
    if (browser) await browser.close();
    throw error;
  }
}

/**
 * 生成飞书推送内容
 */
function generatePushContent(report) {
  const { date, brand, summary, negativeItems } = report;
  
  let content = `📊 **小红书舆情日报 - ${brand}**\n\n`;
  content += `📅 ${date}\n\n`;
  content += `**📈 数据概览**\n`;
  content += `- 抓取笔记: ${summary.total} 条\n`;
  content += `- 疑似负面: ${summary.negative} 条\n`;
  content += `- 负面占比: ${summary.total > 0 ? ((summary.negative / summary.total) * 100).toFixed(1) : 0}%\n\n`;
  
  if (negativeItems.length > 0) {
    content += `**🚨 负面内容 TOP ${Math.min(10, negativeItems.length)}**\n\n`;
    negativeItems.slice(0, 10).forEach((item, idx) => {
      content += `${idx + 1}. **${item.title}**\n`;
      content += `   👤 ${item.author || '未知'} | ❤️ ${item.likes || 0}赞\n`;
      content += `   🔗 ${item.url}\n\n`;
    });
  } else {
    content += `✅ 今日未发现明显负面舆情\n\n`;
  }
  
  content += `---\n🤖 自动推送 | 抓取时间: ${report.generatedAt}`;
  
  return content;
}

// 如果直接运行
if (require.main === module) {
  crawl().then(() => {
    console.log('\n✅ 抓取完成！');
    process.exit(0);
  }).catch(err => {
    console.error('\n❌ 抓取失败:', err);
    process.exit(1);
  });
}

module.exports = { crawl, analyzeSentiment, buildSearchUrl };
