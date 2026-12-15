"""미리캔버스 PPTX의 글자 위치 보정 (19쪽·20쪽 트러블슈팅 카드, 24쪽 팀원 이름).

원인: 이 글상자들은 글 끝에 빈 줄이 붙어 있다. 미리캔버스는 빈 줄까지 키운 큰 상자(글자 135px에 상자 627px)를
내보내고 세로 정렬을 '위쪽'으로 적는다. 파워포인트는 상자 맨 위에 글자를 붙이므로 글자가 위로 올라간다.
미리캔버스 화면에서는 글자가 상자 중간쯤(427px)에 있다.

보정: 해당 글상자의 끝 빈 줄을 지우고, 상자 위치·높이를 미리캔버스 화면에서 잰 글자 자리(MEASURED)에 맞춘다.
위쪽 정렬 그대로라 두 프로그램의 줄 배치 차이가 위치에 영향을 주지 않는다. 원본은 건드리지 않고 새 파일을 만든다.

MEASURED는 미리캔버스 편집 화면(1920px 기준)에서 글 첫 문단의 위쪽 좌표와 높이를 잰 값이다.
글 내용이나 위치를 바꾸면 이 값도 다시 재야 한다.

사용: python 발표자료/도구/fix_pptx_textanchor.py "소성공인 ppt 최종본.pptx" ["출력.pptx"]
"""
import re
import sys
import zipfile

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

EMU_PER_PX = 9525            # 1920px 기준 슬라이드(18288000 EMU)
# 글 앞부분 → (위쪽 px, 높이 px)
MEASURED = {
    "블로그에 자동으로": (428, 135),
    "네이버 글쓰기 API가": (428, 135),
    "로그인만 하면 글을": (428, 135),
    "유동인구 데이터가 꼭": (428, 135),
    "API로는 데이터": (428, 135),
    "대시보드에서 파일을": (428, 135),
    "조윤혁 (팀장)": (606, 68),
    "정우석": (606, 68),
    "윤영남": (606, 68),
    "윤순관": (606, 68),
}
LINE_EXTRA_PX = 9.6          # 줄 간격 140%에서 파워포인트가 첫 줄 위에 더 두는 여백의 절반(40px 글자 기준)


def fix_slide(xml: str):
    changed = []

    def repl(m):
        s = m.group(0)
        if 'txBox="1"' not in s or "\u200b" not in s:
            return s
        text = "".join(re.findall(r"<a:t>(.*?)</a:t>", s, re.S)).replace("\u200b", "").strip()
        key = next((k for k in MEASURED if text.startswith(k)), None)
        if key is None or 'anchor="t"' not in s:
            return s
        top, height = MEASURED[key]
        paras = re.findall(r"<a:p>.*?</a:p>", s, re.S)
        last = paras[-1]
        if "\u200b" in last and not re.sub(r"<[^>]+>|\u200b|\s", "", last):     # 끝의 빈 줄만 지운다
            s = s.replace(last, "", 1)
        y = int((top - LINE_EXTRA_PX) * EMU_PER_PX)
        cy = int((height + 2 * LINE_EXTRA_PX) * EMU_PER_PX)
        s = re.sub(r'(<a:off x="-?\d+" y=")-?\d+(")', lambda k: f"{k.group(1)}{y}{k.group(2)}", s, count=1)
        s = re.sub(r'(<a:ext cx="\d+" cy=")\d+(")', lambda k: f"{k.group(1)}{cy}{k.group(2)}", s, count=1)
        changed.append((text[:20], top, height))
        return s

    return re.sub(r"<p:sp>.*?</p:sp>", repl, xml, flags=re.S), changed


def main():
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else re.sub(r"\.pptx$", "_보정.pptx", src)
    total = 0
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(dst, "w") as zout:
        for info in zin.infolist():
            data = zin.read(info.filename)
            if re.fullmatch(r"ppt/slides/slide\d+\.xml", info.filename):
                xml, changed = fix_slide(data.decode("utf-8"))
                data = xml.encode("utf-8")
                for text, top, h in changed:
                    print(f"{info.filename}: '{text}' → 위 {top}px, 높이 {h}px")
                total += len(changed)
            zout.writestr(info, data, compress_type=info.compress_type)
    print(f"보정한 글상자 {total}개 → {dst}")


if __name__ == "__main__":
    main()
