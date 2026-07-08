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
const { getToday } = require('./daily-report');

const AUTH_FILE = path.join(__dirname, '../memory/xhs-auth.json');
const DATA_DIR = CONFIG.dataDir;

// 确保数据目录存在
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// 小红书页面持续有网络请求，networkidle 容易超时
const NAV_OPTS = { waitUntil: 'domcontentloaded', timeout: 60000 };

async function gotoPage(page, url, opts = {}) {
  await page.goto(url, { ...NAV_OPTS, ...opts });
  await page.waitForTimeout(3000);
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
  const isOfficial = CONFIG.officialAccountKeywords.some(kw => author.includes(kw))
    && CONFIG.officialAccountSuffixes.some(s => author.includes(s));
  const isGuide = CONFIG.guideTitleKeywords.some(kw => title.includes(kw));
  
  // 判定逻辑：
  // 1. 官方账号的推广内容（带"避坑""避雷"等标题党词汇）不算负面
  // 2. 选购指南类内容不算负面
  // 3. 有强烈负面情感词算负面
  // 4. 有产品质量问题词算负面
  const hasStrongNegative = matched.some(kw => CONFIG.strongNegativeKeywords.includes(kw));
  const hasProductIssue = matched.some(kw => CONFIG.productIssueKeywords.includes(kw));
  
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

/** 筛选下拉面板是否展开（大面板，含「重置」「收起」） */
async function isFilterDropdownOpen(page) {
  return page.evaluate(() => {
    return [...document.querySelectorAll('div')].some(d => {
      const t = d.textContent || '';
      const r = d.getBoundingClientRect();
      return t.includes('排序依据') && t.includes('重置') && t.includes('收起')
        && r.width > 200 && r.height > 280;
    });
  });
}

/** 打开筛选面板（dispatchEvent 在小红书上最可靠） */
async function openFilterPanel(page) {
  if (await isFilterDropdownOpen(page)) return true;

  const opened = await page.evaluate(() => {
    const filterBtn = document.querySelector('div.filter');
    if (filterBtn) {
      filterBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      return 'dispatchEvent';
    }
    const btn = [...document.querySelectorAll('span, div, button')].find(el =>
      el.textContent?.trim() === '筛选' && el.getBoundingClientRect().width > 0
    );
    if (btn) { btn.click(); return 'click'; }
    return false;
  });

  if (opened) {
    console.log(`  🔘 已点击筛选按钮 (${opened})`);
    await page.waitForTimeout(2000);
    if (await isFilterDropdownOpen(page)) return true;
  }

  await page.locator('div.filter').first().click({ force: true, timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(2000);
  return isFilterDropdownOpen(page);
}

/** 在筛选面板内用真实鼠标坐标点击文字按钮 */
async function clickFilterOption(page, text, leafOnly = true) {
  const rect = await page.evaluate(({ label, leafOnly }) => {
    const panels = [...document.querySelectorAll('div')].filter(d => {
      const t = d.textContent || '';
      const r = d.getBoundingClientRect();
      return t.includes('排序依据') && t.includes('发布时间') && t.includes('重置')
        && r.width > 200 && r.height > 250;
    });
    const panel = panels.sort((a, b) =>
      a.getBoundingClientRect().width * a.getBoundingClientRect().height
      - b.getBoundingClientRect().width * b.getBoundingClientRect().height
    )[0];
    if (!panel) return null;

    const candidates = [...panel.querySelectorAll('span, div, button')].filter(el => {
      if (el.textContent?.trim() !== label) return false;
      if (leafOnly && el.querySelector('span, div, button')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 20 && r.height > 12 && r.top > 0 && r.left > 0;
    });

    const el = label === '收起'
      ? candidates.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0]
      : candidates.sort((a, b) => a.getBoundingClientRect().width - b.getBoundingClientRect().width)[0];
    if (!el) return null;

    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, { label: text, leafOnly });

  if (!rect) return false;
  await page.mouse.click(rect.x, rect.y);
  return true;
}

/**
 * 点击筛选 → 选「一周内」→ 点「收起」→ 等待结果刷新
 */
async function applyWeekFilter(page) {
  try {
    await page.waitForTimeout(2000);
    console.log('  🔘 打开筛选面板...');

    let panelOpen = await openFilterPanel(page);
    if (!panelOpen) {
      console.log('  ⚠️ 筛选面板未打开，重试...');
      panelOpen = await openFilterPanel(page);
    }
    if (!panelOpen) {
      console.log('  ⚠️ 筛选面板打开失败');
      return false;
    }

    const weekClicked = await clickFilterOption(page, '一周内');
    if (!weekClicked) {
      console.log('  ⚠️ 未找到「一周内」选项');
      return false;
    }
    console.log('  🔘 已点击「一周内」');
    await page.waitForTimeout(800);

    const collapseClicked = await clickFilterOption(page, '收起', false);
    if (!collapseClicked) {
      console.log('  ⚠️ 未找到「收起」按钮');
      return false;
    }
    console.log('  🔘 已点击「收起」');

    await page.waitForTimeout(4000);

    if (await isFilterDropdownOpen(page)) {
      console.log('  ⚠️ 筛选面板未收起，可能未生效');
      return false;
    }

    console.log('  ✅ 已筛选：一周内');
    return true;
  } catch (e) {
    console.log('  ⚠️ 筛选失败:', e.message.split('\n')[0]);
    return false;
  }
}

function extractNoteId(url) {
  const match = url.match(/(?:explore|discovery\/item)\/([a-f0-9]+)/i);
  return match ? match[1] : null;
}

async function isPageUnavailable(page) {
  return page.evaluate(() => {
    const text = document.body.innerText.toLowerCase();
    return text.includes('page is unavailable')
      || text.includes('页面不存在')
      || text.includes('笔记不存在')
      || text.includes('暂时无法查看')
      || text.includes('当前笔记无法展示');
  });
}

async function extractDetailContent(page) {
  return page.evaluate(() => {
    const isBad = (text) =>
      !text || text.length < 15
      || text.includes('首页') || text.includes('发布通知') || text.includes('我我');

    const containers = [
      ...document.querySelectorAll('#noteContainer, [class*="note-detail"], [class*="note-scroller"], [class*="note-content"]'),
      ...[...document.querySelectorAll('div, section, aside')].filter(el => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 300 && r.height > 250
          && (s.position === 'fixed' || s.position === 'absolute' || parseInt(s.zIndex) > 50);
      }),
    ];

    for (const container of containers) {
      for (const sel of ['#detail-desc', '[id*="detail-desc"]', '[class*="note-text"]', '[class*="desc"]', 'span', 'p']) {
        for (const el of container.querySelectorAll(sel)) {
          const text = el.textContent?.trim() || '';
          if (!isBad(text)) return text.substring(0, 500);
        }
      }
    }
    return '';
  });
}

async function closeNoteDetail(page, searchUrl) {
  await ensureDetailClosed(page, searchUrl);
}

async function isDetailOpen(page, noteId = '') {
  return page.evaluate((id) => {
    if (id && location.href.includes(id)) return true;

    // 右侧详情抽屉 / 固定弹层
    for (const el of document.querySelectorAll('div, section, aside')) {
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width > 300 && r.height > 300
        && (s.position === 'fixed' || s.position === 'absolute' || parseInt(s.zIndex) > 50)
        && el.textContent && el.textContent.length > 80) {
        return true;
      }
    }

    // 遮罩层
    for (const el of document.querySelectorAll('[class*="mask"], [class*="Mask"], [class*="overlay"]')) {
      const r = el.getBoundingClientRect();
      if (r.width > window.innerWidth * 0.4 && r.height > window.innerHeight * 0.4) {
        return true;
      }
    }

    for (const el of document.querySelectorAll(
      '#noteContainer, [class*="note-detail"], [class*="note-scroller"], [class*="note-content"], [class*="engage-bar"]'
    )) {
      const r = el.getBoundingClientRect();
      if (r.width > 150 && r.height > 150) return true;
    }

    return false;
  }, noteId);
}

async function waitForDetailOpen(page, noteId, maxWaitMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    if (await isDetailOpen(page, noteId)) return true;
    await page.waitForTimeout(500);
  }
  return false;
}

async function ensureDetailClosed(page, searchUrl) {
  if (await isDetailOpen(page)) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(800);
    if (await isDetailOpen(page)) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(800);
    }
    if (await isDetailOpen(page)) {
      await gotoPage(page, searchUrl);
    }
  }
}

