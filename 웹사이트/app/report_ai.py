"""상권 보고서의 'AI 해설': 보고서 숫자를 쉬운 말로 풀어 쓴다.

- 보내는 것은 보고서의 핵심 숫자와 진단 문장뿐이다(점포 이름·사진·개인정보 없음). 호출은 버튼을 눌렀을 때만 한다.
- AI가 쓴 글에 입력에 없는 숫자가 있거나 매출·수익·성공 같은 말이 있으면 버린다(저장하지 않음).
- 같은 보고서(같은 숫자)는 data/report_ai/ 에 저장해 다시 보면 호출하지 않는다. 새로 만드는 횟수는 하루 전체 DAILY_TOTAL번까지.
- 해설은 점포 수 기준 상대 위치를 설명할 뿐 매출·성공 가능성을 예측하지 않는다.
"""
import hashlib
import json
import os
import re
from datetime import datetime
from pathlib import Path

from .config import BASE_DIR

API_URL = "https://api.openai.com/v1/responses"
MODEL = os.environ.get("REPORT_AI_MODEL") or "gpt-4o-mini"
CACHE_DIR = BASE_DIR / "data" / "report_ai"
DAILY_TOTAL = int(os.environ.get("REPORT_AI_DAILY_TOTAL") or 60)
MAX_OUTPUT_TOKENS = 700

RULES = ("너는 동네 가게 사장님에게 상권 보고서를 쉽게 풀어 주는 해설자다. 입력은 보고서의 숫자와 진단 문장(JSON)이다. 규칙: "
         "1) 입력에 있는 숫자와 사실만 쓴다. 입력에 없는 숫자, 비교, 원인 추측을 만들지 않는다. "
         "2) 매출·수익·임대료·유동인구·성공 가능성·창업 추천은 말하지 않는다(자료에 없다). 점포 수 기준 상대 위치만 설명한다. "
         "3) summary는 3~4문장, 350자 이내, 합쇼체(~입니다). "
         "4) points는 사장님이 눈여겨볼 관찰 2~3개, 각각 60자 이내. 권유나 행동 지시는 쓰지 않는다. "
         "5) 숫자를 쓸 때는 입력 문장에서 그 숫자가 가리키는 대상과 단위를 그대로 지킨다(예: 밀집 구역 3곳과 한 거리의 10곳을 섞지 않는다). 확실하지 않으면 그 숫자는 쓰지 않는다. "
         "6) '업종 1곳당 주민 수'는 '점포 1곳이 상대할 수 있는 동네 주민 수'처럼 풀어 쓰고, '주민 1인당 비중' 같은 새 용어를 만들지 않는다.")
SCHEMA = {"type": "object", "properties": {"summary": {"type": "string"}, "points": {"type": "array", "items": {"type": "string"}}},
          "required": ["summary", "points"], "additionalProperties": False}
BANNED = ["매출", "수익", "임대료", "유동인구", "성공", "실패", "추천", "보장", "최고", "무조건", "대박"]
_NUM = re.compile(r"\d[\d,]*\.?\d*")


class ReportAIError(Exception):
    """화면에 그대로 보여 줘도 되는 한국어 안내."""


def key() -> str:
    return os.environ.get("OPENAI_API_KEY", "")


def enabled() -> bool:
    return bool(key())


def _r(v, d=1):
    return None if v is None else round(float(v), d)


def build_input(r: dict) -> dict:
    """보고서 계산 결과에서 AI에 보낼 최소한만 뽑는다. 숫자는 화면에 보이는 자릿수로 줄인다."""
    m, s, mu = r["meta"], r["summary"], r.get("multi") or {}
    ranking = [{"동": x["dong"], "같은 업종 점포 수": x["same"]} for x in (r.get("ranking") or [])[:3]]
    return {"동": m["dong"], "구": m["gu"], "업종": m["industry"]["name"], "점포 기준월": m["store_month"],
            "동 전체 점포 수": s["total"], "동 점포 수 순위": f"{s['n_dong']}개 동 중 {s['rank_total']}위",
            "같은 업종 점포 수": s["same"], "같은 업종 점포 수 순위": f"{s['n_dong']}개 동 중 {s['rank_same']}위",
            "업종 비중(%)": _r(s["share"]), "광주 업종 비중(%)": _r(s["city_share"]), "입지계수": _r(s["lq"], 2),
            "주민 수": s.get("population"), "업종 1곳당 주민 수": _r(s.get("res_per_store"), 0),
            "광주 행정동 중앙값 1곳당 주민 수": _r(s.get("city_res_per_store_median"), 0),
            "같은 업종이 많은 동": ranking,
            "프랜차이즈 비중(%)": _r(mu.get("share")), "광주 프랜차이즈 비중(%)": _r(mu.get("city_share")),
            "진단": [{"제목": d["title"], "내용": d["body"]} for d in (r.get("diagnosis") or [])]}


