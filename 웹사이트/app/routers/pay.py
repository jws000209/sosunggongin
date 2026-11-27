"""테스트 결제: 결제 화면(/pay), 결제 처리(POST /pay), 결제 완료(/pay/done).

졸업 프로젝트 시연용이다. 결제 대행사와 연결하지 않고 카드 번호도 받지 않는다.
'테스트 결제하기'를 누르면 payments에 기록만 남기고 해당 동·업종 상세 보고서를 연다.
"""
import secrets
from datetime import datetime
from urllib.parse import quote

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from .. import report as R
from ..access import lead_of, report_detail_unlocked
from ..config import REPORT_PRICE
from ..db import get_db
from ..models import Payment
from .pages import _ctx, templates

router = APIRouter()
ITEM = "상세 분석 보고서"
METHODS = ("신용·체크카드", "간편결제", "계좌이체")


def _target(db: Session, dong: str, industry: str):
    """동·업종 이름을 찾는다. 잘못된 값이면 None."""
    code = (industry or "").rpartition(":")[2].strip()
    try:
        ind = R.industry_info(R._frames(db)[0], code)
    except R.ReportError:
        return None
    for gu, dongs in R.dong_options(db).items():
        for d in dongs:
            if d["code"] == dong:
                return {"gu_code": gu, "dong": d, "industry": ind,
                        "query": f"dong={dong}&industry={ind['code']}"}
    return None


def _to_apply(t: dict | None, dong: str, industry: str) -> RedirectResponse:
    gu = t["gu_code"] if t else ""
    return RedirectResponse(f"/?need=report&gu={gu}&dong={quote(dong)}"
                            f"&industry={quote((industry or '').rpartition(':')[2])}#apply", status_code=303)


@router.get("/pay")
def pay_page(request: Request, dong: str = "", industry: str = "", db: Session = Depends(get_db)):
    t = _target(db, dong, industry)
    if not lead_of(request, db):
        return _to_apply(t, dong, industry)
    if not t:
        return RedirectResponse("/analysis", status_code=303)
    if report_detail_unlocked(request, db, dong, t["industry"]["code"]):
        return RedirectResponse(f"/report?{t['query']}", status_code=303)
    return templates.TemplateResponse(request, "pay.html", _ctx(
        request, db, t=t, item=ITEM, amount=REPORT_PRICE, methods=METHODS, errors=[]))


@router.post("/pay")
def pay_submit(request: Request, dong: str = Form(""), industry: str = Form(""),
               method: str = Form(""), agree: str = Form(""), db: Session = Depends(get_db)):
    t = _target(db, dong, industry)
    lead = lead_of(request, db)
    if not lead:
        return _to_apply(t, dong, industry)
    if not t:
        return RedirectResponse("/analysis", status_code=303)
    errors = []
    if method not in METHODS:
        errors.append("결제 수단을 선택해 주세요.")
    if agree != "1":
        errors.append("테스트 결제 안내에 동의해 주세요.")
    if errors:
        return templates.TemplateResponse(request, "pay.html", _ctx(
            request, db, t=t, item=ITEM, amount=REPORT_PRICE, methods=METHODS, errors=errors,
            method=method), status_code=400)
    order_no = f"T{datetime.now():%Y%m%d}-{secrets.randbelow(10**6):06d}"
    db.add(Payment(order_no=order_no, lead_id=lead.id, item=ITEM, adong_code=dong,
                   adong_name=t["dong"]["name"], industry_code=t["industry"]["code"],
                   industry_name=t["industry"]["name"], amount=REPORT_PRICE, method=method))
    db.commit()
    return RedirectResponse(f"/pay/done?order={order_no}", status_code=303)


@router.get("/pay/done")
def pay_done(request: Request, order: str = "", db: Session = Depends(get_db)):
    lead = lead_of(request, db)
    pay = db.query(Payment).filter(Payment.order_no == order).first() if lead else None
    if not pay or pay.lead_id != lead.id:      # 남의 주문 번호로는 볼 수 없다
        return RedirectResponse("/", status_code=303)
    return templates.TemplateResponse(request, "pay_done.html", _ctx(
        request, db, pay=pay, query=f"dong={pay.adong_code}&industry={pay.industry_code}"))
