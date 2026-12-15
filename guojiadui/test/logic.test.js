const assert = require("assert");
const L = require("../logic.js");

assert.strictEqual(L.CORE_ETFS.length, 6);
assert.deepStrictEqual(L.CORE_ETFS.map(e => e.code), ["510300", "510310", "510050", "510500", "512100", "588000"]);

const s = L.resonanceScore([2, 2], [2, 2]);
assert.strictEqual(s.total, 100);
assert.strictEqual(L.resonanceScore([-2], [-2]).total, -100);
assert.strictEqual(L.resonanceScore([], []), null);
assert.ok(L.resonanceText(s).includes("偏强"));

const lights = L.fiveLights({
  etfs: L.CORE_ETFS.map(e => ({ ...e, pct: 1.5, amount: 1e9, shareChangePct: 1 })),
  us: L.US_TICKERS.map(e => ({ ...e, pct: 1.2 }))
});
assert.strictEqual(lights.length, 5);
assert.strictEqual(lights[0].state, "red");
assert.strictEqual(lights[3].state, "gray"); // 成交额只展示不亮灯

assert.ok(L.verdict([{ shareChangePct: null }]).title.includes("数据不足"));
assert.ok(L.verdict([{ shareChangePct: 2 }]).title.includes("像在买"));
assert.ok(L.verdict([{ shareChangePct: -2 }]).title.includes("减少"));
assert.ok(L.verdict([{ shareChangePct: 0.1 }]).title.includes("没什么动静"));

console.log("logic.test.js: all assertions passed");

// ORP 定版与过期判定（追加断言）
assert.ok(L.orpVerdict(3, 0.34).title.includes("只做多"));
assert.ok(L.orpVerdict(-4, 0.9).detail.includes("EXHAUST"));
assert.ok(L.orpVerdict(1, 0.3).title.includes("震荡日"));
assert.ok(L.orpVerdict(null, null).title.includes("还没出"));
assert.strictEqual(L.strategyStale("2026-12-14", "2026-12-15"), true);
assert.strictEqual(L.strategyStale("2026-12-15", "2026-12-15"), false);
assert.strictEqual(L.strategyStale(null, "2026-12-15"), true);
console.log("orp assertions passed");


// 朋友站逆向学习断言
assert.strictEqual(L.percentileRank([1,2,3],2),null); // <20样本灰灯
assert.ok(Math.abs(L.percentileRank(Array.from({length:20},(_,i)=>i),19)-97.5)<1e-9);
assert.strictEqual(L.pricePosition(9,0,10).state,"risk");
assert.strictEqual(L.pricePosition(3,0,10).state,"opportunity");
assert.strictEqual(L.heatLight(85),"risk"); assert.strictEqual(L.heatLight(10),"opportunity");
assert.strictEqual(L.lightsResonance(["risk","risk","risk","neutral"]).state,"risk");
assert.strictEqual(L.lightsResonance(["opportunity","opportunity"]).state,"neutral");
assert.strictEqual(L.directionGate({blocked:true,flowYi:99,thresholdYi:10}),"BLOCKED");
assert.strictEqual(L.directionGate({flowYi:15,thresholdYi:10}),"LONG");
assert.strictEqual(L.directionGate({flowYi:1,thresholdYi:10,reverseStreak:3,reverseDirection:"SHORT"}),"SHORT");
assert.strictEqual(L.divergence(10,-5),"direction");
assert.strictEqual(L.divergence(100,10),"magnitude");
assert.strictEqual(L.divergence(10,9),"same");
assert.strictEqual(L.downgrade("high","direction"),"medium");
assert.strictEqual(L.downgrade("high","unverified"),"low");
assert.strictEqual(L.downgrade("medium","same"),"medium");
assert.strictEqual(L.anomalyMAD([0,0,0,0,0],10).anomaly,true);
assert.strictEqual(L.anomalyMAD([0,1,2,3,4],3).anomaly,false);
console.log("friend-site assertions passed");

