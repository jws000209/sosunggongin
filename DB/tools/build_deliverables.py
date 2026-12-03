"""산출문서 3종을 양식(hwpx)에서 만든다.

  산출문서양식/테이블명세서_팀명.hwpx              → 산출문서/테이블명세서.hwpx
  산출문서양식/데이터베이스요구사항분석서_팀명.hwpx  → 산출문서/데이터베이스요구사항분석서.hwpx
  산출문서양식/데이터_명세서_양식.hwpx              → 산출문서/데이터명세서.hwpx

테이블·컬럼은 supabase/migrations/*.sql 과 docs/DB설계서.md 를 읽어 만든다(손으로 옮겨 적지 않는다).
요구사항·데이터 목록은 이 파일의 REQS, DATASETS 를 고친 뒤 다시 실행한다. 원본 양식은 수정하지 않는다.

실행:  .venv\\Scripts\\python.exe -I tools\\build_deliverables.py [--team 팀명] [--author 이름] [--only table|req|data]
"""
from __future__ import annotations

import argparse
import datetime
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import schema_spec as S  # noqa: E402
from hwpx_forms import Form, Table, dump_text  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
FORMS = ROOT / "산출문서양식"
OUT = ROOT / "산출문서"

PROJECT_NAME = "소성공인 - 지역산업연계 데이터 분석 서비스"  # [제안] 이미지 제목과 랜딩 서비스명을 합친 이름. 팀 확인 필요

import design_content as D  # noqa: E402

# 테이블 이름·한글 이름·설명·컬럼 한글 이름은 tools/design_content.py 에 있다(설계서와 같은 원본).
ORDER = D.ORDER
TABLE_META = {t["name"]: (t["kr"], t["purpose"].replace("`", "")) for t in D.TABLES}  # 테이블명(한글), 설명
LOGICAL: dict[str, str] = {}
LOGICAL_BY_TABLE = {(t["name"], c[0]): c[1] for t in D.TABLES for c in t["cols"]}

