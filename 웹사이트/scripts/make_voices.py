"""촬영 가이드의 AI 음성 대사(voice)를 미리 음성 파일로 만든다. data\\voices\\<영상ID>\\v0.wav ... 와 voices.json

    python scripts/make_voices.py <영상ID> [--store=가게] [--engine=openai|windows]

- 영상 편집(app/editing/draft.py)이 voices.json을 읽어 완성본의 지정한 시각에 음성을 얹는다.
- 대사는 가게 이름·메뉴 같은 고정 문구뿐이다. 개인정보는 보내지 않는다.
- openai: OPENAI_API_KEY(.env)가 있으면 OpenAI 음성(gpt-4o-mini-tts)으로 만든다. 키는 화면에 찍지 않는다.
  windows: 키가 없거나 실패하면 Windows 한국어 음성(Heami)으로 만든다.
- 시연 중에는 인터넷을 쓰지 않도록, 파일을 만들어 저장소에 함께 올린다.
- voice 항목의 who가 "AI"로 시작하지 않으면(현장 대사) 만들지 않는다.
"""
import json
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app import stores  # noqa: E402

OUT = ROOT / "data" / "voices"
INSTRUCTIONS = "한국어로, 밝고 장난스럽게. 짧은 광고 영상의 내레이션처럼 또박또박, 말끝을 살려서 읽어 주세요."


def api_key() -> str | None:
    env = ROOT / ".env"
    if env.is_file():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.startswith("OPENAI_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'") or None
    return None


def openai_tts(text: str, path: Path, key: str) -> None:
    body = json.dumps({"model": "gpt-4o-mini-tts", "voice": "coral", "input": text, "instructions": INSTRUCTIONS,
                       "response_format": "wav"}).encode("utf-8")
    req = urllib.request.Request("https://api.openai.com/v1/audio/speech", data=body, method="POST",
                                 headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        path.write_bytes(r.read())


def windows_tts(lines: list[str], folder: Path) -> list[Path]:
    (folder / "lines.json").write_text(json.dumps(lines, ensure_ascii=False), encoding="utf-8")
    script = folder / "speak.ps1"
    script.write_text(
        "param($dir)\nAdd-Type -AssemblyName System.Speech\n"
        "$lines = Get-Content -Raw -Encoding UTF8 (Join-Path $dir 'lines.json') | ConvertFrom-Json\n"
        "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer\n$s.SelectVoice('Microsoft Heami Desktop')\n$s.Rate = 1\n$i = 0\n"
        "foreach ($line in $lines) { $s.SetOutputToWaveFile((Join-Path $dir \"w$i.wav\")); $s.Speak($line); $i++ }\n$s.Dispose()\n",
        encoding="ascii")
    subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(script), str(folder)], check=True)
    return [folder / f"w{i}.wav" for i in range(len(lines))]


def seconds(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True).stdout.strip()
    return round(float(out), 2)


def main() -> None:
    args = sys.argv[1:]
    if not args:
        sys.exit(__doc__)
    video_id = args[0]
    store = stores.normalize(next((a.split("=", 1)[1] for a in args if a.startswith("--store=")), stores.DEFAULT))
    engine = next((a.split("=", 1)[1] for a in args if a.startswith("--engine=")), "openai")
    guide = json.loads((stores.folder(store, "guides") / f"{video_id}.json").read_text(encoding="utf-8"))
    items = [v for v in guide.get("voice", []) if str(v.get("who", "AI 음성")).startswith("AI")]
    if not items:
        sys.exit("AI 음성 대사가 없는 가이드입니다.")
    target = OUT / video_id
    target.mkdir(parents=True, exist_ok=True)

    key = api_key() if engine == "openai" else None
    done, used = [], "windows"
    with tempfile.TemporaryDirectory() as tmp:
        raw = []
        if key:
            try:
                for i, v in enumerate(items):
                    p = Path(tmp) / f"o{i}.wav"
                    openai_tts(v["text"], p, key)
                    raw.append(p)
                used = "openai"
            except (urllib.error.URLError, OSError) as e:
                print(f"OpenAI 음성 실패({type(e).__name__}) -> Windows 음성으로 만듭니다.")
                raw = []
        if not raw:
            raw = windows_tts([v["text"] for v in items], Path(tmp))
        total = float(guide["edit"]["duration_sec"])
        for i, (v, p) in enumerate(zip(items, raw)):
            name = f"v{i}.wav"
            slot = (items[i + 1]["at"] if i + 1 < len(items) else total) - v["at"] - 0.15     # 다음 대사가 시작하기 전까지
            trim = ("silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse,"
                    "silenceremove=start_periods=1:start_silence=0.05:start_threshold=-45dB,areverse")
            first = Path(tmp) / f"t{i}.wav"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(p), "-ar", "48000", "-ac", "1", "-af", trim, str(first)], check=True)
            length = seconds(first)
            tempo = min(1.7, length / slot) if length > slot else 1.0     # 칸보다 길면 말 속도를 올린다
            chain = (f"atempo={tempo:.3f}," if tempo > 1.0 else "") + "loudnorm=I=-16:TP=-1.5"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(first), "-af", chain, "-ar", "48000", "-ac", "1", str(target / name)], check=True)
            done.append({"at": v["at"], "text": v["text"], "file": name, "sec": seconds(target / name), "slot": round(slot, 2),
                         "tempo": round(tempo, 2)})
    (target / "voices.json").write_text(json.dumps({"engine": used, "items": done}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{video_id}: {len(done)}줄 ({used})")
    for d in done:
        print(f"  {d['at']:>5}초  길이 {d['sec']:>4}초 / 칸 {d['slot']}초 (속도 x{d['tempo']})  {d['text']}")


if __name__ == "__main__":
    main()
