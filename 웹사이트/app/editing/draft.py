"""촬영 가이드의 편집 구성만으로 만드는 초안(edl). 원본 화면은 보지 않는다.

가이드의 원본 시각(source_at)을 기준으로 자르고, 녹화가 가이드보다 짧으면 같은 비율로 당긴다.
잘 나온 구간 고르기, 확대 중심 맞추기, 얼굴·상표 가림은 사람이나 편집 에이전트가 한다.
"""

import json
from pathlib import Path

VOICES = Path(__file__).resolve().parents[2] / "data" / "voices"

# 원본 목소리를 쓰는 영상은 가이드 edit.draft_sound = "live"로 표시한다. 표시가 없으면 소리를 넣지 않는다.
LIVE = "live"


def duration_of(take: dict) -> float:
    return float((take.get("probe") or {}).get("duration") or take["phone"]["duration"])


def voice_lines(video_id: str, total: float) -> list[dict]:
    """AI 음성 대사(scripts/make_voices.py가 미리 만든 파일)를 완성본의 지정한 시각에 얹는다. 파일이 없으면 넣지 않는다."""
    path = VOICES / video_id / "voices.json"
    if not path.is_file():
        return []
    out = []
    for v in json.loads(path.read_text(encoding="utf-8"))["items"]:
        if v["at"] + v["sec"] <= total + 0.05 and (VOICES / video_id / v["file"]).is_file():
            out.append({"file": str(VOICES / video_id / v["file"]), "from": 0.0, "to": v["sec"], "at": v["at"], "gain_db": 0})
    return out


def build_edl(guide: dict, manifest: dict, picks: dict[str, str]) -> dict:
    """picks: {컷 번호: 원본 파일 이름}."""
    edit = guide["edit"]
    takes = {t["file"]: t for t in manifest["takes"] if t.get("file")}
    shots = {s["id"]: s for s in guide["shots"]}
    live = edit.get("draft_sound") == LIVE
    segments, lines, notes, at = [], [], [], 0.0
    for part in edit["timeline"]:
        file = picks[part["source"]]
        length = round(part["end"] - part["start"], 2)
        if shots[part["source"]]["type"] == "photo":       # 사진 컷: 구간 길이만큼 보여 주고 효과(fx)를 입힌다
            segments.append({"file": file, "in": 0.0, "duration": length, "speed": 1.0, "zoom": 1.0, "center": [0.5, 0.5],
                             "captions": part["captions"], "anchor": part["anchor"], "note": "", "fx": part.get("fx", [])})
            at += length
            continue
        have = duration_of(takes[file])
        need = length * part["speed"]
        start = part["source_at"] * min(1.0, have / shots[part["source"]]["length_sec"])
        start = round(max(0.0, min(start, have - need - 0.1)), 2)
        if have < need:
            notes.append(f"{part['source']} 원본이 {have:.1f}초로 짧아 마지막 화면이 멈춰 보입니다.")
        segments.append({"file": file, "in": start, "duration": length, "speed": part["speed"], "zoom": part["zoom"],
                         "center": [0.5, 0.5], "captions": part["captions"], "anchor": part["anchor"], "note": ""})
        if live and part["speed"] == 1.0 and (takes[file].get("probe") or {}).get("has_audio"):
            end = min(start + length, have)
            if end - start > 0.3:
                lines.append({"file": file, "from": start, "to": round(end, 2), "at": round(at, 2), "gain_db": 0})
        at += length
    lines += voice_lines(manifest["video_id"], at)
    return {"video_id": manifest["video_id"], "session": manifest["session"], "styles": edit["styles"],
            "persistent": edit.get("persistent", []), "color": {"gain": [1.02, 1.0, 0.97]},
            "segments": segments, "audio": {"room_tone": None, "lines": lines},
            "deviations": notes, "publish_allowed": False}