# 요구사항 정의서: (ID, 구분, 요구사항명, 상세 내용, 출처, 관련 테이블)
REQS = [
    ("REQ-01", "기능", "회원 가입·로그인", "이메일로 가입하고 로그인한다. 가입 확인 메일과 비밀번호 확인은 Supabase Auth가 하고, DB에는 이름·이메일·Auth 사용자 ID만 둔다(Auth를 쓰지 않는 설정에서는 비밀번호 해시를 저장). 로그인 상태는 쿠키와 맞춰 본다.", "웹사이트", "members, member_sessions"),
    ("REQ-02", "기능", "무료 신청과 열람 키", "랜딩에서 이름, 연락처, 관심 구·업종(·동)을 받아 무료 신청을 저장하고, 상세 보고서를 볼 수 있는 열람 키를 발급한다. 표는 2026-12-03에 다시 만들었다(비어 있음, 웹사이트는 아직 이 DB에 연결하지 않음).", "이미지, 웹사이트", "leads"),
    ("REQ-03", "기능", "동 단위 상권 분석 보고서", "행정동과 업종을 고르면 점포 수, 밀집, 경쟁 강도, 입지계수, 인구당 점포 수를 계산해 요약(1쪽)과 상세(5쪽 안팎)로 보여 주고 PDF로 저장한다. 요약은 누구나, 상세는 무료 신청을 마친 사람이 본다.", "이미지, 웹사이트", "stores, store_road, dong_population, metric_*"),
    ("REQ-04", "기능", "상가정보 적재", "소상공인시장진흥공단 상가(상권)정보를 CSV에서 읽어 점포 단위로 저장한다. 다시 적재하면 분석 테이블을 통째로 교체한다. 기준 시점은 2026-09 한 분기이다.", "웹사이트", "stores, store_road, data_meta"),
    ("REQ-05", "기능", "상권 지표 계산·저장", "250m 격자 밀집도, 반경 300m 경쟁 강도와 등급, 중분류 다양성(엔트로피), 시군구 입지계수를 계산해 저장한다.", "웹사이트", "metric_store_grid, metric_grid, metric_competition, metric_comp_summary, metric_diversity, metric_lq"),
    ("REQ-06", "기능", "행정동 인구 연계", "행정안전부 주민등록 인구·세대(2026-10)를 행정동 단위로 저장해 인구 1,000명당 점포 수 같은 지표에 쓴다. 성별·연령대(10세 단위) 인구는 별도 표에 저장한다. 거주지 기준이며 유동인구가 아니다.", "웹사이트, 제안", "dong_population, dong_population_age"),
    ("REQ-07", "기능", "유동인구 데이터 연계", "소상공인365 빅데이터의 행정동별 유동인구(월, 성별·연령대)를 저장해 보고서에 더한다. 지금은 팀이 받아 온 2026-09 한 달 파일뿐이며, API 호출 방법과 이용 조건(저장·재가공·공개)은 확인 전이다. 통신사 추정치라 주민등록 인구와 섞어 쓰지 않는다.", "결정, 제안", "dong_floating_population"),
    ("REQ-08", "기능", "트렌드 영상 랭킹", "주간 인기 영상을 순위, 분야(패션·여행·챌린지·음식·밈), 플랫폼과 함께 보여 주고 영상별 형식 분석(훅·컷 리듬·전환·구도·자막)을 제공한다. 영상 파일은 저장하지 않고 주소·썸네일 주소만 둔다.", "이미지, 랜딩, 웹사이트", "trend_videos"),
    ("REQ-09", "기능", "촬영 가이드와 자동 편집 초안", "랭킹의 영상을 따라 찍도록 컷별 가이드를 보여 주고, 올라온 컷으로 초안 영상을 만든다. 가이드·실루엣·결과는 DB가 아니라 파일로 관리한다.", "웹사이트", "trend_videos"),
    ("REQ-10", "기능", "마케팅 설정", "지역·업종을 고르고 플랫폼(인스타그램·네이버 블로그), 사진·동영상, 자료 올리기 순서로 마케팅 설정을 저장한다. 올린 파일은 서버 폴더에 두고 DB에는 이름·크기만 둔다. 이 기능의 표는 2026-12-02 비어 있어 지웠고, 필요할 때 다시 만든다.", "웹사이트", "(추후) campaigns, campaign_files"),
    ("REQ-11", "기능", "콘텐츠 신청과 테스트 결제", "홍보 게시글 또는 트렌드 릴스를 신청하고 테스트 결제를 기록한다. 결제 대행사와 연결되지 않고 카드 정보를 받지 않는다. 상태는 결제 대기, 접수, 생성 중, 게시 완료, 실패로 바뀐다. 신청 표는 2026-12-03에 다시 만들었고(비어 있음), 결제 표는 지운 채라 필요할 때 다시 만든다.", "이미지, 웹사이트", "content_requests, (추후) content_payments"),
    ("REQ-12", "기능", "네이버 블로그 글 생성·게시", "신청 내용으로 블로그 글을 만들고 Chrome 로그인 자동화로 글쓰기 화면을 채운다. 발행 직전에서 멈추고 사람이 발행한다. 게시된 글 주소는 신청 건에 기록한다. 표는 2026-12-03에 다시 만들었다(비어 있음).", "이미지, 웹사이트", "content_requests"),
    ("REQ-13", "기능", "숏폼 영상 원자료 보관", "팀이 모은 숏폼 영상(유튜브 쇼츠·인스타 릴스·틱톡) 원자료를 영상 1건당 1행으로 주마다 보관한다. 랭킹의 재료이며 서버만 읽는다. 영상 파일과 유튜브 설명은 저장하지 않는다. 숏폼 원자료 표는 2026-12-02 비어 있어 지웠고, 이용 조건이 정해져 적재할 수 있을 때 다시 만든다.", "결정", "(추후) shortform_videos, trend_videos"),
    ("REQ-14", "기능", "n8n 자동 상권분석 보고서", "n8n으로 인구·유동인구를 주기적으로 받아 저장하고, 신청이 들어오면 동·업종 보고서를 자동으로 만들어 전달한다. 보류 중이며 초안(연령별 인구 월간 갱신)만 있고 n8n에서 실행해 보지 않았다.", "결정", "(보류) dong_population_age, dong_floating_population"),
    ("REQ-15", "기능", "관리자 화면", "신청 건의 제작·게시 상태를 바꾸고 트렌드 영상을 검수하고, 열람 권한을 수동으로 주고 회수하며, 모든 변경을 작업 기록에 남긴다. 화면은 아직 없고 표만 만들었다(관리자 계정, 작업 기록, 열람 권한, 신청 상태 이력, 영상 검수 칸). 신청 표(`leads`, `content_requests`)는 다시 만들어 연결할 수 있다.", "이미지, 제안", "admin_users, admin_audit_log, access_grants, content_request_events, trend_videos, content_requests"),
    ("REQ-16", "비기능", "DB 통합", "웹사이트와 분석·수집 작업이 같은 Supabase DB를 쓴다. 웹사이트 테이블 구조를 기준으로 한다.", "결정", f"(전체 {len(D.ORDER)}개)"),
    ("REQ-17", "비기능", "접근 통제", "모든 테이블에 RLS를 켜고 공개 정책을 만들지 않는다. 서버·n8n만 서버 키로 접근한다. 서버 키는 화면 코드에 넣지 않는다. 그래서 랜딩 화면은 서버나 미리 뽑은 파일을 거쳐 읽는다.", "제안", f"(전체 {len(D.ORDER)}개)"),
    ("REQ-18", "비기능", "개인정보 보호", "비밀번호는 해시 또는 Auth에만 둔다. 신청자 연락처는 서버만 읽는다. 숏폼 원자료의 유튜브 설명(이메일 포함)은 저장하지 않는다. 작성자 이름 저장 여부와 동의 기록은 정해야 한다. 숏폼 원자료 표는 지웠고 다시 만들 때 적용한다.", "제안", "members, leads, (추후) shortform_videos"),
    ("REQ-19", "비기능", "데이터 기준 시점 표시", "상가정보(2026-09), 인구(2026-10), 유동인구(2026-09)의 기준 시점을 보고서에 밝힌다. 분기·월별 비교는 다음 갱신 뒤 가능하다. 사업체·종사자(2020~2024)와 폐업자(2023~2025)의 기준 연도도 함께 밝힌다.", "웹사이트, 제안", "stores, dong_population, dong_population_age, dong_floating_population, dong_business_stats, gu_closure_stats, data_meta"),
    ("REQ-20", "기능", "요금제와 내 가게 정보", "회원은 무료/유료 요금제와 만료 시각, 내 가게 정보(가게 이름, 구·동, 업종)를 가진다. 무료/유료 정책은 팀이 정해야 하며, 칸은 SQL로 더해 DB에 있으며 웹사이트 코드는 아직 쓰지 않는다. 로그인한 회원의 신청·결제 내역은 신청·결제 표를 다시 만들 때 회원 번호 칸을 더해 조회한다.", "랜딩, 제안", "members"),
    ("REQ-21", "기능", "사업체·종사자·폐업 현황 연계", "통계청 사업체조사(동 단위, 2020~2024)와 폐업자 현황(구 단위, 2023~2025)을 저장해 직장인구 대용(종사자수), 사업체 추세, 구별 폐업 규모를 보고서에 더한다. 폐업자는 연간·구 단위·전 업종 합계라 폐업률이 아니며, 행정동 개편(진월동·중흥동 등)으로 동별 증감이 왜곡될 수 있어 메모를 함께 보여 준다.", "제안", "dong_business_stats, gu_closure_stats"),
]

