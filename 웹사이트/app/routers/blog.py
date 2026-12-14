"""블로그 글 만들기(회원 전용): /app/blog

가게 정보를 적으면 블로그 폴더의 생성기(블로그/generate.py)로 네이버 블로그용 글(HTML·카드 이미지)을 만든다.
  - 기본은 템플릿 + 입력 채우기(AI 없음). 체크하면 OpenAI가 문장만 다듬고, 인스타그램 캡션도 만든다.
  - AI는 회원당 하루 AI_DAILY_LIMIT번까지. 숫자·가격·메뉴 이름이 바뀐 문장은 생성기가 원문으로 되돌린다.
  - 만든 글은 data/blog/m<회원 번호>/ 에 저장한다(저장소에는 올라가지 않는다). 발행은 사람이 직접 한다.
"""
import json
import re
import sys
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import FileResponse, RedirectResponse
from sqlalchemy.orm import Session

from ..config import BASE_DIR
from ..db import get_db
from ..members import member_of
from ..trends.models import TrendVideo
from .pages import _ctx, templates

router = APIRouter()

BLOG_DIR = BASE_DIR.parent / "블로그"
OUT_ROOT = BASE_DIR / "data" / "blog"
AI_DAILY_LIMIT = 10          # 회원 1명이 하루에 AI(다듬기·캡션)를 켜고 만들 수 있는 횟수

try:                          # 블로그 폴더가 없으면(웹사이트만 받은 경우) 화면에서 안내한다
    if str(BLOG_DIR) not in sys.path:
        sys.path.append(str(BLOG_DIR))
    import generate as blog   # noqa: E402
except Exception:             # pragma: no cover
    blog = None


def _render(request, db, member, status_code=200, **extra):
    return templates.TemplateResponse(request, "blog.html", _ctx(request, db, member=member, **extra),
                                      status_code=status_code)


def _trends(db: Session):
    rows = (db.query(TrendVideo).filter(TrendVideo.analysis_json.isnot(None))
            .order_by(TrendVideo.rank.is_(None), TrendVideo.rank, TrendVideo.id).limit(10).all())
    return [{"id": r.id, "label": f"{r.rank or '-'}위 · {r.field or '-'} · {(r.title or '')[:30]}"} for r in rows]


def _trend_for_blog(db: Session, trend_id: int) -> dict:
    r = db.query(TrendVideo).filter(TrendVideo.id == trend_id).first()
    if not r or not r.analysis_json:
        return {}
    a = json.loads(r.analysis_json)
    s = lambda v: v.strip() if isinstance(v, str) else ""        # noqa: E731
    return {"platform": "릴스" if r.platform == "instagram" else "쇼츠", "field": s(r.field),
            "format_summary": (s(a.get("composition")) or s(r.title))[:70], "store_prompt": s(a.get("shop_version")),
            "items": {"hook": s(a.get("hook")), "cut_rhythm": s(a.get("cut_rhythm")), "transition": s(a.get("transition")),
                      "composition": s(a.get("composition")), "caption_style": s(a.get("caption"))}}


