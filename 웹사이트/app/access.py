"""보고서 열람 권한. 결제 연동은 없다.

- 상세 분석 보고서(유료): 서버 설정(SSG_UNLOCK_ALL=1)으로 전체를 해제/잠금한다.
  사용자별 해제 상태는 4단계에서 detail_unlocked 안쪽만 바꿔 붙인다.
- 동 단위 보고서 무료 요약(리드마그넷): 무료 신청을 마친 사람만 본다.
  신청할 때 만든 열람 키를 쿠키(ssg_lead)나 주소의 key로 확인한다.
"""
from fastapi import Request
from sqlalchemy.orm import Session

from .config import unlock_all
from .models import Lead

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