# 데이터 명세서: 이름, 출처, 유형, 형식, 규모, 주요 구성, 샘플, 활용 목적, 활용 방법, 현재 단계, 활용 여부
DATASETS = [
    ("소상공인시장진흥공단 상가(상권)정보",
     "공공데이터포털 파일데이터 15083033(분기 갱신, CSV)과 오픈API 15012005(실시간). 이용허락범위 제한 없음, 무료.",
     "정형 데이터 (업소 위치·업종)", "CSV (파일), JSON·XML (API)",
     "전국 CSV 16개 지역 파일(약 1.4GB, 기준 2026-09). 웹사이트는 광주·전남을 적재하며, 지금 DB에는 광주 5개 구 76,445곳만 넣었다. API 시험 호출로 광주 동구 9,490곳 확인.",
     "상호, 지점명, 업종 대·중·소 코드·이름, 시군구·행정동 코드, 주소, 좌표(위도·경도), 상가업소번호.",
     "광주 동구 업소 수 9,490곳(API 시험 호출 1건, 상호 생략)",
     "동 단위 상권 분석 보고서의 기본 재료. 점포 수, 밀집, 경쟁 강도, 입지계수 계산",
     "분석 (격자·반경·입지계수) / 서비스 구현", "DB 적재 완료 (2026-12-02, 광주 5개 구 76,445행)", "활용 중"),
    ("행정동별 주민등록 인구 및 세대현황",
     "행정안전부 주민등록 인구통계(jumin.mois.go.kr), 기준 2026-10. 웹사이트 data/dong_population.csv.",
     "정형 데이터 (인구·세대)", "CSV",
     "광주 행정동 96개 (같은 자료의 다른 폴더 파일 기준 합계 인구 1,382,316명).",
     "행정동 코드, 시군구 코드, 동 이름, 인구, 세대수, 기준월. 거주지 기준이며 유동인구가 아니다.",
     "없음 (동별 합계 값만 있어 개인 식별 정보 없음)",
     "인구 1,000명당 점포 수, 상권 규모 대비 경쟁 지표",
     "분석 / 서비스 구현", "DB 적재 완료 (2026-12-02, 96행)", "활용 중"),
    ("행정동별 성별·연령별 주민등록 인구",
     "행정안전부 행정동 성별·연령별 인구현황(공공데이터포털 15097972, odcloud API, 월별 파일). 인증키는 공공데이터포털 일반 인증키.",
     "정형 데이터 (인구)", "JSON (API)",
     "월별 파일마다 전국 행정동 약 3,600개. 광주 5개 구 96개 동만 사용(2026-10, 합계 인구 1,382,316명).",
     "행정기관코드, 읍면동명, 계·남·여, 0~110세 이상 남녀별 인구. 10세 단위로 묶어 저장하고 연령별 합이 총인구와 같은지 검사.",
     "없음 (동별 집계 값만 있어 개인 식별 정보 없음)",
     "동네의 연령대 구성(예: 20대가 많은 동)을 보여 주고 업종·콘텐츠 추천에 활용",
     "분석 / 서비스 구현", "DB 적재 완료 (2026-12-02, 96행)", "활용 예정"),
    ("소상공인365 지역별 유동인구현황 (팀이 받은 파일)",
     "소상공인365 빅데이터(bigdata.sbiz.or.kr) > 통계 > 지역별 유동인구현황, 행정동 기준(통신사 제공 데이터). 팀이 화면에서 받아 정리한 파일 data/광주_동별_유동인구.xlsx(2026-12-02 조회). 저장·재가공·공개 허용 범위는 확인 필요.",
     "정형 데이터 (유동인구)", "XLSX (시트 2개: 동별, 구별 합계)",
     "광주 5개 구 96개 동, 2026-09 한 달 한 번뿐. 광주 전체 유동인구 8,463,570.",
     "구, 행정동, 유동인구수, 업소수, 남·여, 10대~60대 이상 6개 연령대. 행정동 코드는 없어 구·동 이름으로 코드를 붙임. 10세 미만은 없음.",
     "없음 (동별 집계 값만 있어 개인 식별 정보 없음)",
     "동 단위 보고서에 유동인구와 연령 구성을 더하고, 주민등록 인구(거주지)와 구분해 보여 줌",
     "분석 / 서비스 구현", "DB 적재 완료 (2026-12-02, 96행, 합계 검증 완료)", "활용 예정"),
    ("숏폼 영상 원자료 (팀 제공 엑셀)",
     "팀 제공 파일 '숏폼_최근2주_원자료.xlsx'. 저장소의 숏폼분석 폴더에 수집 스크립트가 있음. 수집 방법과 서비스 이용 조건은 확인 필요(일부 행의 수집 경로에 로그인 계정 추천이 있음).",
     "정형 데이터 (영상 링크·통계) / 텍스트", "XLSX (시트 3개)",
     "유튜브 쇼츠 476건, 인스타 릴스 27건, 틱톡 38건 (총 541건). 게시 기간 2026-11-11 ~ 2026-11-26.",
     "영상 ID·링크, 작성자, 게시시각, 길이, 조회·좋아요·댓글·공유·저장 수, 해시태그, 캡션·제목. 순위·분야·형식 분석은 없음.",
     "유튜브 쇼츠 1건 예: 길이 25초, 조회 9,738, 좋아요 272, 댓글 6 (작성자·제목은 생략)",
     "랭킹의 재료로 보관하고, 점수 순으로 골라 분야·형식 분석을 붙여 랭킹 작성. 해시태그는 키워드 집계에 활용 가능",
     "분석 (점수·순위 계산) / 서비스 구현", "확보 완료 (DB 표는 비어 있어 지웠음, 적재 전)", "활용 예정"),
    ("행정동별 산업별 사업체수·종사자수",
     "KOSIS \"산업별 동별 사업체수 및 종사자수\" CSV 5개(구별). 발표 기관과 이용 조건(저장·재가공·공개)은 확인 필요.",
     "정형 데이터 (사업체·종사자 통계)", "CSV (cp949)",
     "광주 5개 구 96개 동, 2020~2024년(남구는 2020~2023), 산업 대분류 20종. 값이 비어 있는 셀 약 2,300개(비밀보장·해당 없음).",
     "행정동, 연도, 산업, 사업체수, 종사자수(남·여는 합계 산업만), 여성 대표자 사업체수.",
     "없음 (동별 집계 값만 있음)",
     "낮에 일하는 사람(직장인구 대용)으로 일터형·거주형 동 구분, 음식·숙박 사업체로 상가정보 교차 검증(순위상관 0.99), 5년 추세. 행정동 개편 구간은 주의",
     "분석 / 서비스 구현", "DB 적재 완료 (2026-12-02, 8,438행)", "활용 예정"),
    ("구별 폐업자 현황",
     "KOSIS 폐업자 현황(시·군·구) CSV(표 번호 9.8.16). 발표 기관과 이용 조건은 확인 필요.",
     "정형 데이터 (폐업자 수)", "CSV (cp949)",
     "광주 5개 구, 2023~2025년 연 단위. 법인·개인사업자(일반·간이·면세)별.",
     "구, 연도, 폐업자 총계, 법인, 개인사업자 소계와 유형별 폐업자 수.",
     "없음 (구 단위 집계 값만 있음)",
     "발표의 폐업 현황과 구별 폐업 규모 비교. 폐업률이 아니며 사업체 100곳당 폐업자는 참고 비율로만 사용",
     "분석 / 서비스 구현", "DB 적재 완료 (2026-12-02, 15행)", "활용 예정"),
    ("트렌드 영상 목록",
     "팀이 고른 영상 주소 10건과 oEmbed로 받은 제목·썸네일 주소. 웹사이트 data/trend_videos.json. 영상 파일은 저장하지 않음.",
     "정형 데이터 (영상 주소·메타 정보)", "JSON",
     "10건 (유튜브·틱톡·인스타 등 주소).",
     "영상 주소, 플랫폼, 영상 ID, 제목, 썸네일 주소, 분야, 순위, 형식 분석(JSON), 분석 모델·시각.",
     "없음 (공개 영상 주소의 메타 정보만 있음)",
     "랭킹 화면, 촬영 가이드, 콘텐츠 신청의 형식 선택",
     "서비스 구현", "DB 적재 완료 (2026-12-02, 10행)", "활용 중"),
    ("유튜브 자영업 마케팅 영상 댓글 (팀 자체 분석)",
     "유튜브 자영업 마케팅 영상의 댓글. 랜딩페이지에 '팀 자체 분석(고민·질문 댓글 197건)'으로 인용됨. 영상과 수집 방법은 확인 필요.",
     "텍스트", "미확인", "고민·질문 댓글 197건 (랜딩페이지 기재 기준)",
     "댓글 본문과 고민·질문 분류",
     "없음 (작성자 식별 정보는 익명화 필요)",
     "사장님의 고민 파악, 랜딩 문구('인스타 스레드 블로그 유튜브 다 어려워요')의 근거",
     "분석", "분석 (랜딩에 인용됨)", "활용 중"),
]