def _folder(member) -> Path:
    d = OUT_ROOT / f"m{member.id}"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _ai_used_today(folder: Path) -> int:
    try:
        d = json.loads((folder / "usage.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return 0
    return int(d.get(datetime.now().strftime("%Y-%m-%d"), 0))


def _ai_count(folder: Path) -> None:
    key = datetime.now().strftime("%Y-%m-%d")
    (folder / "usage.json").write_text(json.dumps({key: _ai_used_today(folder) + 1}), encoding="utf-8")


def _lines(text: str, limit: int, width: int) -> list[str]:
    return [ln.strip()[:width] for ln in (text or "").splitlines() if ln.strip()][:limit]


def _menus(text: str):
    """한 줄에 `이름 가격` (가격은 숫자만, 없어도 됨)."""
    out, bad = [], []
    for ln in _lines(text, 8, 40):
        m = re.match(r"^(.+?)\s+([\d,]{3,7})\s*원?$", ln)
        if m:
            out.append({"name": m.group(1).strip(), "price": int(m.group(2).replace(",", ""))})
        elif re.search(r"\d{3,}", ln):
            bad.append(ln)
        else:
            out.append({"name": ln})
    return out, bad


def _home(request, db, member, status_code=200, **extra):
    ai_ok = bool(blog and blog._openai_key())
    folder = OUT_ROOT / f"m{member.id}"
    used = _ai_used_today(folder) if folder.exists() else 0
    return _render(request, db, member, status_code=status_code, available=blog is not None, ai_ok=ai_ok,
                   ai_left=max(0, AI_DAILY_LIMIT - used), ai_limit=AI_DAILY_LIMIT, trends=_trends(db),
                   tones=list(blog.TONES) if blog else [], f=extra.pop("f", {}), **extra)


@router.get("/app/blog")
def blog_page(request: Request, db: Session = Depends(get_db)):
    member = member_of(request, db)
    if not member:
        return RedirectResponse("/login", status_code=303)
    return _home(request, db, member)


@router.post("/app/blog")
def blog_make(request: Request, db: Session = Depends(get_db),
              store_name: str = Form(""), menus: str = Form(""), strengths: str = Form(""),
              hours: str = Form(""), address: str = Form(""), tone: str = Form("정겹게"),
              trend_id: int = Form(0), polish: str = Form(""), caption: str = Form("")):
    member = member_of(request, db)
    if not member:
        return RedirectResponse("/login", status_code=303)
    form = {"store_name": store_name, "menus": menus, "strengths": strengths, "hours": hours, "address": address,
            "tone": tone, "trend_id": trend_id, "polish": bool(polish), "caption": bool(caption)}
    if blog is None:
        return _home(request, db, member, status_code=503, f=form, errors=["블로그 생성기를 찾을 수 없습니다."])
    errors = []
    name = store_name.strip()[:40]
    if not name:
        errors.append("가게 이름을 적어 주세요.")
    menu_list, bad_menus = _menus(menus)
    if bad_menus:
        errors.append("메뉴는 한 줄에 '이름 가격' 형식으로 적어 주세요. 예: 순대국밥 9000 (확인: " + bad_menus[0] + ")")
    if not menu_list:
        errors.append("메뉴를 한 줄 이상 적어 주세요.")
    if tone not in blog.TONES:
        tone = "정겹게"
    use_ai = bool(polish) or bool(caption)
    folder = _folder(member)
    if use_ai and not blog._openai_key():
        errors.append("AI 키가 설정되어 있지 않아 AI 기능을 쓸 수 없습니다. 체크를 풀고 만들어 주세요.")
    if use_ai and _ai_used_today(folder) >= AI_DAILY_LIMIT:
        errors.append(f"오늘 AI 사용 횟수({AI_DAILY_LIMIT}번)를 모두 썼습니다. AI 체크를 풀면 템플릿으로 만들 수 있습니다.")
    if errors:
        return _home(request, db, member, status_code=400, f=form, errors=errors)

    pid = f"m{member.id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    req = {"id": pid, "store": {"name": name, "menus": menu_list, "strengths": _lines(strengths, 5, 60),
                                "hours": hours.strip()[:60], "address": address.strip()[:100], "tone": tone, "photos": []},
           "trend": _trend_for_blog(db, trend_id), "options": {"use_llm": bool(polish), "ai_note": True}}
    notes = []
    try:
        meta = blog.generate_post(req, folder)
    except Exception:
        return _home(request, db, member, status_code=500, f=form, errors=["글을 만들지 못했습니다. 입력을 확인하고 다시 시도해 주세요."])
    if use_ai:
        _ai_count(folder)
    info = (meta.get("generator") or {}).get("llm") or {}
    if polish:
        if info.get("error"):
            notes.append("AI 문장 다듬기를 하지 못해 템플릿 문장을 썼습니다.")
        else:
            notes.append(f"AI가 {info.get('changed', 0)}개 문단을 다듬었고 {info.get('kept', 0)}개 문단은 원문을 유지했습니다.")
    cap = None
    if caption:
        try:
            cap = blog.make_caption(req)
            (folder / f"{pid}_caption.txt").write_text(cap["caption"] + "\n\n" + " ".join(cap["hashtags"]) + "\n", encoding="utf-8")
        except Exception:
            notes.append("인스타그램 캡션을 만들지 못했습니다(숫자·표현 점검에 걸렸거나 AI 호출 실패). 다시 눌러 보세요.")

    html = Path(meta["html_file"]).read_text(encoding="utf-8")
    body = html.split("<!--BLOG_START-->", 1)[-1].split("<!--BLOG_END-->", 1)[0]
    body = re.sub(r'src="([\w\-\.]+)"', lambda m: f'src="/app/blog/file/{m.group(1)}"', body)
    lint = meta.get("lint") or {}
    return _render(request, db, member, result=True, body=body, title=meta["title"], lint_ok=lint.get("ok", False),
                   lint_issues=lint.get("issues", []), notes=notes + list(meta.get("warnings", [])),
                   caption=cap, ai_used=bool((meta.get("generator") or {}).get("llm_used")),
                   unfilled=bool(meta.get("unfilled_image_slots")))


@router.get("/app/blog/file/{name}")
def blog_file(name: str, request: Request, db: Session = Depends(get_db)):
    member = member_of(request, db)
    if not member:
        return RedirectResponse("/login", status_code=303)
    if not re.fullmatch(r"[\w\-\.]+\.(png|jpg|jpeg)", name) or not name.startswith(f"m{member.id}_"):
        return RedirectResponse("/app/blog", status_code=303)
    path = (OUT_ROOT / f"m{member.id}" / name)
    if not path.is_file():
        return RedirectResponse("/app/blog", status_code=303)
    return FileResponse(path)
