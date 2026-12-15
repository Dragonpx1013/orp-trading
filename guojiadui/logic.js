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
  // 2026-12-15 回测（2020-11-16至2026-12-15，1475个A股交易日）：无可验证预测力，
  // 只是把两边方向压成一个数看同步/情绪，不是买卖信号。
  function resonanceScore(domesticPcts, usPcts) {
    var d = avg(domesticPcts), u = avg(usPcts);
    if (d === null && u === null) return null;
    var dScore = d === null ? 0 : clamp(d / 2, -1, 1) * 50;
    var uScore = u === null ? 0 : clamp(u / 2, -1, 1) * 50;
    return { total: Math.round(dScore + uScore), domestic: Math.round(dScore), us: Math.round(uScore), domesticAvgPct: d, usAvgPct: u };
  }

  // 市场温度计：共振分 -100..+100 线性映射到温度 0..100（温度=(共振分+100)/2）。
  // 档位与回测分档一致：>=40火热 / 15~40偏热 / -15~15温和 / -40~-15偏冷 / <=-40冰点。
  // 只是当日两边涨跌同步程度的温度展示，回测无预测力，不是买卖信号。
  function marketTemperature(score) {
    if (!score || typeof score.total !== "number" || !isFinite(score.total)) return null;
    var total = clamp(score.total, -100, 100);
    var temp = Math.round((total + 100) / 2);
    var band = total >= 40 ? { level: "hot", label: "火热", desc: "中美一起涨，情绪热" }
      : total >= 15 ? { level: "warm", label: "偏热", desc: "两边偏强，还没到强共振" }
      : total > -15 ? { level: "mild", label: "温和", desc: "方向不齐或幅度太小" }
      : total > -40 ? { level: "cool", label: "偏冷", desc: "两边一起承压" }
      : { level: "cold", label: "冰点", desc: "中美一起跌，情绪冷" };
    function sub(v) { return typeof v === "number" && isFinite(v) ? Math.round(clamp(v, -50, 50) + 50) : null; }
    return { temp: temp, position: temp, total: total, level: band.level, label: band.label, desc: band.desc,
             domesticTemp: sub(score.domestic), usTemp: sub(score.us) };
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
      light("份额变化", shareAvg === null ? "暂无数据" : shareAvg.toFixed(2) + "%",
        shareAvg === null ? "gray" : shareAvg >= 0.5 ? "red" : shareAvg <= -0.5 ? "green" : "gray",
        "近3日净申赎/规模（上交所披露，T+1）"),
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


  // ---- 逆向学习朋友站（dog.hiqjj.org/resonance + /report/，2026-12-15 只读核查）----
  // resonance 五灯阈值：价格位置60日 >=70红(高位风险)/<=40绿(低位机会)；
  // 成交额(MA5)/融资 60日分位 >=80红过热/<=20绿冷清；同色>=3盏=共振。
  // 注意语义与本页现有五灯相反：朋友红=出货/过热、绿=吸筹/冷清；本页红=偏强、绿=偏弱。
  // 故新函数用 risk/opportunity 命名，不直接套 red/green，避免误读。
  function percentileRank(values, current) {
    var xs=(values||[]).filter(function(v){return typeof v==="number"&&isFinite(v);});
    if (xs.length<20 || typeof current!=="number") return null; // 朋友口径:样本<20记灰灯
    var below=xs.filter(function(v){return v<current;}).length;
    var equal=xs.filter(function(v){return v===current;}).length;
    return (below+0.5*equal)/xs.length*100;
  }
  function pricePosition(close, low60, high60) {
    if ([close,low60,high60].some(function(v){return typeof v!=="number";}) || high60<=low60) return null;
    var v=(close-low60)/(high60-low60)*100;
    return {value:v, state:v>=70?"risk":v<=40?"opportunity":"neutral"};
  }
  function heatLight(pctile) { // 成交额/融资分位
    if (typeof pctile!=="number") return "neutral";
    return pctile>=80?"risk":pctile<=20?"opportunity":"neutral";
  }
  function lightsResonance(states) { // 同色>=3
    var r=(states||[]).filter(function(x){return x==="risk"||x==="red";}).length;
    var g=(states||[]).filter(function(x){return x==="opportunity"||x==="green";}).length;
    if (r>=3) return {state:"risk",count:r,text:"危险共振：红灯"+r+"盏"};
    if (g>=3) return {state:"opportunity",count:g,text:"机会共振：绿灯"+g+"盏"};
    return {state:"neutral",count:Math.max(r,g),text:"未共振：同色灯不足3盏"};
  }
  // report 方向闸门：数据不可信=BLOCKED不出方向；达阈值LONG/SHORT；反向连续>=3日翻转；未达NEUTRAL
  function directionGate(o) {
    o=o||{};
    if (o.blocked) return "BLOCKED";
    var base=(typeof o.flowYi!=="number"||typeof o.thresholdYi!=="number")?"NEUTRAL":
      o.flowYi>=o.thresholdYi?"LONG":o.flowYi<=-o.thresholdYi?"SHORT":"NEUTRAL";
    if ((o.reverseStreak||0)>=3 && o.reverseDirection) return o.reverseDirection;
    return base;
  }
  // report 背离判定：量价估算 vs 真实份额净流；背离只降置信、不升
  function divergence(estimateYi, realYi) {
    if (typeof estimateYi!=="number"||typeof realYi!=="number") return "unverified";
    if (estimateYi===0||realYi===0) return "unverified";
    if (Math.sign(estimateYi)!==Math.sign(realYi)) return "direction";
    var ratio=Math.max(Math.abs(estimateYi),Math.abs(realYi))/Math.min(Math.abs(estimateYi),Math.abs(realYi));
    return ratio>=3?"magnitude":"same"; // 量级背离阈值本站自定3倍，朋友站未公开
  }
  function downgrade(level, div) { // high>medium>low>none，只降不升
    var order=["none","low","medium","high"], i=order.indexOf(level);
    if (i<0) return level;
    if (div==="direction"||div==="magnitude") i=Math.max(0,i-1);
    if (div==="unverified") i=Math.min(i,1); // 验证不足封顶low
    return order[i];
  }
  // report 异常流：偏离窗口中位数>=3sigma(MAD*1.4826,下限1亿)且|偏离|>=2亿，只标注不改方向
  function anomalyMAD(series, current) {
    var xs=(series||[]).filter(function(v){return typeof v==="number";}).slice().sort(function(a,b){return a-b;});
    if (xs.length<3||typeof current!=="number") return null;
    function med(a){var m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;}
    var median=med(xs);
    var mad=med(xs.map(function(v){return Math.abs(v-median);}).sort(function(a,b){return a-b;}));
    var sigma=Math.max(1, mad*1.4826), dev=current-median;
    return {median:median,sigma:sigma,deviation:dev,multiple:Math.abs(dev)/sigma,
            anomaly:Math.abs(dev)>=3*sigma&&Math.abs(dev)>=2};
  }


  // 五灯60日分位口径（朋友站语义：红=过热/高位风险，绿=冷清/低位机会，灰=中性或样本不足）
  // 输入 history.json：{dates, etfs:{code:{close,high,low,amountYi,sharesYi}}, flowYi, margin:[{date,rzyeYi}]}
  function lastNums(arr, n) {
    var xs = (arr || []).filter(function (v) { return typeof v === "number" && isFinite(v); });
    return n ? xs.slice(-n) : xs;
  }
  function fiveLights60(hist) {
    if (!hist || !hist.dates || !hist.etfs) return null;
    var dates = hist.dates, asOf = hist.shareDate || dates[dates.length - 1];
    function mk(label, value, state, note, formula, raw, reason) {
      return { label: label, value: value, state: state, note: note,
               detail: { formula: formula, raw: raw, reason: reason, asOf: asOf } };
    }
    // 1 价格位置：核心6只各自 (收盘-60日低)/(60日高-60日低)*100 后平均
    var posParts = [], posRaw = [];
    CORE_ETFS.forEach(function (m) {
      var e = hist.etfs[m.code] || {};
      var closes = lastNums(e.close, 60), highs = lastNums(e.high, 60), lows = lastNums(e.low, 60);
      if (closes.length < 20 || !highs.length || !lows.length) return;
      var pp = pricePosition(closes[closes.length - 1], Math.min.apply(null, lows), Math.max.apply(null, highs));
      if (pp) { posParts.push(pp.value); posRaw.push(m.code + " " + Math.round(pp.value)); }
    });
    var pos = posParts.length ? avg(posParts) : null;
    // 2 份额流向：日净申赎(核心6合计,亿元)60日分位，流入越强分位越高=绿(吸筹)
    var flows = lastNums(hist.flowYi, 60);
    var flowCur = flows.length ? flows[flows.length - 1] : null;
    var flowPct = flowCur === null ? null : percentileRank(flows, flowCur);
    // 3 综合分：0.5*份额流向分位 + 0.5*(100-价格位置)，阈值同朋友站 <=35红 >=45绿（本站简化，非朋友四层门控）
    var composite = (flowPct === null || pos === null) ? null : 0.5 * flowPct + 0.5 * (100 - pos);
    // 4 成交额热度：核心6成交额合计 MA5 的60日分位
    var amtTot = dates.map(function (_, i) {
      var t = 0, ok = false;
      CORE_ETFS.forEach(function (m) { var v = (hist.etfs[m.code] || {}).amountYi; if (v && typeof v[i] === "number") { t += v[i]; ok = true; } });
      return ok ? t : null;
    });
    var ma5 = amtTot.map(function (_, i) {
      if (i < 4) return null;
      var w = amtTot.slice(i - 4, i + 1);
      return w.some(function (v) { return typeof v !== "number"; }) ? null : avg(w);
    });
    var ma5s = lastNums(ma5, 60);
    var amtCur = ma5s.length ? ma5s[ma5s.length - 1] : null;
    var amtPct = amtCur === null ? null : percentileRank(ma5s, amtCur);
    // 5 融资杠杆：两市融资余额60日分位
    var margins = lastNums((hist.margin || []).map(function (x) { return x.rzyeYi; }), 60);
    var marCur = margins.length ? margins[margins.length - 1] : null;
    var marPct = marCur === null ? null : percentileRank(margins, marCur);
    function st(v, hi, lo, invert) { // invert: 高=绿
      if (typeof v !== "number") return "gray";
      if (invert) return v >= hi ? "green" : v <= lo ? "red" : "gray";
      return v >= hi ? "red" : v <= lo ? "green" : "gray";
    }
    function f0(v) { return typeof v === "number" ? String(Math.round(v)) : "无数据"; }
    var lights = [
      mk("价格位置", f0(pos), st(pos, 70, 40, false), "60日高低位置，≥70高位红/≤40低位绿",
         "核心6只各算 (收盘−60日最低)/(60日最高−60日最低)×100 后平均",
         posRaw.join(" · ") + "（样本" + posParts.length + "只，" + asOf + "收盘）",
         pos === null ? "历史不足20日，灰灯不编造" : pos >= 70 ? "价格在60日高位区，追高风险大" : pos <= 40 ? "价格在60日低位区，相对便宜" : "价格在60日中部，不高不低"),
      mk("份额流向", f0(flowPct), st(flowPct, 65, 30, true), "日净申赎60日分位，≥65吸筹绿/≤30出货红",
         "核心6只日净申赎合计（份额变化×收盘价）在近60日的分位 (低于天数+0.5×相等)/样本×100",
         "最新日净申赎 " + (flowCur === null ? "—" : flowCur.toFixed(1) + "亿") + "，样本" + flows.length + "日，份额日期" + asOf,
         flowPct === null ? "份额历史不足，灰灯" : flowPct >= 65 ? "净申购强于近60日多数日子，有人吸筹" : flowPct <= 30 ? "净申购弱/净赎回，出货压力" : "申赎强度在近60日中部"),
      mk("综合分", f0(composite), composite === null ? "gray" : composite <= 35 ? "red" : composite >= 45 ? "green" : "gray",
         "≤35风险红/≥45机会绿（本站简化）",
         "0.5×份额流向分位 + 0.5×(100−价格位置)",
         "份额分位 " + f0(flowPct) + "，价格位置 " + f0(pos),
         composite === null ? "分项缺失，灰灯" : composite <= 35 ? "高位+流出，风险共振方向" : composite >= 45 ? "低位或流入，机会方向" : "中性"),
      mk("成交额热度", f0(amtPct), st(amtPct, 80, 20, false), "成交额MA5的60日分位，≥80过热红/≤20冷清绿",
         "核心6只成交额合计的5日均线，在近60日的分位",
         "最新MA5 " + (amtCur === null ? "—" : amtCur.toFixed(0) + "亿") + "，样本" + ma5s.length + "日",
         amtPct === null ? "成交额历史不足，灰灯" : amtPct >= 80 ? "量能过热，情绪亢奋" : amtPct <= 20 ? "量能冷清，无人问津" : "量能正常"),
      mk("融资杠杆", f0(marPct), st(marPct, 80, 20, false), "融资余额60日分位，≥80过热红/≤20冷清绿",
         "两市融资余额（东方财富数据中心）在近60日的分位",
         "最新融资余额 " + (marCur === null ? "—" : marCur.toFixed(0) + "亿") + "，样本" + margins.length + "日",
         marPct === null ? "融资数据未拉到，灰灯不编造" : marPct >= 80 ? "杠杆资金拥挤，过热" : marPct <= 20 ? "杠杆冷清，仓位轻" : "杠杆正常")
    ];
    var res = lightsResonance(lights.map(function (x) { return x.state; }));
    return { lights: lights, resonance: res, asOf: asOf,
             reds: lights.filter(function (x) { return x.state === "red"; }).length,
             greens: lights.filter(function (x) { return x.state === "green"; }).length };
  }

  function exitAlert(board){ if(!board||typeof board.flow3d!=="number") return null;
    var prev=board.prevVerdict||null, cur=board.verdict||"";
    if(board.flow3d<=-20) return {level:"exit",title:"🚨 离场警报：份额净赎回",detail:"核心6只近3日净赎回 "+Math.abs(board.flow3d).toFixed(1)+"亿（份额日期 "+board.shareDate+"）。判定已转净赎回，不能证明就是国家队卖出，但护盘资金在撤的信号要警惕。"};
    if(prev==="国家队在买"&&cur!=="国家队在买") return {level:"warn",title:"⚠️ 判定变化：不在买了",detail:"判定由「国家队在买」变为「"+cur+"」，近3日净申赎 "+board.flow3d.toFixed(1)+"亿（份额日期 "+board.shareDate+"）。停手和离场是两回事，先别追高。"};
    if(typeof board.flow1d==="number"&&board.flow1d<=-30) return {level:"warn",title:"⚠️ 单日大额净赎回",detail:"核心6只近1日净赎回 "+Math.abs(board.flow1d).toFixed(1)+"亿（份额日期 "+board.shareDate+"），近3日仍 "+board.flow3d.toFixed(1)+"亿。盯下一日份额确认。"};
    return null; }
  return { exitAlert:exitAlert, fiveLights60: fiveLights60, percentileRank:percentileRank, pricePosition:pricePosition, heatLight:heatLight, lightsResonance:lightsResonance, directionGate:directionGate, divergence:divergence, downgrade:downgrade, anomalyMAD:anomalyMAD, CORE_ETFS: CORE_ETFS, US_TICKERS: US_TICKERS, clamp: clamp, avg: avg, resonanceScore: resonanceScore, resonanceText: resonanceText, marketTemperature: marketTemperature, fiveLights: fiveLights, verdict: verdict, orpVerdict: orpVerdict, strategyStale: strategyStale };
});
