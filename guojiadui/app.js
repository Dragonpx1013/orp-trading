(function () {
  var L = window.GJD_LOGIC, CFG = window.APP_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var timer = null;

  function fmtPct(v) {
    if (typeof v !== "number") return "—";
    var cls = v > 0 ? "up" : v < 0 ? "down" : "";
    return '<span class="' + cls + '">' + (v > 0 ? "+" : "") + v.toFixed(2) + "%</span>";
  }
  function fmtNum(v, digits) { return typeof v === "number" ? v.toFixed(digits) : "—"; }
  function fmtYi(v) { return typeof v === "number" ? (v / 1e8).toFixed(1) + "亿" : "—"; }
  function fmtShares(v) { return typeof v === "number" ? (v / 1e8).toFixed(2) + "亿份" : "—"; }


  // 份额口径统一：近3日净申赎/规模（board.json上交所披露），不用浏览器本地快照。
  // 份额兜底快照（board.json拉不到才用并标注旧快照）（份额日期2026-12-15，2026-12-16 06:31刷新）：近1/3/20日净申赎亿元、规模亿元
  var FALLBACK_BOARD={shareDate:"2026-12-15",verdict:"国家队在买",flow1d:14.7,flow3d:55.7,flow20d:1735.0,etfs:{
    "510300":{flow1d:4.94,flow3d:19.72,flow20d:471.11,scaleYi:2436.3,sharesYi:599.32},
    "510310":{flow1d:0.64,flow3d:1.46,flow20d:278.0,scaleYi:1327.5,sharesYi:335.99},
    "510050":{flow1d:-0.03,flow3d:-1.23,flow20d:243.28,scaleYi:711.7,sharesYi:250.06},
    "510500":{flow1d:10.24,flow3d:11.38,flow20d:336.89,scaleYi:961.1,sharesYi:145.63},
    "512100":{flow1d:0.76,flow3d:-7.99,flow20d:373.94,scaleYi:826.9,sharesYi:326.95},
    "588000":{flow1d:-1.87,flow3d:32.33,flow20d:31.78,scaleYi:1502.2,sharesYi:1057.89}}};
  var BOARD=FALLBACK_BOARD, boardLive=false;
  function render(quotes) {
    var byCode = {};
    quotes.forEach(function (q) { byCode[q.code] = q; });
    var etfs = L.CORE_ETFS.map(function (m) { var q=byCode[m.code]||{}; var e=Object.assign({}, m, BOARD.etfs[m.code]||{}, q); e.totalShares=(typeof e.sharesYi==="number")?e.sharesYi*1e8:((typeof q.totalShares==="number")?q.totalShares:(e.scaleYi&&e.price?e.scaleYi*1e8/e.price:null)); if(typeof e.amount!=="number") e.amount=0; e.shareChangePct=(e.scaleYi&&typeof e.flow3d==="number")?e.flow3d/e.scaleYi*100:null; return e; });
    var us = L.US_TICKERS.map(function (m) { return Object.assign({}, m, byCode[m.code] || {}); });

    function sgn(x){return (x>0?"+":"")+x;}
    var v = {title:BOARD.verdict,detail:"核心6只近1日净申赎 "+sgn(BOARD.flow1d)+"亿，近3日 "+sgn(BOARD.flow3d)+"亿，近20日 "+sgn(BOARD.flow20d)+"亿（份额日期 "+BOARD.shareDate+"，上交所披露，T+1"+(boardLive?"，每日自动更新":"，⚠️旧快照，board.json未拉到")+"）。份额变化不能证明买卖方就是国家队。"};
    var sn=$("shareNote"); if(sn) sn.textContent="份额变化=近3日净申赎（份额日期 "+BOARD.shareDate+"，上交所官方披露，T+1，每日自动更新）；总份额为披露份额。成交额开盘后实时刷新。";
    $("verdictTitle").textContent = v.title;
    var al=L.exitAlert(BOARD), ab=$("alertBox");
    if(ab){ ab.hidden=!al; if(al){ab.className="alertBox "+al.level; ab.innerHTML="<b>"+al.title+"</b><br>"+al.detail;} }
    $("verdictDetail").textContent = v.detail;

    $("etfTable").querySelector("tbody").innerHTML = etfs.map(function (e) {
      return "<tr><td>" + e.name + "<br><span class='muted small'>" + e.code + "</span></td>"
        + "<td>" + fmtNum(e.price, 3) + "</td><td>" + fmtPct(e.pct) + "</td>"
        + "<td>" + fmtYi(e.amount) + "</td><td>" + fmtShares(e.totalShares) + "</td>"
        + "<td>" + (typeof e.flow3d === "number" ? ((e.flow3d>0?"+":"")+e.flow3d.toFixed(1)+"亿/3日") : "—") + "</td></tr>";
    }).join("");


  function fmtFlow(v){ return typeof v==="number" ? '<span class="'+(v>0?"up":v<0?"down":"")+'">'+(v>0?"+":"")+v.toFixed(1)+"亿</span>" : "—"; }
  function renderBuying(etfs){
    var box=$("buyingBox"), sum=$("buyingSummary"); if(!box||!sum) return;
    var rows=etfs.slice().sort(function(a,b){return (b.flow3d||0)-(a.flow3d||0);});
    var pos=rows.filter(function(e){return e.flow3d>0;}), neg=rows.filter(function(e){return e.flow3d<0;});
    var posSum=pos.reduce(function(t,e){return t+e.flow3d;},0);
    var max=Math.max.apply(null, rows.map(function(e){return Math.abs(e.flow3d||0);}).concat([1]));
    var top=pos.slice(0,2).map(function(e){return e.name.replace("ETF","")+" "+e.code+"（+"+e.flow3d.toFixed(1)+"亿）";}).join("、");
    sum.innerHTML="近3日主要在买：<b>"+top+"</b>"+(neg.length?"；在卖/赎回：<b>"+neg.map(function(e){return e.name.replace("ETF","")+" "+e.code+"（"+e.flow3d.toFixed(1)+"亿）";}).join("、")+"</b>":"；6只全部净申购")+"。份额日期 "+BOARD.shareDate+"。";
    box.innerHTML=rows.map(function(e,i){
      var share=e.flow3d>0&&posSum>0?Math.round(e.flow3d/posSum*100):0;
      var w=Math.max(3,Math.round(Math.abs(e.flow3d||0)/max*100));
      var tag=e.flow3d>0?"在买":e.flow3d<0?"在卖":"没动静";
      return "<div class='buyRow'><div class='buyHead'><b>"+(i+1)+". "+e.name+" <span class='muted small'>"+e.code+"</span></b>"
        +"<span class='chip "+(e.flow3d>0?"up":e.flow3d<0?"down":"")+"'>"+tag+"</span>"
        +(share?"<span class='muted small'>占净申购 "+share+"%</span>":"")+"</div>"
        +"<div class='buyBar'><div class='buyFill "+(e.flow3d<0?"neg":"")+"' style='width:"+w+"%'></div></div>"
        +"<div class='buyNums'><span>近1日 "+fmtFlow(e.flow1d)+"</span><span>近3日 "+fmtFlow(e.flow3d)+"</span><span>近20日 "+fmtFlow(e.flow20d)+"</span>"
        +"<span class='muted'>规模 "+(typeof e.scaleYi==="number"?Math.round(e.scaleYi)+"亿":"—")+"</span></div></div>";
    }).join("");
  }
    renderBuying(etfs);
    if (!HISTORY) renderLightsFallback(etfs, us);

    $("usTable").querySelector("tbody").innerHTML = us.map(function (e) {
      return "<tr><td>" + e.code + " " + e.name + "</td><td>" + fmtNum(e.price, 2) + "</td><td>" + fmtPct(e.pct) + "</td></tr>";
    }).join("");

    var score = L.resonanceScore(etfs.map(function (e) { return e.pct; }), us.map(function (e) { return e.pct; }));
    var temp = L.marketTemperature(score);
    $("resonanceScore").textContent = score ? "共振分 " + (score.total > 0 ? "+" : "") + score.total + " 分" : "共振分 —";
    $("resonanceText").textContent = L.resonanceText(score)
      + (score ? "（国内 " + score.domestic + " / 美股 " + score.us + "）" : "");
    $("tempLabel").textContent = temp ? temp.label : "—";
    $("tempLabel").className = "big temp-" + (temp ? temp.level : "mild");
    $("tempDesc").textContent = temp ? temp.desc : "数据不足，算不出温度";
    $("tempValue").textContent = temp ? temp.temp : "—";
    var marker = $("tempMarker");
    marker.hidden = !temp;
    if (temp) marker.style.left = temp.position + "%";
    function subTemp(fillId, valId, v) {
      $(fillId).style.width = (v === null ? 0 : v) + "%";
      $(valId).textContent = v === null ? "—" : v + "°";
    }
    subTemp("tempDomesticFill", "tempDomestic", temp ? temp.domesticTemp : null);
    subTemp("tempUsFill", "tempUs", temp ? temp.usTemp : null);
  }


  var HISTORY = null;
  function renderLightsFallback(etfs, us) {
    $("lights").innerHTML = L.fiveLights({ etfs: etfs, us: us }).map(function (x) {
      return "<div class='light " + x.state + "'><div class='dot'></div><div>" + x.label + "</div>"
        + "<div class='val'>" + x.value + "</div><div class='note'>" + x.note + "</div></div>";
    }).join("");
    var ls = $("lightsSummary"); if (ls) ls.textContent = "60日历史还没拉到，下面是简化灯（红偏强/绿偏弱），拉到后自动换60日分位口径。";
  }
  function renderLights60() {
    var r = L.fiveLights60(HISTORY);
    if (!r) return;
    var grays = 5 - r.reds - r.greens;
    $("lightsSummary").innerHTML = r.reds + "红 " + r.greens + "绿 " + grays + "灰 · <b>" + r.resonance.text + "</b>"
      + " <span class='muted small'>（份额/收盘截至 " + r.asOf + "，T+1）</span>";
    $("lights").innerHTML = r.lights.map(function (x, i) {
      return "<button type='button' class='light " + x.state + "' data-i='" + i + "'><div class='dot'></div><div>" + x.label + "</div>"
        + "<div class='val'>" + x.value + "</div><div class='note'>" + x.note + "</div><div class='note'>点开看依据</div></button>";
    }).join("");
    var box = $("lightDetail");
    function show(i) {
      var x = r.lights[i], d = x.detail;
      box.hidden = false;
      box.innerHTML = "<b>" + x.label + "：" + x.value + "（" + (x.state === "red" ? "红·风险" : x.state === "green" ? "绿·机会" : "灰·中性") + "）</b><br>"
        + "算法：" + d.formula + "<br>原始数据：" + d.raw + "<br>理由：" + d.reason
        + "<br><span class='muted small'>数据截至 " + d.asOf + "（份额T+1）；阈值见灯下小字，未回测。</span>";
    }
    Array.prototype.forEach.call($("lights").querySelectorAll(".light"), function (el) {
      el.addEventListener("click", function () { show(Number(el.dataset.i)); });
    });
    show(0);
  }
  function drawHistChart() {
    var cv = $("histChart"); if (!cv || !HISTORY) return;
    var dates = HISTORY.dates.slice(-60), flows = HISTORY.flowYi.slice(-60);
    var closes = ((HISTORY.etfs["510300"] || {}).close || []).slice(-60);
    var ctx = cv.getContext("2d"), W = cv.width, H = cv.height;
    var padL = 56, padR = 56, padT = 18, padB = 34, iw = W - padL - padR, ih = H - padT - padB;
    ctx.clearRect(0, 0, W, H);
    var fVals = flows.filter(function (v) { return typeof v === "number"; });
    var cVals = closes.filter(function (v) { return typeof v === "number"; });
    if (!fVals.length || !cVals.length) { $("histTip").textContent = "历史数据不足，画不出图。"; return; }
    var fMax = Math.max.apply(null, fVals.concat([0])), fMin = Math.min.apply(null, fVals.concat([0]));
    var cMax = Math.max.apply(null, cVals), cMin = Math.min.apply(null, cVals);
    if (fMax === fMin) fMax = fMin + 1; if (cMax === cMin) cMax = cMin + 0.01;
    var n = dates.length, bw = iw / n;
    var y0 = padT + ih * fMax / (fMax - fMin);
    ctx.strokeStyle = "rgba(160,185,220,.45)"; ctx.beginPath(); ctx.moveTo(padL, y0); ctx.lineTo(W - padR, y0); ctx.stroke();
    flows.forEach(function (v, i) {
      if (typeof v !== "number") return;
      var h = ih * Math.abs(v) / (fMax - fMin);
      ctx.fillStyle = v >= 0 ? "rgba(255,107,107,.85)" : "rgba(46,204,113,.85)";
      ctx.fillRect(padL + i * bw + 1, v >= 0 ? y0 - h : y0, Math.max(2, bw - 2), Math.max(1, h));
    });
    ctx.strokeStyle = "#ffd97a"; ctx.lineWidth = 2.5; ctx.beginPath();
    var started = false;
    closes.forEach(function (v, i) {
      if (typeof v !== "number") return;
      var x = padL + i * bw + bw / 2, y = padT + ih * (1 - (v - cMin) / (cMax - cMin));
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    });
    ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = "#a9bad0"; ctx.font = "15px sans-serif";
    ctx.fillText("+" + fMax.toFixed(0) + "亿", 2, padT + 6);
    ctx.fillText(fMin.toFixed(0) + "亿", 2, H - padB);
    ctx.fillText(cMax.toFixed(2), W - padR + 6, padT + 6);
    ctx.fillText(cMin.toFixed(2), W - padR + 6, H - padB);
    ctx.fillText(dates[0], padL, H - 10);
    var last = dates[n - 1];
    ctx.fillText(last, W - padR - ctx.measureText(last).width, H - 10);
    function tip(i) {
      if (i < 0 || i >= n) return;
      $("histTip").textContent = dates[i] + "：日净申赎 " + (typeof flows[i] === "number" ? (flows[i] > 0 ? "+" : "") + flows[i].toFixed(1) + "亿" : "—")
        + "，510300收盘 " + (typeof closes[i] === "number" ? closes[i].toFixed(3) : "—");
    }
    tip(n - 1);
    function onMove(ev) {
      var rect = cv.getBoundingClientRect();
      var clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
      var x = (clientX - rect.left) / rect.width * W;
      tip(Math.floor((x - padL) / bw));
    }
    cv.onmousemove = onMove; cv.ontouchmove = onMove; cv.onclick = onMove;
  }
  function refreshHistory() {
    fetch((CFG.historyJsonUrl || "history.json") + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (h) { HISTORY = h; renderLights60(); drawHistChart(); })
      .catch(function (e) {
        var ls = $("lightsSummary");
        if (ls && !HISTORY) ls.textContent = "60日历史拉取失败：" + e.message + "，先看简化灯。";
      });
  }

  function todayET() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }

  function renderStrategy(s) {
    var stale = L.strategyStale(s.date, todayET());
    var banner = $("strategyStale");
    banner.hidden = !stale;
    if (stale) banner.textContent = s.date
      ? "⚠️ 策略数据是 " + s.date + " 的，已过期，不要当今日信号。等今日数据更新。"
      : "⚠️ 还没有策略数据（strategy.json 未生成），下面只显示纪律清单。";

    var o = s.orp || {};
    var v = L.orpVerdict(stale ? null : o.frozen, o.fhATR);
    $("orpTitle").textContent = stale && s.date ? "数据已过期" : v.title;
    $("orpDetail").textContent = stale ? "过期数据仅供复盘，不作今日方向判断。" : v.detail;
    $("orpTable").querySelector("tbody").innerHTML = "<tr>"
      + "<td>" + fmtNum(o.frozen, 0) + "</td><td>" + fmtNum(o.live, 0) + "</td>"
      + "<td>" + fmtNum(o.fhATR, 2) + (typeof o.fhATR === "number" && o.fhATR >= 0.8 ? " EXHAUST" : "") + "</td>"
      + "<td>" + fmtNum(o.orHighSpy, 2) + "</td><td>" + fmtNum(o.orLowSpy, 2) + "</td>"
      + "<td>" + fmtNum(o.rSpy, 2) + "</td><td>" + (o.lastBarET || "—") + "</td></tr>";

    var sigs = s.signals || [];
    $("signalTable").querySelector("tbody").innerHTML = sigs.length ? sigs.map(function (x) {
      return "<tr><td>" + (x.timeET || "—") + "</td><td>" + (x.signal || "—") + "</td><td>" + (x.direction || "—") + "</td>"
        + "<td>" + fmtNum(x.entrySpy, 2) + "</td><td>" + fmtNum(x.rSpy, 2) + "</td>"
        + "<td>" + fmtNum(x.frozen, 0) + " / " + fmtNum(x.live, 0) + "</td></tr>";
    }).join("") : "<tr><td colspan='6'>暂无信号" + (stale ? "（或数据已过期）" : "，等共振/F") + "</td></tr>";

    var lv = s.liver;
    if (lv && (lv.axis || lv.pressure || lv.support || lv.note)) {
      $("liverBox").innerHTML = "<div class='levels'>"
        + (lv.axis ? "轴心：" + lv.axis + "<br>" : "")
        + (lv.pressure ? "上方压力：" + lv.pressure + "<br>" : "")
        + (lv.support ? "下方支撑：" + lv.support + "<br>" : "")
        + (lv.middle ? "中段跳过：" + lv.middle + "<br>" : "")
        + (lv.note ? "剧本：" + lv.note + "<br>" : "")
        + "</div><span class='small'>点位日期：" + (lv.date || "未标注") + "，以 Livernomore 最新发布为准。</span>";
    } else {
      $("liverBox").textContent = "暂无点位数据（人工录入，见 README 的 liver.json 格式）。";
    }

    // 纪律清单：勾选状态按天存 localStorage，第二天自动清空。
    var day = todayET();
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem("gjd_discipline") || "{}"); } catch (e) {}
    var checked = saved.day === day ? (saved.checked || []) : [];
    $("disciplineBox").innerHTML = (s.discipline || []).map(function (d, i) {
      return "<label class='check'><input type='checkbox' data-i='" + i + "'" + (checked.indexOf(i) >= 0 ? " checked" : "") + "><span>" + d + "</span></label>";
    }).join("");
    Array.prototype.forEach.call($("disciplineBox").querySelectorAll("input"), function (box) {
      box.addEventListener("change", function () {
        var now = Array.prototype.map.call($("disciplineBox").querySelectorAll("input:checked"), function (b) { return Number(b.dataset.i); });
        try { localStorage.setItem("gjd_discipline", JSON.stringify({ day: day, checked: now })); } catch (e) {}
      });
    });

    $("strategySource").textContent = "来源：" + (s.source || "未标注") + "。" + (s.delayNote || "")
      + (s.updatedAt ? " 数据生成于 " + new Date(s.updatedAt).toLocaleString("zh-CN", { hour12: false }) + "。" : "");
  }

  function refreshStrategy() {
    fetch((CFG.strategyJsonUrl || "strategy.json") + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(renderStrategy)
      .catch(function (e) {
        $("strategyStale").hidden = false;
        $("strategyStale").textContent = "⚠️ 策略数据拉取失败：" + e.message;
      });
  }

  // 纯静态行情：腾讯行情 script 标签（绕跨域，大A实时）为主，东方财富 JSONP 兜底，多源竞速任一成功即刷新。
  // 新浪 hq.sinajs.cn 有防盗链（非新浪 Referer 返回 403），页面里用不了，故不用。
  var TENCENT_Q = [
    { code: "510300", q: "sh510300" }, { code: "510310", q: "sh510310" },
    { code: "510050", q: "sh510050" }, { code: "510500", q: "sh510500" },
    { code: "512100", q: "sh512100" }, { code: "588000", q: "sh588000" },
    { code: "SPY", q: "usSPY" }, { code: "QQQ", q: "usQQQ" },
    { code: "IWM", q: "usIWM" }, { code: "SOXX", q: "usSOXX" }
  ];
  function fetchTencent(host) {
    return new Promise(function (resolve, reject) {
      var sc = document.createElement("script");
      sc.charset = "gb2312";
      var to = setTimeout(function () { cleanup(); reject(new Error("腾讯行情超时")); }, 6000);
      function cleanup() { clearTimeout(to); if (sc.parentNode) sc.parentNode.removeChild(sc); }
      sc.onload = function () {
        cleanup();
        try {
          var quotes = [], aOk = 0;
          TENCENT_Q.forEach(function (m) {
            var raw = window["v_" + m.q];
            if (typeof raw !== "string" || !raw) return;
            var f = raw.split("~");
            var price = parseFloat(f[3]), prev = parseFloat(f[4]), pct = parseFloat(f[32]);
            if (!(price > 0)) price = prev > 0 ? prev : null;
            if (!(price > 0)) return;
            if (!isFinite(pct)) pct = prev > 0 ? (price - prev) / prev * 100 : null;
            var isA = m.q.indexOf("sh") === 0;
            var amount = isA && isFinite(parseFloat(f[37])) ? parseFloat(f[37]) * 1e4 : 0; // 腾讯成交额单位：万元
            var mktYi = parseFloat(f[45]); // 总市值：亿元
            if (isA) aOk++;
            quotes.push({ code: m.code, name: f[1] || "", price: price, pct: isFinite(pct) ? pct : null,
              amount: amount, totalShares: isA && mktYi > 0 ? mktYi * 1e8 / price : null, quoteTs: f[30] || null });
          });
          if (aOk < 6) throw new Error("腾讯行情数据不全");
          resolve({ ok: true, source: "腾讯行情（" + host + "）", delayNote: "大A实时刷新（15秒），美股为最近收盘/延迟；份额T+1。",
            fetchedAt: new Date().toISOString(), quotes: quotes });
        } catch (e) { reject(e); }
      };
      sc.onerror = function () { cleanup(); reject(new Error("腾讯行情加载失败")); };
      sc.src = "https://" + host + "/q=" + TENCENT_Q.map(function (m) { return m.q; }).join(",") + "&r=" + Date.now();
      document.head.appendChild(sc);
    });
  }
  function fetchEastmoney(host) {
    var secids = "1.510300,1.510310,1.510050,1.510500,1.512100,1.588000,107.SPY,105.QQQ,107.IWM,105.SOXX";
    return new Promise(function (resolve, reject) {
      var cb = "gjd_" + Date.now() + "_" + Math.floor(Math.random() * 1e6);
      var sc = document.createElement("script");
      var to = setTimeout(function () { cleanup(); reject(new Error("超时")); }, 7000);
      function cleanup() { clearTimeout(to); delete window[cb]; if (sc.parentNode) sc.parentNode.removeChild(sc); }
      window[cb] = function (j) {
        cleanup();
        var diff = j && j.data && j.data.diff;
        if (!Array.isArray(diff) || diff.length < 6) { reject(new Error("无数据")); return; }
        function num(v) { return typeof v === "number" ? v : null; }
        resolve({ ok: true, source: "东方财富公开行情接口（" + host + "）", delayNote: "大A开盘实时刷新（15秒），美股公开接口可能延迟；份额T+1。",
          fetchedAt: new Date().toISOString(),
          quotes: diff.map(function (d) { return { code: String(d.f12), name: d.f14 || "", price: num(d.f2) !== null ? num(d.f2) : num(d.f18), pct: num(d.f3), amount: num(d.f6) === null ? 0 : num(d.f6), totalShares: (num(d.f20) && num(d.f2)) ? num(d.f20) / num(d.f2) : null, quoteTs: num(d.f124) ? d.f124 * 1000 : null }; }) });
      };
      sc.onerror = function () { cleanup(); reject(new Error("加载失败")); };
      sc.src = "https://" + host + "/api/qt/ulist.np/get?fltt=2&invt=2&fields=f2,f3,f6,f12,f14,f18,f20,f124&secids=" + secids + "&cb=" + cb + "&_=" + Date.now();
      document.head.appendChild(sc);
    });
  }
  function fetchQuotesDirect() {
    var jobs = [fetchTencent("web.sqt.gtimg.cn"), fetchTencent("qt.gtimg.cn"),
      fetchEastmoney("82.push2.eastmoney.com"), fetchEastmoney("push2his.eastmoney.com")];
    return new Promise(function (resolve, reject) {
      var left = jobs.length, done = false;
      jobs.forEach(function (job) {
        job.then(function (r) { if (!done) { done = true; resolve(r); } },
          function () { if (--left === 0 && !done) reject(new Error("行情接口暂时无响应")); });
      });
    });
  }

  function refreshBoard() {
    return fetch((CFG.boardJsonUrl || "board.json") + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (b) { if (b && b.etfs && b.shareDate) { BOARD = b; boardLive = true; } })
      .catch(function () { boardLive = false; });
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function stanceCls(s) {
    if (/偏多/.test(s)) return "up";
    if (/偏空/.test(s)) return "down";
    return "";
  }
  function renderFeed(f) {
    var items = (f && f.items) || [];
    var stale = $("feedStale");
    var ageH = f && f.updatedAt ? (Date.now() - new Date(f.updatedAt).getTime()) / 36e5 : 999;
    stale.hidden = ageH <= 12;
    if (ageH > 12) stale.textContent = "⚠️ 大佬摘要已 " + Math.floor(ageH) + " 小时没更新（盘中每5分钟抓，非盘中/电脑关机时会停），别当最新观点。";
    if (!items.length) { $("feedBox").innerHTML = "<p class='muted'>暂无摘要。</p>"; $("feedConsensus").textContent = ""; return; }
    var counts = {};
    items.slice(0, 12).forEach(function (x) { counts[x.stance] = (counts[x.stance] || 0) + 1; });
    $("feedConsensus").textContent = "最近12条立场：" + Object.keys(counts).map(function (k) { return k + " " + counts[k]; }).join(" · ")
      + (f.updatedAt ? "｜摘要更新于 " + new Date(f.updatedAt).toLocaleString("zh-CN", { hour12: false }) : "");
    $("feedBox").innerHTML = items.slice(0, 20).map(function (x) {
      return "<div class='feedItem'><div class='feedHead'><b>" + esc(x.author) + "</b>"
        + " <span class='chip " + stanceCls(x.stance) + "'>" + esc(x.stance) + "</span>"
        + (x.tickers && x.tickers.length ? " <span class='muted small'>" + esc(x.tickers.join(" ")) + "</span>" : "")
        + "<span class='muted small feedTime'>" + esc(x.timeCST) + " 北京时间 · " + esc(x.source) + "</span></div>"
        + "<div>" + esc(x.summary) + "</div>"
        + (x.levelsSpy ? "<div class='muted small'>SPY点位：" + esc(x.levelsSpy) + "</div>" : "")
        + "</div>";
    }).join("");
  }
  function refreshFeed() {
    fetch((CFG.feedJsonUrl || "feed.json") + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(renderFeed)
      .catch(function (e) {
        $("feedStale").hidden = false;
        $("feedStale").textContent = "⚠️ 大佬摘要拉取失败：" + e.message;
      });
  }

  function refresh() {
    refreshStrategy();
    refreshBoard();
    refreshFeed();
    refreshHistory();
    var btn = $("refreshBtn");
    btn.disabled = true; btn.textContent = "刷新中…";
    fetchQuotesDirect()
      .then(function (j) { return j; })
      .then(function (j) {
        $("errorBox").hidden = true;
        $("modeBanner").hidden = true;
        $("content").className = "";
        render(j.quotes);
        $("updatedAt").textContent = "更新于 " + new Date(j.fetchedAt).toLocaleString("zh-CN", { hour12: false });
        $("sourceLine").textContent = "数据源：" + j.source + "。" + j.delayNote;
      })
      .catch(function (e) {
        $("errorBox").hidden = false;
        $("errorBox").textContent = "拉数据失败：" + e.message + "。下面是旧快照（" + FALLBACK_AT + "），非实时，稍后再点刷新。";
        $("modeBanner").hidden = false;
        $("modeBanner").textContent = "⚠️ 旧快照（" + FALLBACK_AT + "），非实时数据";
        $("content").className = "stale";
      })
      .finally(function () { btn.disabled = false; btn.textContent = "⟳ 刷新数据"; });
  }

  function startAuto() {
    clearInterval(timer);
    if ($("autoChk").checked) timer = setInterval(refresh, (CFG.autoRefreshSeconds || 60) * 1000);
  }
  $("refreshBtn").addEventListener("click", refresh);
  $("autoChk").addEventListener("change", startAuto);

  // 点开直接看：先显示最近快照，再拉实时。
  var FALLBACK_AT="2026-12-15 收盘";
  var FALLBACK=[{code:"510300",price:4.065,pct:null,amount:0},{code:"510310",price:3.951,pct:null,amount:0},{code:"510050",price:2.846,pct:null,amount:0},{code:"510500",price:6.6,pct:null,amount:0},{code:"512100",price:2.529,pct:null,amount:0},{code:"588000",price:1.42,pct:null,amount:0},{code:"SPY",price:688.57,pct:-1.27},{code:"QQQ",price:626.53,pct:-0.83},{code:"IWM",price:null,pct:null},{code:"SOXX",price:null,pct:null}];
  render(FALLBACK);
  $("modeBanner").hidden=false;
  $("modeBanner").textContent="⚠️ 下面是旧快照（"+FALLBACK_AT+"），非实时，正在拉最新数据…";
  $("content").className="stale";
  refresh();
  startAuto();
})();
