"""보고서 열람 권한. 결제 연동은 없다.

- 상세 분석 보고서(유료): 서버 설정(SSG_UNLOCK_ALL=1)으로 전체를 해제/잠금한다.
  사용자별 해제 상태는 4단계에서 detail_unlocked 안쪽만 바꿔 붙인다.
- 동 단위 상세 보고서: 위 전체 해제이거나, 신청자가 그 동·업종을 테스트 결제한 경우에 열린다
  (routers/pay.py, 실제 결제는 일어나지 않는다).
- 동 단위 보고서 무료 요약(리드마그넷): 무료 신청을 마친 사람만 본다.
  신청할 때 만든 열람 키를 쿠키(ssg_lead)나 주소의 key로 확인한다.
"""
from fastapi import Request
from sqlalchemy.orm import Session

from .config import unlock_all
from .models import Lead, Payment

LEAD_COOKIE = "ssg_lead"
LEAD_COOKIE_DAYS = 30


def detail_unlocked(request: Request) -> bool:
    return unlock_all()


def lead_of(request: Request, db: Session) -> Lead | None:
    """열람 키로 신청자를 찾는다. 없거나 틀리면 None."""
    token = request.query_params.get("key") or request.cookies.get(LEAD_COOKIE)
    if not token or len(token) > 64:
        return None
    return db.query(Lead).filter(Lead.access_token == token).first()


def report_allowed(request: Request, db: Session) -> bool:
    """동 단위 보고서를 열 수 있는가(신청자이거나 점검용 전체 해제)."""
    return detail_unlocked(request) or lead_of(request, db) is not None


def report_paid(request: Request, db: Session, dong: str, industry: str) -> bool:
    """이 신청자가 해당 동·업종 상세 보고서를 (테스트) 결제했는가."""
    lead = lead_of(request, db)
    if not lead:
        return False
    return db.query(Payment).filter(
        Payment.lead_id == lead.id, Payment.adong_code == dong,
        Payment.industry_code == industry, Payment.status == "테스트 승인").first() is not None


def report_detail_unlocked(request: Request, db: Session, dong: str, industry: str) -> bool:
    """동 단위 상세 보고서를 볼 수 있는가(전체 해제이거나 그 보고서를 결제함)."""
    return detail_unlocked(request) or report_paid(request, db, dong, industry)
