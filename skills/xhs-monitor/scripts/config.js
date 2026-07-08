/**
 * 小红书舆情监控 - 配置
 */
const path = require('path');

module.exports = {
  // 监控品牌/产品
  brand: "海飞丝洗发露",

  // 搜索关键词（会依次搜索）
  keywords: [
    "海飞丝洗发露 避雷",
  ],

  // 负面关键词库（情感分析匹配用）
  negativeKeywords: [
    // 产品问题
    "头屑", "掉发", "脱发", "过敏", "假滑", "干燥", "油腻", "痒", "头皮",
    "假货", "变质", "异味", "刺激", "伤发",
    // 服务/体验问题
    "售后", "客服", "退货", "退款", "套路",
    // 情感负面
    "避雷", "避坑", "差评", "后悔", "被骗", "垃圾", "不值", "难用", "不好用",
    // 强烈否定
    "千万别买", "不建议", "智商税", "劝退", "慎买", "别买",
    "天塌了", "翻车", "坑", "烂", "差", "失望", "气死"
  ],

  // 强烈负面词（命中即判负面）
  strongNegativeKeywords: [
    "后悔", "垃圾", "差", "失望", "气死", "被骗", "千万别买", "不建议", "天塌了", "翻车"
  ],

  // 产品/功能故障词
  productIssueKeywords: [
    "头屑", "掉发", "脱发", "过敏", "假滑", "干燥", "油腻", "痒", "假货", "变质", "刺激"
  ],

  // 官方账号识别：作者名含品牌词 + 后缀之一 → 排除负面
  officialAccountKeywords: ["海飞丝", "Head&Shoulders", "宝洁"],
  officialAccountSuffixes: ["官方", "旗舰", "店"],

  // 教程/指南类标题词 → 排除负面
  guideTitleKeywords: ["指南", "攻略", "实测", "怎么选", "教程", "入门"],

  // 标题含这些词时深入抓取详情页
  detailFetchTitleKeywords: [
    "避雷", "避坑", "差评", "头屑", "掉发", "过敏", "售后", "坑", "后悔", "天塌", "翻车"
  ],

  // 是否点击笔记获取详情（false = 仅用列表页摘要，更快更稳）
  fetchNoteDetail: true,
  // 每次点击详情前的间隔（毫秒），避免触发风控
  detailFetchDelayMs: 4000,

  // 数据保存目录（报告、推送预览）
  dataDir: path.join(__dirname, '../memory/reports'),

  // 调试截图目录（diagnose 等诊断脚本输出）
  debugDir: path.join(__dirname, '../memory/debug'),

  // 飞书推送配置
  feishuUser: "ou_bb8d792f2e12a8b830a2a80148a0b17c",

  // 推送时间
  pushTime: "20:00",

  // Chrome profile 名称
  chromeProfile: "chrome"
};
