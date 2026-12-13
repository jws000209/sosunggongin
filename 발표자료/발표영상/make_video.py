"""발표용 영상: 원본 릴스 3개 -> 반응(좋아요·댓글·리포스트·공유) 순서. 1080x1920, 30fps.

실행: py make_video.py   (원본\\ 영상과 캡쳐\\ 화면이 있어야 함, ffmpeg 필요)
"""
import math
import random
import struct
import subprocess
import wave
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
SRC, CAP, WORK = HERE / "원본", HERE / "캡쳐", HERE / "작업"
WORK.mkdir(exist_ok=True)
OUT = HERE / "발표영상_릴스반응.mp4"
W, H, FPS, SR = 1080, 1920, 30, 48000
SPEED = 1.2  # 원본 릴스 구간만 배속
RED, WHITE, GRAY, YELLOW = (255, 48, 64), (255, 255, 255), (170, 170, 176), (255, 214, 10)

REELS = [
    dict(file="1_manbok.mp4", account="@manbok_sohasageori", like=3151, comment="133", repost="85", share="1413",
         side="side1.jpg", comments=[("c1a.jpg", 255), ("c1b.jpg", 260)], still=6.0),
    dict(file="2_sinan.mp4", account="@sinancheolgeo_official", like=133000, comment="566", repost="2122", share="14.2만",
         side="side2.jpg", comments=[("c2a.jpg", 215), ("c2b.jpg", 305)], still=1.0),
    dict(file="3_dalddong.mp4", account="@ddhmgb", like=6722, comment="255", repost="204", share="1.4만",
         side="side3.jpg", comments=[("c3a.jpg", 215), ("c3b.jpg", 215)], still=1.5),
]


def font(size, bold=True):
    return ImageFont.truetype("C:/Windows/Fonts/malgunbd.ttf" if bold else "C:/Windows/Fonts/malgun.ttf", size)


def run(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, args)], check=True)


def clamp(x):
    return max(0.0, min(1.0, x))


def ease_out_back(t):
    t = clamp(t) - 1
    return 1 + t * t * (2.7 * t + 1.7)


def ease_out(t):
    return 1 - (1 - clamp(t)) ** 3


def text(img, s, size, y, color=WHITE, alpha=1.0, scale=1.0, x=None):
    """가운데 정렬 글자 (scale·alpha 지원)."""
    if alpha <= 0:
        return
    f = font(size)
    box = f.getbbox(s)
    pad = 24
    layer = Image.new("RGBA", (box[2] - box[0] + pad * 2, box[3] - box[1] + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(layer).text((pad - box[0], pad - box[1]), s, font=f, fill=color + (255,),
                               stroke_width=max(2, size // 30), stroke_fill=(0, 0, 0, 255))
    place(img, layer, W // 2 if x is None else x, y, scale, alpha)


def place(img, layer, cx, cy, scale=1.0, alpha=1.0):
    if alpha <= 0 or scale <= 0.02:
        return
    if scale != 1.0:
        layer = layer.resize((max(1, int(layer.width * scale)), max(1, int(layer.height * scale))), Image.LANCZOS)
    if alpha < 1.0:
        layer = layer.copy()
        layer.putalpha(layer.getchannel("A").point(lambda a: int(a * alpha)))
    img.alpha_composite(layer, (int(cx - layer.width / 2), int(cy - layer.height / 2)))


def card(src, radius=36, pad=0):
    """캡쳐를 흰 바탕의 둥근 카드로."""
    base = Image.new("RGBA", (src.width + pad * 2, src.height + pad * 2), (255, 255, 255, 255))
    base.paste(src, (pad, pad))
    mask = Image.new("L", base.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, base.width - 1, base.height - 1], radius, fill=255)
    base.putalpha(mask)
    return base


def fmt(n, total):
    return f"{n / 10000:.1f}만" if total >= 100000 else f"{n:,}"


def still_frame(reel):
    p = WORK / (Path(reel["file"]).stem + "_still.png")
    run("-ss", reel["still"], "-i", SRC / reel["file"], "-frames:v", "1", p)
    return Image.open(p).convert("RGB").resize((W, H), Image.LANCZOS)


# ---------------- 반응 화면 ----------------
def scene_title(t, _):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    text(img, "그리고…", 90, 780, GRAY, alpha=ease_out(t / 0.35))
    if t > 0.75:
        text(img, "반응은?", 220, 1000, WHITE, scale=1 + 1.4 * (1 - ease_out((t - 0.75) / 0.22)))
    return img


def make_reel_scene(idx, reel):
    still = still_frame(reel)
    bg = ImageEnhance.Brightness(still.filter(ImageFilter.GaussianBlur(28))).enhance(0.28).convert("RGBA")
    thumb = card(still.resize((630, 1120), Image.LANCZOS).convert("RGBA"))
    side = Image.open(CAP / reel["side"]).convert("RGB").crop((355, 5, 525, 790))
    side = card(side.resize((260, int(785 * 260 / 170)), Image.LANCZOS))
    cmts = []
    for name, bottom in reel["comments"]:
        c = Image.open(CAP / name).convert("RGB").crop((0, 22, 650, bottom + 8))
        cmts.append(card(c.resize((960, int(c.height * 960 / 650)), Image.LANCZOS), pad=20))

    def scene(t, dur):
        img = bg.copy()
        # 1단계: 영상 + 사이드 바 캡쳐
        out = 1 - ease_out((t - 3.2) / 0.3)
        if out > 0:
            place(img, thumb, 385, 1150, 0.9 + 0.1 * ease_out(t / 0.3), out)
            sx = 880 + 420 * (1 - ease_out_back((t - 0.35) / 0.45))
            if t > 0.35:
                place(img, side, sx, 1150, 1.0, out)
        # 2단계: 댓글 캡쳐
        for k, c in enumerate(cmts):
            start = 3.35 + k * 1.1
            if t > start:
                cy = 760 if k == 0 else 760 + cmts[0].height / 2 + c.height / 2 + 50
                place(img, c, W // 2, cy, 0.4 + 0.6 * ease_out_back((t - start) / 0.35), clamp((t - start) / 0.15))
        # 머리글: 좋아요 숫자
        n = reel["like"] * ease_out(t / 1.2)
        punch = 1 + 0.22 * max(0, 1 - abs(t - 1.25) / 0.15)
        text(img, f"{idx}  {reel['account']}", 42, 110, GRAY)
        text(img, "좋아요", 70, 215)
        text(img, fmt(int(n), reel["like"]), 190, 375, RED, scale=punch)
        if t < 3.3:
            text(img, f"댓글 {reel['comment']} · 리포스트 {reel['repost']} · 공유 {reel['share']}", 46, 1845,
                 YELLOW, alpha=ease_out((t - 1.3) / 0.3) * out)
        return img

    return scene


def scene_total(t, _):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    text(img, "사장님들의 릴스 3개", 78, 330, alpha=ease_out(t / 0.3))
    rows = [("좋아요", "14만+", RED), ("공유", "15만+", YELLOW), ("리포스트", "2,400+", WHITE), ("댓글", "950+", WHITE)]
    for k, (label, value, color) in enumerate(rows):
        start = 0.5 + k * 0.45
        if t > start:
            y = 570 + k * 300
            text(img, label, 56, y, GRAY, alpha=ease_out((t - start) / 0.2))
            text(img, value, 150, y + 130, color, scale=1 + 0.8 * (1 - ease_out((t - start) / 0.22)))
    return img


# ---------------- 효과음 ----------------
def hit(buf, at, power=0.8):
    for i in range(int(SR * 0.55)):
        t = i / SR
        freq = 48 + 90 * math.exp(-t * 18)
        v = math.sin(2 * math.pi * freq * t) * math.exp(-t * 7) + random.uniform(-1, 1) * math.exp(-t * 45) * 0.4
        j = int(at * SR) + i
        if j < len(buf):
            buf[j] += v * power


def pop(buf, at, power=0.35):
    for i in range(int(SR * 0.09)):
        t = i / SR
        j = int(at * SR) + i
        if j < len(buf):
            buf[j] += math.sin(2 * math.pi * (520 + 3800 * t) * t) * math.exp(-t * 40) * power


def write_wav(path, buf):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, v)) * 32000)) for v in buf))


