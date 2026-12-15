#!/usr/bin/env python3
"""每日更新狗狗队 board.json + history.json（五灯60日分位/历史图）。
份额=上交所披露(T+1)；日K/成交额=东方财富(腾讯兜底估算)；融资余额=东方财富数据中心RZYE。
净申赎=(今日份额-N日前份额)x今日收盘价(亿元)。份额变化不能证明买卖方就是国家队。"""
import argparse, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta, datetime, timezone

CODES = ["510300", "510310", "510050", "510500", "512100", "588000"]
SSE = ("https://query.sse.com.cn/commonQuery.do?sqlId=COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L"
       "&STAT_DATE={d}&isPagination=false")
KEEP_DAYS = 75

def get_json(url, referer):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Referer": referer})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8", "ignore"))

def fetch_shares(day):
    j = None
    for attempt in range(3):
        try:
            j = get_json(SSE.format(d=day.isoformat()), "https://www.sse.com.cn/"); break
        except Exception as e:
            print(f"warn SSE {day} try{attempt}: {e}", file=sys.stderr)
    if j is None:
        return None
    rows = {r.get("SEC_CODE"): r.get("TOT_VOL") for r in (j.get("result") or [])}
    if not all(rows.get(c) for c in CODES):
        return None
    return {c: float(rows[c]) * 1e4 for c in CODES}

def fetch_kline(code):
    for host in ["push2his.eastmoney.com", "7.push2his.eastmoney.com", "82.push2his.eastmoney.com"]:
        url = (f"https://{host}/api/qt/stock/kline/get?secid=1.{code}"
               f"&fields1=f1&fields2=f51,f52,f53,f54,f55,f56,f57&klt=101&fqt=0&end=20500101&lmt=95")
        try:
            j = get_json(url, "https://quote.eastmoney.com/")
            kl = (j.get("data") or {}).get("klines") or []
            if len(kl) >= 60:
                out = {}
                for k in kl:
                    p = k.split(",")
                    out[p[0]] = {"close": float(p[2]), "high": float(p[3]), "low": float(p[4]),
                                 "amountYi": round(float(p[6]) / 1e8, 2)}
                return out
        except Exception as e:
            print(f"warn eastmoney kline {code} {host}: {e}", file=sys.stderr)
    try:
        j = get_json(f"https://web.ifzq.gtimg.cn/appstock/app/kline/kline?param=sh{code},day,,,95",
                     "https://gu.qq.com/")
        rows = (((j.get("data") or {}).get(f"sh{code}") or {}).get("day")) or []
        out = {}
        for r in rows:
            close = float(r[2])
            out[r[0]] = {"close": close, "high": float(r[3]), "low": float(r[4]),
                         "amountYi": round(float(r[5]) * 100 * close / 1e8, 2)}
        return out
    except Exception as e:
        print(f"warn tencent kline {code}: {e}", file=sys.stderr)
    return {}

def fetch_margin():
    url = ("https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPTA_RZRQ_LSHJ"
           "&columns=DIM_DATE,RZYE&pageNumber=1&pageSize=95&sortColumns=DIM_DATE&sortTypes=-1")
    try:
        j = get_json(url, "https://data.eastmoney.com/")
        rows = ((j.get("result") or {}).get("data")) or []
        out = [{"date": r["DIM_DATE"][:10], "rzyeYi": round(float(r["RZYE"]) / 1e8, 1)}
               for r in rows if r.get("RZYE")]
        return sorted(out, key=lambda x: x["date"])
    except Exception as e:
        print(f"warn margin: {e}", file=sys.stderr)
        return []

