# Discord 大佬信息源 → 狗狗队 定时抓取设计

## 架构（不新开任务，复用已有盯盘）

```
已有 cron discord-trader-watch（美股RTH每5分钟，Peixin已登录Chrome只读）
  └─ worker 读新消息 → 写结构化摘要JSON（不是原文）
       └─ tools/update_feed.py 合并去重 → feed.json（留最近50条）
            └─ 提交到公开仓库 Dragonpx1013/orp-trading 的 guojiadui/feed.json
                 └─ 狗狗队页面每次刷新 fetch feed.json 渲染（15秒自动刷新）
```

为什么摘要化：狗狗队是公开网址，Liver会员俱乐部/华尔街聚合/PeloSwing 是会员频道，
原文、截图、逐字点位搬上公开页 = 外泄付费内容。只放「谁+时间+立场+一句话要点
+标的+SPY关键区」，`update_feed.py` 拒绝 >140 字的 summary 防原文混入。
若 Peixin 想看原文级内容，应把网站改私有部署，而不是放公开页。

## 抓哪些（在现有 Liver+Pelo 基础上扩华尔街聚合核心频道）

只读、控制页面数（Peixin 嫌页面多）：每轮最多开 3 个频道页轮换。
- 每轮必看：Livernomore 镜像 1513256075313545377、神奇点位 1514849749520613488
- 轮换看：PeloSwing #alerts/#due-diligence；华尔街聚合 顺哥禁言区 1529870818367242410、
  Frank-禁言群 1529685331475959900、enrich期权 1529674972648181872、
  yekoi-盘中状态更新 1529134121140355132、tradeupk期权 1575894206851977396
- 不跟「变盘时刻」；小卡bot = Livernomore 本人。
- SPX 点位一律换算 SPY（当日比值约10.02，不简单除以10）再写进摘要。

## 并入现有 cron 的指令块（父代理用 cron.update 追加到 discord-trader-watch）

> 每次运行若读到新消息，除提醒 Peixin 外，把每条新观点写成一条摘要
> {"author","source","timeCST","stance"(偏多/偏空/观望/观望偏空/观望偏多/中性/提示),
> "tickers":[],"summary":"<=140字自己的话，禁止抄原文","levelsSpy":"SPY口径关键区，可空"}
> 存 /tmp/feed_capture.json，运行
> `python3 ~/workspace/guojiadui-web/tools/update_feed.py /tmp/feed_capture.json`
> 生成新 feed.json 后，提交到 GitHub 仓库 Dragonpx1013/orp-trading 的
> guojiadui/feed.json（与 board.json 同一提交方式）。没有新消息不写、不提交。
> Chrome/Discord 不可用时静默，页面会自己标「摘要已X小时没更新」。

## 节奏与限制（如实标注，不假装实时）

- 盘中 5 分钟一轮是「准实时摘要」，不是逐条推送；页面已写明。
- 非盘中不抓（现有 cron 只跑 RTH）：盘前剧本（如 Liver 20:xx 更新）要等开盘首轮才上站。
  想盘前也上站，需 Peixin 同意把 cron 扩到工作日 20:00–次日04:00 北京时间——
  这是排程变更，未经他点头不要改。
- 依赖他的电脑开着、Chrome 登录 Discord；关机即停更，页面 stale 横幅会明说。
- 提交 feed.json 到公开仓库 = 摘要公开。提交前 worker 自检：无原文、无截图、
  无账号/持仓金额、无邀请链接。

## 验证

- `python3 tools/update_feed.py` 种子5条已生成 feed.json（2026-12-15 上午真实摘要）。
- 超长 summary 拒绝、去重、倒序、cap 50 均在脚本内；页面 esc() 防注入，
  立场计数（最近12条）+ 12小时 stale 横幅在 app.js renderFeed。