// 五灯60日分位断言（合成历史：价格低位+持续流入+冷清量能/融资 => 绿灯共振）
(function(){
  var dates=[], close=[], high=[], low=[], amt=[], shares=[], flow=[], margin=[];
  for(var i=0;i<70;i++){ dates.push("2026-01-"+String(i+1).padStart(2,"0"));
    var c=10-i*0.05; close.push(c); high.push(10.5); low.push(6); amt.push(100-i); shares.push(100+i); flow.push(i); margin.push({date:dates[i],rzyeYi:20000-i*10}); }
  var etfs={}; L.CORE_ETFS.forEach(function(m){etfs[m.code]={close:close,high:high,low:low,amountYi:amt,sharesYi:shares};});
  var r=L.fiveLights60({shareDate:dates[69],dates:dates,etfs:etfs,flowYi:flow,margin:margin});
  assert.strictEqual(r.lights.length,5);
  assert.ok(r.lights.every(function(x){return x.detail&&x.detail.formula&&x.detail.raw&&x.detail.reason;}));
  assert.strictEqual(r.lights[0].state,"green"); // 价格低位
  assert.strictEqual(r.lights[1].state,"green"); // 流入分位高
  assert.ok(r.greens>=3 && r.resonance.state==="opportunity");
  assert.strictEqual(L.fiveLights60(null),null);
  console.log("fiveLights60 assertions passed");
})();

// 市场温度计断言（共振分 -> 温度0..100，档位与回测分档一致）
assert.strictEqual(L.marketTemperature(null), null);
assert.strictEqual(L.marketTemperature({total:100,domestic:50,us:50}).temp, 100);
assert.strictEqual(L.marketTemperature({total:100,domestic:50,us:50}).label, "火热");
assert.strictEqual(L.marketTemperature({total:-100,domestic:-50,us:-50}).temp, 0);
assert.strictEqual(L.marketTemperature({total:-100,domestic:-50,us:-50}).label, "冰点");
assert.strictEqual(L.marketTemperature({total:0,domestic:0,us:0}).temp, 50);
assert.strictEqual(L.marketTemperature({total:0,domestic:0,us:0}).label, "温和");
assert.strictEqual(L.marketTemperature({total:40,domestic:20,us:20}).label, "火热");
assert.strictEqual(L.marketTemperature({total:15,domestic:0,us:15}).label, "偏热");
assert.strictEqual(L.marketTemperature({total:-14,domestic:0,us:-14}).label, "温和");
assert.strictEqual(L.marketTemperature({total:-15,domestic:0,us:-15}).label, "偏冷");
assert.strictEqual(L.marketTemperature({total:-16,domestic:0,us:-16}).label, "偏冷");
assert.strictEqual(L.marketTemperature({total:-39,domestic:-20,us:-19}).label, "偏冷");
assert.strictEqual(L.marketTemperature({total:-40,domestic:-20,us:-20}).label, "冰点");
var mt = L.marketTemperature({total:-57,domestic:-15,us:-42});
assert.strictEqual(mt.temp, 22); assert.strictEqual(mt.domesticTemp, 35); assert.strictEqual(mt.usTemp, 8);
assert.strictEqual(L.marketTemperature({total:999,domestic:99,us:99}).temp, 100); // 封顶
console.log("marketTemperature assertions passed");

// exitAlert
const assert2=require('assert');
assert2.strictEqual(L.exitAlert({verdict:'份额在减少：净赎回',flow3d:-50,flow1d:-10,shareDate:'2026-12-15'}).level,'exit');
assert2.strictEqual(L.exitAlert({verdict:'没什么动静',prevVerdict:'国家队在买',flow3d:0,flow1d:0,shareDate:'2026-12-15'}).level,'warn');
assert2.strictEqual(L.exitAlert({verdict:'国家队在买',flow3d:72.6,flow1d:0,shareDate:'2026-12-14'}),null);
console.log('exitAlert ok');