def main():
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(here, "..", "board.json"))
    ap.add_argument("--history", default=os.path.join(here, "..", "shares_history.json"))
    ap.add_argument("--hist-out", default=os.path.join(here, "..", "history.json"))
    ap.add_argument("--days", type=int, default=115)
    a = ap.parse_args()
    series = {}
    if os.path.exists(a.history):
        try:
            series = {d: v for d, v in json.load(open(a.history)).items()
                      if all(v.get(c) for c in CODES)}
        except Exception:
            series = {}
    today = date.today()
    cal = [today - timedelta(days=i) for i in range(a.days)
           if (today - timedelta(days=i)).weekday() < 5]
    missing = [d for d in cal if d.isoformat() not in series]
    print(f"shares: have {len(series)} days, fetching {len(missing)} missing", file=sys.stderr)
    if missing:
        with ThreadPoolExecutor(max_workers=8) as ex:
            fetched = dict(zip(missing, ex.map(fetch_shares, missing)))
        for d, v in fetched.items():
            if v:
                series[d.isoformat()] = v
    days = sorted(series)
    if len(days) < 21:
        print(f"error: only {len(days)} days", file=sys.stderr); return 1
    days = days[-KEEP_DAYS:]
    series = {d: series[d] for d in days}
    with open(a.history, "w") as f:
        json.dump(series, f, ensure_ascii=False, indent=1)
    latest, prev = days[-1], days[-2]
    with ThreadPoolExecutor(max_workers=7) as ex:
        kf = {c: ex.submit(fetch_kline, c) for c in CODES}
        mf = ex.submit(fetch_margin)
        klines = {c: kf[c].result() for c in CODES}
        margin = mf.result()
    etfs, flow = {}, {1: 0.0, 3: 0.0, 20: 0.0}
    for c in CODES:
        k = klines[c]
        price = (k.get(latest) or {}).get("close") or (k[max(k)]["close"] if k else None)
        if not price:
            print(f"error: {c} no close", file=sys.stderr); return 1
        e = {"sharesYi": round(series[latest][c] / 1e8, 2),
             "scaleYi": round(series[latest][c] * price / 1e8, 1), "close": price}
        for n in (1, 3, 20):
            e[f"flow{n}d"] = round((series[latest][c] - series[days[-1 - n]][c]) * price / 1e8, 2)
            flow[n] += e[f"flow{n}d"]
        etfs[c] = e
    f3 = round(flow[3], 1)
    prev_verdict = None
    try:
        with open(a.out) as f: prev_verdict = json.load(f).get("verdict")
    except Exception: pass
    verdict = "国家队在买" if f3 >= 20 else "份额在减少：净赎回" if f3 <= -20 else "没什么动静"
    board = {"shareDate": latest, "prevShareDate": prev, "verdict": verdict,
             "prevVerdict": prev_verdict, "flow1d": round(flow[1], 1) or 0.0, "flow3d": f3, "flow20d": round(flow[20], 1),
             "etfs": etfs,
             "source": "上交所官方ETF份额披露（T+1）+ 东方财富/腾讯日K收盘价换算",
             "rule": "近3日净申赎>=+20亿=在买，<=-20亿=净赎回，其余=没什么动静（简化规则，未回测）",
             "updatedAt": datetime.now(timezone.utc).isoformat()}
    with open(a.out, "w") as f:
        json.dump(board, f, ensure_ascii=False, indent=1)
    hist_etfs, flow_series = {}, []
    for c in CODES:
        k = klines[c]
        hist_etfs[c] = {
            "close": [(k.get(d) or {}).get("close") for d in days],
            "high": [(k.get(d) or {}).get("high") for d in days],
            "low": [(k.get(d) or {}).get("low") for d in days],
            "amountYi": [(k.get(d) or {}).get("amountYi") for d in days],
            "sharesYi": [round(series[d][c] / 1e8, 2) for d in days]}
    for i, d in enumerate(days):
        if i == 0:
            flow_series.append(None); continue
        tot = 0.0
        for c in CODES:
            price = (klines[c].get(d) or {}).get("close")
            if price:
                tot += (series[d][c] - series[days[i - 1]][c]) * price / 1e8
        flow_series.append(round(tot, 2))
    history = {"shareDate": latest, "dates": days, "etfs": hist_etfs, "flowYi": flow_series,
               "margin": [m for m in margin if m["date"] <= latest][-KEEP_DAYS:],
               "source": "份额=上交所披露(T+1)；日K/成交额=东方财富(腾讯兜底估算)；融资余额=东方财富数据中心",
               "updatedAt": datetime.now(timezone.utc).isoformat()}
    with open(a.hist_out, "w") as f:
        json.dump(history, f, ensure_ascii=False)
    print(json.dumps({"shareDate": latest, "verdict": verdict, "prevVerdict": prev_verdict, "alert": ("exit" if f3<=-20 else "warn" if prev_verdict=="国家队在买" and verdict!="国家队在买" else None), "flow3d": f3,
                      "historyDays": len(days), "marginDays": len(history["margin"]),
                      "flowLast": flow_series[-1]}, ensure_ascii=False))
    return 0

if __name__ == "__main__":
    sys.exit(main())
