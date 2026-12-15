"""가이드 화면의 "휴대폰 화면에 이렇게 보이게" 배경을 실사 사진으로 만든다. data\\...\\previews\\<영상ID>\\<컷>.jpg

    python scripts/build_cover_photos.py <영상ID> [컷 ...] [--store=가게] [--step=N] [--force]
    python scripts/build_cover_photos.py --all [--force]        # 모든 가게·모든 가이드의 모든 컷
    python scripts/build_cover_photos.py --missing              # 사진이 없는 컷만 (새 가이드를 만든 뒤 이것을 돌린다)

가이드 JSON의 컷(장소·카메라 위치·배치 상자·첫 동작)을 그대로 그림 설명으로 바꿔 OpenAI 이미지 모델에 보낸다.
가이드 화면은 이 사진 위에 배치 상자를 겹쳐 그리므로, 사진 속 사람·물건이 상자 자리에 오도록 설명한다.
새 가이드를 만들면 반드시 이 스크립트로 사진을 만든다(사진이 없으면 검은 배경에 상자만 나온다).
키는 .env의 OPENAI_API_KEY. 컷 하나당 이미지 1장(중간 화질) 비용이 든다.
"""
import base64
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app import stores  # noqa: E402

MODEL, SIZE, QUALITY = "gpt-image-2", "1008x1792", "medium"      # 9:16, 화면 비율과 같다
OUT_W, OUT_H = 540, 960

SETTING = {
    "gukbap": "a small old-fashioned Korean gukbap (pork soup rice) restaurant",
    "cafe": "a cozy neighborhood Korean cafe",
    "gogi": "a Korean pork galbi grill restaurant",
    "clothes": "a small Korean clothing boutique",
}


def api_key() -> str:
    for line in (ROOT / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("OPENAI_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit(".env에 OPENAI_API_KEY가 없습니다.")


def where(b: dict) -> str:
    cx, cy = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
    h = "left" if cx < 38 else "right" if cx > 62 else "center"
    v = "upper" if cy < 36 else "lower" if cy > 64 else "middle"
    return f"{v} {h}"


def prompt_of(store: str, guide: dict, shot: dict, step: int) -> str:
    cam = shot["camera"]
    first = shot["steps"][min(step, len(shot["steps"]) - 1)]
    boxes, empty = [], []
    for b in shot["layout"]:
        area = f"{b['x']:.0f}-{b['x'] + b['w']:.0f}% from the left edge, {b['y']:.0f}-{b['y'] + b['h']:.0f}% from the top edge"
        if b["kind"] == "text":
            empty.append(f"- a clear, uncluttered area at {area} (a caption will be placed there later; keep it free of busy objects)")
        else:
            what = {"subject": "main subject", "hand": "hands or tool in action", "prop": "object"}.get(b["kind"], "object")
            boxes.append(f"- \"{b['label']}\" ({what}), {where(b)} of the frame, occupying {area} (about {b['w']:.0f}% of the frame width and {b['h']:.0f}% of the frame height)")
    return (
        f"A realistic candid vertical (9:16) smartphone video frame, shot on a phone fixed on a tripod, natural lighting, authentic documentary look, "
        f"in {SETTING.get(store, 'a small Korean business')}. Korean people, ordinary and natural, no posing at the camera unless the action says so.\n"
        f"Video: \"{guide['title']}\". Shot: \"{shot['title']}\" at {shot['place']}. "
        f"Camera: {cam['position']}, {cam['height']}, {cam['distance']}.\n"
        f"Show this moment: {first['screen']}. Action: {first['action']}.\n"
        "Place these things so the composition matches exactly (frame is 100% wide and 100% tall, measured from the top-left corner):\n"
        + "\n".join(boxes)
        + ("\n" + "\n".join(empty) if empty else "")
        + "\nFrame it tightly (camera close enough) so each listed subject is as large as stated and fills its area, with the head near the top of its area and the feet or base near the bottom. "
        "Nothing important outside these areas. "
        "No text, no captions, no logos, no watermark, no phone UI."
    )


def generate(prompt: str, key: str) -> bytes:
    body = json.dumps({"model": MODEL, "prompt": prompt, "size": SIZE, "quality": QUALITY, "n": 1}).encode()
    for attempt in range(4):
        req = urllib.request.Request("https://api.openai.com/v1/images/generations", data=body,
                                     headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
        try:
            r = json.load(urllib.request.urlopen(req, timeout=300))
            return base64.b64decode(r["data"][0]["b64_json"])
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            if e.code in (429, 500, 502, 503) and attempt < 3:
                time.sleep(8 * (attempt + 1))
                continue
            raise RuntimeError(f"{e.code} {msg}")
        except (TimeoutError, urllib.error.URLError):
            if attempt == 3:
                raise
            time.sleep(5)
    raise RuntimeError("생성 실패")


def jobs(args: list[str]) -> list[tuple[str, str, dict, dict, Path]]:
    """(가게, 영상 ID, 가이드, 컷, 저장 경로) 목록."""
    store_arg = next((a.split("=", 1)[1] for a in args if a.startswith("--store=")), None)
    rest = [a for a in args if not a.startswith("--")]
    force = "--force" in args
    out = []
    for s in stores.all_stores():
        if store_arg and s["id"] != store_arg:
            continue
        gdir = stores.folder(s["id"], "guides")
        for f in sorted(gdir.glob("*.json")):
            if f.name.startswith("_common"):
                continue
            vid = f.stem
            if "--all" not in args and "--missing" not in args and (not rest or rest[0] != vid):
                continue
            guide = json.loads(f.read_text(encoding="utf-8"))
            for shot in guide["shots"]:
                if len(rest) > 1 and "--all" not in args and shot["id"] not in rest[1:]:
                    continue
                path = stores.folder(s["id"], "previews") / vid / f"{shot['id']}.jpg"
                if path.is_file() and not force:
                    continue
                out.append((s["id"], vid, guide, shot, path))
    return out


def main() -> None:
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    step = int(next((a.split("=", 1)[1] for a in args if a.startswith("--step=")), 0))
    todo = jobs(args)
    if not todo:
        sys.exit("만들 컷이 없습니다(이미 사진이 있으면 --force).")
    key = api_key()
    print(f"{len(todo)}컷 생성 ({MODEL} {SIZE} {QUALITY})", flush=True)

    def one(job):
        store, vid, guide, shot, path = job
        try:
            raw = generate(prompt_of(store, guide, shot, step), key)
            img = Image.open(io.BytesIO(raw)).convert("RGB").resize((OUT_W, OUT_H), Image.LANCZOS)
            path.parent.mkdir(parents=True, exist_ok=True)
            img.save(path, "JPEG", quality=88)
            print(f"ok   {store}/{vid}/{shot['id']} {path.stat().st_size // 1024}KB", flush=True)
            return True
        except Exception as e:  # noqa: BLE001
            print(f"FAIL {store}/{vid}/{shot['id']}: {e}", flush=True)
            return False

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(one, todo))
    print(f"성공 {sum(results)} / 실패 {len(results) - sum(results)}")


if __name__ == "__main__":
    main()