/**
 * 在搜索结果列表中点击笔记卡片（用 Playwright 真实鼠标点击，可见）
 */
async function clickNoteInList(page, noteId) {
  const cardLocator = page.locator(`section:has(a[href*="${noteId}"]), [class*="note"]:has(a[href*="${noteId}"])`).first();

  if (await cardLocator.count() > 0) {
    await cardLocator.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    const box = await cardLocator.boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + Math.min(box.height / 3, 120));
      await page.waitForTimeout(1500);
      return true;
    }
  }

  // fallback: JS 点击
  const result = await page.evaluate((id) => {
    const link = document.querySelector(`a[href*="${id}"]`);
    if (!link) return false;
    const card = link.closest('section') || link.closest('[class*="note"]') || link.parentElement?.parentElement;
    if (!card) return false;
    card.scrollIntoView({ block: 'center' });
    const img = card.querySelector('img') || card;
    img.click();
    return true;
  }, noteId);

  await page.waitForTimeout(1500);
  return result;
}

/**
 * 从搜索结果页点击笔记打开详情（弹层），避免直接 goto URL 触发风控
 */
async function fetchNoteDetail(page, note, searchUrl) {
  const noteId = extractNoteId(note.url);
  if (!noteId) return note.desc || '';

  // 先关掉上一个可能还开着的弹层
  await ensureDetailClosed(page, searchUrl);
  await page.waitForTimeout(CONFIG.detailFetchDelayMs || 3000);

  try {
    const hasLink = await page.locator(`a[href*="${noteId}"]`).count() > 0;
    if (!hasLink) {
      console.log(`  ⚠️ 列表中未找到链接，跳过详情: ${note.title.slice(0, 20)}`);
      return note.desc || '';
    }

    console.log(`  📖 点击查看详情: ${note.title.slice(0, 30)}`);
    const clicked = await clickNoteInList(page, noteId);
    if (!clicked) {
      console.log(`  ⚠️ 无法点击笔记卡片，使用列表摘要`);
      return note.desc || '';
    }

    // 弹层有动画，轮询等待最多 8 秒
    const detailOpen = await waitForDetailOpen(page, noteId, 8000);

    if (await isPageUnavailable(page)) {
      console.log(`  ⚠️ 笔记不可用（风控/已删除），使用列表摘要`);
      await closeNoteDetail(page, searchUrl);
      return note.desc || '';
    }

    const content = await extractDetailContent(page);

    if (content) {
      console.log(`  ✅ 已读取详情 (${content.length} 字)`);
      await closeNoteDetail(page, searchUrl);
      return content;
    }

    if (detailOpen) {
      console.log(`  ⚠️ 弹层已开但未读到正文，使用列表摘要`);
    } else {
      console.log(`  ⚠️ 详情弹层未打开，使用列表摘要`);
    }
    await closeNoteDetail(page, searchUrl);
    return note.desc || '';
  } catch (e) {
    console.log(`  ⚠️ 详情抓取失败: ${e.message.split('\n')[0]}`);
    try { await closeNoteDetail(page, searchUrl); } catch (_) {}
    return note.desc || '';
  }
}

