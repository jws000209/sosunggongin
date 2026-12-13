// 시연 영상 재편집: 릴스 구간을 메이킹 필름으로 바꿔 새 파일을 만든다.
// 실행: node 발표자료/발표영상/make_demo.mjs   (필요: ffmpeg, Chrome)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const WORK = process.env.WORK || path.join(os.tmpdir(), 'ssg_demo_work');
const OUT = path.join(HERE, '시연/소성공인_시연영상_메이킹.mp4');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FPS = 30;
fs.mkdirSync(WORK, { recursive: true });

const DEMO = path.join(HERE, '시연/소성공인_시연영상.mp4');
const REEL = path.join(ROOT, '발표자료/미리캔버스_업로드/05_릴스_배경음악.mp4');
const SHOT = n => path.join(HERE, `촬영현장/릴스 찍는 장면${n}.mp4`);
const GUIDE = n => path.join(ROOT, `웹사이트/data/previews/Ry6ZmZmY8MY/C${n}.mp4`);
const W = p => path.join(WORK, p);

const ff = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
const ENC = ['-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS)];

// ---------- 글자·테두리 그림 (HTML → PNG) ----------
const CSS = `*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1920px;height:1080px;overflow:hidden;background:transparent;font-family:'Noto Sans KR','Malgun Gothic',sans-serif;color:#fff;word-break:keep-all}
div{position:absolute;white-space:nowrap}
.logo{left:56px;top:44px;font-size:28px;font-weight:800}
.logo i{display:inline-block;width:18px;height:18px;border-radius:50%;background:#2fd6f5;margin-right:12px}
.team{right:56px;top:48px;font-size:24px;font-weight:700;color:#9fdfee}
.eye{font-size:26px;font-weight:800;color:#2fd6f5}
.h{font-weight:900;letter-spacing:-1px}
.c{left:0;width:1920px;text-align:center}
.sub{left:50%;transform:translateX(-50%);bottom:22px;background:rgba(8,10,14,.9);border-radius:16px;padding:8px 30px 12px;font-size:40px;font-weight:700}
.frame{border:3px solid rgba(47,214,245,.55);border-radius:18px;box-shadow:0 0 0 14px transparent}
.chip{background:#2fd6f5;color:#04121a;border-radius:30px;padding:4px 20px 6px;font-size:24px;font-weight:900}
.rec{background:rgba(6,8,12,.82);border-radius:30px;padding:4px 18px 6px;font-size:24px;font-weight:800}
.rec i{display:inline-block;width:15px;height:15px;border-radius:50%;background:#ff4b4b;margin-right:10px}
b{color:#2fd6f5}`;
const HEAD = '<div class="logo"><i></i>소성공인</div><div class="team">팀 개치네쒜</div>';

function shot(name, body, bg = 'transparent') {
  const html = W(name + '.html'), png = W(name + '.png');
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>${CSS}</style><body style="background:${bg}">${body}</body>`);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--user-data-dir=${W('chrome')}`, '--window-size=1920,1080', '--default-background-color=00000000',
    `--screenshot=${png}`, pathToFileURL(html).href], { stdio: 'ignore' });
  return png;
}

const DARK = 'radial-gradient(ellipse 900px 380px at 50% 0%,#0b2b3d 0%,#03070b 75%) #03070b';
const bg = shot('bg', '', DARK);

const CUTS = [
  { n: 1, name: '국밥 내려놓고 내밀기', clips: [[1, 85, 520], [5, 91, 520]] },
  { n: 2, name: '솥 앞에서 작업하는 상반신', clips: [[3, 131, 500]] },
  { n: 3, name: '위에서 고기 담고 국물 붓기', clips: [[2, 75, 500], [4, 87, 500]] },
];
const head = c => `${HEAD}<div class="eye c" style="top:52px">메이킹 필름 · 컷 ${c.n}/3</div>
<div class="h c" style="top:94px;font-size:56px">${c.name}</div>`;

// 가이드 그림(배치도) 한 장씩
for (const c of CUTS) ff(['-ss', '2', '-i', GUIDE(c.n), '-frames:v', '1', W(`guide${c.n}.png`)]);

const seg = [];
const add = (name, frames, args) => {
  const f = W(`${String(seg.length).padStart(2, '0')}_${name}.mp4`);
  ff([...args, '-frames:v', String(frames), ...ENC, f]);
  seg.push({ f, frames, name });
  console.log(name, (frames / FPS).toFixed(2) + 's');
};
const fade = (frames, inn = true, out = true) =>
  [inn && 'fade=t=in:st=0:d=0.2', out && `fade=t=out:st=${(frames / FPS - 0.2).toFixed(3)}:d=0.2`].filter(Boolean).join(',') || 'null';
const web = (name, from, frames, extra = '') => add(name, frames, ['-ss', String(from), '-i', DEMO,
  '-vf', `scale=1920:1080:flags=lanczos,fps=${FPS}${extra}`]);
const still = png => ['-loop', '1', '-framerate', String(FPS), '-i', png];

// 1) 앞부분 그대로, 2) 릴스 형식 고르기
web('front', 0, 1591);
web('pick', 53.04, 179);

