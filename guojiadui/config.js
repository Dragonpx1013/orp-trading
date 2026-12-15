// 网站配置：无需任何账号，点开直接看。
window.APP_CONFIG = {
  autoRefreshSeconds: 15,
  // 期权策略数据地址：默认读站内 strategy.json；也可以填外部公开 JSON 地址，
  // 这样更新策略数据不用重新部署网站。
  strategyJsonUrl: "strategy.json",
  // 份额数据（上交所披露，每日自动更新生成的 board.json）
  boardJsonUrl: "board.json",
  // Discord 大佬信息源摘要（tools/update_feed.py 生成，只存摘要不存原文）
  feedJsonUrl: "feed.json",
  // 60日历史序列（五灯分位+历史图，tools/update_board.py 每日生成）
  historyJsonUrl: "history.json"
};
