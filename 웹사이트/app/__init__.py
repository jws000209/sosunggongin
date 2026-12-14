"""웹사이트 패키지. 가장 먼저 실행되므로 여기서 웹사이트\\.env를 읽어 환경변수로 올린다.

- 파일이 없으면 아무것도 하지 않는다. 이미 설정된 환경변수는 덮어쓰지 않는다.
- `.env`는 저장소에 올라가지 않는다(.gitignore). 형식은 `.env.example`을 복사해 쓴다.
"""
import os
from pathlib import Path


def _load_dotenv() -> None:
    path = Path(__file__).resolve().parent.parent / ".env"
    try:
        lines = path.read_text(encoding="utf-8-sig").splitlines()
    except OSError:
        return
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if key and value and key not in os.environ:
            os.environ[key] = value


_load_dotenv()