/**
 * 抓取单个关键词
 */
async function crawlKeyword(page, keyword) {
  console.log(`[抓取] 关键词: ${keyword}`);
  
  const url = buildSearchUrl(keyword);
  
  try {
    await gotoPage(page, url);

    // 关掉可能残留的详情弹层，避免挡住筛选按钮
    await ensureDetailClosed(page, url);
    
    // 检查是否需要登录
    const loginModal = await page.$('text=登录后查看搜索结果');
    if (loginModal) {
      console.log(`  ⚠️ 需要登录！请先登录小红书`);
      return [];
    }
    
    // 点击筛选一周内，失败则重试一次
    let filtered = await applyWeekFilter(page);
    if (!filtered) {
      console.log('  🔄 筛选重试...');
      await page.waitForTimeout(2000);
      filtered = await applyWeekFilter(page);
    }
    if (!filtered) {
      console.log('  ⚠️ 未能应用「一周内」筛选，继续抓取（结果可能含历史内容）');
    }
    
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
    
    // 对于标题可能包含负面词的笔记，点击打开详情弹层获取完整内容
    const notesWithContent = [];
    
    for (const note of notes) {
      const hasPotentialNegative = CONFIG.detailFetchTitleKeywords
        .some(kw => note.title.includes(kw));
      
      if (CONFIG.fetchNoteDetail && hasPotentialNegative && note.url) {
        const detailContent = await fetchNoteDetail(page, note, url);
        notesWithContent.push({ ...note, desc: detailContent });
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
    await gotoPage(page, 'https://www.xiaohongshu.com');
    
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
      date: getToday(),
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
