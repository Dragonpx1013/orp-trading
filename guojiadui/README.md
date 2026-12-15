# 狗狗队（独立网站版）

公开网址（点开直接看，无需登录）：https://raw.githack.com/Dragonpx1013/orp-trading/main/guojiadui/index.html

已部署到公开仓库 Dragonpx1013/orp-trading 的 guojiadui/ 目录，前端直连东方财富公开接口刷新（多域名容错）。GitHub Pages 未启用（App 无建仓/开 Pages 权限），故用 githack 静态托管同一份文件；以后在仓库 Settings→Pages 启用后可用 https://dragonpx1013.github.io/orp-trading/guojiadui/ 。

大字简体中文面板：核心 6 只宽基 ETF（510300/510310、510050、510500、512100、588000）、五盏灯、美股联动（SPY/QQQ/IWM/SOXX）、市场温度计（中美共振分映射 0–100°，含国内/美股分项温度）、刷新键 + 自动刷新，点开就能看。

## 数据与口径（重要）

- 行情来自东方财富公开接口 `push2.eastmoney.com`，由站内 `/api/quotes` 代理转发（避开浏览器跨域）。**公开接口可能延迟**，页面上已标注；拿不到数据时页面报错，不编造。
- ETF 总份额为接口披露口径，可能 T+1，以交易所披露为准。
- 「份额变化」= 今天份额 vs 本机浏览器上次保存的快照（localStorage，每天一份，最多留 40 天）。第一次打开没有历史，显示「暂无历史」。换设备/清缓存会重新开始攒。想让所有人看到同一份历史，需要把快照存进服务端数据库（见下方进阶）。
- 五盏灯是简化规则、未回测；中美共振/市场温度计已回测（2020-11-16 至 2026-12-15，1475 个 A 股交易日，见 `中美共振回测-2026-12-15.md`），**无预测力、不是买卖信号**，只看同步/情绪；份额变化也不能证明买卖方就是国家队。

## 本地预览

不能直接双击 `index.html`（没有 `/api` 接口）。在目录里跑一个本地服务器，任选其一：

```bash
npx vercel dev          # 模拟 Vercel（含 api/quotes.js）
# 或
npx wrangler pages dev .  # 模拟 Cloudflare Pages（含 functions/api/quotes.js）
```

## 部署到 Vercel（推荐，二选一）

1. 把本目录推到你的 GitHub 仓库（或用 Vercel CLI 在本目录 `vercel`）。
2. Vercel 控制台 → Add New → Project → 导入该仓库，Framework Preset 选 **Other**，Root Directory 指向本目录，直接 Deploy。无需构建命令。
3. 部署完得到 `https://你的项目.vercel.app`，打开就能看。
4. 绑自己的域名：Project → Settings → Domains，添加域名并按提示改 DNS。

## 部署到 Cloudflare Pages（二选一）

1. Cloudflare 控制台 → Workers & Pages → Create → Pages → 连接 GitHub 仓库（或 Direct Upload 上传本目录）。
2. Build command 留空，Build output directory 填 `/`（根目录）。`functions/api/quotes.js` 会自动变成 `/api/quotes` 接口。
3. 部署完得到 `https://你的项目.pages.dev`。绑域名：项目 → Custom domains。

## 期权策略板块（SPY ORP + Livernomore 点位）

页面含 ORP 定版结论、定版/Live/续航、OR 高低与 R（SPY 口径）、今日共振/F 信号表、Livernomore 点位、纪律清单（按天勾选，存浏览器）。**只展示，不下单。** 数据过期（日期不是今天美东）时页面明确标注「已过期」，不当今日信号。

数据文件 `strategy.json` 由现有 ORP 盯盘生成，不编造：

```bash
cd ~/workspace/orp-lite && python3 watch_1m.py > /tmp/orp.json
python3 ~/workspace/guojiadui-web/tools/publish_strategy.py /tmp/orp.json \
  --ratio 10.02 --liver liver.json --out ~/workspace/guojiadui-web/strategy.json
```

