# 소성공인 웹사이트

1. 설치: `pip install -r requirements.txt`
2. 데이터 적재(처음 1회, 약 5초): `python -m app.loader` 후 `python -m app.verify`로 기준값 대조
3. 실행: `python -m uvicorn app.main:app --port 8000` 후 http://127.0.0.1:8000 접속
4. 상세 보고서 해제 상태로 보기(점검용): 환경변수 `SSG_UNLOCK_ALL=1`을 주고 실행
5. 모든 명령은 이 `웹사이트` 폴더에서 실행. CSV 경로·DB 주소는 `SSG_STORE_CSV`, `SSG_DATABASE_URL`로 바꿀 수 있음

## 관리자 화면

- 주소: http://127.0.0.1:8000/admin (공개 화면 어디에도 링크가 없습니다)
- 비밀번호: 환경변수 `SSG_ADMIN_PASSWORD`, 없으면 `data/admin_password.txt`(처음 접속할 때 한 번 만들어지며 저장소에는 올라가지 않습니다)
- 무료 신청자 목록, 콘텐츠 신청 목록과 상태 변경(접수·생성 중·게시 완료·실패), 블로그 게시 결과(주소·시각) 확인
- 새 코드가 적용되려면 서버를 다시 켜야 합니다(자동 재시작 아님)

## 트렌드 영상 목록

DB(`data/sosung.db`)는 저장소에 없습니다. 저장소를 받았으면 서버를 켜기 전에 `python -m app.trends import-list`를 한 번 실행해야 랭킹에 영상이 나옵니다. 영상이나 분석을 바꾼 뒤에는 `python -m app.trends export-list`로 `data/trend_videos.json`을 다시 만들어 함께 올립니다.

상권분석 화면의 데이터(`python -m app.loader`)는 저장소에 없는 CSV가 있어야 합니다.

## 촬영 가이드 (트렌드 랭킹의 '이걸로 만들기')

- 화면: `/guide/<영상 번호>`, 데이터: `data/guides/<영상 ID>.json`(영상별)과 `_common.json`(공통 원칙·설정·편집 규칙)
- 고친 뒤 `python -m app.guides`로 검사(편집 구간 연결, 원본 길이, 자막 안전 영역)
- 편집 에이전트는 각 파일의 `edit`(컷 순서·자막 스타일·소리)와 `shots`를 읽습니다.

## 폰 촬영 화면 (안드로이드, 현재 4위 영상만)

1. 폰: 설정 → 휴대전화 정보 → 소프트웨어 정보 → 빌드번호 7번 누르기 → 개발자 옵션 → USB 디버깅 켜기
2. USB로 PC와 연결하고 폰의 'USB 디버깅 허용' 누르기
3. PC 크롬: `chrome://inspect/#devices` → Port forwarding → Port `8000`, 주소 `localhost:8000` → Enable port forwarding 체크 (이 탭은 열어 두기)
4. 폰 크롬: `http://localhost:8000/shoot/1` → 카메라·마이크 허용
5. 원본은 PC의 `data/uploads/<영상 ID>/<회차>/`에 저장되고, `manifest.json`이 편집 에이전트의 입력입니다.

실루엣 위치는 `data/overlays/<영상 ID>.json`, 선 그림은 `app/static/shoot_shapes.js`에서 고칩니다.

### USB 없이 접속 (인터넷 임시 주소 + 암호)

- `python scripts/phone_server.py`를 켜 두면 PC의 `http://127.0.0.1:8000/guide/1`에 새 QR과 접속 암호가 나옵니다. 끄면(Ctrl+C) 바깥 접속이 닫힙니다.
- 바깥에 열리는 것은 촬영 화면·가이드·원본 업로드뿐이고(`app/phone.py`) 모두 암호가 필요합니다. 본 웹사이트는 이 PC에서만 열립니다.
- 암호는 `data/phone_password.txt`(지우면 새로 생성) 또는 환경변수 `SSG_PHONE_PASSWORD`. 주소는 켤 때마다 바뀝니다.

- 컷별 가이드 영상: `python scripts/build_previews.py <영상 ID>` → `data/previews/`. 가이드나 실루엣을 고치면 다시 만듭니다.

## 업로드 뒤 자동 초안

- 폰에서 모든 컷이 올라오면 PC가 가이드의 `edit.timeline`대로 1080×1920 초안을 만듭니다(15초 영상, 4K 원본 기준 약 1분). 폰 마무리 화면과 PC의 `http://127.0.0.1:8000/results`에서 재생·저장합니다.
- 결과: `data/edits/<영상 ID>/<회차>/draft/`(`final.mp4`, `edl.json`, `status.json`, `render.log`). 편집 에이전트의 `data/edits/<영상 ID>/<회차>/final.mp4`가 있으면 화면은 그것을 먼저 보여 줍니다.
- 초안은 화면 내용을 보지 않습니다. 컷 지점 고르기, 확대 중심, 가림은 편집 에이전트가 합니다. 원본 소리는 가이드에 `"draft_sound": "live"`가 있는 영상만 넣습니다.
- 가이드를 고친 뒤 같은 원본으로 다시 만들려면 `draft` 폴더를 지우고 `/results`에서 만듭니다.
- 렌더러는 Windows 글꼴을 쓰므로 Windows에서만 동작하고, ffmpeg가 PATH에 있어야 합니다.

## 인스타 업로드

자동 게시는 하지 않습니다. 폰 마무리 화면과 `/results`에서 영상을 저장하고 게시글을 복사해 사장님이 직접 올립니다. 게시글은 가이드 파일의 `post_caption`에 있고, 없으면 복사 칸이 나오지 않습니다.

## 기준 가게(페르소나)

- 목록: `data/stores/stores.json`. 랭킹 화면의 "우리 가게용으로 바꾸면" 상자나 가이드 화면 위에서 고릅니다(`?store=<id>`).
- `gukbap`(청년국밥) 자료는 `data/guides·overlays·previews`, 그 밖의 가게는 `data/stores/<id>/` 아래 `guides·overlays·previews`와 `shop_versions.json`.
- 폰 촬영 화면·애니메이션: 청년국밥은 4위, 금남로4가 옷가게는 1위. 새 장면은 `scripts/preview_scene.js`에 만들고 `python scripts/build_previews.py <영상 ID> --store=<id>`.

## 화면 저장본

서버를 켠 상태에서 `python scripts/export_html.py`를 실행하면 `HTML\저장본_<날짜>\`에 더블클릭으로 열리는 화면 묶음이 만들어집니다. 시작 파일은 `index.html`입니다.