def logical(table: str, col: str) -> str:
    return LOGICAL_BY_TABLE.get((table, col)) or LOGICAL.get(col, col)


def scale(ratios: list[int], total: int) -> list[int]:
    w = [round(total * r / sum(ratios)) for r in ratios]
    w[-1] += total - sum(w)
    return w


def table_width(t: Table) -> int:
    return int(re.search(r'<hp:sz width="(\d+)"', t.head).group(1))


def load_specs():
    specs = S.parse_migrations()
    S.fill_notes(specs)
    missing = [t for t in ORDER if t not in specs]
    if missing:
        raise SystemExit(f"마이그레이션에서 못 찾은 테이블: {missing}")
    extra = [t for t in specs if t not in ORDER]
    if extra:
        print(f"[주의] ORDER에 없는 테이블이 있어 산출문서에서 빠집니다: {extra}")
    return specs


def fill_header(form: Form, project_cell_para_idx: int, project: str) -> None:
    t = form.table(project_cell_para_idx)
    t.set(0, 1, project)
    form.put(project_cell_para_idx, t)


# ───────────────────────── 테이블 명세서 ─────────────────────────
def _is_blank_para(p: str) -> bool:
    return "<hp:tbl" not in p and not "".join(re.findall(r"<hp:t>([^<]*)</hp:t>", p)).strip()