# ---------------- 조립 ----------------
ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", str(FPS),
       "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2"]


def render_scene(name, scene, dur, sounds):
    buf = [0.0] * int(dur * SR)
    for fn, at in sounds:
        fn(buf, at)
    wav = WORK / f"{name}.wav"
    write_wav(wav, buf)
    out = WORK / f"{name}.mp4"
    p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                          "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", str(wav), *ENC, "-shortest", str(out)],
                         stdin=subprocess.PIPE)
    for f in range(int(dur * FPS)):
        p.stdin.write(scene(f / FPS, dur).convert("RGB").tobytes())
    p.stdin.close()
    if p.wait():
        raise RuntimeError(name)
    return out


def render_original(i, reel):
    label = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    s = f"출처 Instagram {reel['account']}"
    f = font(30, bold=False)
    d = ImageDraw.Draw(label)
    tw = d.textlength(s, font=f)
    d.rounded_rectangle([28, 40, 28 + tw + 36, 96], 28, fill=(0, 0, 0, 140))
    d.text((46, 47), s, font=f, fill=WHITE)
    png = WORK / f"credit{i}.png"
    label.save(png)
    out = WORK / f"orig{i}.mp4"
    run("-i", SRC / reel["file"], "-i", png, "-filter_complex",
        f"[0:v]scale={W}:{H}:flags=lanczos,setpts=PTS/{SPEED},fps={FPS},setsar=1[v];[v][1:v]overlay=0:0[o];"
        f"[0:a]atempo={SPEED},loudnorm=I=-16:TP=-1.5:LRA=11[a]",
        "-map", "[o]", "-map", "[a]", *ENC, out)
    return out


def main():
    random.seed(1)
    parts = [render_original(i, r) for i, r in enumerate(REELS, 1)]
    parts.append(render_scene("title", scene_title, 2.2, [(pop, 0.05), (hit, 0.75)]))
    for i, r in enumerate(REELS, 1):
        parts.append(render_scene(f"react{i}", make_reel_scene(i, r), 6.8,
                                  [(pop, 0.35), (hit, 1.2), (pop, 3.35), (pop, 4.45)]))
    parts.append(render_scene("total", scene_total, 4.8, [(hit, 0.5), (hit, 0.95), (hit, 1.4), (hit, 1.85)]))

    # 파일 이름에 의존하지 않도록 concat 필터로 이어 붙인다
    args = []
    for p in parts:
        args += ["-i", p]
    graph = "".join(f"[{k}:v][{k}:a]" for k in range(len(parts))) + f"concat=n={len(parts)}:v=1:a=1[v][a]"
    run(*args, "-filter_complex", graph, "-map", "[v]", "-map", "[a]", *ENC, "-movflags", "+faststart", OUT)
    print("완료:", OUT.name)


if __name__ == "__main__":
    main()