def _allowed_numbers(payload: str) -> set:
    """입력의 숫자와, 사람이 반올림해 쓸 수 있는 형태(정수·소수 1~2자리)를 허용한다."""
    ok = set()
    for t in _NUM.findall(payload):
        t = t.replace(",", "").rstrip(".")
        ok.add(t)
        try:
            x = float(t)
        except ValueError:
            continue
        ok |= {f"{x:g}", str(round(x)), f"{x:.1f}", f"{x:.2f}", f"{round(x, 1):g}", f"{round(x, 2):g}"}
    return ok


def validate(out: dict, payload: str) -> list[str]:
    text = out.get("summary", "") + " " + " ".join(out.get("points") or [])
    allowed = _allowed_numbers(payload)
    problems = []
    for t in _NUM.findall(text):
        t = t.replace(",", "").rstrip(".")
        if t and t not in allowed and len(t) >= 2:        # 한 자리 수(1위, 3곳 등)는 말투에서 흔히 나와 제외
            problems.append(f"입력에 없는 숫자 {t}")
    problems += [f"쓰지 않기로 한 표현 {w}" for w in BANNED if w in text and w not in payload]
    if not out.get("summary", "").strip():
        problems.append("해설이 비어 있음")
    return problems


def _cache_path(dong: str, industry: str, payload: str) -> Path:
    h = hashlib.sha256((MODEL + payload).encode("utf-8")).hexdigest()[:10]
    return CACHE_DIR / f"{re.sub(r'[^0-9A-Za-z]', '', dong)}_{re.sub(r'[^0-9A-Za-z]', '', industry)}_{h}.json"


def cached(r: dict, dong: str, industry: str) -> dict | None:
    p = _cache_path(dong, industry, json.dumps(build_input(r), ensure_ascii=False))
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _used_today() -> int:
    try:
        return int(json.loads((CACHE_DIR / "_usage.json").read_text(encoding="utf-8")).get(datetime.now().strftime("%Y-%m-%d"), 0))
    except (OSError, ValueError):
        return 0


def explain(r: dict, dong: str, industry: str) -> dict:
    """저장된 해설이 있으면 그것을, 없으면 OpenAI를 1회 불러 만든다. 실패하면 ReportAIError."""
    payload = json.dumps(build_input(r), ensure_ascii=False)
    path = _cache_path(dong, industry, payload)
    hit = cached(r, dong, industry)
    if hit:
        return {**hit, "cached": True}
    if not enabled():
        raise ReportAIError("AI 해설은 아직 켜지지 않았습니다.")
    if _used_today() >= DAILY_TOTAL:
        raise ReportAIError("오늘 AI 해설을 새로 만들 수 있는 횟수를 모두 썼습니다. 내일 다시 시도해 주세요.")
    import httpx
    body = {"model": MODEL, "store": False, "instructions": RULES, "max_output_tokens": MAX_OUTPUT_TOKENS,
            "input": [{"role": "user", "content": [{"type": "input_text", "text": payload}]}],
            "text": {"format": {"type": "json_schema", "name": "report_explain", "strict": True, "schema": SCHEMA}}}
    try:
        resp = httpx.post(API_URL, json=body, headers={"Authorization": f"Bearer {key()}"}, timeout=60.0)
    except httpx.HTTPError:
        raise ReportAIError("AI 서버에 연결하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.")
    if resp.status_code == 429:
        raise ReportAIError("AI 사용 한도나 요청 제한에 걸렸습니다. 잠시 뒤에 다시 시도해 주세요.")
    if resp.status_code >= 400:
        raise ReportAIError(f"AI 호출에 실패했습니다(오류 {resp.status_code}).")
    data = resp.json()
    CACHE_DIR.mkdir(parents=True, exist_ok=True)                       # 호출이 됐으면 점검 결과와 상관없이 횟수에 센다
    day = datetime.now().strftime("%Y-%m-%d")
    (CACHE_DIR / "_usage.json").write_text(json.dumps({day: _used_today() + 1}), encoding="utf-8")
    if data.get("status") == "incomplete":
        raise ReportAIError("AI 응답이 중간에 끊겼습니다. 다시 시도해 주세요.")
    text = "".join(p.get("text", "") for it in data.get("output", []) if it.get("type") == "message"
                   for p in it.get("content", []) if p.get("type") == "output_text")
    try:
        out = json.loads(text)
    except ValueError:
        raise ReportAIError("AI 응답을 읽지 못했습니다. 다시 시도해 주세요.")
    problems = validate(out, payload)
    if problems:
        raise ReportAIError("AI가 쓴 해설이 숫자·표현 점검을 통과하지 못해 보여 드리지 않습니다. 위의 진단 문장을 참고해 주세요.")
    u = data.get("usage") or {}
    result = {"summary": out["summary"].strip(), "points": [p.strip() for p in out.get("points", []) if p.strip()][:3],
              "model": MODEL, "created": datetime.now().isoformat(timespec="seconds"),
              "tokens_in": int(u.get("input_tokens") or 0), "tokens_out": int(u.get("output_tokens") or 0)}
    path.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    return {**result, "cached": False}