def tidy_table_spec_pages(form: Form) -> dict:
    """빈 쪽이 생기지 않게 정리한다(양식은 빈 문단을 잔뜩 넣어 쪽을 채우고, 쪽 나눔 설정이 하나도 없다).
    - 표지 끝의 빈 문단을 지우고 "1. 테이블 목록" 앞에서 쪽을 나눈다(빈 문단이 쪽을 넘치면 빈 쪽이 생김).
    - "2. 테이블 정의서" 앞의 빈 문단을 지우고 그 앞에서 쪽을 나눈다.
    - 문서 맨 끝의 빈 문단을 지운다(쪽이 가득 차면 그 문단 하나가 새 쪽이 됨).
    여러 번 실행해도 결과가 같다."""
    removed = 0
    for title in ("2. 테이블 정의서", "1. 테이블 목록"):   # 뒤쪽 제목부터(앞쪽 문단 번호가 안 밀리게)
        i = form.find(title)
        j = i
        while j > 0 and _is_blank_para(form.paras[j - 1]):
            j -= 1
        removed += i - j
        del form.paras[j:i]
        form.paras[j] = Form.with_page_break(form.paras[j])
    while form.paras and _is_blank_para(form.paras[-1]):
        form.paras.pop()
        removed += 1
    return {"removed_blank_paragraphs": removed}


