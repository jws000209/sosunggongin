// 시연 영상 2차 편집: 오프닝, 소주제 슬라이드, 게시글 예시, 릴스 메이킹, 내레이션(TTS)
// 실행: node 발표자료/발표영상/make_demo_v2.mjs
// 필요: ffmpeg, Chrome, npm 패키지 msedge-tts (TTS_DIR = 그 패키지를 설치한 폴더)
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const WORK = process.env.WORK || path.join(os.tmpdir(), 'ssg_demo_work');
// record.mjs 로 다시 녹화한 화면이 있으면 그것을 써서 v3 를 만든다
const REC = n => path.join(HERE, '녹화', n + '.mp4');
const RECORDED = fs.existsSync(REC('signup'));
const OUT = path.join(HERE, `시연/소성공인_시연영상_${RECORDED ? 'v3' : 'v2'}.mp4`);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FPS = 30;
const VOICE = { voice: 'ko-KR-SunHiNeural', rate: '+8%', pitch: '+0%' };
fs.mkdirSync(WORK, { recursive: true });

const DEMO = path.join(HERE, '시연/소성공인_시연영상.mp4');
const REEL = path.join(ROOT, '콘텐츠/배경음악/개인확인용_릴스_B음성_숲속레스토랑.mp4');
const SHOT = n => path.join(HERE, `촬영현장/릴스 찍는 장면${n}.mp4`);
const GUIDE = n => path.join(ROOT, `웹사이트/data/previews/Ry6ZmZmY8MY/C${n}.mp4`);
const W = p => path.join(WORK, p);

