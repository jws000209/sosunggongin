"""행정동 상권 분석 보고서: 화면(/report), PDF(/report.pdf), 행정동 목록(/api/dongs).

무료 요약(1쪽)은 무료 신청을 마친 사람만(access.report_allowed), 상세본은 해제된 경우만
보여 준다(access.report_detail_unlocked: 전체 해제 또는 테스트 결제). 신청 전이면 신청 폼으로 보낸다.
"""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from sqlalchemy.orm import Session

from .. import report as R
from ..access import (
    LEAD_COOKIE, LEAD_COOKIE_DAYS, lead_of, report_allowed, report_detail_unlocked,
)
from ..db import get_db
from .pages import templates

router = APIRouter()
templates.env.filters["n"] = lambda v, d=0: "-" if v is None else f"{v:,.{d}f}"

_BROWSERS = (
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
)


def _browser() -> str | None:
    """PDF 변환에 쓸 Chrome/Edge. SSG_CHROME → 흔한 설치 경로 → PATH 순서로 찾는다."""
    cand = [os.environ.get("SSG_CHROME"), *_BROWSERS,
            *(shutil.which(n) for n in ("google-chrome", "chromium", "chromium-browser", "msedge"))]
    return next((c for c in cand if c and Path(c).exists()), None)


def _to_apply(db: Session, dong: str, industry: str) -> RedirectResponse:
    """신청 전이면 고른 동·업종을 채운 무료 신청 폼으로 보낸다."""
    gu = next((g for g, ds in R.dong_options(db).items() if any(d["code"] == dong for d in ds)), "")
    return RedirectResponse(f"/?need=report&gu={gu}&dong={quote(dong)}"
                            f"&industry={quote(_industry_code(industry))}#apply", status_code=303)


def _industry_code(value: str) -> str:
    """'sub:I21201', 'large:I2', 'I21201' 모두 코드만 남긴다."""
    return (value or "").rpartition(":")[2].strip()


def _render(request: Request, db: Session, dong: str, industry: str, tier: str, for_pdf: bool) -> tuple[str, dict]:
    try:
        r = R.build(db, dong, _industry_code(industry))
    except R.ReportError as e:
        raise HTTPException(422, str(e))
    unlocked = report_detail_unlocked(request, db, dong, r["meta"]["industry"]["code"])
    r["_unlocked"] = unlocked
    full = tier != "free" and unlocked
    query = f"dong={dong}&industry={r['meta']['industry']['code']}"
    html = templates.get_template("report.html").render(
        r=r, tier="full" if full else "free", unlocked=unlocked, for_pdf=for_pdf,
        query=query, pdf_available=bool(_browser()), **r)
    return html, r


@router.get("/report", response_class=HTMLResponse)
def report_page(request: Request, dong: str = "", industry: str = "", tier: str = "",
                db: Session = Depends(get_db)):
    if not report_allowed(request, db):
        return _to_apply(db, dong, industry)
    try:
        html, _ = _render(request, db, dong, industry, tier, for_pdf=False)
    except HTTPException as e:
        if e.status_code == 422:      # 동·업종이 빠졌거나 잘못됐으면 선택 화면으로 돌려보낸다
            return RedirectResponse("/analysis", status_code=303)
        raise
    resp = HTMLResponse(html)
    # 메일·문자의 key 링크로 들어온 신청자는 쿠키를 심어 PDF와 다른 동도 이어서 보게 한다.
    lead = lead_of(request, db) if request.query_params.get("key") else None
    if lead:
        resp.set_cookie(LEAD_COOKIE, lead.access_token, max_age=LEAD_COOKIE_DAYS * 86400,
                        httponly=True, samesite="lax")
    return resp


@router.get("/report.pdf")
def report_pdf(request: Request, dong: str = "", industry: str = "", tier: str = "",
               db: Session = Depends(get_db)):
    if not report_allowed(request, db):
        return _to_apply(db, dong, industry)
    browser = _browser()
    if not browser:
        raise HTTPException(501, "이 서버에는 PDF 변환용 Chrome/Edge가 없습니다. "
                                 "보고서 화면에서 인쇄(Ctrl+P) → PDF로 저장을 이용해 주세요.")
    html, r = _render(request, db, dong, industry, tier, for_pdf=True)
    with tempfile.TemporaryDirectory() as tmp:
        src, out = Path(tmp) / "report.html", Path(tmp) / "report.pdf"
        src.write_text(html, encoding="utf-8")
        try:
            subprocess.run([browser, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                            f"--user-data-dir={Path(tmp) / 'profile'}",
                            f"--print-to-pdf={out}", src.as_uri()],
                           check=True, capture_output=True, timeout=60)
            pdf = out.read_bytes()
        except (subprocess.SubprocessError, OSError):
            raise HTTPException(500, "PDF를 만들지 못했습니다. 보고서 화면에서 인쇄 → PDF로 저장을 이용해 주세요.")
    m = r["meta"]
    kind = "상권분석요약" if tier == "free" or not r["_unlocked"] else "상권분석보고서"
    name = f"{kind}_{m['gu']}_{m['dong']}_{m['industry']['name']}_{m['store_month'].replace('-', '')}.pdf"
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}"})


@router.get("/api/dongs", tags=["analysis"])
def dongs(db: Session = Depends(get_db)):
    """{구 코드: [{code, name}]}"""
    try:
        return R.dong_options(db)
    except R.ReportError as e:
        raise HTTPException(503, str(e))
