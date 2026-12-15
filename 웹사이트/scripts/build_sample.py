"""완성본 시안 영상(약 15초 이하)을 만든다. data\\samples\\<영상ID>.mp4 (+ .jpg 대표 장면)

    python scripts/build_sample.py <영상ID|all>

장면은 scripts/sample_scene.js(시간 값만으로 정해지는 SVG), 소리는 AI 음성:
- 국밥·카페: data\\voices\\<영상ID>\\voices.json (scripts/make_voices.py가 만든 파일)
- 돼지갈비: 대사 4줄을 OpenAI 음성으로 새로 만든다(말하는 사람마다 목소리가 다르다). 키는 .env의 OPENAI_API_KEY.
영상 길이·자막·대사 시각은 가이드(data\\guides)의 편집 구성과 같다.
"""
import json
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))
import make_voices  # noqa: E402

OUT = ROOT / "data" / "samples"
FPS = 24
# 영상 ID -> (장면 이름, 길이 초, 대표 장면 시각)
JOBS = {"DUHwkfVEeZG": ("gukbap", 13.0, 11.0), "C5P4m9tJKPh": ("cafe", 9.0, 4.4), "DQqfgqzEiGA": ("gogi", 14.0, 4.6)}
# 돼지갈비 대사: (시각, 대사, 목소리, 다음 칸까지 여유)
GOGI_LINES = [(1.5, "괜찮으세요?", "nova", 1.9), (3.5, "아이, 괜찮아요~", "coral", 2.0),
              (8.5, "정신 차려! 3번 테이블 갈비 나왔어?", "onyx", 2.4), (11.0, "나갑니다!", "coral", 2.0)]
PAGE = ("<!doctype html><meta charset='utf-8'><style>html,body{margin:0;background:#000;overflow:hidden}"
        "svg{display:block;width:540px;height:960px}</style><svg id='s' viewBox='0 0 1080 1920' xmlns='http://www.w3.org/2000/svg'></svg>")


def tts(text: str, voice: str, path: Path, key: str) -> None:
    body = json.dumps({"model": "gpt-4o-mini-tts", "voice": voice, "input": text, "instructions": make_voices.INSTRUCTIONS,
                       "response_format": "wav"}).encode("utf-8")
    req = urllib.request.Request("https://api.openai.com/v1/audio/speech", data=body, method="POST",
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        path.write_bytes(r.read())


def fit(src: Path, dst: Path, slot: float) -> float:
    """앞뒤 무음을 자르고, 칸보다 길면 말 속도를 올린다. 길이(초)를 돌려준다."""
    trim = ("silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,"
            "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse")
    mid = dst.with_suffix(".t.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(src), "-ar", "48000", "-ac", "1", "-af", trim, str(mid)], check=True)
    length = make_voices.seconds(mid)
    tempo = min(1.7, length / slot) if length > slot else 1.0
    chain = (f"atempo={tempo:.3f}," if tempo > 1 else "") + "loudnorm=I=-16:TP=-1.5"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mid), "-af", chain, "-ar", "48000", "-ac", "1", str(dst)], check=True)
    mid.unlink()
    return make_voices.seconds(dst)


def audio_plan(video_id: str, tmp: Path) -> list[tuple[Path, float]]:
    """[(음성 파일, 시작 초)]"""
    if video_id == "DQqfgqzEiGA":
        key = make_voices.api_key()
        if not key:
            sys.exit("OPENAI_API_KEY가 없어 돼지갈비 시안 음성을 만들 수 없습니다.")
        plan = []
        (OUT / video_id).mkdir(parents=True, exist_ok=True)
        for i, (at, text, voice, slot) in enumerate(GOGI_LINES):
            raw = tmp / f"g{i}.wav"
            tts(text, voice, raw, key)
            final = OUT / video_id / f"line{i}.wav"
            fit(raw, final, slot)
            plan.append((final, at))
        return plan
    info = json.loads((ROOT / "data" / "voices" / video_id / "voices.json").read_text(encoding="utf-8"))
    plan = [(ROOT / "data" / "voices" / video_id / v["file"], v["at"]) for v in info["items"]]
    if video_id == "C5P4m9tJKPh":                       # 결제 '띠링' 소리
        ding = tmp / "ding.wav"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=1318:d=0.12", "-f", "lavfi", "-i", "sine=frequency=1760:d=0.25",
                        "-filter_complex", "[0][1]concat=n=2:v=0:a=1,afade=t=out:st=0.25:d=0.12,volume=0.4", "-ar", "48000", "-ac", "1", str(ding)], check=True)
        plan.append((ding, 3.5))
    return plan


def build(video_id: str) -> None:
    scene, total, poster_at = JOBS[video_id]
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / f"{video_id}.mp4"
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        plan = audio_plan(video_id, tmp)
        inputs, graph = [], []
        for i, (f, at) in enumerate(plan):
            inputs += ["-i", str(f)]
            graph.append(f"[{i + 1}:a]adelay={int(at * 1000)}|{int(at * 1000)}[a{i}]")
        mix = "".join(f"[a{i}]" for i in range(len(plan))) + f"amix=inputs={len(plan)}:duration=longest:normalize=0,apad,atrim=0:{total}[a]"
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome", headless=True)
            ctx = browser.new_context(viewport={"width": 540, "height": 960}, device_scale_factor=2)
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.set_content(PAGE)
            page.add_script_tag(content=(ROOT / "scripts" / "sample_scene.js").read_text(encoding="utf-8"))
            encoder = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-i", "-", *inputs,
                                        "-filter_complex", ";".join(graph + [mix]), "-map", "0:v", "-map", "[a]", "-vf", "format=yuv420p",
                                        "-c:v", "libx264", "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-t", str(total), "-movflags", "+faststart", str(target)],
                                       stdin=subprocess.PIPE)
            for n in range(round(total * FPS)):
                t = n / FPS
                page.evaluate("([s, t]) => { document.getElementById('s').innerHTML = window.drawSample(s, t); }", [scene, t])
                shot = page.screenshot(type="jpeg", quality=90)
                encoder.stdin.write(shot)
                if abs(t - poster_at) < 1 / FPS / 2 + 1e-6:
                    (OUT / f"{video_id}.jpg").write_bytes(shot)
            encoder.stdin.close()
            if encoder.wait() != 0:
                raise RuntimeError(f"{video_id} 인코딩 실패")
            browser.close()
        if errors:
            sys.exit("장면 오류: " + errors[0])
    print(f"{video_id}: {target.name} {total:.0f}초 {target.stat().st_size / 1e6:.1f}MB", flush=True)


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else ""
    ids = list(JOBS) if arg == "all" else [arg]
    if not all(i in JOBS for i in ids):
        sys.exit(__doc__)
    for vid in ids:
        build(vid)