const ff = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' });
const seconds = f => +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString();
const ENC = ['-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS)];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- 움직이는 장면: Chrome 을 띄워 한 장씩 그린다 ----------
async function openChrome() {
  const dir = W('cdp');
  fs.rmSync(dir, { recursive: true, force: true });
  const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(dir, 'DevToolsActivePort');
  for (let i = 0; !fs.existsSync(portFile); i++) { if (i > 100) throw new Error('Chrome 이 열리지 않음'); await sleep(100); }
  await sleep(300);
  const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await once(ws, 'open');
  let id = 0; const wait = new Map();
  ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
  const send = (method, params = {}) => new Promise((ok, no) => {
    wait.set(++id, m => m.error ? no(new Error(method + ': ' + m.error.message)) : ok(m.result));
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  const evaluate = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || expression);
    return r.result.value;
  };
  return { send, evaluate, close: () => { ws.close(); proc.kill(); } };
}

async function renderScene(chrome, file, frames, query) {
  const url = pathToFileURL(path.join(HERE, 'scenes.html'));
  for (const [k, v] of Object.entries({ ...query, dur: frames / FPS })) url.searchParams.set(k, v);
  await chrome.send('Page.navigate', { url: url.href });
  for (let i = 0; ; i++) {
    await sleep(100);
    if (await chrome.evaluate(`location.href === ${JSON.stringify(url.href)} && document.readyState === 'complete' && !!window.ready`)) break;
    if (i > 100) throw new Error('장면을 열지 못함: ' + query.s);
  }
  await chrome.evaluate('window.ready');
  const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', ...ENC, file], { stdio: ['pipe', 'ignore', 'inherit'] });
  for (let i = 0; i < frames; i++) {
    await chrome.evaluate(`seek(${i / FPS}); new Promise(r => requestAnimationFrame(() => r(1)))`);
    const { data } = await chrome.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
    if (!enc.stdin.write(Buffer.from(data, 'base64'))) await once(enc.stdin, 'drain');
  }
  enc.stdin.end();
  const [code] = await once(enc, 'close');
  if (code) throw new Error('ffmpeg 실패: ' + query.s);
}

// ---------- 정지 그림(글자·테두리) ----------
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
.frame{border:3px solid rgba(47,214,245,.55);border-radius:18px}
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

// ---------- 조립 ----------
const seg = [], lines = [];
let clock = 0, reelStart = 0;
const file = name => W(`v2_${String(seg.length).padStart(2, '0')}_${name}.mp4`);
// say: [구간 안에서 시작 초, 길어도 이 안에 끝낼 초, 읽을 말]
const push = (name, f, frames, say = []) => {
  for (const [at, max, text] of say) lines.push({ at: clock + at, max, text });
  seg.push({ f, frames, name, start: clock });
  clock += frames / FPS;
  console.log(name, (frames / FPS).toFixed(2) + 's');
};
const add = (name, frames, args, say) => { const f = file(name); ff([...args, '-frames:v', String(frames), ...ENC, f]); push(name, f, frames, say); };
const fade = (frames, inn = true, o = true) =>
  [inn && 'fade=t=in:st=0:d=0.2', o && `fade=t=out:st=${(frames / FPS - 0.2).toFixed(3)}:d=0.2`].filter(Boolean).join(',') || 'null';
const web = (name, from, frames, say, extra = '') => add(name, frames, RECORDED
  ? ['-i', REC(name), '-vf', `fps=${FPS},tpad=stop_mode=clone:stop_duration=1`]
  : ['-ss', String(from), '-i', DEMO, '-vf', `scale=1920:1080:flags=lanczos,fps=${FPS}${extra}`], say);
const still = png => ['-loop', '1', '-framerate', String(FPS), '-i', png];

const chrome = await openChrome();
const scene = async (name, frames, query, say) => { const f = file(name); await renderScene(chrome, f, frames, query); push(name, f, frames, say); };
const section = (no, title, line) => scene(`section${no}`, 63, { s: 'section', no, title, line }, [[0.2, 1.8, title === '게시글' ? '게시글 만들기.' : title === '릴스' ? '릴스 만들기.' : title + '.']]);

// 0) 오프닝
await scene('opening', 216, { s: 'open' }, [[2.9, 1.1, '소성공인.'], [4.1, 3.0, '우리 동네를 읽고, 우리 가게를 알립니다.']]);
// 가입
web('signup', 6.04, 390, [[0.46, 8, '가입할 때 내 가게의 동과 업종을 한 번만 적습니다.'], [9.46, 3, '무료 플랜으로 시작합니다.']]);
// 1) 상권 보고서
await section(1, '상권 보고서', '우리 동네를 숫자로 봅니다');
web('report', 19.04, 300, [[0.46, 3.8, '상권 보고서는 무료로 봅니다.'], [4.46, 5.2, '상세 분석은 라이트 플랜부터 열립니다.']]);
web('upgrade', 31.65, 340, [[0.15, 5.4, '월 4,900원 라이트로 올리면 바로 적용됩니다.'], [5.9, 5.2, '경쟁 강도까지 상세 보고서가 열립니다.']]);
// 2) 게시글
await section(2, '게시글', '가게 사진이 홍보 글이 됩니다');
await scene('post', 390, { s: 'post' }, [[0.3, 3.2, '사진과 가게 정보를 넣으면,'], [3.9, 5, '카드 게시글과 올릴 글이 함께 만들어집니다.'], [9.4, 3.4, '사장님은 확인하고, 직접 올리면 됩니다.']]);
// 3) 릴스
await section(3, '릴스', '가이드대로 찍으면 릴스가 됩니다');
web('pick', 53.04, 179, [[0.4, 4.5, '요즘 뜨는 릴스 형식을 고르고,']]);

const bg = shot('bg', '', 'radial-gradient(ellipse 900px 380px at 50% 0%,#0b2b3d 0%,#03070b 75%) #03070b');
const CUTS = [
  { n: 1, name: '국밥 내려놓고 내밀기', clips: [[1, 85, 520], [5, 91, 520]], text: '컷마다 휴대폰 놓을 자리를 알려 주고,' },
  { n: 2, name: '솥 앞에서 작업하는 상반신', clips: [[3, 131, 500]], text: '가이드를 따라 촬영해서,' },
  { n: 3, name: '위에서 고기 담고 국물 붓기', clips: [[2, 75, 500], [4, 87, 500]], text: '찍은 영상을 올리면,' },
];
for (const c of CUTS) {
  ff(['-ss', '2', '-i', GUIDE(c.n), '-frames:v', '1', W(`guide${c.n}.png`)]);
  const ui = shot(`s${c.n}`, `${HEAD}<div class="eye c" style="top:52px">메이킹 필름 · 컷 ${c.n}/3</div>
<div class="h c" style="top:94px;font-size:56px">${c.name}</div>
<div class="frame" style="left:411px;top:207px;width:434px;height:766px"></div>
<div class="frame" style="left:895px;top:207px;width:614px;height:766px"></div>
<div class="chip" style="left:431px;top:188px">가이드</div><div class="chip" style="left:915px;top:188px">실제 촬영</div>
<div class="rec" style="left:1380px;top:228px"><i></i>REC</div><div class="sub">${c.text}</div>`);
  c.clips.forEach(([no, n, cropY], i) => {
    const total = c.clips.reduce((a, x) => a + x[1], 0) / FPS;
    add(`shoot${c.n}_${no}`, n, [...still(bg), ...still(W(`guide${c.n}.png`)), '-i', SHOT(no), ...still(ui), '-filter_complex',
      `[1:v]scale=428:760:flags=lanczos[g];[2:v]fps=${FPS},crop=1080:1350:0:${cropY},scale=608:760:flags=lanczos,tpad=stop_mode=clone:stop_duration=1[s];` +
      `[0:v][g]overlay=414:210[a];[a][s]overlay=898:210[b];[b][3:v]overlay,${fade(n, i === 0, i === c.clips.length - 1)}`],
      i === 0 ? [[0.25, total - 0.35, c.text]] : []);
  });
}
web('autoedit', 64.0, 120, [[0.15, 3.8, '세로 영상 초안으로 자동 편집합니다.']], ',trim=duration=3.3,tpad=stop_mode=clone:stop_duration=1');

reelStart = clock;
{
  const ui = shot('reel', `${HEAD}<div class="eye" style="left:260px;top:420px;font-size:32px">메이킹 필름 · 결과</div>
<div class="h" style="left:260px;top:478px;font-size:88px">완성된</div>
<div class="h" style="left:260px;top:590px;font-size:88px"><b>15초 릴스</b></div>
<div class="frame" style="left:1107px;top:57px;width:546px;height:966px"></div>`);
  add('reel', 450, [...still(bg), '-i', REEL, ...still(ui), '-filter_complex',
    `[1:v]fps=${FPS},scale=540:960:flags=lanczos,tpad=stop_mode=clone:stop_duration=1[r];[0:v][r]overlay=1110:60[a];[a][2:v]overlay,${fade(450)}`]);
}
// 4) 이번 주 서비스
await section(4, '이번 주 서비스', '남은 재료가 이번 주 이벤트가 됩니다');
web('weekly', 71.04, 405, [[0.46, 6.5, '남은 재료로 이번 주 서비스 시안을 내고,'], [7.46, 5.5, '손해와 본전까지 함께 보여 줍니다.']]);
await scene('ending', 90, { s: 'ending' }, [[0.35, 2.4, '소성공인이었습니다.']]);
chrome.close();

// ---------- 내레이션 ----------
const { MsEdgeTTS, OUTPUT_FORMAT } = createRequire(path.join(process.env.TTS_DIR || ROOT, 'x.js'))('msedge-tts');
async function speak(text, to) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(VOICE.voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
  const { audioStream } = tts.toStream(text, { rate: VOICE.rate, pitch: VOICE.pitch });
  const chunks = [];
  await new Promise((ok, no) => { audioStream.on('data', c => chunks.push(c)); audioStream.on('end', ok); audioStream.on('close', ok); audioStream.on('error', no); });
  tts.close();
  if (!chunks.length) throw new Error('빈 음성: ' + text);
  fs.writeFileSync(to, Buffer.concat(chunks));
}
const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse';
for (const l of lines) {
  const key = createHash('md5').update(JSON.stringify([VOICE, l.text])).digest('hex').slice(0, 12);
  const raw = W(`tts_${key}.mp3`), cut = W(`tts_${key}.wav`);
  if (!fs.existsSync(raw)) for (let t = 1; ; t++) {
    try { await speak(l.text, raw); break; } catch (e) { if (t >= 4) throw e; await sleep(2000 * t); }
  }
  ff(['-i', raw, '-af', TRIM, cut]);
  l.wav = cut; l.len = seconds(cut); l.tempo = 1;
  if (l.len > l.max) {
    l.tempo = l.len / l.max; l.wav = cut.replace('.wav', '_f.wav');
    ff(['-i', cut, '-af', `atempo=${l.tempo.toFixed(3)}`, l.wav]);
    l.len = seconds(l.wav);
  }
  console.log('음성', l.at.toFixed(2), l.len.toFixed(2) + 's', l.tempo > 1 ? `x${l.tempo.toFixed(2)}` : '', l.text);
}

// ---------- 이어 붙이고 소리를 얹는다 ----------
fs.writeFileSync(W('list2.txt'), seg.map(s => `file '${s.f.replace(/\\/g, '/')}'`).join('\n'));
ff(['-f', 'concat', '-safe', '0', '-i', W('list2.txt'), '-c', 'copy', W('video2.mp4')]);
const total = clock;
const delay = s => `adelay=${Math.round(s * 1000)}:all=1`;
const graph = [
  ...lines.map((l, i) => `[${i + 2}:a]aresample=48000,aformat=channel_layouts=stereo,${delay(l.at)}[n${i}]`),
  `${lines.map((l, i) => `[n${i}]`).join('')}amix=inputs=${lines.length}:duration=longest:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[nar]`,
  `[1:a]atrim=0:15,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,aformat=channel_layouts=stereo,afade=t=out:st=14.6:d=0.4,${delay(reelStart)}[reel]`,
  `[nar][reel]amix=inputs=2:duration=longest:normalize=0,apad,atrim=0:${total}[a]`,
].join(';');
ff(['-i', W('video2.mp4'), '-i', REEL, ...lines.flatMap(l => ['-i', l.wav]), '-filter_complex', graph,
  '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT]);

for (const s of seg) console.log(s.start.toFixed(2).padStart(7), s.name);
console.log('완료', OUT, total.toFixed(2) + 's, 릴스', reelStart.toFixed(2));