def build_table_spec(specs, args) -> Path:
    form = Form(FORMS / "테이블명세서_팀명.hwpx")
    tp = form.table_paras()  # 0 제목, 1 과제명, 2 날짜, 3 목록, 4 정의서
    fill_header(form, tp[1], PROJECT_NAME)

    lst = form.table(tp[3])
    lst.resize_body(1, 4, len(ORDER))
    for i, name in enumerate(ORDER, start=1):
        kr = TABLE_META[name][0]
        lst.set_row(i, [kr, name, f"컬럼 {len(specs[name].columns)}개. " + D.BY_NAME[name]["card"]], col_pr=[None, None, "21"])
    form.put(tp[3], lst)

    base_idx = tp[4]
    blank = form.paras[base_idx + 1]
    blocks: list[str] = []
    for n, name in enumerate(ORDER):
        spec = specs[name]
        t = form.clone_table(base_idx)
        t.set(0, 3, args.date)
        t.set(0, 5, args.author)
        t.set(1, 1, TABLE_META[name][0])
        t.set(1, 3, name)
        t.set(2, 1, TABLE_META[name][1], para_pr="21")
        cols = spec.columns
        t.resize_body(4, 11, len(cols))
        for i, c in enumerate(cols):
            length = c.length or ""
            t.set_row(4 + i, [logical(name, c.name), c.name, c.type, length, S.yn(c.nn), S.yn(c.pk),
                              S.yn(bool(c.fk)), S.yn(c.uk), S.yn(c.ck), S.remark(c)],
                      col_pr=[None] * 9 + ["21"])
        # "Table 생성 스크립트" 칸(제목 행 + 내용 행 2줄)은 쪽 수가 너무 늘어나서 뺀다(2026-12-02 사용자 요청).
        # 양식 구조가 달라졌다면 엉뚱한 행을 지우지 않도록 멈춘다.
        if not t.text(len(t.rows) - 2, 0).startswith("Table 생성 스크립트"):
            raise SystemExit("양식 구조가 달라졌습니다: 'Table 생성 스크립트' 행을 찾지 못했습니다.")
        del t.rows[-2:]
        # 쪽 나눔 없이 앞 표 뒤에 이어 붙인다(표마다 새 쪽에서 시작하면 반쯤 빈 쪽이 생김)
        blocks += [t.to_para(), blank]
    form.paras[base_idx:base_idx + 2] = blocks
    tidy_table_spec_pages(form)
    out = form.save(OUT / "테이블명세서.hwpx")
    return out


