#!/usr/bin/env python3
"""把 Discord 大佬信息源的「摘要」合并进狗狗队 feed.json。

为什么只存摘要：狗狗队是公开网址，Liver会员俱乐部 / 华尔街聚合 / PeloSwing
是会员频道。原文、截图、逐字点位表搬到公开页等于外泄付费内容，也违反
Discord 与各服务器规则。所以管道只接受 worker 写好的结构化摘要：
谁、什么时候、什么立场、一句话要点（<=140字）、涉及标的、SPY口径关键区。
本脚本会拒绝超长文本，防止把原文整段塞进来。

输入（stdin 或文件）：JSON 数组，或 {"items":[...]}，每条：
  {"author":"Livernomore","source":"Liver会员俱乐部·镜像","timeCST":"2026-12-15 08:23",
   "stance":"观望偏空","tickers":["SPY"],"summary":"一句话摘要","levelsSpy":"压力710.58–711.08"}
stance 取值：偏多/偏空/观望/观望偏空/观望偏多/中性/提示
用法：python3 tools/update_feed.py capture.json [--out feed.json] [--cap 50]
去重：author+timeCST+summary 前40字 哈希；按时间倒序；只留最近 cap 条。
"""
import argparse, hashlib, json, os, sys, tempfile
from datetime import datetime, timezone

STANCES = {"偏多", "偏空", "观望", "观望偏空", "观望偏多", "中性", "提示"}
MAX_SUMMARY = 140

def clean(item):
    if not isinstance(item, dict):
        return None, "不是对象"
    author = str(item.get("author", "")).strip()[:40]
    summary = " ".join(str(item.get("summary", "")).split())
    time_cst = str(item.get("timeCST", "")).strip()[:16]
    if not author or not summary or not time_cst:
        return None, "缺 author/summary/timeCST"
    if len(summary) > MAX_SUMMARY:
        return None, f"summary {len(summary)}字超{MAX_SUMMARY}，疑似原文，拒绝（先摘要再喂）"
    try:
        datetime.strptime(time_cst, "%Y-%m-%d %H:%M")
    except ValueError:
        return None, f"timeCST 格式应为 YYYY-MM-DD HH:MM，收到 {time_cst!r}"
    stance = str(item.get("stance", "中性")).strip()
    if stance not in STANCES:
        stance = "中性"
    tickers = [str(t).strip().upper()[:12] for t in (item.get("tickers") or []) if str(t).strip()][:6]
    out = {"author": author, "source": str(item.get("source", "")).strip()[:40],
           "timeCST": time_cst, "stance": stance, "tickers": tickers, "summary": summary}
    lv = " ".join(str(item.get("levelsSpy", "")).split())[:80]
    if lv:
        out["levelsSpy"] = lv
    out["id"] = hashlib.sha1(f"{author}|{time_cst}|{summary[:40]}".encode()).hexdigest()[:12]
    return out, None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("capture", nargs="?", default="-", help="抓取摘要JSON文件，- 为 stdin")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "feed.json"))
    ap.add_argument("--cap", type=int, default=50)
    a = ap.parse_args()

    raw = sys.stdin.read() if a.capture == "-" else open(a.capture).read()
    data = json.loads(raw)
    incoming = data.get("items", []) if isinstance(data, dict) else data

    feed = {"items": []}
    if os.path.exists(a.out):
        try:
            feed = json.load(open(a.out))
        except Exception:
            pass
    by_id = {i["id"]: i for i in feed.get("items", []) if i.get("id")}

    added, rejected = 0, []
    for it in incoming:
        c, err = clean(it)
        if err:
            rejected.append(err); continue
        if c["id"] not in by_id:
            by_id[c["id"]] = c; added += 1

    items = sorted(by_id.values(), key=lambda x: x["timeCST"], reverse=True)[:a.cap]
    out = {
        "updatedAt": datetime.now(timezone.utc).isoformat(),
        "note": "Discord会员频道内容的AI摘要，非原文；有延迟，以原频道为准，不构成投资建议。",
        "items": items,
    }
    d = os.path.dirname(os.path.abspath(a.out))
    with tempfile.NamedTemporaryFile("w", dir=d, delete=False, suffix=".tmp") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        tmp = f.name
    os.replace(tmp, a.out)
    print(json.dumps({"added": added, "total": len(items), "rejected": rejected}, ensure_ascii=False))
    return 0

if __name__ == "__main__":
    sys.exit(main())