// 3) 메이킹 필름 표지
{
  const card = shot('title', `<div style="inset:0;width:1920px;height:1080px;background:rgba(3,7,11,.66)"></div>${HEAD}
<div class="eye c" style="top:380px;font-size:34px;letter-spacing:8px">MAKING FILM</div>
<div class="h c" style="top:446px;font-size:88px">가이드대로, <b>실제로 찍어 봤습니다</b></div>
<div class="sub">가이드대로 실제로 찍어 본 현장입니다.</div>`);
  const n = 75;
  const col = i => `[${i}:v]fps=${FPS},scale=640:1138,crop=640:1080:0:40,setsar=1[v${i}]`;
  add('title', n, ['-i', SHOT(1), '-i', SHOT(3), '-i', SHOT(5), '-i', card, '-filter_complex',
    `${col(0)};${col(1)};${col(2)};[v0][v1][v2]hstack=3,tpad=stop_mode=clone:stop_duration=2[a];[a][3:v]overlay,${fade(n)}`]);
}

// 4) 컷별: 가이드 그림 → 가이드 + 3인칭 촬영
for (const c of CUTS) {
  const gOnly = shot(`g${c.n}`, `${head(c)}<div class="frame" style="left:743px;top:207px;width:434px;height:766px"></div>
<div class="chip" style="left:763px;top:188px">촬영 가이드</div><div class="sub">휴대폰을 이렇게 놓고,</div>`);
  add(`guide${c.n}`, 69, [...still(bg), ...still(W(`guide${c.n}.png`)), ...still(gOnly), '-filter_complex',
    `[1:v]scale=428:760:flags=lanczos[g];[0:v][g]overlay=746:210[a];[a][2:v]overlay,${fade(69, true, false)}`]);

  c.clips.forEach(([no, n, cropY], i) => {
    const ui = shot(`s${c.n}`, `${head(c)}<div class="frame" style="left:411px;top:207px;width:434px;height:766px"></div>
<div class="frame" style="left:895px;top:207px;width:614px;height:766px"></div>
<div class="chip" style="left:431px;top:188px">가이드</div><div class="chip" style="left:915px;top:188px">실제 촬영</div>
<div class="rec" style="left:1380px;top:228px"><i></i>REC</div><div class="sub">가이드대로 찍어 올리면,</div>`);
    const last = i === c.clips.length - 1;
    add(`shoot${c.n}_${no}`, n, [...still(bg), ...still(W(`guide${c.n}.png`)), '-i', SHOT(no), ...still(ui), '-filter_complex',
      `[1:v]scale=428:760:flags=lanczos[g];[2:v]fps=${FPS},crop=1080:1350:0:${cropY},scale=608:760:flags=lanczos,tpad=stop_mode=clone:stop_duration=1[s];` +
      `[0:v][g]overlay=414:210[a];[a][s]overlay=898:210[b];[b][3:v]overlay,${fade(n, false, last)}`]);
  });
}

// 5) 자동 편집 화면 (업로드 → 진행 막대)
web('autoedit', 64.0, 120, ',trim=duration=3.3,tpad=stop_mode=clone:stop_duration=1');

// 6) 완성 릴스 (소리 있음)
const reelStart = seg.reduce((a, s) => a + s.frames, 0) / FPS;
{
  const ui = shot('reel', `${HEAD}<div class="eye" style="left:260px;top:420px;font-size:32px">메이킹 필름 · 결과</div>
<div class="h" style="left:260px;top:478px;font-size:88px">완성된</div>
<div class="h" style="left:260px;top:590px;font-size:88px"><b>15초 릴스</b></div>
<div class="frame" style="left:1107px;top:57px;width:546px;height:966px"></div>`);
  add('reel', 450, [...still(bg), '-i', REEL, ...still(ui), '-filter_complex',
    `[1:v]fps=${FPS},scale=540:960:flags=lanczos,tpad=stop_mode=clone:stop_duration=1[r];[0:v][r]overlay=1110:60[a];[a][2:v]overlay,${fade(450)}`]);
}

// 7) 이번 주 서비스, 8) 마무리
web('weekly', 71.04, 419);
web('ending', 117.04, 90);

// 이어 붙이고 릴스 소리를 얹는다
fs.writeFileSync(W('list.txt'), seg.map(s => `file '${s.f.replace(/\\/g, '/')}'`).join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', W('list.txt'), '-c', 'copy', W('video.mp4')]);
const total = seg.reduce((a, s) => a + s.frames, 0) / FPS;
const ms = Math.round(reelStart * 1000);
ff(['-i', W('video.mp4'), '-i', REEL, '-filter_complex',
  `[1:a]aresample=44100,atrim=0:15,afade=t=out:st=14.6:d=0.4,adelay=${ms}|${ms},apad,atrim=0:${total}[a]`,
  '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT]);

let t = 0;
for (const s of seg) { console.log(t.toFixed(2).padStart(7), s.name); t += s.frames / FPS; }
console.log('완료', OUT, total.toFixed(2) + 's, 릴스 소리 시작', reelStart.toFixed(2));