# ───────────────────────── 데이터베이스 요구사항 분석서 ─────────────────────────
def relations(specs):
    """테이블 사이의 연결. DB의 외래키 제약은 없고 웹사이트 코드가 지키므로 설계 내용(design_content.RELATIONS)을 쓴다."""
    kr = {n: f"{TABLE_META[n][0]} ({n})" for n in ORDER}
    return [[kr.get(p, p), kr.get(c, c), rel, link, note] for p, c, rel, link, note in D.RELATIONS]


def build_requirements(specs, args) -> Path:
    form = Form(FORMS / "데이터베이스요구사항분석서_팀명.hwpx")
    tp = form.table_paras()  # 0 제목, 1 과제명, 2 날짜, 3 객체 정의서
    base_idx = tp[3]
    fill_header(form, tp[1], PROJECT_NAME)
    total = table_width(Table(form.paras[base_idx]))

    # 새 표 두 개는 객체 표(2열)를 바탕으로 만든다. 객체 표를 고치기 전에 복사해 둔다.
    req = form.clone_table(base_idx)
    req.reshape(scale([7, 7, 16, 38, 9, 23], total),
                ["요구사항 ID", "구분", "요구사항명", "상세 내용", "출처", "관련 테이블"],
                [list(r) for r in REQS], col_pr=["22", "22", "21", "21", "22", "21"])
    er = form.clone_table(base_idx)
    er_rows = relations(specs)
    er.reshape(scale([22, 22, 10, 30, 16], total),
               ["부모 객체", "자식 객체", "관계", "연결 컬럼", "비고"],
               er_rows, col_pr=["21", "21", "22", "21", "21"])

    obj = form.table(base_idx)
    obj.resize_body(1, 5, len(ORDER))
    for i, name in enumerate(ORDER, start=1):
        obj.set_row(i, [f"{TABLE_META[name][0]} ({name})", ", ".join(c.name for c in specs[name].columns)],
                    col_pr=[None, "21"])

    h1, h2, h3 = form.find("1. 요구사항 정의서"), form.find("2. 객체 정의서"), form.find("3. E-R Diagram")
    blank = form.paras[h3 - 1]  # 양식의 빈 문단
    # 뒤쪽부터 고쳐야 앞쪽 번호가 밀리지 않는다.
    form.paras[h3 + 1:h3 + 1] = [er.to_para(), blank, blank]
    form.set_text_para(h3 + 3, "※ E-R 다이어그램 그림은 이 문서에 넣지 못했습니다. 위 관계표를 기준으로 한글에서 그림을 삽입해 주세요.")
    form.put(base_idx, obj)
    form.paras[h1 + 1:h2] = [req.to_para(), blank]  # 양식의 빈 줄을 요구사항 표로 바꾼다
    out = form.save(OUT / "데이터베이스요구사항분석서.hwpx")
    return out


