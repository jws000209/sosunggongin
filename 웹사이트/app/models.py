"""테이블 정의. 분석 테이블(DATA_TABLES)은 영남·순관의 결과로 교체될 수 있는 계약이다.
웹 화면은 이 테이블의 컬럼만 읽는다."""
from datetime import datetime

from sqlalchemy import Column, DateTime, Float, Index, Integer, String, Text

from .db import Base


# ---------------- 분석 데이터 (적재 대상) ----------------
class Store(Base):
    """상가(상권)정보 점포 1행. 상가업소번호가 기본키."""
    __tablename__ = "stores"
    store_id = Column(String(30), primary_key=True)
    region = Column(String(10), nullable=False)          # 광주 / 전남
    sigungu_code = Column(String(5), nullable=False)
    sigungu_name = Column(String(20), nullable=False)
    adong_code = Column(String(10), nullable=False)       # 행정동코드(동명은 중복되므로 코드로 구분)
    adong_name = Column(String(30), nullable=False)
    large_code = Column(String(4), nullable=False)
    large_name = Column(String(20), nullable=False)
    mid_code = Column(String(6), nullable=False)
    mid_name = Column(String(40), nullable=False)
    sub_code = Column(String(8), nullable=False)
    sub_name = Column(String(60), nullable=False)
    name = Column(String(200))                            # 상호
    branch = Column(String(100))                          # 지점명
    lat = Column(Float, nullable=False)
    lon = Column(Float, nullable=False)
    __table_args__ = (
        Index("ix_stores_gu_cat", "sigungu_code", "large_code", "mid_code", "sub_code"),
        Index("ix_stores_dong", "adong_code"),
    )


class StoreGrid(Base):
    """점포가 속한 250m 격자."""
    __tablename__ = "metric_store_grid"
    store_id = Column(String(30), primary_key=True)
    grid_id = Column(String(20), nullable=False, index=True)


class Grid(Base):
    __tablename__ = "metric_grid"
    grid_id = Column(String(20), primary_key=True)
    center_lat = Column(Float, nullable=False)
    center_lon = Column(Float, nullable=False)
    adong_code = Column(String(10))                       # 격자 안 점포가 가장 많은 행정동


class Competition(Base):
    """점포별 반경 300m 안 같은 소분류 다른 점포 수(14종 업종만)."""
    __tablename__ = "metric_competition"
    store_id = Column(String(30), primary_key=True)
    sub_code = Column(String(8), nullable=False, index=True)
    neighbors = Column(Integer, nullable=False)


class CompetitionSummary(Base):
    """범위(광주/구/동) x 업종별 경쟁 강도 요약과 등급."""
    __tablename__ = "metric_comp_summary"
    scope_type = Column(String(6), primary_key=True)      # city / gu / dong
    scope_code = Column(String(10), primary_key=True)     # 'GJ' / 구 코드 / 행정동코드
    sub_code = Column(String(8), primary_key=True)
    n_stores = Column(Integer, nullable=False)
    median = Column(Float)
    mean = Column(Float)
    p90 = Column(Float)
    share_ge5 = Column(Float)                             # 5개 이상 비중(0~1)
    share_zero = Column(Float)                            # 0개 비중(0~1)
    percentile = Column(Float)                            # 점포 수 기준 상대 위치(0~100)
    grade = Column(String(4))                             # 낮음 / 보통 / 높음


class Diversity(Base):
    __tablename__ = "metric_diversity"
    adong_code = Column(String(10), primary_key=True)
    n_stores = Column(Integer, nullable=False)
    n_mid = Column(Integer, nullable=False)
    entropy = Column(Float, nullable=False)               # 중분류 Shannon 엔트로피(ln)
    rank_city = Column(Integer)                           # 점포 300곳 이상 동만 순위


class LocationQuotient(Base):
    __tablename__ = "metric_lq"
    sigungu_code = Column(String(5), primary_key=True)
    sub_code = Column(String(8), primary_key=True)
    lq = Column(Float)


class StoreRoad(Base):
    """점포의 도로명(보고서의 밀집 구역 이름에 쓴다). stores 구조를 바꾸지 않으려고 따로 둔다."""
    __tablename__ = "store_road"
    store_id = Column(String(30), primary_key=True)
    road = Column(String(60))


class DongPopulation(Base):
    """행정동별 주민등록 인구(행정안전부). data/dong_population.csv에서 적재한다."""
    __tablename__ = "dong_population"
    adong_code = Column(String(10), primary_key=True)
    sigungu_code = Column(String(5), nullable=False)
    adong_name = Column(String(30), nullable=False)
    population = Column(Integer, nullable=False)
    households = Column(Integer, nullable=False)
    base_month = Column(String(7), nullable=False)        # 예: 2026-10


class DataMeta(Base):
    __tablename__ = "data_meta"
    key = Column(String(40), primary_key=True)
    value = Column(Text)


# 교체·재적재 대상 테이블(의존 순서)
DATA_TABLES = [
    "stores", "metric_store_grid", "metric_grid", "metric_competition",
    "metric_comp_summary", "metric_diversity", "metric_lq", "store_road", "dong_population",
    "data_meta",
]


# ---------------- 서비스 데이터 (재적재해도 보존) ----------------
class Lead(Base):
    """무료 신청자."""
    __tablename__ = "leads"
    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    name = Column(String(50), nullable=False)
    phone = Column(String(20))
    email = Column(String(120))
    region = Column(String(10), nullable=False, default="광주")
    sigungu_code = Column(String(5), nullable=False)      # 관심 구
    industry_level = Column(String(5), nullable=False)    # sub / large
    industry_code = Column(String(8), nullable=False)
    industry_name = Column(String(60), nullable=False)
    # 아래 3개는 2026-11-27 추가. 기존 DB에는 db.init_db가 열을 붙인다.
    adong_code = Column(String(10))                       # 관심 동(선택)
    adong_name = Column(String(30))
    access_token = Column(String(64), index=True)         # 보고서 열람 키(쿠키·링크에 싣는다)


class Payment(Base):
    """테스트 결제 기록. 결제 대행사와 연결되지 않으며 실제로 돈이 오가지 않는다."""
    __tablename__ = "payments"
    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    order_no = Column(String(24), nullable=False, unique=True, index=True)
    lead_id = Column(Integer, nullable=False, index=True)
    item = Column(String(40), nullable=False)             # 상세 분석 보고서
    adong_code = Column(String(10), nullable=False)
    adong_name = Column(String(30), nullable=False)
    industry_code = Column(String(8), nullable=False)
    industry_name = Column(String(60), nullable=False)
    amount = Column(Integer, nullable=False)              # 원
    method = Column(String(20), nullable=False)           # 화면에서 고른 결제 수단 이름
    status = Column(String(10), nullable=False, default="테스트 승인")


class ContentRequest(Base):
    """콘텐츠 신청 건(홍보 게시글 / 트렌드 릴스). 신청 화면은 4단계에서 만든다."""
    __tablename__ = "content_requests"
    id = Column(Integer, primary_key=True, autoincrement=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    lead_id = Column(Integer, index=True)
    requester_name = Column(String(50))
    contact = Column(String(120))
    content_type = Column(String(20), nullable=False)     # 홍보 게시글 / 트렌드 릴스
    sigungu_code = Column(String(5))
    industry_name = Column(String(60))
    note = Column(Text)
    status = Column(String(10), nullable=False, default="접수")  # 접수/생성 중/게시 완료/실패
    blog_post_url = Column(String(500))                   # 네이버 블로그 게시 주소(게시 에이전트가 채움)
    blog_posted_at = Column(DateTime)
