"""관리자 화면: 무료 신청자 목록, 콘텐츠 신청 목록과 상태 변경.
비밀번호는 환경변수 SSG_ADMIN_PASSWORD, 없으면 data/admin_password.txt(처음 한 번 만들어 둠)."""
import hashlib
import hmac
import os
import secrets
import time
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import BASE_DIR, GWANGJU_GU
from ..db import get_db
from ..models import ContentRequest, Lead
from .pages import templates

router = APIRouter(prefix="/admin")

PASSWORD_FILE = BASE_DIR / "data" / "admin_password.txt"   # 웹으로 제공하지 않음
COOKIE = "ssg_admin"
SESSION_SECONDS = 8 * 3600
PAGE_SIZE = 50
MAX_PAGE = 100000                                           # 너무 큰 쪽 번호가 DB 오류가 되지 않게
MAX_ID = 2**31 - 1
STATUSES = ["접수", "생성 중", "게시 완료", "실패"]
_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"               # 헷갈리는 글자 제외
_fails: dict[str, list[float]] = {}                         # 접속 주소별 로그인 실패 시각
MAX_FAILS, FAIL_WINDOW = 5, 600

templates.env.filters["kst"] = lambda v, f="%Y-%m-%d %H:%M": (
    "-" if not v else (v + timedelta(hours=9)).strftime(f))     # DB에는 UTC로 저장됨
templates.env.filters["gu"] = lambda code: GWANGJU_GU.get(code, code or "-")


def _password() -> str:
    env = os.environ.get("SSG_ADMIN_PASSWORD")
    if env:
        return env
    if PASSWORD_FILE.is_file():
        value = PASSWORD_FILE.read_text(encoding="utf-8").strip()
        if value:
            return value
    value = "".join(secrets.choice(_ALPHABET) for _ in range(10))
    PASSWORD_FILE.parent.mkdir(parents=True, exist_ok=True)
    PASSWORD_FILE.write_text(value + "\n", encoding="utf-8")
    return value


def _token() -> str:
    """비밀번호가 바뀌면 이전 로그인은 자동으로 무효가 된다."""
    return hmac.new(_password().encode(), b"ssg-admin-v1", hashlib.sha256).hexdigest()


def require_admin(request: Request) -> None:
    got = request.cookies.get(COOKIE, "")
    if not hmac.compare_digest(got.encode(), _token().encode()):
        raise HTTPException(status_code=303, headers={"Location": "/admin/login"})


def _page(request: Request, name: str, status_code: int = 200, **ctx):
    resp = templates.TemplateResponse(request, name, {"request": request, **ctx}, status_code=status_code)
    resp.headers["Cache-Control"] = "no-store"
    resp.headers["X-Robots-Tag"] = "noindex, nofollow"
    return resp


def _counts(db: Session) -> dict:
    by_status = dict(db.execute(select(ContentRequest.status, func.count()).group_by(ContentRequest.status)).all())
    return {
        "leads": db.scalar(select(func.count()).select_from(Lead)) or 0,
        "requests": sum(by_status.values()),
        "by_status": {s: by_status.get(s, 0) for s in STATUSES},
    }


# ---------------- 로그인 ----------------
@router.get("/login")
def login_form(request: Request):
    return _page(request, "admin_login.html", error="")


@router.post("/login")
def login(request: Request, password: str = Form("")):
    who = request.client.host if request.client else "-"
    now = time.time()
    recent = [t for t in _fails.get(who, []) if now - t < FAIL_WINDOW]
    if len(recent) >= MAX_FAILS:
        return _page(request, "admin_login.html", 429,
                     error="비밀번호를 여러 번 틀렸습니다. 10분 뒤에 다시 시도해 주세요.")
    if not hmac.compare_digest(password.strip().encode(), _password().encode()):
        _fails[who] = recent + [now]
        return _page(request, "admin_login.html", 401, error="비밀번호가 맞지 않습니다.")
    _fails.pop(who, None)
    resp = RedirectResponse("/admin/leads", status_code=303)
    resp.set_cookie(COOKIE, _token(), max_age=SESSION_SECONDS, httponly=True, samesite="strict", path="/admin")
    return resp


@router.post("/logout")
def logout():
    resp = RedirectResponse("/admin/login", status_code=303)
    resp.delete_cookie(COOKIE, path="/admin")
    return resp


# ---------------- 목록 ----------------
@router.get("")
def home(_: None = Depends(require_admin)):
    return RedirectResponse("/admin/leads", status_code=303)


@router.get("/leads")
def leads(request: Request, page: int = 1, db: Session = Depends(get_db), _: None = Depends(require_admin)):
    c = _counts(db)
    page = min(max(page, 1), MAX_PAGE)
    rows = db.execute(select(Lead).order_by(Lead.created_at.desc(), Lead.id.desc())
                      .limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE)).scalars().all()
    return _page(request, "admin_leads.html", tab="leads", counts=c, rows=rows, page=page,
                 pages=max(-(-c["leads"] // PAGE_SIZE), 1))


@router.get("/requests")
def requests_list(request: Request, status: str = "", page: int = 1,
                  db: Session = Depends(get_db), _: None = Depends(require_admin)):
    c = _counts(db)
    status = status if status in STATUSES else ""
    page = min(max(page, 1), MAX_PAGE)
    q = select(ContentRequest)
    if status:
        q = q.where(ContentRequest.status == status)
    total = c["by_status"][status] if status else c["requests"]
    rows = db.execute(q.order_by(ContentRequest.created_at.desc(), ContentRequest.id.desc())
                      .limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE)).scalars().all()
    return _page(request, "admin_requests.html", tab="requests", counts=c, rows=rows, page=page,
                 pages=max(-(-total // PAGE_SIZE), 1), status=status, statuses=STATUSES)


@router.post("/requests/{rid}/status")
def set_status(rid: int, status: str = Form(""), back: str = Form(""),
               db: Session = Depends(get_db), _: None = Depends(require_admin)):
    if status not in STATUSES:
        raise HTTPException(400, "상태 값이 올바르지 않습니다.")
    row = db.get(ContentRequest, rid) if 0 < rid <= MAX_ID else None
    if not row:
        raise HTTPException(404, "신청 건을 찾을 수 없습니다.")
    row.status = status
    row.updated_at = datetime.utcnow()
    db.commit()
    tail = back if back.startswith("?") and "\n" not in back and "\r" not in back else ""
    return RedirectResponse("/admin/requests" + tail, status_code=303)
