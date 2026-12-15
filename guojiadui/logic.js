// 纯计算逻辑（浏览器与 Node 测试共用）。所有判定规则都在这里，透明可改。
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GJD_LOGIC = factory();
})(typeof self !== "undefined" ? self : this, function () {
  var CORE_ETFS = [
    { code: "510300", name: "沪深300ETF", secid: "1.510300" },
    { code: "510310", name: "沪深300ETF易方达", secid: "1.510310" },
    { code: "510050", name: "上证50ETF", secid: "1.510050" },
    { code: "510500", name: "中证500ETF", secid: "1.510500" },
    { code: "512100", name: "中证1000ETF", secid: "1.512100" },
    { code: "588000", name: "科创50ETF", secid: "1.588000" }
  ];
  var US_TICKERS = [
    { code: "SPY", name: "标普500 ETF", secid: "107.SPY" },
    { code: "QQQ", name: "纳指100 ETF", secid: "105.QQQ" },
    { code: "IWM", name: "罗素2000 ETF", secid: "107.IWM" },
    { code: "SOXX", name: "半导体 ETF", secid: "105.SOXX" }
  ];

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function avg(nums) {
    var xs = nums.filter(function (n) { return typeof n === "number" && isFinite(n); });
    return xs.length ? xs.reduce(function (a, b) { return a + b; }, 0) / xs.length : null;
  }

  // 中美共振分 -100..+100：国内 50 分（核心ETF平均涨跌 ±2% 封顶）+ 美股 50 分（SPY/QQQ/IWM/SOXX 平均涨跌 ±2% 封顶）。
  // 未回测，只是把两边方向压成一个数，不是买卖信号。
  function resonanceScore(domesticPcts, usPcts) {
    var d = avg(domesticPcts), u = avg(usPcts);
    if (d === null && u === null) return null;
    var dScore = d === null ? 0 : clamp(d / 2, -1, 1) * 50;
    var uScore = u === null ? 0 : clamp(u / 2, -1, 1) * 50;
    return { total: Math.round(dScore + uScore), domestic: Math.round(dScore), us: Math.round(uScore), domesticAvgPct: d, usAvgPct: u };
  }

  function resonanceText(score) {
    if (!score) return "数据不足，算不出共振分";
    var t = score.total;
    if (t >= 40) return "中美共振偏强：两边一起涨";
    if (t >= 15) return "偏强，但还没到强共振";
    if (t > -15) return "还没共振：方向不齐或幅度太小";
    if (t > -40) return "偏弱：两边一起承压";
    return "中美共振偏弱：两边一起跌";
  }

  // 五盏灯（简化版，规则写死在这里，未回测）：
  // 红=偏热/偏强，绿=偏冷/偏弱，灰=中性或数据不足。
  function fiveLights(input) {
    var etfs = input.etfs || [], us = input.us || [];
    var dAvg = avg(etfs.map(function (e) { return e.pct; }));
    var uAvg = avg(us.map(function (e) { return e.pct; }));
    var upCount = etfs.filter(function (e) { return typeof e.pct === "number" && e.pct > 0; }).length;
    var shareKnown = etfs.filter(function (e) { return typeof e.shareChangePct === "number"; });
    var shareAvg = avg(shareKnown.map(function (e) { return e.shareChangePct; }));
    var amount = etfs.reduce(function (s, e) { return s + (typeof e.amount === "number" ? e.amount : 0); }, 0);
    function light(label, value, state, note) { return { label: label, value: value, state: state, note: note }; }
    return [
      light("核心ETF涨跌", dAvg === null ? "无数据" : dAvg.toFixed(2) + "%",
        dAvg === null ? "gray" : dAvg >= 0.8 ? "red" : dAvg <= -0.8 ? "green" : "gray",
        "6只核心宽基平均涨跌，±0.8% 为界"),
      light("上涨家数", etfs.length ? upCount + "/" + etfs.length : "无数据",
        !etfs.length ? "gray" : upCount >= 5 ? "red" : upCount <= 1 ? "green" : "gray",
        "核心ETF里上涨的只数"),
      light("份额变化", shareAvg === null ? "暂无历史" : shareAvg.toFixed(2) + "%",
        shareAvg === null ? "gray" : shareAvg >= 0.5 ? "red" : shareAvg <= -0.5 ? "green" : "gray",
        "与本地上次快照比；无历史时不编造"),
      light("核心ETF成交额", amount > 0 ? (amount / 1e8).toFixed(1) + "亿" : "无数据",
        "gray", "只展示金额，热度需与历史分位比，暂不亮灯"),
      light("美股联动", uAvg === null ? "无数据" : uAvg.toFixed(2) + "%",
        uAvg === null ? "gray" : uAvg >= 0.8 ? "red" : uAvg <= -0.8 ? "green" : "gray",
        "SPY/QQQ/IWM/SOXX 平均涨跌")
    ];
  }

  // 国家队判定（简化、透明）：只看核心ETF份额变化方向；没有份额历史就明说判断不了。
  function verdict(etfs) {
    var known = (etfs || []).filter(function (e) { return typeof e.shareChangePct === "number"; });
    if (!known.length) return { title: "份额数据不足，先别下结论", detail: "需要至少两次份额快照才能算净申赎。点刷新会存下今天的快照，明天起就能比。份额为交易所披露口径，可能 T+1。" };
    var avgChg = avg(known.map(function (e) { return e.shareChangePct; }));
    if (avgChg >= 0.5) return { title: "像在买：核心ETF份额明显增加", detail: "份额增加说明有人净申购宽基ETF，但不能证明就是国家队，也可能是其他资金。" };
    if (avgChg <= -0.5) return { title: "份额在减少：有人净赎回", detail: "份额减少说明净赎回，但不能证明是国家队卖出离场，也可能是其他资金获利了结。" };
    return { title: "没什么动静：份额基本没变", detail: "核心ETF份额变化很小，看不出大资金进出。停手不买和卖出离场是两回事，这里两者都不明显。" };
  }

  // ORP 定版结论：>=3 只做多，<=-3 只做空，绝对值<3 震荡日休息；fhATR>=0.80 续航 EXHAUST。
  function orpVerdict(frozen, fhATR) {
    if (typeof frozen !== "number") return { title: "定版还没出（美东 10:30 定版）", detail: "定版前只观察，不开仓。" };
    var exhaust = typeof fhATR === "number" && fhATR >= 0.8;
    var tail = exhaust ? " 续航 EXHAUST，追单没肉。" : "";
    if (frozen >= 3) return { title: "定版 +" + frozen + "：今日只做多方向共振", detail: "等共振/F 信号 + 回踩确认，不追单。" + tail };
    if (frozen <= -3) return { title: "定版 " + frozen + "：今日只做空方向共振", detail: "等共振/F 信号 + 反抽确认，不追单。" + tail };
    return { title: "定版 " + frozen + "：震荡日，休息不做 0DTE", detail: "theta 会吃掉你，今天空仓也是仓位。" + tail };
  }

  // 策略数据是否过期：日期不是今天（美东）或没日期，都算过期/无数据，不能当今日信号。
  function strategyStale(dateStr, todayET) {
    return !dateStr || dateStr !== todayET;
  }

  return { CORE_ETFS: CORE_ETFS, US_TICKERS: US_TICKERS, clamp: clamp, avg: avg, resonanceScore: resonanceScore, resonanceText: resonanceText, fiveLights: fiveLights, verdict: verdict, orpVerdict: orpVerdict, strategyStale: strategyStale };
});
