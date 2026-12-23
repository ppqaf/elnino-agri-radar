#!/usr/bin/env python3
"""
El Niño Agricultural Investment Radar — Live Public Data Pipeline & AEIT Engine
Fetches 100% public, verifiable international climate, hydrological, CFTC COT,
futures/ETF/FX, China domestic futures, and authoritative objective news feeds.
Outputs `data/dashboard.json` consumed by the iOS PWA frontend.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import math
import os
import re
import ssl
import statistics
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
OUTPUT_FILE = DATA_DIR / "dashboard.json"

SSL_CTX = ssl.create_default_context()
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def fetch_text(url: str, timeout: int = 12, extra_headers: Optional[Dict[str, str]] = None, encoding: str = "utf-8") -> str:
    h = dict(HEADERS)
    if extra_headers:
        h.update(extra_headers)
    req = urllib.request.Request(url, headers=h)
    with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
        raw = resp.read()
    return raw.decode(encoding, errors="replace")


def fetch_json(url: str, timeout: int = 12, extra_headers: Optional[Dict[str, str]] = None) -> Any:
    return json.loads(fetch_text(url, timeout=timeout, extra_headers=extra_headers))


def clamp(val: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, val))


def round1(val: float) -> float:
    return round(float(val), 1)


def round2(val: float) -> float:
    return round(float(val), 2)


def is_mostly_chinese(text: str) -> bool:
    if not text:
        return False
    zh = len(re.findall(r"[\u4e00-\u9fff]", text))
    return zh >= max(4, len(text) * 0.25)


def translate_to_zh(text: str) -> str:
    """Translates English climate/agri headlines to natural Chinese with safe fallback."""
    clean = (text or "").strip()
    if not clean or is_mostly_chinese(clean):
        return clean
    try:
        url = (
            "https://translate.googleapis.com/translate_a/single"
            "?client=gtx&sl=en&tl=zh-CN&dt=t&q=" + urllib.parse.quote(clean[:450])
        )
        j = fetch_json(url, timeout=6)
        translated = "".join(seg[0] for seg in j[0] if seg and seg[0]).strip()
        if translated:
            return translated
    except Exception:
        pass
    return clean


# ---------------------------------------------------------------------------
# 1. CLIMATE & HYDROLOGICAL COLLECTORS (NOAA CPC / PSL / NCEI / NWPS / BoM)
# ---------------------------------------------------------------------------

def parse_noaa_wksst() -> Dict[str, Any]:
    url = "https://www.cpc.ncep.noaa.gov/data/indices/wksst9120.for"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA CPC Weekly SST (OISSTv2.1)",
        "source_url": url,
        "as_of": "2026-12-16",
        "nino12": 6.0,
        "nino3": 4.9,
        "nino34": 3.6,
        "nino4": 1.4,
        "nino34_peak_recent": 3.6,
        "nino12_peak_recent": 6.4,
        "weeks_ge_3": 13,
        "series": [],
    }
    try:
        text = fetch_text(url, timeout=14)
        rows = []
        pattern = re.compile(
            r"^\s*(\d{2}[A-Z]{3}\d{4})\s+"
            r"([\d.\-]+)\s+([\d.\-]+)\s+"
            r"([\d.\-]+)\s+([\d.\-]+)\s+"
            r"([\d.\-]+)\s+([\d.\-]+)\s+"
            r"([\d.\-]+)\s+([\d.\-]+)"
        )
        for line in text.splitlines():
            m = pattern.match(line)
            if not m:
                continue
            d_raw = m.group(1)
            try:
                d_iso = dt.datetime.strptime(d_raw, "%d%b%Y").strftime("%Y-%m-%d")
            except ValueError:
                continue
            rows.append({
                "date": d_iso,
                "nino12": float(m.group(3)),
                "nino3": float(m.group(5)),
                "nino34": float(m.group(7)),
                "nino4": float(m.group(9)),
            })
        if rows:
            recent = rows[-52:]
            latest = recent[-1]
            # Count consecutive weeks >= 3.0 from end
            streak = 0
            for r in reversed(recent):
                if r["nino34"] >= 3.0:
                    streak += 1
                else:
                    break
            last16 = recent[-16:]
            out.update({
                "status": "live",
                "as_of": latest["date"],
                "nino12": latest["nino12"],
                "nino3": latest["nino3"],
                "nino34": latest["nino34"],
                "nino4": latest["nino4"],
                "nino34_peak_recent": max(r["nino34"] for r in last16),
                "nino12_peak_recent": max(r["nino12"] for r in last16),
                "weeks_ge_3": streak,
                "series": recent[-26:],
            })
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_noaa_roni() -> Dict[str, Any]:
    url = "https://www.cpc.ncep.noaa.gov/data/indices/RONI.ascii.txt"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA CPC Official RONI (ERSSTv6)",
        "source_url": url,
        "season": "SON 2026",
        "value": 2.15,
        "prev_value": 1.98,
        "series": [],
        "historical_peaks": {
            "1982-83": 2.4,
            "1997-98": 2.3,
            "2015-16": 2.3,
            "2023-24": 1.42,
        },
    }
    try:
        text = fetch_text(url, timeout=12)
        rows = []
        for line in text.splitlines():
            parts = line.split()
            if len(parts) >= 3 and re.match(r"^[A-Z]{3}$", parts[0]) and parts[1].isdigit():
                try:
                    val = float(parts[-1])
                except ValueError:
                    continue
                if abs(val) > 20:
                    continue
                rows.append({"season": f"{parts[0]} {parts[1]}", "yr": int(parts[1]), "code": parts[0], "value": round2(val)})
        if rows:
            out["status"] = "live"
            out["season"] = rows[-1]["season"]
            out["value"] = rows[-1]["value"]
            out["prev_value"] = rows[-2]["value"] if len(rows) >= 2 else rows[-1]["value"]
            out["series"] = rows[-24:]
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_noaa_oni() -> Dict[str, Any]:
    url = "https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA CPC Legacy ONI (3-mo Niño 3.4)",
        "source_url": url,
        "season": "SON 2026",
        "value": 2.73,
    }
    try:
        text = fetch_text(url, timeout=12)
        rows = []
        for line in text.splitlines():
            parts = line.split()
            if len(parts) >= 4 and re.match(r"^[A-Z]{3}$", parts[0]) and parts[1].isdigit():
                try:
                    rows.append({"season": f"{parts[0]} {parts[1]}", "value": round2(float(parts[-1]))})
                except ValueError:
                    continue
        if rows:
            out["status"] = "live"
            out["season"] = rows[-1]["season"]
            out["value"] = rows[-1]["value"]
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_noaa_heat() -> Dict[str, Any]:
    url = "https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/ocean/index/heat_content_index.txt"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA CPC Subsurface Heat Content (0-300m)",
        "source_url": url,
        "as_of": "2026-11",
        "eq_180_100w": 2.43,
        "eq_all": 1.67,
        "peak_recent": 3.40,
        "series": [],
    }
    try:
        text = fetch_text(url, timeout=12)
        rows = []
        for line in text.splitlines():
            parts = line.split()
            if len(parts) >= 5 and parts[0].isdigit() and parts[1].isdigit():
                yr, mo = int(parts[0]), int(parts[1])
                try:
                    c1, c2, c3 = float(parts[2]), float(parts[3]), float(parts[4])
                except ValueError:
                    continue
                if abs(c2) > 20:
                    continue
                rows.append({
                    "date": f"{yr}-{mo:02d}",
                    "eq_all": round2(c1),
                    "eq_180_100w": round2(c2),
                    "eq_160e_80w": round2(c3),
                })
        if rows:
            recent = rows[-18:]
            out["status"] = "live"
            out["as_of"] = recent[-1]["date"]
            out["eq_all"] = recent[-1]["eq_all"]
            out["eq_180_100w"] = recent[-1]["eq_180_100w"]
            out["peak_recent"] = max(r["eq_180_100w"] for r in recent[-8:])
            out["series"] = recent
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_noaa_mei() -> Dict[str, Any]:
    url = "https://psl.noaa.gov/enso/mei/data/meiv2.data"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA PSL MEI.v2 (Multivariate ENSO)",
        "source_url": url,
        "as_of": "2026-11",
        "value": 2.63,
    }
    seasons = ["DJ", "JF", "FM", "MA", "AM", "MJ", "JJ", "JA", "AS", "SO", "ON", "ND"]
    try:
        text = fetch_text(url, timeout=12)
        latest = None
        for line in text.splitlines():
            parts = line.split()
            if len(parts) == 13 and parts[0].isdigit():
                yr = int(parts[0])
                for idx, tok in enumerate(parts[1:]):
                    v = float(tok)
                    if v > -90:
                        latest = (f"{yr} {seasons[idx]}", round2(v))
        if latest:
            out["status"] = "live"
            out["as_of"] = latest[0]
            out["value"] = latest[1]
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_noaa_soi() -> Dict[str, Any]:
    url = "https://www.cpc.ncep.noaa.gov/data/indices/soi"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA CPC Standardized SOI",
        "source_url": url,
        "as_of": "2026-11",
        "value": -1.9,
        "recent_4m": [-1.8, -3.3, -1.7, -1.9],
    }
    try:
        text = fetch_text(url, timeout=12)
        # First block is ANOMALY, second block is STANDARDIZED DATA
        blocks = re.split(r"STANDARDIZED\s+DATA", text, flags=re.I)
        target = blocks[1] if len(blocks) > 1 else blocks[0]
        vals = []
        for line in target.splitlines():
            m = re.match(r"^\s*(\d{4})(.+)$", line)
            if not m:
                continue
            yr = int(m.group(1))
            if yr < 2024 or yr > 2030:
                continue
            # Fixed width 6 chars per month
            rest = m.group(2)
            nums = re.findall(r"-?\d+\.\d", rest)
            for mo_idx, n in enumerate(nums[:12], 1):
                v = float(n)
                if v > -90:
                    vals.append((f"{yr}-{mo_idx:02d}", round2(v)))
        if vals:
            out["status"] = "live"
            out["as_of"] = vals[-1][0]
            out["value"] = vals[-1][1]
            out["recent_4m"] = [v[1] for v in vals[-4:]]
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_ncei_pdo() -> Dict[str, Any]:
    url = "https://www.ncei.noaa.gov/pub/data/cmb/ersst/v5/index/ersst.v5.pdo.dat"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA NCEI PDO (ERSSTv5)",
        "source_url": url,
        "as_of": "2026-11",
        "value": -1.55,
    }
    try:
        text = fetch_text(url, timeout=12)
        latest = None
        for line in text.splitlines():
            parts = line.split()
            if len(parts) == 13 and parts[0].isdigit():
                yr = int(parts[0])
                for mo, tok in enumerate(parts[1:], 1):
                    v = float(tok)
                    if v < 50:
                        latest = (f"{yr}-{mo:02d}", round2(v))
        if latest:
            out["status"] = "live"
            out["as_of"] = latest[0]
            out["value"] = latest[1]
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_noaa_enso_disc() -> Dict[str, Any]:
    url = "https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA CPC ENSO Diagnostic Discussion",
        "source_url": url,
        "date": "2026-12-10",
        "alert_status": "El Niño Advisory",
        "synopsis": (
            "A strong-to-very strong El Niño is likely through January-March 2027 (>81% chance), "
            "before weakening through Northern Hemisphere spring (AMJ neutral ~58%) and transitioning "
            "toward La Niña by JAS 2027 (~51% chance)."
        ),
        "jfm_strong_prob": 81,
        "amj_neutral_prob": 58,
        "jas_lanina_prob": 51,
    }
    try:
        raw = fetch_text(url, timeout=12)
        clean = html.unescape(re.sub(r"<[^>]+>", " ", raw))
        clean = re.sub(r"\s+", " ", clean)
        m_date = re.search(r"(\d{1,2}\s+[A-Z][a-z]+\s+20\d{2})\s+ENSO Alert System", clean)
        if m_date:
            try:
                out["date"] = dt.datetime.strptime(m_date.group(1), "%d %B %Y").strftime("%Y-%m-%d")
            except ValueError:
                out["date"] = m_date.group(1)
        m_stat = re.search(r"ENSO Alert System Status:\s*([^\.]+?)\s+Synopsis:", clean)
        if m_stat:
            out["alert_status"] = m_stat.group(1).strip()
        m_syn = re.search(r"Synopsis:\s*(.+?)(?:During\s+[A-Z][a-z]+,|Forecaster|Click to)", clean)
        if m_syn:
            syn = m_syn.group(1).strip()
            if len(syn) > 40:
                out["synopsis"] = syn[:420]
        # Extract dynamic probabilities if mentioned
        m_jfm = re.search(r"(\d{2})%\s*chance.*?(?:January-March|strong)", clean, re.I)
        if m_jfm:
            out["jfm_strong_prob"] = int(m_jfm.group(1))
        m_ln = re.search(r"La Niña.*?(?:chance|probability)[^\d]{0,30}(\d{2})%", clean, re.I)
        if m_ln:
            out["jas_lanina_prob"] = int(m_ln.group(1))
        out["status"] = "live"
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_bom_enso() -> Dict[str, Any]:
    url = "https://www.bom.gov.au/climate/enso/"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "Australian BoM Climate Driver Update",
        "source_url": url,
        "as_of": "2026-12-20",
        "bom_nino34_rel": 2.90,
        "iod": 0.26,
        "iod_status": "中性回落 (10月峰 +0.88°C)",
        "soi_30d": -9.9,
        "headline": "El Niño active at strong peak; positive IOD weakening to neutral.",
    }
    try:
        raw = fetch_text(url, timeout=14)
        clean = html.unescape(re.sub(r"<[^>]+>", " ", raw))
        clean = re.sub(r"\s+", " ", clean)
        m_date = re.search(r"Issued\s+(\d{1,2}\s+[A-Z][a-z]+\s+20\d{2})", clean)
        if m_date:
            try:
                out["as_of"] = dt.datetime.strptime(m_date.group(1), "%d %B %Y").strftime("%Y-%m-%d")
            except ValueError:
                out["as_of"] = m_date.group(1)
        m_iod = re.search(r"(?:DMI|IOD)[^0-9+\-]{0,40}([+\-]?\d+\.\d+)\s*°?C", clean)
        if m_iod:
            val = float(m_iod.group(1))
            if -3.0 <= val <= 3.0:
                out["iod"] = round2(val)
                out["iod_status"] = "正相位放大中" if val >= 0.4 else ("负相位" if val <= -0.4 else "中性回落 (10月峰 +0.88°C)")
        m_soi = re.search(r"30-day\s+SOI[^0-9+\-]{0,35}([+\-]?\d+\.\d+)", clean, re.I)
        if m_soi:
            val = float(m_soi.group(1))
            if -40 <= val <= 40:
                out["soi_30d"] = round1(val)
        m_n34 = re.search(r"NINO3\.4[^0-9+\-]{0,40}([+\-]?\d+\.\d+)\s*°?C", clean, re.I)
        if m_n34:
            val = float(m_n34.group(1))
            if -4.0 <= val <= 5.0:
                out["bom_nino34_rel"] = round2(val)
        out["status"] = "live"
    except Exception as e:
        out["error"] = str(e)
    return out


def parse_noaa_memphis() -> Dict[str, Any]:
    url = "https://api.water.noaa.gov/nwps/v1/gauges/MEMT1"
    out: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "NOAA NWPS Mississippi River (Memphis)",
        "source_url": "https://water.noaa.gov/gauges/memt1",
        "stage_ft": 11.91,
        "flow_kcfs": 514,
        "flood_category": "no_flooding",
        "as_of": "2026-12-22",
    }
    try:
        j = fetch_json(url, timeout=12)
        obs = j.get("status", {}).get("observed", {})
        if obs.get("primary") is not None:
            out.update({
                "status": "live",
                "stage_ft": round2(float(obs["primary"])),
                "flow_kcfs": round1(float(obs.get("secondary") or 0)),
                "flood_category": obs.get("floodCategory", "no_flooding"),
                "as_of": str(obs.get("validTime", ""))[:10] or out["as_of"],
            })
    except Exception as e:
        out["error"] = str(e)
    return out


# ---------------------------------------------------------------------------
# 2. CFTC DISAGGREGATED COT (ISO-WEEK DEDUP FOR TWICE-WEEKLY RELEASES)
# ---------------------------------------------------------------------------

CFTC_MARKETS = {
    "corn": ("002602", "CBOT 玉米"),
    "soybeans": ("005602", "CBOT 大豆"),
    "soybean_oil": ("007601", "CBOT 豆油 (棕榈油替代代理)"),
    "wheat": ("001602", "CBOT SRW 小麦"),
    "rice": ("039601", "CBOT 糙米"),
    "sugar": ("080732", "ICE #11 原糖"),
    "cocoa": ("073732", "ICE 纽约可可"),
    "arabica": ("083731", "ICE 阿拉比卡咖啡"),
    "cotton": ("033661", "ICE #2 棉花"),
}


def fetch_cftc_cot() -> Dict[str, Any]:
    """
    Fetches 3.2 years of CFTC Disaggregated Futures+Options Combined reports.
    Applies strict ISO-week deduplication (latest report per ISO calendar week)
    to prevent window compression after the 2026-12-16 twice-weekly CFTC change.
    """
    codes = ",".join(f"'{v[0]}'" for v in CFTC_MARKETS.values())
    since = (utc_now() - dt.timedelta(days=1150)).strftime("%Y-%m-%d")
    params = urllib.parse.urlencode({
        "$select": (
            "cftc_contract_market_code,report_date_as_yyyy_mm_dd,"
            "m_money_positions_long_all,m_money_positions_short_all,"
            "prod_merc_positions_long,prod_merc_positions_short,open_interest_all"
        ),
        "$where": f"cftc_contract_market_code in({codes}) AND report_date_as_yyyy_mm_dd >= '{since}'",
        "$order": "report_date_as_yyyy_mm_dd ASC",
        "$limit": "5000",
    })
    url = f"https://publicreporting.cftc.gov/resource/kh3c-gbw2.json?{params}"
    result: Dict[str, Any] = {
        "status": "fallback",
        "source_name": "CFTC Disaggregated COT (ISO自然周去重·适配一周双更)",
        "source_url": "https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm",
        "as_of": "2026-12-16",
        "items": {},
    }
    try:
        rows = fetch_json(url, timeout=18)
        by_code: Dict[str, List[Dict[str, Any]]] = {}
        for r in rows:
            code = r.get("cftc_contract_market_code")
            d_str = str(r.get("report_date_as_yyyy_mm_dd", ""))[:10]
            if not code or len(d_str) != 10:
                continue
            mm_long = int(float(r.get("m_money_positions_long_all") or 0))
            mm_short = int(float(r.get("m_money_positions_short_all") or 0))
            oi = int(float(r.get("open_interest_all") or 0))
            by_code.setdefault(code, []).append({
                "date": d_str,
                "mm_net": mm_long - mm_short,
                "mm_long": mm_long,
                "mm_short": mm_short,
                "oi": oi,
            })

        code_to_key = {v[0]: k for k, v in CFTC_MARKETS.items()}
        max_date = ""
        for code, series in by_code.items():
            key = code_to_key.get(code)
            if not key:
                continue
            # Sort ascending by date
            series.sort(key=lambda x: x["date"])
            # ISO week dedup: keep latest report within each (iso_year, iso_week)
            iso_map: Dict[Tuple[int, int], Dict[str, Any]] = {}
            for pt in series:
                d_obj = dt.date.fromisoformat(pt["date"])
                iso_key = (d_obj.isocalendar()[0], d_obj.isocalendar()[1])
                iso_map[iso_key] = pt
            weekly = [iso_map[k] for k in sorted(iso_map.keys())]
            latest = series[-1]  # freshest report (including mid-week release)
            if latest["date"] > max_date:
                max_date = latest["date"]
            prev_wk = weekly[-2] if len(weekly) >= 2 else latest
            pool_52 = [x["mm_net"] for x in weekly[-52:]]
            pool_156 = [x["mm_net"] for x in weekly[-156:]]

            def pct_rank(val: int, pool: List[int]) -> float:
                if len(pool) < 2:
                    return 50.0
                lo, hi = min(pool), max(pool)
                if hi == lo:
                    return 50.0
                return round1(clamp((val - lo) / (hi - lo) * 100.0))

            p52 = pct_rank(latest["mm_net"], pool_52)
            p156 = pct_rank(latest["mm_net"], pool_156)
            result["items"][key] = {
                "code": code,
                "label": CFTC_MARKETS[key][1],
                "date": latest["date"],
                "mm_net": latest["mm_net"],
                "wow_change": latest["mm_net"] - prev_wk["mm_net"],
                "oi": latest["oi"],
                "pct_52w": p52,
                "pct_3y": p156,
                "iso_weeks_count": len(pool_156),
            }
        if result["items"]:
            result["status"] = "live"
            result["as_of"] = max_date
    except Exception as e:
        result["error"] = str(e)
    return result


# ---------------------------------------------------------------------------
# 3. MARKET QUOTES: YAHOO FINANCE (FUTURES / ETF / FX) + SINA CHINA FUTURES
# ---------------------------------------------------------------------------

YF_SYMBOLS = {
    "brent": ("BZ=F", "布伦特原油", "USD/bbl"),
    "wti": ("CL=F", "WTI 原油", "USD/bbl"),
    "corn": ("ZC=F", "CBOT 玉米", "USc/bu"),
    "soybeans": ("ZS=F", "CBOT 大豆", "USc/bu"),
    "soybean_oil": ("ZL=F", "CBOT 豆油", "USc/lb"),
    "wheat": ("ZW=F", "CBOT 小麦", "USc/bu"),
    "rice": ("ZR=F", "CBOT 糙米", "USD/cwt"),
    "sugar": ("SB=F", "ICE #11 原糖", "USc/lb"),
    "cocoa": ("CC=F", "ICE 纽约可可", "USD/t"),
    "arabica": ("KC=F", "ICE 阿拉比卡", "USc/lb"),
    "cotton": ("CT=F", "ICE #2 棉花", "USc/lb"),
    "dba": ("DBA", "Invesco 农产品ETF", "USD"),
    "moo": ("MOO", "VanEck 全球农业股ETF", "USD"),
    "cane": ("CANE", "Teucrium 白糖ETF", "USD"),
    "etf_corn": ("CORN", "Teucrium 玉米ETF", "USD"),
    "soyb": ("SOYB", "Teucrium 大豆ETF", "USD"),
    "weat": ("WEAT", "Teucrium 小麦ETF", "USD"),
    "usdbrl": ("USDBRL=X", "美元/巴西雷亚尔", "BRL"),
    "usdmyr": ("USDMYR=X", "美元/马币林吉特", "MYR"),
    "usdcny": ("USDCNY=X", "美元/人民币", "CNY"),
    "dxy": ("DX-Y.NYB", "美元指数 DXY", "pts"),
}

YF_FALLBACKS = {
    "brent": {"price": 91.81, "yoy_pct": 47.2, "chg_1m_pct": 4.2, "pct_52w": 68.0},
    "wti": {"price": 82.77, "yoy_pct": 41.8, "chg_1m_pct": 3.5, "pct_52w": 64.0},
    "corn": {"price": 445.0, "yoy_pct": -0.5, "chg_1m_pct": -1.2, "pct_52w": 22.0},
    "soybeans": {"price": 1288.0, "yoy_pct": 22.5, "chg_1m_pct": 3.1, "pct_52w": 78.0},
    "soybean_oil": {"price": 46.2, "yoy_pct": 8.4, "chg_1m_pct": 2.1, "pct_52w": 55.0},
    "wheat": {"price": 558.0, "yoy_pct": 7.8, "chg_1m_pct": -2.4, "pct_52w": 28.0},
    "rice": {"price": 19.22, "yoy_pct": 95.9, "chg_1m_pct": 6.4, "pct_52w": 91.0},
    "sugar": {"price": 17.54, "yoy_pct": 15.0, "chg_1m_pct": -8.2, "pct_52w": 38.0},
    "cocoa": {"price": 5828.0, "yoy_pct": -2.2, "chg_1m_pct": -6.5, "pct_52w": 36.0},
    "arabica": {"price": 285.94, "yoy_pct": -18.0, "chg_1m_pct": -7.4, "pct_52w": 26.0},
    "cotton": {"price": 89.89, "yoy_pct": 40.4, "chg_1m_pct": 5.8, "pct_52w": 89.0},
    "dba": {"price": 26.85, "yoy_pct": 2.2, "chg_1m_pct": 0.4, "pct_52w": 58.0},
    "moo": {"price": 78.40, "yoy_pct": 12.7, "chg_1m_pct": 1.8, "pct_52w": 72.0},
    "cane": {"price": 10.79, "yoy_pct": 11.2, "chg_1m_pct": -4.6, "pct_52w": 42.0},
    "etf_corn": {"price": 18.90, "yoy_pct": -5.0, "chg_1m_pct": -1.1, "pct_52w": 20.0},
    "soyb": {"price": 26.40, "yoy_pct": 14.5, "chg_1m_pct": 2.2, "pct_52w": 71.0},
    "weat": {"price": 5.15, "yoy_pct": 3.4, "chg_1m_pct": -1.8, "pct_52w": 24.0},
    "usdbrl": {"price": 5.88, "yoy_pct": 4.2, "chg_1m_pct": 1.8, "pct_52w": 62.0},
    "usdmyr": {"price": 4.46, "yoy_pct": 1.5, "chg_1m_pct": 0.6, "pct_52w": 50.0},
    "usdcny": {"price": 7.26, "yoy_pct": 0.4, "chg_1m_pct": 0.2, "pct_52w": 55.0},
    "dxy": {"price": 104.2, "yoy_pct": 1.2, "chg_1m_pct": 0.5, "pct_52w": 58.0},
}


def fetch_yahoo_quotes() -> Dict[str, Any]:
    quotes: Dict[str, Any] = {}
    live_count = 0
    for key, (sym, label, unit) in YF_SYMBOLS.items():
        fb = YF_FALLBACKS[key]
        quotes[key] = {
            "symbol": sym,
            "label": label,
            "unit": unit,
            "price": fb["price"],
            "chg_1d_pct": 0.0,
            "chg_1m_pct": fb["chg_1m_pct"],
            "yoy_pct": fb["yoy_pct"],
            "pct_52w": fb["pct_52w"],
            "as_of": "2026-12-22",
            "status": "fallback",
            "source_url": f"https://finance.yahoo.com/quote/{urllib.parse.quote(sym)}",
        }

    # Primary fast batch collector: Sina Global Futures / US ETFs / FX (zero rate-limit)
    sina_map = {
        "brent": "hf_OIL",
        "wti": "hf_CL",
        "corn": "hf_C",
        "soybeans": "hf_S",
        "soybean_oil": "hf_BO",
        "wheat": "hf_W",
        "cocoa": "hf_CC",
        "arabica": "hf_KC",
        "cotton": "hf_CT",
        "dba": "gb_dba",
        "moo": "gb_moo",
        "cane": "gb_cane",
        "etf_corn": "gb_corn",
        "soyb": "gb_soyb",
        "weat": "gb_weat",
        "usdbrl": "fx_susdbrl",
        "usdmyr": "fx_susdmyr",
        "usdcny": "fx_susdcny",
        "dxy": "DINIW",
    }
    rev_sina = {v: k for k, v in sina_map.items()}
    try:
        url = "https://hq.sinajs.cn/list=" + ",".join(sina_map.values())
        raw = fetch_text(url, timeout=12, extra_headers={"Referer": "https://finance.sina.com.cn"}, encoding="gbk")
        for line in raw.splitlines():
            m = re.match(r'var hq_str_([a-zA-Z0-9_]+)="([^"]*)"', line.strip())
            if not m:
                continue
            scode, payload = m.group(1), m.group(2)
            key = rev_sina.get(scode)
            if not key or not payload:
                continue
            parts = payload.split(",")
            try:
                if scode.startswith("hf_") and len(parts) >= 13:
                    price = float(parts[0])
                    prev_s = float(parts[7] or parts[8] or price)
                    chg1d = round2((price / prev_s - 1.0) * 100.0) if prev_s > 0 else 0.0
                    as_of = parts[12] if len(parts) > 12 and "-" in parts[12] else quotes[key]["as_of"]
                    quotes[key].update({"price": round2(price), "chg_1d_pct": chg1d, "as_of": as_of, "status": "live"})
                    live_count += 1
                elif scode.startswith("gb_") and len(parts) >= 10:
                    price = float(parts[1])
                    chg1d = float(parts[2])
                    as_of = parts[3][:10] if len(parts[3]) >= 10 else quotes[key]["as_of"]
                    hi52 = float(parts[8] or 0)
                    lo52 = float(parts[9] or 0)
                    pct52 = round1(clamp((price - lo52) / (hi52 - lo52) * 100.0)) if hi52 > lo52 > 0 else quotes[key]["pct_52w"]
                    quotes[key].update({"price": round2(price), "chg_1d_pct": round2(chg1d), "pct_52w": pct52, "as_of": as_of, "status": "live"})
                    live_count += 1
                elif (scode.startswith("fx_") or scode == "DINIW") and len(parts) >= 9:
                    price = float(parts[1])
                    prev_c = float(parts[3] or price)
                    chg1d = round2((price / prev_c - 1.0) * 100.0) if prev_c > 0 else 0.0
                    quotes[key].update({"price": round2(price) if scode == "DINIW" else round(price, 4), "chg_1d_pct": chg1d, "as_of": utc_now().strftime("%Y-%m-%d"), "status": "live"})
                    live_count += 1
            except Exception:
                continue
    except Exception:
        pass

    # Secondary Yahoo Finance query for remaining fallback symbols (e.g. SB=F Sugar, ZR=F Rice)
    for key, entry in quotes.items():
        if entry["status"] == "live":
            continue
        sym = entry["symbol"]
        try:
            url = f"https://query2.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(sym)}?range=1y&interval=1d"
            j = fetch_json(url, timeout=8)
            res = j["chart"]["result"][0]
            meta = res["meta"]
            closes = [c for c in res["indicators"]["quote"][0].get("close", []) if c is not None]
            price = meta.get("regularMarketPrice") or (closes[-1] if closes else None)
            if price is not None and closes:
                price = float(price)
                prev_close = float(closes[-2]) if len(closes) >= 2 else price
                close_1m = float(closes[-22]) if len(closes) >= 22 else float(closes[0])
                close_1y = float(closes[0])
                lo52, hi52 = min(closes), max(closes)
                pct52 = round1((price - lo52) / (hi52 - lo52) * 100.0) if hi52 > lo52 else 50.0
                ts = meta.get("regularMarketTime")
                as_of = dt.datetime.fromtimestamp(ts, tz=dt.timezone.utc).strftime("%Y-%m-%d") if ts else entry["as_of"]
                entry.update({
                    "price": round2(price),
                    "chg_1d_pct": round2((price / prev_close - 1.0) * 100.0) if prev_close else 0.0,
                    "chg_1m_pct": round2((price / close_1m - 1.0) * 100.0) if close_1m else 0.0,
                    "yoy_pct": round2((price / close_1y - 1.0) * 100.0) if close_1y else 0.0,
                    "pct_52w": pct52,
                    "as_of": as_of,
                    "status": "live",
                })
                live_count += 1
        except Exception as e:
            entry["error"] = str(e)
    return {"live_count": live_count, "total": len(YF_SYMBOLS), "items": quotes}


def fetch_china_futures() -> Dict[str, Any]:
    codes = {
        "P0": ("棕榈油连续", "DCE 大商所", 8920.0),
        "RU0": ("天然橡胶连续", "SHFE 上期所", 19850.0),
        "NR0": ("20号胶连续", "INE 能源中心", 17495.0),
        "SR0": ("白糖连续", "CZCE 郑商所", 5137.0),
        "C0": ("玉米连续", "DCE 大商所", 2195.0),
    }
    url = "https://hq.sinajs.cn/list=" + ",".join(f"nf_{c}" for c in codes)
    items: Dict[str, Any] = {}
    live_count = 0
    for code, (name, exch, fb_price) in codes.items():
        items[code] = {
            "code": code,
            "name": name,
            "exchange": exch,
            "price": fb_price,
            "chg_pct": 0.0,
            "unit": "CNY/吨",
            "status": "fallback",
            "source_url": f"https://finance.sina.com.cn/futures/quotes/{code}.shtml",
        }
    try:
        raw = fetch_text(url, timeout=10, extra_headers={"Referer": "https://finance.sina.com.cn"}, encoding="gbk")
        for line in raw.splitlines():
            m = re.match(r'var hq_str_nf_([A-Z0-9]+)="([^"]*)"', line.strip())
            if not m:
                continue
            code, payload = m.group(1), m.group(2)
            if code not in items or not payload:
                continue
            parts = payload.split(",")
            # Sina futures format: [0]name, [2]open, [3]high, [4]low, [8]latest, [10]prev_settle
            if len(parts) > 10:
                latest = float(parts[8] or 0)
                prev_settle = float(parts[10] or parts[5] or 0)
                if latest > 0:
                    chg = round2((latest / prev_settle - 1.0) * 100.0) if prev_settle > 0 else 0.0
                    items[code].update({
                        "price": round1(latest),
                        "chg_pct": chg,
                        "date": parts[17] if len(parts) > 17 and parts[17] else "2026-12-22",
                        "status": "live",
                    })
                    live_count += 1
    except Exception as e:
        pass
    return {"live_count": live_count, "items": items}


# ---------------------------------------------------------------------------
# 4. AUTHORITATIVE OBJECTIVE NEWS & OFFICIAL REPORTS COLLECTOR
# ---------------------------------------------------------------------------

def summarize_headline_zh(title: str, category: str) -> str:
    t = title.lower()
    tags = []
    if any(k in t for k in ["el nino", "el niño", "la nina", "la niña", "enso", "noaa", "wmo", "pacific", "roni"]):
        tags.append("ENSO/太平洋环流")
    if any(k in t for k in ["palm", "mpob", "indonesia", "malaysia", "biodiesel", "b50"]):
        tags.append("棕榈油/生柴")
    if any(k in t for k in ["cocoa", "ivory coast", "cote d'ivoire", "ghana", "harmattan"]):
        tags.append("可可/西非产区")
    if any(k in t for k in ["sugar", "brazil", "india", "ethanol", "cane"]):
        tags.append("白糖/乙醇政策")
    if any(k in t for k in ["coffee", "robusta", "arabica", "vietnam"]):
        tags.append("咖啡/越南巴西")
    if any(k in t for k in ["rubber", "thailand", "anrpc"]):
        tags.append("天然橡胶")
    if any(k in t for k in ["rice", "monsoon", "wheat", "corn", "soybean", "usda", "wasde"]):
        tags.append("谷物供需/USDA")
    if any(k in t for k in ["panama", "canal", "river", "parana", "mississippi", "shipping", "freight", "fertilizer", "oil", "brent"]):
        tags.append("航运/农资能源")
    if any(k in t for k in ["peru", "anchovy", "fishmeal", "cotton"]):
        tags.append("卫星品种/秘鲁渔业")
    if not tags:
        cat_map = {
            "climate": "全球气象官方监测",
            "supply": "主产区供需动态",
            "logistics": "航运与成本因子",
            "institutional": "国际机构宏观研判",
        }
        tags.append(cat_map.get(category, "客观追踪报道"))
    return " · ".join(tags[:2])


def fetch_bing_rss(query: str, category: str, limit: int = 5) -> List[Dict[str, Any]]:
    url = f"https://www.bing.com/news/search?q={urllib.parse.quote(query)}&format=rss&mkt=en-US"
    items: List[Dict[str, Any]] = []
    try:
        xml_text = fetch_text(url, timeout=10)
        root = ET.fromstring(xml_text)
        for item in root.findall(".//item")[: limit * 2]:
            title = html.unescape((item.findtext("title") or "").strip())
            link = (item.findtext("link") or "").strip()
            desc = html.unescape(re.sub(r"<[^>]+>", "", (item.findtext("description") or "").strip()))
            pub = (item.findtext("pubDate") or "").strip()
            # Extract real URL from Bing redirect if present
            m_real = re.search(r"url=([^&]+)", link)
            if m_real:
                link = urllib.parse.unquote(m_real.group(1))
            src = ""
            for child in item:
                if child.tag.lower().endswith("source") and child.text:
                    src = child.text.strip()
            # Normalize pubDate
            pub_iso = pub[:16]
            try:
                parsed = dt.datetime.strptime(pub[:25], "%a, %d %b %Y %H:%M:%S")
                pub_iso = parsed.strftime("%Y-%m-%d")
            except Exception:
                pass
            if not title or not link:
                continue
            items.append({
                "title": title,
                "zh_tag": summarize_headline_zh(title, category),
                "summary": desc[:180],
                "source": src or "Global News Wire",
                "published": pub_iso,
                "category": category,
                "url": link,
                "live": True,
            })
            if len(items) >= limit:
                break
    except Exception:
        pass
    return items


def fetch_worldbank_news() -> List[Dict[str, Any]]:
    url = "https://search.worldbank.org/api/v2/news?format=json&qterm=El+Nino+commodity+agriculture+food&rows=5"
    items: List[Dict[str, Any]] = []
    try:
        j = fetch_json(url, timeout=10)
        docs = j.get("documents", {})
        for k, doc in docs.items():
            if not isinstance(doc, dict) or not doc.get("title"):
                continue
            title = doc.get("title", {}).get("cdata!", "") if isinstance(doc.get("title"), dict) else str(doc.get("title", ""))
            url_item = doc.get("url", "")
            pub = str(doc.get("lnchdt", ""))[:10]
            descr = doc.get("descr", {}).get("cdata!", "") if isinstance(doc.get("descr"), dict) else str(doc.get("descr", ""))
            descr = re.sub(r"<[^>]+>", "", descr).strip()
            if title and url_item:
                items.append({
                    "title": title.strip(),
                    "zh_tag": "世界银行 · 宏观与商品",
                    "summary": descr[:180],
                    "source": "World Bank Official",
                    "published": pub or "2026-12",
                    "category": "institutional",
                    "url": url_item,
                    "live": True,
                })
    except Exception:
        pass
    return items[:4]


def collect_intelligence_feed(noaa_disc: Dict[str, Any], bom: Dict[str, Any]) -> List[Dict[str, Any]]:
    feed: List[Dict[str, Any]] = []
    # Always pin live official agency diagnostics at top
    feed.append({
        "title": f"NOAA CPC 官方诊断：{noaa_disc.get('alert_status', 'El Niño Advisory')}（2027 Q1 维持强至极强 >{noaa_disc.get('jfm_strong_prob', 81)}%，H2 转拉尼娜 ~{noaa_disc.get('jas_lanina_prob', 51)}%）",
        "zh_tag": "官方气象定调 · NOAA CPC",
        "summary": noaa_disc.get("synopsis", ""),
        "source": "NOAA CPC",
        "published": noaa_disc.get("date", "2026-12-10"),
        "category": "climate",
        "url": noaa_disc["source_url"],
        "live": noaa_disc.get("status") == "live",
        "pinned": True,
    })
    feed.append({
        "title": f"澳大利亚气象局 BoM 气候驱动因子：周度相对 Niño 3.4 {bom.get('bom_nino34_rel', 2.90):+.2f}°C，IOD {bom.get('iod', 0.26):+.2f}°C（{bom.get('iod_status')}）",
        "zh_tag": "官方气象定调 · 澳大利亚 BoM",
        "summary": f"30日 SOI 报 {bom.get('soi_30d', -9.9)}，正 IOD 临近收尾回归中性，但 2026 H2 东南亚干旱生理账单将在 2027 滞后释放。",
        "source": "Australian BoM",
        "published": bom.get("as_of", "2026-12-20"),
        "category": "climate",
        "url": bom["source_url"],
        "live": bom.get("status") == "live",
        "pinned": True,
    })

    # Live RSS + World Bank API
    feed.extend(fetch_bing_rss("NOAA OR WMO El Nino La Nina forecast 2027", "climate", limit=4))
    feed.extend(fetch_bing_rss("palm oil MPOB OR cocoa Ivory Coast OR sugar India Brazil El Nino", "supply", limit=5))
    feed.extend(fetch_bing_rss("Panama Canal drought OR Parana river OR fertilizer DAP OR crude oil biofuel", "logistics", limit=4))
    feed.extend(fetch_bing_rss("USDA WASDE OR FAO food price OR agricultural commodities outlook 2027", "institutional", limit=4))
    feed.extend(fetch_worldbank_news())

    # Deduplicate by normalized title
    seen = set()
    deduped = []
    for item in feed:
        key = re.sub(r"[^a-z0-9\u4e00-\u9fff]", "", item["title"].lower())[:48]
        if key in seen:
            continue
        seen.add(key)
        deduped.append(item)

    # Guarantee curated baseline institutional anchors if live RSS returned sparse results
    if len(deduped) < 6:
        deduped.extend([
            {
                "title": "USDA WASDE-678（2026年12月）：全球玉米库消比降至21.5%十一年新低，稻米期末库存单月大砍290万吨",
                "zh_tag": "官方平衡表 · USDA",
                "summary": "2026/27全球棕榈油产量下修3.1%至7,892万吨、期末库存滑向九年低位；澳洲冬作因近海暖水上调13%令小麦维持34.1%高库消比。",
                "source": "USDA WAOB",
                "published": "2026-12-10",
                "category": "supply",
                "url": "https://www.usda.gov/oce/commodity/wasde",
                "live": False,
            },
            {
                "title": "摩根大通大宗商品展望（Tracey Allen）：农产品风险溢价抢跑回调造就2027 H1罕见左侧赔率",
                "zh_tag": "机构观点 · J.P. Morgan",
                "summary": "看涨2027马来棕榈油期货均价至5,100 MYR/t（Q4 5,500），预计2026/27全球食糖缺口-730万吨、全球玉米现2003/04以来最大缺口。",
                "source": "J.P. Morgan Research",
                "published": "2026-12-17",
                "category": "institutional",
                "url": "https://www.jpmorgan.com/insights/global-research/commodities",
                "live": False,
            },
            {
                "title": "巴拿马运河管理局 ACP：12月27日起新巴拿马型船吃水下调至49英尺；阿根廷INA警示巴拉那河洪峰",
                "zh_tag": "三大航运咽喉 · ACP / INA",
                "summary": "加通湖11月降水创纪录偏低触发旱季限水；同时巴西南部强降雨推高罗萨里奥港水位至5.0m，预计1月底逼近5.30m疏散警戒线。",
                "source": "ACP / Argentina INA",
                "published": "2026-12-20",
                "category": "logistics",
                "url": "https://pancanal.com/en/maritime-services/advisories-to-shipping/",
                "live": False,
            },
        ])
    # Translate English headlines & summaries to crisp Chinese while keeping original English for verification
    for item in deduped[:24]:
        orig_title = item.get("title", "")
        orig_sum = item.get("summary", "")
        if not is_mostly_chinese(orig_title):
            item["title_en"] = orig_title
            item["title"] = translate_to_zh(orig_title)
        if orig_sum and not is_mostly_chinese(orig_sum):
            item["summary"] = translate_to_zh(orig_sum)
    return deduped[:24]


# ---------------------------------------------------------------------------
# 5. AEIT COMMODITY UNIVERSE & LIVE QUANTITATIVE ENGINE
# ---------------------------------------------------------------------------

COMMODITY_CATALOG: List[Dict[str, Any]] = [
    {
        "id": "palm_oil",
        "name": "棕榈油",
        "en_name": "Palm Oil",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 95.0, "s_pheno": 92.0, "s_fund": 86.0, "s_mkt": 52.0, "delta_fund": 1},
        "lag_quarters": "4–5季度（9–16个月花序流产峰）",
        "direction_elnino": 1,
        "cftc_proxy": "soybean_oil",
        "yf_proxy": "soybean_oil",
        "cn_future": "P0",
        "benchmark_price_str": "BMD 4,727 MYR/t (+17% YoY) · 马来现货 4,295",
        "cftc_note": "替代油脂美豆油基金净空（35%分位）",
        "bull_thesis": "2026 H2印尼/马来旱情触发花序流产将在2027 Q2–Q4集中减产；印尼B50生柴硬推内需+11%，出口锐减14%–20%；USDA看全球库存降至九年低位1,368万吨，摩根大通看2027 Q4至5,500 MYR/t。",
        "bear_debate": "MPOB 11月库存暂处370.1万吨高位（高于5年均值65%）压制即期现货；若布油有效跌破70美元或印尼暂缓B50则逻辑削弱。",
        "hist_perf": "1965–2015 6/7次涨（中位+33%）；2015/16 +35.4%（滞后+5Q）；2023/24 +40.3%（滞后+4Q）",
        "tools_us": "BMD毛棕榈油期货 / CBOT豆油替代（注：DBA不含棕榈油）",
        "tools_cn": "大商所棕榈油 P2705/P2709（进口依存度~100%，传导最纯正）",
        "scenarios": {"baseline": [83.0, 86.0, 88.5], "bull": [83.0, 90.0, 94.0], "bear": [83.0, 74.0, 68.0]},
        "source_url": "https://bepi.mpob.gov.my/",
        "source_label": "MPOB / USDA Oilseeds",
    },
    {
        "id": "sugar",
        "name": "白糖",
        "en_name": "Raw Sugar #11",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 88.0, "s_pheno": 84.0, "s_fund": 86.0, "s_mkt": 54.0, "delta_fund": 1},
        "lag_quarters": "2–3季度（宿根甘蔗跨榨季受损）",
        "direction_elnino": 1,
        "cftc_proxy": "sugar",
        "yf_proxy": "sugar",
        "cn_future": "SR0",
        "benchmark_price_str": "ICE #11 17.54 c/lb (+15% YoY · 实际价24%分位)",
        "cftc_note": "基金4周减仓5.6万手，拥挤度回落",
        "bull_thesis": "USDA看全球产量降5%至1.781亿吨、库存大降12%；摩根大通看缺口-730万吨；印度暂停乙醇分流并罕见放开至2027.7.31无限制免税进口原糖（缺口130–180万吨）；巴西E32乙醇平价锁死下限。",
        "bear_debate": "ISO/Hedgepoint仅看-20至-70万吨温和缺口，理由为泰国产量上修及20大买家缩减采购；中国国产糖增至1,340万吨，郑糖与外盘高度割裂，严禁用郑糖替代外盘做多！",
        "hist_perf": "1965–2015 4/7次涨（中位+19.2%）；2015/16 +66.7%（滞后+3Q）；2023/24受巴西丰产提前见顶",
        "tools_us": "ICE #11 原糖期货 / 美股 CANE ETF（分散持有May/Jul/Mar合约，费率2.80%发K-1）",
        "tools_cn": "避坑警示：郑商所白糖 SR 与国际原糖严重背离，禁盲目重仓抄底郑糖",
        "scenarios": {"baseline": [79.6, 83.5, 76.0], "bull": [79.6, 88.0, 91.0], "bear": [79.6, 66.0, 56.0]},
        "source_url": "https://apps.fas.usda.gov/psdonline/circulars/sugar.pdf",
        "source_label": "USDA Sugar / UNICA / CFTC",
    },
    {
        "id": "cocoa",
        "name": "可可",
        "en_name": "Cocoa",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 84.0, "s_pheno": 86.0, "s_fund": 68.0, "s_mkt": 38.0, "delta_fund": 1},
        "lag_quarters": "2–5季度（西非哈马丹干热风+厄瓜多尔洪涝）",
        "direction_elnino": 1,
        "cftc_proxy": "cocoa",
        "yf_proxy": "cocoa",
        "cn_future": None,
        "benchmark_price_str": "ICE NY 5,828 USD/t (-2.2% YoY)",
        "cftc_note": "基金深度净空，3年7–9%极度悲观分位",
        "bull_thesis": "极致不对称轧空结构：科特迪瓦受高温+哈马丹干热风袭击，港口到港量同比骤降-47%并暂停出口销售；厄瓜多尔洪涝爆发真菌病减产7–10%；StoneX看全球由+55万t过剩翻转为-6.4万t缺口，Q3亚洲研磨量+29%。",
        "bear_debate": "2025/26历史高过剩将期初库研比拉回37.0%，叠加2027年初GSCI/BCOM指数削减可可权重，短期难重演2024年12,931美元极端逼仓，以波段空头回补为主。",
        "hist_perf": "2015/16 +13.0%（高库研比封顶）；2023/24 +217.6%（低库存叠加病害滞后+5Q）",
        "tools_us": "ICE 纽约/伦敦可可期货（或美股账户小仓位配置DBA含~5%敞口）",
        "tools_cn": "国内无直接上市期货，仅限国际商品账户操作",
        "scenarios": {"baseline": [70.5, 78.5, 71.0], "bull": [70.5, 84.0, 82.0], "bear": [70.5, 58.0, 50.0]},
        "source_url": "https://www.icco.org/",
        "source_label": "ICCO / CFTC / Ivory Coast Arrivals",
    },
    {
        "id": "robusta",
        "name": "罗布斯塔咖啡",
        "en_name": "Robusta Coffee",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 86.0, "s_pheno": 82.0, "s_fund": 66.0, "s_mkt": 40.0, "delta_fund": 1},
        "lag_quarters": "精确5季度（越南中部高地旱情滞后）",
        "direction_elnino": 1,
        "cftc_proxy": "arabica",
        "yf_proxy": None,
        "cn_future": None,
        "benchmark_price_str": "世行11月 3.32 USD/kg (-30% YoY · 48%分位)",
        "cftc_note": "新豆集中上市砸出深坑，安全边际高",
        "bull_thesis": "USDA总增产全由阿拉比卡贡献，全球罗布斯塔实际逆势减产-1.2%至8,380万袋，全球咖啡库消比仍紧绷在14.2%；越南农业部预警中部高地（占全球40%+）冬春干旱，前两轮均在海洋峰值后第5季大涨。",
        "bear_debate": "2026/27巴西阿拉比卡创纪录7,250万袋（+15%）压制整个咖啡板块情绪，短期反弹需等待2027 Q1越南花期旱情坐实。",
        "hist_perf": "2015/16 +43.0%（滞后+5Q）；2023/24 +107.4%（滞后+5Q）",
        "tools_us": "ICE 伦敦罗布斯塔期货 / 跨品种「多罗布斯塔 / 空阿拉比卡」",
        "tools_cn": "国内无直接上市期货，可跟踪伦敦罗豆与美盘价差",
        "scenarios": {"baseline": [69.8, 76.0, 79.0], "bull": [69.8, 82.0, 87.0], "bear": [69.8, 60.0, 54.0]},
        "source_url": "https://apps.fas.usda.gov/psdonline/circulars/coffee.pdf",
        "source_label": "USDA Coffee / World Bank Pink Sheet",
    },
    {
        "id": "rubber",
        "name": "天然橡胶",
        "en_name": "Natural Rubber",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 92.0, "s_pheno": 90.0, "s_fund": 82.0, "s_mkt": 74.0, "delta_fund": 1},
        "lag_quarters": "4–5季度（旱情+Q1落叶停割期+落叶病）",
        "direction_elnino": 1,
        "cftc_proxy": None,
        "yf_proxy": "brent",
        "cn_future": "RU0",
        "benchmark_price_str": "SGX TSR20 255.7 c/kg (+45% YoY · 68%分位)",
        "cftc_note": "盘面已显性上涨，预期差收窄至+13.6°C",
        "bull_thesis": "环太平洋产国占全球94%供应；ANRPC累计下调2026全球产量29.5万吨形成31.7万吨年度缺口；2027 Q1进入泰越印停割期，叠加91.8美元布油抬高合成胶成本底线。",
        "bear_debate": "价格同比已涨45%至68%历史分位，年末轮胎厂需求偏弱，策略宜回调低吸而非高位追多；严防A股海南橡胶等权益股“期货涨、股票跌”陷阱。",
        "hist_perf": "滞后弹性之王：2015/16 TSR20 +84.3% / RSS3 +101.6%（+5Q）；2023/24 +47.8% / +61.6%（+4Q）",
        "tools_us": "SGX SICOM TSR20 期货（注：美股DBA不含天然橡胶）",
        "tools_cn": "上期所沪胶 RU2705 / 能源中心20号胶 NR（进口依存度>80%，直连国际周期）",
        "scenarios": {"baseline": [84.9, 87.5, 81.0], "bull": [84.9, 90.0, 92.0], "bear": [84.9, 72.0, 64.0]},
        "source_url": "https://www.anrpc.org/",
        "source_label": "ANRPC / SGX / SHFE",
    },
    {
        "id": "rice",
        "name": "大米",
        "en_name": "Rice",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 90.0, "s_pheno": 88.0, "s_fund": 80.0, "s_mkt": 78.0, "delta_fund": 1},
        "lag_quarters": "1–2季度（传导最快，对印度出口政策高度敏感）",
        "direction_elnino": 1,
        "cftc_proxy": "rice",
        "yf_proxy": "rice",
        "cn_future": None,
        "benchmark_price_str": "泰5% 512 USD/t (+39%) · CBOT糙米 19.22 (+96%)",
        "cftc_note": "高位政策溢价区，预期差收窄至+7.6°C",
        "bull_thesis": "印度遭遇2015年来最弱季风，冬稻播面大降-17.56%，食品通胀飙至9.04%；USDA 12月单月大砍全球期末库存290万吨至1.969亿吨，美稻产量创1993/94来新低；存在印度重启出口禁令尾部风险。",
        "bear_debate": "盘面已极度计价，一旦2027 H2拉尼娜确认改善南亚季风，高位政策溢价极易快速回吐（2024Q1大米衰竭预警后一年暴跌-29.4%）。",
        "hist_perf": "2015/16 +14.9%（滞后+2Q）；2023/24 +24.4%（滞后+1Q，随后-29.4%回撤）",
        "tools_us": "CBOT 糙米期货（流动性偏薄，注意止盈纪律）",
        "tools_cn": "国内主粮政策托底稳价，不宜作为国内期货进攻主线",
        "scenarios": {"baseline": [84.1, 86.5, 72.0], "bull": [84.1, 90.5, 93.0], "bear": [84.1, 68.0, 52.0]},
        "source_url": "https://www.ers.usda.gov/publications/?topicId=14820",
        "source_label": "USDA Rice Outlook / FAO / CFTC",
    },
    {
        "id": "arabica",
        "name": "阿拉比卡咖啡",
        "en_name": "Arabica Coffee",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 56.0, "s_pheno": 58.0, "s_fund": 52.0, "s_mkt": 36.0, "delta_fund": 0},
        "lag_quarters": "下半年随拉尼娜与27/28巴西小年补涨",
        "direction_elnino": 0,
        "cftc_proxy": "arabica",
        "yf_proxy": "arabica",
        "cn_future": None,
        "benchmark_price_str": "ICE Coffee C 285.9 c/lb (-18% YoY)",
        "cftc_note": "CFTC基金多头触及3年0%分位冰点，但现货仍贴水",
        "bull_thesis": "期货远期曲线仍维持+2.78%现货升水（Backwardation），基金拥挤度归零至3年0%分位；2027/28进入巴西阿拉比卡大小年中的「小年」，下半年具备补涨与拉尼娜联动潜质。",
        "bear_debate": "厄尔尼诺期间巴西主产区米纳斯吉拉斯降水偏宜，2026/27产量创纪录7,250万袋，上半年单边弱于罗布斯塔。",
        "hist_perf": "1965–2015 仅3/7次涨（中位-2.7%）；2023/24受巴西后期旱情与罗豆替代跟涨+107.5%",
        "tools_us": "ICE Coffee C 期货（H1宜作多罗豆/空阿豆对冲空腿，H2观察转多）",
        "tools_cn": "国内无直接上市期货",
        "scenarios": {"baseline": [51.3, 55.0, 63.0], "bull": [51.3, 60.0, 68.0], "bear": [51.3, 45.0, 42.0]},
        "source_url": "https://apps.fas.usda.gov/psdonline/circulars/coffee.pdf",
        "source_label": "USDA Coffee / CFTC",
    },
    {
        "id": "corn",
        "name": "玉米",
        "en_name": "Corn",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 46.0, "s_pheno": 48.0, "s_fund": 64.0, "s_mkt": 26.0, "delta_fund": 1},
        "lag_quarters": "2027 Q1巴西二季玉米播期 → H2拉尼娜主升接棒",
        "direction_elnino": 0,
        "cftc_proxy": "corn",
        "yf_proxy": "corn",
        "cn_future": "C0",
        "benchmark_price_str": "CBOT 445 c/bu (-0.5% YoY · 实际价19%分位)",
        "cftc_note": "CFTC基金极度净空（52周0%分位），轧空火药桶",
        "bull_thesis": "USDA 12月大砍全球产量950万吨，全球库消比跌至21.5%十一年新低（摩根大通看2003/04来最大缺口）；马托格罗索2027年3–5月二季玉米灌浆降水预报仅均值84%；一旦Q1播期受阻或H2转拉尼娜，近20万手净空将触发剧烈轧空。",
        "bear_debate": "美玉米自身期末库存18.58亿蒲式耳偏宽、出口遭下调，短期缺乏单边爆发催化剂，属「H1潜伏、H2接力」品种。",
        "hist_perf": "厄尔尼诺期偏温和（2015/16 +7%，2023/24 -29.6%），真正大行情由次年拉尼娜引爆",
        "tools_us": "CBOT 玉米期货 / 美股 CORN ETF（净费率1.00%）、DBA（玉米权重12.2%）",
        "tools_cn": "大商所玉米 C2705（留待2027春夏结合东北防汛/华北旱情伺机切入）",
        "scenarios": {"baseline": [47.9, 56.0, 68.0], "bull": [47.9, 60.0, 62.0], "bear": [47.9, 44.0, 48.0]},
        "source_url": "https://www.usda.gov/oce/commodity/wasde",
        "source_label": "USDA WASDE / CONAB / CFTC",
    },
    {
        "id": "soybeans",
        "name": "大豆",
        "en_name": "Soybeans",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 38.0, "s_pheno": 42.0, "s_fund": 56.0, "s_mkt": 54.0, "delta_fund": -1},
        "lag_quarters": "H1厄尔尼诺利空单产反增（对冲空腿）→ H2拉尼娜反手做多",
        "direction_elnino": -1,
        "cftc_proxy": "soybeans",
        "yf_proxy": "soybeans",
        "cn_future": None,
        "benchmark_price_str": "CBOT 1,288 c/bu (+22.5% YoY)",
        "cftc_note": "基金净多偏高（3年76%分位），预期差为负 -8.0°C",
        "bull_thesis": "美豆自身库消比处6.5%四年低位；2027 H2若如期转入拉尼娜，阿根廷潘帕斯平原与巴西南部干旱将迅速引爆南美减产交易，接棒下半年多头。",
        "bear_debate": "Nature实证厄尔尼诺反而使全球大豆单产高于趋势+2.1%至+5.4%；CONAB维持巴西创纪录1.816亿吨、全球库消比28.0%偏松，Q1南美巨量新豆上市承压，上半年最宜做「多棕榈油/空大豆」空头腿。",
        "hist_perf": "厄尔尼诺峰值期往往承压（2023/24 12个月下跌-19.8%），拉尼娜期则具极强爆发力",
        "tools_us": "CBOT 大豆期货 / 美股 SOYB ETF（H1作对冲空腿，H2转多）",
        "tools_cn": "进口依存度83.5%，国内豆粕/豆二同步映射美盘",
        "scenarios": {"baseline": [47.6, 44.5, 66.0], "bull": [47.6, 42.0, 45.0], "bear": [47.6, 43.0, 46.0]},
        "source_url": "https://www.gov.br/conab/",
        "source_label": "USDA WASDE / CONAB / CFTC",
    },
    {
        "id": "wheat",
        "name": "小麦",
        "en_name": "Wheat (SRW)",
        "tier": "core",
        "weight": 0.10,
        "base": {"s_clim": 50.0, "s_pheno": 44.0, "s_fund": 36.0, "s_mkt": 32.0, "delta_fund": -1},
        "lag_quarters": "产区分散+澳麦意外丰产，维持双低冷区",
        "direction_elnino": 0,
        "cftc_proxy": "wheat",
        "yf_proxy": "wheat",
        "cn_future": None,
        "benchmark_price_str": "CBOT 558 c/bu (+7.8% YoY · 16–22%分位)",
        "cftc_note": "美盘三地基金合计-13.4万手净空",
        "bull_thesis": "绝对价格处历史低分位，巴西小麦减产36.7%、印度冬麦播面降11.25%及中国黄淮海春季干热风构成局部底部支撑。",
        "bear_debate": "2026最大气候意外：澳洲周边暖海提供水汽，ABARES 12月将澳冬作逆势上调+13%至6,890万吨（历史第三高），USDA上调全球期末库存至2.829亿吨（库消比34.1%高度宽松），难走独立牛市。",
        "hist_perf": "1965–2015 中位仅+2%；2023/24 12个月大跌-24.2%",
        "tools_us": "CBOT 小麦期货 / WEAT ETF（暂列冷区观望或对冲空腿）",
        "tools_cn": "国家最低收购价稳盘，非期货弹性品种",
        "scenarios": {"baseline": [40.7, 43.0, 49.0], "bull": [40.7, 48.0, 55.0], "bear": [40.7, 38.0, 36.0]},
        "source_url": "https://www.agriculture.gov.au/abares",
        "source_label": "ABARES / USDA WASDE / CFTC",
    },
    {
        "id": "fishmeal",
        "name": "秘鲁鱼粉",
        "en_name": "Peru Fishmeal",
        "tier": "satellite",
        "weight": 0.0,
        "base": {"s_clim": 98.0, "s_pheno": 96.0, "s_fund": 95.0, "s_mkt": 88.0, "delta_fund": 1},
        "lag_quarters": "几乎零滞后（Niño 1+2 +6.4°C直接引爆）",
        "direction_elnino": 1,
        "cftc_proxy": None,
        "yf_proxy": None,
        "cn_future": None,
        "benchmark_price_str": "超级蒸汽鱼粉逼近 2,500 USD/t (~+79% YoY)",
        "cftc_note": "无标准化期货，现货极端兑现预警",
        "bull_thesis": "破纪录+6.4°C沿岸暖水中断冷水上升流：秘鲁A季仅捕配额25%即紧急封港、B季无望开启，全球鱼粉产量骤降54%，倒逼水产饲料转向浓缩大豆蛋白与南极磷虾粉替代。",
        "bear_debate": "已处94.6°C极端兑现区间，一旦ENFEN解除沿岸极强预警或2027 A季配额超预期回升将面临剧烈均值回归。",
        "hist_perf": "历次东部型超级厄尔尼诺最暴烈同步受灾品种（零滞后）",
        "tools_us": "现货贸易监测 / 水产蛋白替代产业链（大豆浓缩蛋白）",
        "tools_cn": "港口现货价差与水产饲料龙头成本风控指标",
        "scenarios": {"baseline": [94.6, 89.0, 68.0], "bull": [94.6, 95.0, 86.0], "bear": [94.6, 72.0, 50.0]},
        "source_url": "https://enfen.gob.pe/",
        "source_label": "IMARPE / PRODUCE / ENFEN",
    },
    {
        "id": "cotton",
        "name": "棉花",
        "en_name": "Cotton #2",
        "tier": "satellite",
        "weight": 0.0,
        "base": {"s_clim": 82.0, "s_pheno": 80.0, "s_fund": 84.0, "s_mkt": 82.0, "delta_fund": 0},
        "lag_quarters": "高景气但极致拥挤（防踩踏红警标本）",
        "direction_elnino": 1,
        "cftc_proxy": "cotton",
        "yf_proxy": "cotton",
        "cn_future": None,
        "benchmark_price_str": "ICE #2 89.89 c/lb (+40.4% YoY)",
        "cftc_note": "CFTC基金净多 92%分位（全农产品最拥挤！）",
        "bull_thesis": "USDA 12月下调美棉与印棉产量，全球期末库存砍逾280万包，全球库消比降至55.1%（2010/11以来16年最低），ABARES亦看澳洲皮棉减产27%。",
        "bear_debate": "预期差已归零（+0.1°C）！CFTC管理基金净多高达52周第92百分位居全农产品之首，高景气但极致拥挤，短期随时面临获利了结剧烈洗盘，严禁追高加杠杆。",
        "hist_perf": "典型「高实高价」风控标本，用来对照验证AEIT拥挤度预警铁律",
        "tools_us": "ICE #2 棉花期货（仅适合已有底仓移动止盈，严禁新开裸多）",
        "tools_cn": "郑商所棉花 CF 跟随外盘波动，警惕拥挤洗盘",
        "scenarios": {"baseline": [82.1, 78.0, 69.0], "bull": [82.1, 85.0, 84.0], "bear": [82.1, 64.0, 52.0]},
        "source_url": "https://www.usda.gov/oce/commodity/wasde",
        "source_label": "USDA WASDE / CFTC",
    },
]


def classify_quadrant(t_comp: float, p_phys: float, s_mkt: float, delta: float, delta_fund: int, tier: str, cid: str) -> Dict[str, str]:
    if cid == "fishmeal":
        return {"code": "SAT_EXTREME", "label": "极端兑现预警", "action": "产业链替代/防均值回归"}
    if cid == "cotton":
        return {"code": "SAT_CROWDED", "label": "高拥挤防回撤", "action": "移动止盈·禁追高"}
    if s_mkt >= 68.0 and delta_fund < 0:
        return {"code": "WARN", "label": "衰竭反转警示", "action": "坚决获利了结/对冲"}
    if p_phys >= 60.0 and delta >= 15.0 and delta_fund >= 0:
        return {"code": "Q1", "label": "Q1 黄金左侧", "action": "战略左侧建仓"}
    if t_comp >= 62.0 and delta_fund >= 0 and delta < 15.0:
        return {"code": "Q2", "label": "Q2 景气共振", "action": "底仓持有·防过热追高"}
    if p_phys >= 52.0 and delta >= 15.0:
        return {"code": "Q1B", "label": "Q1b 跨季潜伏", "action": "逢低潜伏·等H2接力"}
    if delta < 0:
        return {"code": "Q4", "label": "Q4 均衡待转", "action": "H1对冲空腿·H2待转多"}
    return {"code": "Q3", "label": "Q3 双低冷区", "action": "观望/跨品种空腿"}


def compute_aeit_universe(
    climate: Dict[str, Any],
    cftc: Dict[str, Any],
    yf_data: Dict[str, Any],
    cn_fut: Dict[str, Any],
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    roni = climate["roni"]["value"]
    nino34 = climate["wksst"]["nino34"]
    nino12 = climate["wksst"]["nino12"]
    brent = yf_data["items"]["brent"]["price"]

    # Climate live delta relative to 2026-12-22 calibrated baseline (RONI=2.15, N34=3.6, N12=6.0)
    roni_shift = (roni - 2.15) * 10.0  # ±0.5°C RONI => ±5 pts
    n34_shift = (nino34 - 3.6) * 2.5
    clim_global_adj = clamp(roni_shift + n34_shift, -12.0, 10.0)
    # Energy/biofuel live delta relative to Brent 91.81
    brent_adj = clamp((brent - 91.81) * 0.18, -10.0, 8.0)

    items_out = []
    for spec in COMMODITY_CATALOG:
        base = spec["base"]
        direction = spec["direction_elnino"]
        # 1. Climate live adjustment
        if spec["id"] == "fishmeal":
            c_adj = clamp((nino12 - 6.0) * 4.0, -15.0, 5.0)
        else:
            c_adj = clim_global_adj * direction
        s_clim = round1(clamp(base["s_clim"] + c_adj, 5.0, 99.0))
        s_pheno = base["s_pheno"]

        # 2. Fundamental biofuel/energy adjustment for palm_oil, sugar, rubber
        f_adj = brent_adj if spec["id"] in ("palm_oil", "sugar", "rubber") else 0.0
        s_fund = round1(clamp(base["s_fund"] + f_adj, 5.0, 99.0))

        # 3. Market pricing & crowding live blend (anchors on report baseline + live CFTC/price shift)
        cftc_entry = cftc["items"].get(spec["cftc_proxy"]) if spec["cftc_proxy"] else None
        yf_entry = yf_data["items"].get(spec["yf_proxy"]) if spec["yf_proxy"] else None
        live_mkt_note = spec["cftc_note"]
        live_price_str = spec["benchmark_price_str"]
        s_mkt = base["s_mkt"]
        m_adj = 0.0

        if cftc_entry and cftc["status"] == "live":
            # Blend 25% of live CFTC 3Y/52W percentile deviation to keep scores responsive without jumping arbitrarily
            live_pct = cftc_entry["pct_3y"]
            live_mkt_note = (
                f"CFTC基金净仓 {cftc_entry['mm_net']:+,} 手"
                f"（3年{cftc_entry['pct_3y']:.0f}% / 52周{cftc_entry['pct_52w']:.0f}%分位，截至 {cftc_entry['date']}）"
            )
            if spec["id"] == "palm_oil":
                live_mkt_note = f"替代美豆油" + live_mkt_note
            # Small bounded live adjustment if CFTC moved significantly
            expected_proxy = base["s_mkt"]
            m_adj += clamp((live_pct - expected_proxy) * 0.12, -5.0, 5.0)

        if yf_entry and yf_entry["status"] == "live" and spec["id"] not in ("palm_oil", "rubber", "robusta"):
            live_price_str = (
                f"{yf_entry['label']} {yf_entry['price']} {yf_entry['unit']}"
                f"（1日 {yf_entry['chg_1d_pct']:+.1f}% · 1年 {yf_entry['yoy_pct']:+.1f}% · 52周{yf_entry['pct_52w']:.0f}%分位）"
            )
            m_adj += clamp((yf_entry["pct_52w"] - base["s_mkt"]) * 0.08, -4.0, 4.0)

        cn_entry = cn_fut["items"].get(spec["cn_future"]) if spec["cn_future"] else None
        if cn_entry and cn_entry["status"] == "live":
            if spec["id"] in ("palm_oil", "rubber"):
                live_price_str = f"{spec['benchmark_price_str']} | 国内 {cn_entry['name']} {cn_entry['price']:.0f}元({cn_entry['chg_pct']:+.1f}%)"

        s_mkt = round1(clamp(base["s_mkt"] + m_adj, 5.0, 98.0))

        # Core AEIT equations (Section 3.1)
        p_phys = round1((0.25 * s_clim + 0.25 * s_pheno + 0.30 * s_fund) / 0.80)
        t_comp = round1(0.25 * s_clim + 0.25 * s_pheno + 0.30 * s_fund + 0.20 * s_mkt)
        delta = round1(p_phys - s_mkt)
        quad = classify_quadrant(t_comp, p_phys, s_mkt, delta, base["delta_fund"], spec["tier"], spec["id"])

        items_out.append({
            "id": spec["id"],
            "name": spec["name"],
            "en_name": spec["en_name"],
            "tier": spec["tier"],
            "weight": spec["weight"],
            "s_clim": s_clim,
            "s_pheno": s_pheno,
            "s_fund": s_fund,
            "s_mkt": s_mkt,
            "delta_fund": base["delta_fund"],
            "p_phys": p_phys,
            "t_comp": t_comp,
            "delta": delta,
            "quadrant": quad,
            "live_adjustments": {"clim": round1(c_adj), "fund": round1(f_adj), "mkt": round1(m_adj)},
            "lag_quarters": spec["lag_quarters"],
            "price_display": live_price_str,
            "cftc_display": live_mkt_note,
            "cftc_raw": cftc_entry,
            "yf_raw": yf_entry,
            "cn_future_raw": cn_entry,
            "bull_thesis": spec["bull_thesis"],
            "bear_debate": spec["bear_debate"],
            "hist_perf": spec["hist_perf"],
            "tools_us": spec["tools_us"],
            "tools_cn": spec["tools_cn"],
            "scenarios": spec["scenarios"],
            "source_url": spec["source_url"],
            "source_label": spec["source_label"],
        })

    # Core 10 weighted composite summary
    core = [c for c in items_out if c["tier"] == "core"]
    w_sum = sum(c["weight"] for c in core)
    agg_t = round1(sum(c["t_comp"] * c["weight"] for c in core) / w_sum)
    agg_p = round1(sum(c["p_phys"] * c["weight"] for c in core) / w_sum)
    agg_m = round1(sum(c["s_mkt"] * c["weight"] for c in core) / w_sum)
    agg_d = round1(agg_p - agg_m)

    summary = {
        "composite_temp": agg_t,
        "physical_temp": agg_p,
        "market_temp": agg_m,
        "alpha_gap": agg_d,
        "zone": (
            "极端预警 (80–100°C)" if agg_t >= 80 else
            "过热/主升 (60–80°C)" if agg_t >= 60 else
            "温热/蓄势 (40–60°C)" if agg_t >= 40 else
            "低温/中性 (20–40°C)" if agg_t >= 20 else "冰点/冷区 (0–20°C)"
        ),
        "q1_count": sum(1 for c in core if c["quadrant"]["code"] == "Q1"),
        "q2_count": sum(1 for c in core if c["quadrant"]["code"] == "Q2"),
        "headline_verdict": (
            f"物理冲击 {agg_p:.1f}°C vs 市场定价 {agg_m:.1f}°C，形成 {agg_d:+.1f}°C「高实低价」左侧预期差；"
            "2027 H1 锚定棕榈油/白糖/可可/罗布斯塔左侧兑现，H2 顺应太平洋相变切换至玉米/大豆拉尼娜接力。"
        ),
    }
    return items_out, summary


# ---------------------------------------------------------------------------
# 6. FOUR-TIER DYNAMIC RISK CIRCUIT-BREAKER VALVES
# ---------------------------------------------------------------------------

def evaluate_risk_valves(
    climate: Dict[str, Any],
    cftc: Dict[str, Any],
    yf_data: Dict[str, Any],
    commodities: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    bom_soi = climate["bom"]["soi_30d"]
    jas_ln = climate["noaa_disc"]["jas_lanina_prob"]
    brent = yf_data["items"]["brent"]["price"]
    usdbrl_1m = yf_data["items"]["usdbrl"]["chg_1m_pct"]
    usdmyr_1m = yf_data["items"]["usdmyr"]["chg_1m_pct"]

    # Crowding check across CFTC items
    crowded_list = []
    for k, v in cftc.get("items", {}).items():
        if v["pct_52w"] >= 85.0:
            crowded_list.append(f"{v['label']}({v['pct_52w']:.0f}%)")
    cotton_pct = cftc.get("items", {}).get("cotton", {}).get("pct_52w", 92.0)

    # Valve 1: Climate Decay & La Niña Switch
    if bom_soi > -4.0 or jas_ln >= 65:
        v1_level = "red"
        v1_status = "触发预警"
    elif jas_ln >= 50 or climate["heat"]["eq_180_100w"] < 2.5:
        v1_level = "amber"
        v1_status = "拐点监控中"
    else:
        v1_level = "green"
        v1_status = "强耦合安全"

    # Valve 2: Energy & Biofuel Floor (Brent $70)
    if brent < 70.0:
        v2_level = "red"
        v2_status = "熔断触发 (<$70)"
    elif brent < 78.0:
        v2_level = "amber"
        v2_status = "逼近生柴底线"
    else:
        v2_level = "green"
        v2_status = "生柴溢价稳固"

    # Valve 3: Crowding & Exhaustion
    if len(crowded_list) >= 2 or cotton_pct >= 88.0:
        v3_level = "amber"
        v3_status = "局部高拥挤警示"
    else:
        v3_level = "green"
        v3_status = "持仓结构健康"

    # Valve 4: EM FX Shock (BRL / MYR depreciation)
    max_fx_dep = max(usdbrl_1m, usdmyr_1m)
    if max_fx_dep >= 6.0:
        v4_level = "red"
        v4_status = "产国汇率急贬警示"
    elif max_fx_dep >= 3.0:
        v4_level = "amber"
        v4_status = "汇率波动升温"
    else:
        v4_level = "green"
        v4_status = "产国汇率平稳"

    return [
        {
            "id": "climate_decay",
            "title": "一、气候水文证伪阀",
            "level": v1_level,
            "status_label": v1_status,
            "current_metric": f"BoM 30日SOI {bom_soi:+.1f} · 次表层热含量 {climate['heat']['eq_180_100w']:+.2f}°C · JAS拉尼娜概率 {jas_ln}%",
            "threshold": "30日SOI连续4周 > -4 减半热带多头；JAS拉尼娜概率 > 65% 止盈大米白糖并切向玉米大豆",
            "action": "次表层暖水体积环比萎缩超30%，确认海洋峰值临近，按计划准备春季减仓大米/白糖与Q2切换玉米大豆。",
        },
        {
            "id": "energy_biofuel",
            "title": "二、能源与生柴熔断阀",
            "level": v2_level,
            "status_label": v2_status,
            "current_metric": f"布伦特原油 ${brent:.2f}/bbl（1月变动 {yf_data['items']['brent']['chg_1m_pct']:+.1f}%）· 印尼B50/巴西E32运行中",
            "threshold": "布伦特原油有效跌破 $70/bbl 或印尼宣布推迟/回退 B50 → 无条件止损棕榈油/白糖生柴逻辑",
            "action": "当前油价高于 $70 安全底线，继续支撑东南亚B50生柴与合成胶石化成本底线，密切盯防中东停火骤跌。",
        },
        {
            "id": "crowding_exhaustion",
            "title": "三、资金拥挤与衰竭背离阀",
            "level": v3_level,
            "status_label": v3_status,
            "current_metric": f"超85%高拥挤品种：{('、'.join(crowded_list)) if crowded_list else '无（棉花关注92%基线）'}",
            "threshold": "S_mkt ≥ 68°C 且 ΔS_fund < 0 或 CFTC 基金净多 > 85–90% 同时官方库存上修 → 分批清仓",
            "action": "卫星品种棉花拥挤度逼近极值严禁追高；核心Q1左侧四杰（棕榈油/可可/白糖/罗豆）基金尚处低位，暂未触发拥挤红灯。",
        },
        {
            "id": "fx_leverage",
            "title": "四、产国汇率与保证金杠杆阀",
            "level": v4_level,
            "status_label": v4_status,
            "current_metric": f"USD/BRL {yf_data['items']['usdbrl']['price']:.2f} ({usdbrl_1m:+.1f}%/1M) · USD/MYR {yf_data['items']['usdmyr']['price']:.2f} ({usdmyr_1m:+.1f}%/1M)",
            "threshold": "雷亚尔/林吉特单月急贬 > 6% 触发农户抛售压制美元期价；期货实际杠杆硬顶 ≤ 2.0x",
            "action": "强厄尔尼诺期间交易所易提保，单品种期货杠杆务必锁死 ≤2倍，优先用看涨期权价差（Call Spread）替代裸多。",
        },
    ]


# ---------------------------------------------------------------------------
# 7. MAIN PIPELINE ASSEMBLY
# ---------------------------------------------------------------------------

def build_dashboard() -> Dict[str, Any]:
    now = utc_now()
    print(f"[{now.isoformat()}] Starting live El Niño Agri-Radar data pipeline...")

    wksst = parse_noaa_wksst()
    roni = parse_noaa_roni()
    oni = parse_noaa_oni()
    heat = parse_noaa_heat()
    mei = parse_noaa_mei()
    soi = parse_noaa_soi()
    pdo = parse_ncei_pdo()
    noaa_disc = parse_noaa_enso_disc()
    bom = parse_bom_enso()
    memphis = parse_noaa_memphis()

    climate = {
        "wksst": wksst,
        "roni": roni,
        "oni": oni,
        "heat": heat,
        "mei": mei,
        "soi": soi,
        "pdo": pdo,
        "noaa_disc": noaa_disc,
        "bom": bom,
    }

    cftc = fetch_cftc_cot()
    yf_data = fetch_yahoo_quotes()
    cn_fut = fetch_china_futures()
    intel = collect_intelligence_feed(noaa_disc, bom)
    commodities, aeit_summary = compute_aeit_universe(climate, cftc, yf_data, cn_fut)
    risk_valves = evaluate_risk_valves(climate, cftc, yf_data, commodities)

    # Logistics & Fertilizers monitor
    logistics = {
        "panama_canal": {
            "name": "巴拿马运河（加通湖）",
            "metric": "水位 86.30 ft · 日限 34 艘",
            "alert": "12月27日起新巴拿马型船吃水下调至 49 ft",
            "level": "amber",
            "as_of": "2026-12-22",
            "source_url": "https://pancanal.com/en/maritime-services/advisories-to-shipping/",
        },
        "mississippi": {
            "name": "密西西比河（孟菲斯站）",
            "metric": f"{memphis['stage_ft']} ft · {memphis['flow_kcfs']} kcfs",
            "alert": "低水位后回升至均值上方（Q3驳船费曾同比+34%）" if memphis["stage_ft"] >= 0 else "跌破0英尺低水位警报！",
            "level": "red" if memphis["stage_ft"] < 0 else "green",
            "as_of": memphis["as_of"],
            "status": memphis["status"],
            "source_url": memphis["source_url"],
        },
        "parana": {
            "name": "巴拉那河（罗萨里奥港）",
            "metric": "水位 5.00 m（警戒 5.30 m）",
            "alert": "上游巴西南部暴雨，INA预计2027年1月底触及5.30m疏散线",
            "level": "red",
            "as_of": "2026-12-20",
            "source_url": "https://www.ina.gob.ar/alerta/",
        },
        "fertilizer_dap": {
            "name": "磷酸二铵（DAP 磷肥）",
            "metric": "$779.8/t（83%分位）",
            "alert": "中国暂停磷肥出口 + 硫磺紧缺，挤压南美与马来施肥利润",
            "level": "red",
            "as_of": "2026-11",
            "source_url": "https://www.worldbank.org/en/research/commodity-markets",
        },
        "fertilizer_urea": {
            "name": "东欧尿素（氮肥）",
            "metric": "$414.4/t（62%分位）",
            "alert": "自4月$857峰值回落超半数，阶段性企稳且显著弱于磷肥",
            "level": "green",
            "as_of": "2026-11",
            "source_url": "https://www.worldbank.org/en/research/commodity-markets",
        },
    }

    # System automatic judgment (do not push phase/profile guesswork onto user)
    jas_ln = noaa_disc.get("jas_lanina_prob", 51)
    red_valves = sum(1 for v in risk_valves if v["level"] == "red")
    amber_valves = sum(1 for v in risk_valves if v["level"] == "amber")
    active_phase = "h2" if (jas_ln >= 60 or (now.year >= 2027 and now.month >= 6)) else "h1"
    rec_profile = "conservative" if red_valves > 0 else ("balanced" if amber_valves > 0 else "aggressive")
    q1_names = [c["name"] for c in commodities if c["quadrant"]["code"] == "Q1"]
    top_q1_str = "、".join(q1_names[:4]) if q1_names else "棕榈油、白糖"

    system_guidance = {
        "active_phase": active_phase,
        "phase_label": "2027 H1 · 热带左侧主升期" if active_phase == "h1" else "2027 H2 · 拉尼娜换挡接力期",
        "phase_reason": (
            f"当前 RONI +{roni['value']:.2f}°C 处峰值平台、JAS 拉尼娜概率 {jas_ln}%（未破 60% 换挡线），系统自动锁定上半年热带左侧主线"
            if active_phase == "h1"
            else f"JAS 拉尼娜概率已升至 {jas_ln}%，系统自动切换至下半年玉米/大豆拉尼娜接力预案"
        ),
        "recommended_profile": rec_profile,
        "recommended_leverage": 1.2 if red_valves > 0 else 1.5,
        "action_headline": (
            f"左侧建仓窗口：优先布局 {top_q1_str}（现实紧缺而盘面尚冷）；避开大豆单边多头与高拥挤棉花追高。"
            if aeit_summary["alpha_gap"] >= 15
            else "盘面预期差收窄：以底仓趋势持有为主，严守四级风控熔断红线。"
        ),
        "red_valves": red_valves,
        "amber_valves": amber_valves,
    }

    # 18 Official Public Data Sources Registry (Section 6.1)
    source_registry = [
        {"layer": "气候遥感", "name": "NOAA CPC ENSO 月度诊断与概率", "freq": "每月第二个周四（下期 2027-01-14）", "trigger": "JFM强概率<70% 或 JAS拉尼娜>60%", "url": "https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_advisory/ensodisc.shtml", "auto": True},
        {"layer": "气候遥感", "name": "NOAA 周度 Niño 3.4/1+2 & 月度 RONI", "freq": "周度每周一 / RONI 每月5日前", "trigger": "周度N34连跌4周且RONI降超0.4°C", "url": "https://www.cpc.ncep.noaa.gov/data/indices/RONI.ascii.txt", "auto": True},
        {"layer": "气候遥感", "name": "澳大利亚气象局 BoM（IOD / SOI）", "freq": "每两周一次（周二）", "trigger": "30日SOI连四周回升至-5以上", "url": "https://www.bom.gov.au/climate/enso/", "auto": True},
        {"layer": "气候遥感", "name": "NOAA PSL MEI.v2 & 次表层热含量", "freq": "每月10日前", "trigger": "0-300m热含量跌破+1.0°C", "url": "https://psl.noaa.gov/enso/dashboard.html", "auto": True},
        {"layer": "气候遥感", "name": "FAO GIEWS 全球农情旱情指数（ASIS/ASI）", "freq": "每旬一次（每10天）", "trigger": "东南亚/印度/西非ASI受旱连2旬>25%", "url": "https://asis.apps.fao.org/", "auto": False},
        {"layer": "气候遥感", "name": "NASA-USDA SMAP 土壤墒情 & CSIC SPEI", "freq": "每2–3天重访 / 月度", "trigger": "加里曼丹/马托格罗索根区墒情<-1.5σ", "url": "https://spei.csic.es/", "auto": False},
        {"layer": "供需平衡", "name": "USDA WASDE 全球供需平衡表", "freq": "每月9–12日（2027首期 1月12日）", "trigger": "全球玉米S/U<20% 或稻米库存再砍200万t", "url": "https://www.usda.gov/oce/commodity/wasde", "auto": False},
        {"layer": "供需平衡", "name": "USDA FAS 周度出口销售 & 作物进度", "freq": "每周四 / 4–11月每周一", "trigger": "中国非大豆大单或美玉米装船超预期", "url": "https://apps.fas.usda.gov/export-sales/", "auto": False},
        {"layer": "供需平衡", "name": "MPOB 马来棕榈油月报 & 船运高频", "freq": "每月10–14日 / 船运10·15·20·25日", "trigger": "马来库存跌破300万t 或月产量同比<-8%", "url": "https://bepi.mpob.gov.my/", "auto": False},
        {"layer": "供需平衡", "name": "巴西 UNICA 甘蔗双周报 & CONAB 月报", "freq": "榨季双周 / 每月一次", "trigger": "制糖比<48% 或二季玉米播期超窗>40%", "url": "https://www.unicadata.com.br/", "auto": False},
        {"layer": "供需平衡", "name": "澳农局 ABARES / ANRPC / ICCO", "freq": "季度（下期3月3日）/ 月度 / 季度", "trigger": "科特迪瓦周度到港持续<-40%", "url": "https://www.icco.org/", "auto": False},
        {"layer": "供需平衡", "name": "秘鲁 IMARPE / ENFEN 沿岸警报", "freq": "每月通报 / 捕季前", "trigger": "ENFEN降级 或 2027 A季配额<150万t", "url": "https://enfen.gob.pe/", "auto": False},
        {"layer": "物流政策", "name": "巴拿马运河 ACP 加通湖实时水位", "freq": "每日实时更新", "trigger": "水位<83 ft 或吃水砍至<46 ft", "url": "https://pancanal.com/en/maritime-services/advisories-to-shipping/", "auto": False},
        {"layer": "物流政策", "name": "NOAA NWPS 密西西比河 & 阿根廷 INA", "freq": "每日实时更新", "trigger": "孟菲斯<0 ft；罗萨里奥破5.30 m疏散线", "url": "https://water.noaa.gov/gauges/memt1", "auto": True},
        {"layer": "物流政策", "name": "World Bank Pink Sheet & IFPRI 出口禁令", "freq": "每月（下期 2027-01-05）", "trigger": "印度重启米禁令 / DAP破$850/t", "url": "https://www.worldbank.org/en/research/commodity-markets", "auto": True},
        {"layer": "金融仓位", "name": "CFTC 分类持仓 Disaggregated COT（一周双更）", "freq": "每周三 & 周五 15:30 ET（滞后缩至2天）", "trigger": "基金分位<10%左侧买 / >90%过热退", "url": "https://publicreporting.cftc.gov/", "auto": True},
        {"layer": "金融仓位", "name": "FAO 食品价格指数 FFPI & 中国 CASDE", "freq": "每月首周五 / 每月10–12日", "trigger": "FFPI拐头 + 国内进口利润窗打开", "url": "https://www.fao.org/worldfoodsituation/foodpricesindex/en/", "auto": False},
        {"layer": "实时行情", "name": "国际期现货 / 美股ETF / 国内主力期货", "freq": "每个交易日实时刷新", "trigger": "布油破$70 / 雷亚尔月贬>6%", "url": "https://finance.yahoo.com/quote/DBA", "auto": True},
    ]

    # Live health metrics
    live_sources_ok = sum([
        wksst["status"] == "live",
        roni["status"] == "live",
        oni["status"] == "live",
        heat["status"] == "live",
        mei["status"] == "live",
        soi["status"] == "live",
        pdo["status"] == "live",
        noaa_disc["status"] == "live",
        bom["status"] == "live",
        memphis["status"] == "live",
        cftc["status"] == "live",
        yf_data["live_count"] > 0,
        cn_fut["live_count"] > 0,
    ])

    dashboard = {
        "meta": {
            "app_name": "厄尔尼诺农产品投资监测雷达 (AEIT)",
            "version": "1.1.0",
            "generated_at_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "generated_at_cst": (now + dt.timedelta(hours=8)).strftime("%Y-%m-%d %H:%M CST"),
            "report_baseline_date": "2026-12-22",
            "live_engines_ok": live_sources_ok,
            "live_engines_total": 13,
            "yf_live_quotes": yf_data["live_count"],
            "cn_live_quotes": cn_fut["live_count"],
            "cftc_as_of": cftc["as_of"],
            "repo": "ppqaf/elnino-agri-radar",
        },
        "system_guidance": system_guidance,
        "aeit_summary": aeit_summary,
        "backtest_stats": {
            "sample_desc": "2015–16 & 2023–24 双周期 · 10大核心品种 · 190个季度截面（110个完整4Q远期样本）",
            "q1_avg_4q": "+28.1%",
            "q1_median_4q": "+23.5%",
            "q1_win_rate_4q": "86.4%",
            "q1_win_rate_2q": "92.0%",
            "q1_false_pos_gt5_drop": "0.0%",
            "long_short_spread": "+29.1 pct",
            "cool_avg_4q": "-1.0%",
            "exhaustion_2q_win": "33.3%",
            "weight_presets": [
                {"id": "baseline", "name": "官方基准", "weights": [0.25, 0.25, 0.30, 0.20], "q1_4q": "+28.1%", "win": "86.4%", "spread": "+29.1%"},
                {"id": "fund_heavy", "name": "基本面加重", "weights": [0.20, 0.20, 0.40, 0.20], "q1_4q": "+29.4%", "win": "87.0%", "spread": "+34.6%"},
                {"id": "clim_heavy", "name": "气候加重", "weights": [0.35, 0.25, 0.25, 0.15], "q1_4q": "+30.3%", "win": "86.4%", "spread": "+26.6%"},
                {"id": "equal", "name": "四维等权", "weights": [0.25, 0.25, 0.25, 0.25], "q1_4q": "+28.8%", "win": "86.4%", "spread": "+30.2%"},
            ],
        },
        "climate": climate,
        "cftc": cftc,
        "markets": yf_data["items"],
        "china_futures": cn_fut["items"],
        "logistics": logistics,
        "commodities": commodities,
        "risk_valves": risk_valves,
        "intelligence": intel,
        "source_registry": source_registry,
        "scenarios_meta": {
            "baseline": {
                "name": "情景A · 基准（概率 55%）",
                "subtitle": "冬封顶、春衰减、H2弱拉尼娜接棒",
                "temps": [aeit_summary["composite_temp"], 70.9, 72.6],
                "drivers": "RONI冬峰+2.3~+2.4°C，Q2中性，Q3转弱拉尼娜(-0.5~-0.8°C)；布油75–90美元，印尼坚守B50。",
                "h1_leaders": "天然橡胶(87.5°C)、大米(86.5°C)、棕榈油(86.0°C)、白糖(83.5°C)、可可(78.5°C)",
                "h2_leaders": "棕榈油冲至88.5°C全年巅峰，罗布斯塔79°C；玉米(47.9→68°C)与大豆(47.6→66°C)拉尼娜接棒；大米白糖率先退烧。",
            },
            "bull": {
                "name": "情景B · 多头尾部（概率 20%）",
                "subtitle": "破+2.5°C历史极值与超长滞留",
                "temps": [aeit_summary["composite_temp"], 75.8, 78.5],
                "drivers": "Q1突破+2.5°C且Q2–Q3维持>+1.0°C；中东战事推高布油>$105；印度2027季风再度失灵触发全面出口禁令。",
                "h1_leaders": "棕榈油(90°C)、大米(90.5°C)、橡胶(90°C)、白糖(88°C)全面进入极端预警边缘。",
                "h2_leaders": "棕榈油(94°C)、大米(93°C)、橡胶(92°C)、白糖(91°C)演变为系统性食品通胀风暴；南美大豆因持续丰雨维持45°C低温。",
            },
            "bear": {
                "name": "情景C · 空头证伪（概率 25%）",
                "subtitle": "急冷断崖 + 原油破70通缩 + 南美丰产",
                "temps": [aeit_summary["composite_temp"], 59.2, 52.8],
                "drivers": "西太冷水提前顶破海面，Q1末跌回中性；中东停火令布油跌向$65–70动摇B50/E32补贴；美元走强+雷亚尔贬值。",
                "h1_leaders": "仅深滞后的棕榈油(74°C)与橡胶(72°C)抗跌，白糖/可可/大米快速回吐气候溢价。",
                "h2_leaders": "农业总温退烧至52.8°C温热中性，全面转入防守与现金为王。",
            },
        },
        "china_ashare_traps": [
            {"year": "2016超强厄尔尼诺兑现年", "commodity": "上期所天然橡胶期货", "fut_ret": "+41.1%", "stock": "海南橡胶 (A股)", "stk_ret": "-7.94%", "reason": "股市在2015–16升温初期提前透支主题涨幅，兑现期反而杀估值 + 外购原料涨价挤压贸易毛利"},
            {"year": "2016超强厄尔尼诺兑现年", "commodity": "国际原糖期货", "fut_ret": "+22.4%", "stock": "中粮糖业 (原中粮屯河)", "stk_ret": "-13.56%", "reason": "国内糖价滞涨叠加进口原糖成本飙升，双向挤压加工贸易毛利"},
            {"year": "2016超强厄尔尼诺兑现年", "commodity": "全球农业灾害主线", "fut_ret": "周期上行", "stock": "万向德农 (种业龙头)", "stk_ret": "-27.28%", "reason": "种业销售高度受制季节性与审定周期，灾情难快速转化为当期报表利润（2026年8月已提前大涨+87%透支预期）"},
        ],
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        json.dump(dashboard, f, ensure_ascii=False, indent=2)

    print(
        f"[DONE] Saved {OUTPUT_FILE} | live_engines={live_sources_ok}/13 | "
        f"YF={yf_data['live_count']}/{yf_data['total']} | CN={cn_fut['live_count']}/5 | "
        f"AEIT={aeit_summary['composite_temp']}°C (P={aeit_summary['physical_temp']}°C, M={aeit_summary['market_temp']}°C, Δ={aeit_summary['alpha_gap']:+.1f}°C) | "
        f"Intel={len(intel)} items"
    )
    return dashboard


if __name__ == "__main__":
    build_dashboard()