# ───────────────────────── 데이터 명세서 ─────────────────────────
def build_data_spec(args) -> Path:
    form = Form(FORMS / "데이터_명세서_양식.hwpx")
    tp = form.table_paras()  # 0 빈 표, 1 제목, 2 과정명 등, 3 본문 표
    head = form.table(tp[2])
    head.set(1, 1, PROJECT_NAME)
    if args.team:
        head.set(2, 1, args.team)
    form.put(tp[2], head)

    base_idx = tp[3]
    # 표 바로 뒤 문단은 "※ 데이터가 1개 이상이라면..." 안내문이다. 안내문은 빼고, 서식만 따서 빈 문단으로 쓴다.
    after = form.paras[base_idx + 1]
    if "※ 데이터가 1개 이상" not in "".join(re.findall(r"<hp:t>([^<]*)</hp:t>", after)):
        raise SystemExit("양식 구조가 달라졌습니다: 표 뒤의 안내문을 찾지 못했습니다.")
    blank = re.sub(r"<hp:linesegarray>.*?</hp:linesegarray>", "", re.sub(r"<hp:t>[^<]*</hp:t>", "", after), flags=re.S)

    blocks: list[str] = []
    for n, d in enumerate(DATASETS):
        t = form.clone_table(base_idx)
        rows = {1: d[0], 2: d[1], 3: d[2], 4: d[3], 5: d[4], 6: d[5], 7: d[6], 9: d[7], 10: d[8], 11: d[9], 12: d[10]}
        for r, v in rows.items():
            t.set(r, 1, v, char_id="13")  # 13 = 검은색 11pt. 양식의 안내 글(회색 11번)을 바꾼다
        if n:
            blocks.append(Form.with_page_break(blank))
        blocks += [t.to_para(), blank]
    form.paras[base_idx:base_idx + 2] = blocks
    out = form.save(OUT / "데이터명세서.hwpx")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--team", default="")
    ap.add_argument("--author", default="")
    ap.add_argument("--date", default=datetime.date.today().isoformat())
    ap.add_argument("--only", choices=["table", "req", "data"])
    ap.add_argument("--dump", action="store_true", help="만든 문서의 글을 출력해 확인")
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    specs = load_specs()
    made = []
    if args.only in (None, "table"):
        made.append(build_table_spec(specs, args))
    if args.only in (None, "req"):
        made.append(build_requirements(specs, args))
    if args.only in (None, "data"):
        made.append(build_data_spec(args))
    for p in made:
        print("만듦:", p.relative_to(ROOT))
        if args.dump:
            print(dump_text(p))
            print("-" * 60)


if __name__ == "__main__":
    main()
