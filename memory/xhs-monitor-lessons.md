# 小红书舆情监控 - 正确执行流程

## 关键教训（2026-07-09）

### ❌ 错误做法
- 只看搜索结果列表的标题判断情感
- 不点击"一周内"筛选，或选了但没点「收起」
- 不读取笔记详情内容
- 直接 `goto` 笔记 URL（会触发风控，显示 page unavailable）
- 用 JS `.click()` 点筛选选项（Vue 组件不响应，UI 无变化）

### ✅ 正确做法
1. **登录小红书网页版**（`node scripts/login-firefox.js`，登录态存 `skills/xhs-monitor/memory/xhs-auth.json`）
2. **搜索关键词**（如："海飞丝洗发露 避雷"）
3. **点击"筛选"按钮**（`div.filter` + dispatchEvent 最可靠）
4. **选择"一周内"** → **点击"收起"** ⭐ 两步缺一不可
5. **获取笔记列表**（提取前 15-20 条笔记）
6. **在搜索结果页点击卡片打开详情弹层**（不能直接跳转 URL）
7. **读取完整内容**（标题 + 正文）
8. **根据内容判断情感**（不是只看标题关键词）
9. **整理报告**（具体内容、链接、匹配词、判定理由）

### 情感判断标准

| 类型 | 判断依据 |
|------|---------|
| 🔴 负面 | 明确抱怨、产品问题、不推荐、退货、永久避雷 |
| 🟢 正面 | 推荐、好评、满意、晒单分享 |
| ⚪ 中性 | 空瓶记、购物分享、无关内容、仅标题命中弱词 |

### 案例：标题 vs 正文（海飞丝 2026-07-08 抓取）

**标题即负面，正文更实锤：**

1. **海飞丝洗发水使用感（避雷篇）**
   - 正文："洗完很干涩，还伴随着掉发……头皮屑越来越多，两天过后就开始痒……永久避雷了"
   - 判定：🔴 负面（掉发、痒、头皮、难用）

2. **海飞丝永远避雷**
   - 标题已明确负面
   - 正文："头发又痒又起头皮屑……我们家人换完这个洗发水都这样，永远不会买了"
   - 判定：🔴 负面

3. **避雷这款海飞丝，还不给我退货**
   - 正文："更新了配方之后，这款就超级痒……还不让退货"
   - 判定：🔴 负面（配方问题 + 售后）

**需人工复核的误判风险：**

4. **细软塌油头答应我，别买它们好吗**
   - 仅标题命中「别买」，正文未抓到 → 需确认是否针对海飞丝

5. **活人感秘诀：头皮别糊厚重油脂**
   - 仅命中「头皮」→ 可能是通用护发内容，非品牌负面

### 技术实现要点

```javascript
// 1. 筛选：必须 UI 三步，URL 参数 last_week 不会真正生效
//    筛选 → 一周内 → 收起 → 等 4 秒刷新

// 2. 打开筛选面板
document.querySelector('div.filter')
  .dispatchEvent(new MouseEvent('click', { bubbles: true }));

// 3. 点「一周内」和「收起」：用 page.mouse.click(x, y) 坐标点击
//    JS .click() 对 Vue pill 按钮无效

// 4. 读详情：在搜索页点击卡片，不要 page.goto(noteUrl)
//    每条详情前先 Esc 关闭上一个弹层

// 5. 提取笔记链接
document.querySelectorAll('a[href*="/explore/"]')

// 6. 从详情弹层容器读正文，排除侧边栏导航文字
```

### 目录说明（容易混淆）

| 路径 | 用途 |
|------|------|
| `memory/xhs-monitor-lessons.md` | 本文档，经验总结 |
| `skills/xhs-monitor/memory/xhs-auth.json` | 登录 Cookie |
| `skills/xhs-monitor/memory/reports/` | 报告输出（`xhs_report_*.json`、`xhs_push_*.txt`） |
| `skills/xhs-monitor/memory/debug/` | 调试截图（`diagnose-search.png` 等） |

### 相关文件

- 配置文件：`skills/xhs-monitor/scripts/config.js`
- 抓取脚本：`skills/xhs-monitor/scripts/crawler-firefox.js`
- 登录脚本：`skills/xhs-monitor/scripts/login-firefox.js`
- Skill 文档：`skills/xhs-monitor/SKILL.md`

---
记录时间：2026-07-09  
更新内容：补充筛选 UI 操作、详情弹层抓取、目录结构说明；案例切换为海飞丝洗发露
