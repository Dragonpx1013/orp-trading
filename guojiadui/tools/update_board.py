#!/usr/bin/env python3
"""每日更新狗狗队份额数据 board.json。

数据源（与朋友站同级口径）：
- 份额：上交所官方 ETF 规模披露（query.sse.com.cn，TOT_VOL 单位万份，T+1）
- 价格：东方财富日K收盘价（push2his），用于把份额变化换算成亿元
净申赎 flowNd = (今日份额 - N个交易日前份额) × 今日收盘价，单位亿元。
判定规则（透明、未回测）：近3日 >= +20亿 国家队在买；<= -20亿 净赎回；其余 没什么动静。
份额变化不能证明买卖方就是国家队。
用法：python3 tools/update_board.py [--out board.json] [--history shares_history.json]
GitHub Actions 每日定时跑本脚本并提交 board.json（见仓库 .github/workflows/update-board.yml）。
"""
import argparse, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta, datetime, timezone

CODES = ["510300", "510310", "510050", "510500", "512100", "588000"]
SSE = ("https://query.sse.com.cn/commonQuery.do?sqlId=COMMON_SSE_ZQPZ_ETFZL_XXPL_ETFGM_SEARCH_L"
       "&STAT_DATE={d}&isPagination=false")

def get_json(url, referer):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", "Referer": referer})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8", "ignore"))

def fetch_shares(day):
    """返回 {code: 份额(份)}，非交易日/未披露返回 None。"""
    j = None
    for attempt in range(3):  # 漏一个交易日窗口就错位，必须重试
        try:
            j = get_json(SSE.format(d=day.isoformat()), "https://www.sse.com.cn/"); break
        except Exception as e:
            print(f"warn SSE {day} try{attempt}: {e}", file=sys.stderr)
    if j is None:
        return None
    rows = {r.get("SEC_CODE"): r.get("TOT_VOL") for r in (j.get("result") or [])}
    if not all(rows.get(c) for c in CODES):
        return None
    return {c: float(rows[c]) * 1e4 for c in CODES}  # 万份 -> 份

def fetch_closes(code):
    """日K收盘 {date: close}：腾讯为主（实测稳），东方财富兜底。"""
    try:
        j = get_json(f"https://web.ifzq.gtimg.cn/appstock/app/kline/kline?param=sh{code},day,,,60",
                     "https://gu.qq.com/")
        rows = (((j.get("data") or {}).get(f"sh{code}") or {}).get("day")) or []
        if rows:
            return {r[0]: float(r[2]) for r in rows}
    except Exception as e:
        print(f"warn tencent kline {code}: {e}", file=sys.stderr)
    for host in ["push2his.eastmoney.com", "82.push2his.eastmoney.com", "7.push2his.eastmoney.com"]:
        url = (f"https://{host}/api/qt/stock/kline/get?secid=1.{code}&fields1=f1&fields2=f51,f53"
               f"&klt=101&fqt=0&end=20500101&lmt=60")
        try:
            j = get_json(url, "https://quote.eastmoney.com/")
            kl = (j.get("data") or {}).get("klines") or []
            if kl:
                return {k.split(",")[0]: float(k.split(",")[1]) for k in kl}
        except Exception as e:
            print(f"warn kline {code} {host}: {e}", file=sys.stderr)
    return {}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "board.json"))
    ap.add_argument("--history", default=os.path.join(os.path.dirname(__file__), "..", "shares_history.json"))
    ap.add_argument("--days", type=int, default=45, help="回溯自然日数（需覆盖21个交易日）")
    a = ap.parse_args()

    today = date.today()
    cal = [today - timedelta(days=i) for i in range(a.days) if (today - timedelta(days=i)).weekday() < 5]
    with ThreadPoolExecutor(max_workers=8) as ex:
        fetched = dict(zip(cal, ex.map(fetch_shares, cal)))
    series = {d.isoformat(): v for d, v in fetched.items() if v}  # 仅有披露的交易日

    # 与既有历史合并（攒历史，接口偶发失败也不丢）
    if os.path.exists(a.history):
        try:
            old = json.load(open(a.history))
            for d, v in old.items():
                series.setdefault(d, v)
        except Exception:
            pass
    days = sorted(series)
    if len(days) < 21:
        print(f"error: 只有 {len(days)} 个交易日份额，不够算近20日", file=sys.stderr); return 1
    days = days[-60:]
    series = {d: series[d] for d in days}
    with open(a.history, "w") as f:
        json.dump(series, f, ensure_ascii=False, indent=1)

    latest, prev = days[-1], days[-2]
    with ThreadPoolExecutor(max_workers=6) as ex:
        closes = dict(zip(CODES, ex.map(fetch_closes, CODES)))

    etfs, flow = {}, {1: 0.0, 3: 0.0, 20: 0.0}
    for c in CODES:
        price = closes[c].get(latest) or (closes[c][max(closes[c])] if closes[c] else None)
        if not price:
            print(f"error: {c} 无收盘价", file=sys.stderr); return 1
        e = {"sharesYi": round(series[latest][c] / 1e8, 2),
             "scaleYi": round(series[latest][c] * price / 1e8, 1), "close": price}
        for n in (1, 3, 20):
            e[f"flow{n}d"] = round((series[latest][c] - series[days[-1 - n]][c]) * price / 1e8, 2)
            flow[n] += e[f"flow{n}d"]
        etfs[c] = e
    f3 = round(flow[3], 1)
    verdict = "国家队在买" if f3 >= 20 else "份额在减少：净赎回" if f3 <= -20 else "没什么动静"
    board = {
        "shareDate": latest, "prevShareDate": prev, "verdict": verdict,
        "flow1d": round(flow[1], 1) or 0.0, "flow3d": f3, "flow20d": round(flow[20], 1),
        "etfs": etfs,
        "source": "上交所官方ETF份额披露（T+1）+ 腾讯/东方财富日K收盘价换算",
        "rule": "近3日净申赎>=+20亿=在买，<=-20亿=净赎回，其余=没什么动静（简化规则，未回测）",
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    with open(a.out, "w") as f:
        json.dump(board, f, ensure_ascii=False, indent=1)
    print(json.dumps(board, ensure_ascii=False))
    return 0

if __name__ == "__main__":
    sys.exit(main())
