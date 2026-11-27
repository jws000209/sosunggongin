"""상세 분석 보고서(유료)의 잠금/해제 상태. 결제 연동은 없다.

지금은 서버 설정(SSG_UNLOCK_ALL=1)으로 전체를 해제/잠금한다.
사용자별 해제 상태는 4단계에서 이 함수 안쪽만 바꿔 붙인다.
"""
from fastapi import Request

from .config import unlock_all


def detail_unlocked(request: Request) -> bool:
    return unlock_all()
