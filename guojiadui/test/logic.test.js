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