- `--ratio` 是当日 SPX/SPY 比值（约 10.02，不要简单除以 10）。
- 信号与同日旧文件合并去重；数据源 Yahoo 1 分钟 K 线，可能延迟约 1 分钟，以 TradingView SPY 图为准，页面已标注。
- 更新方式二选一：把新 `strategy.json` 提交重新部署；或把文件放到公开地址，把地址填进 `config.js` 的 `strategyJsonUrl`，之后只更新那个文件、不用重新部署网站。
- `liver.json` 格式（点位先换算成 SPY 再填，人工录入）：

```json
{"date":"2026-12-15","axis":"705.09–706.09","pressure":"710.58–711.08","support":"700.60–701.60","middle":"703.59–708.08","note":"剧本一句话"}
```

上面数字只是格式示例，不是今日点位；以 Livernomore 最新发布为准，过期点位不要用。

## 进阶（可选，未做）

- 份额历史入库：在服务端数据库建表 `share_snapshots(day date, code text, shares numeric, primary key(day,code))`，再加一个定时任务（Vercel Cron / Cloudflare Cron Trigger）每天收盘后抓一次 `/api/quotes` 写入。这样所有人看到同一份近 1/3/20 日净申赎，而不是各看各的浏览器快照。
- 美股期货（ES/NQ 等）：当前公开接口未接，页面只含 SPY/QQQ/IWM/SOXX；要加需另找公开源并标注延迟。

## 文件说明

| 文件 | 作用 |
|---|---|
| `index.html` / `styles.css` / `app.js` | 页面（大字、刷新键、自动刷新） |
| `logic.js` | 判定规则：五盏灯、共振分、国家队结论（透明可改） |
| `config.js` | 自动刷新间隔与策略数据地址配置 |
| `api/quotes.js` | Vercel 代理接口 |
| `functions/api/quotes.js` | Cloudflare Pages 代理接口（逻辑相同） |
| `strategy.json` / `tools/publish_strategy.py` | 期权策略数据与生成脚本 |
| `test/logic.test.js` | 逻辑单元测试：`node test/logic.test.js` |

## 份额每日自动更新（2026-12-15 跟进）

- `tools/update_board.py`：抓上交所官方 ETF 份额披露（T+1，TOT_VOL 万份）+ 腾讯/东方财富日K收盘价，算核心6只近1/3/20日净申赎（亿元）生成 `board.json`，历史攒在 `shares_history.json`。判定：近3日 >=+20亿=在买，<=-20亿=净赎回，其余=没什么动静（简化未回测）。
- 仓库 `.github/workflows/update-board.yml` 工作日北京时间 09:00 与 16:35 自动跑并提交 `board.json`，页面每次刷新读 `board.json`，不再硬编码、不再用浏览器本地快照。
- 总份额为上交所披露份额；五盏灯份额灯统一为近3日净申赎/规模。
- 打开先显示的旧价格快照已标注时间并置灰，刷新失败也明确标「旧快照，非实时」。

## Discord 大佬信息源（2026-12-15 新增）

- 页面新增「大佬信息源（Discord 摘要）」区：立场计数 + 最近20条摘要（作者/立场/标的/北京时间/SPY点位），12小时未更新自动标 stale。
- 数据 `feed.json` 由 `tools/update_feed.py` 生成：只接受 <=140 字结构化摘要，拒绝原文，自动去重倒序留50条。种子为 2026-12-15 上午 Livernomore/PeloSwing/顺哥/enrich/华尔街聚合共识真实摘要。
- 定时抓取复用已有 `discord-trader-watch` cron（RTH每5分钟）：设计与待并入的指令块见 `tools/discord_feed_cron.md`。公开页只放摘要不放原文/截图；非盘中不抓、电脑关机停更，页面会明说。
