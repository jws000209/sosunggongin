// 시연 사이트(HTML/랜딩_v2)를 이 컴퓨터의 Chrome에서 1920×1080, 30fps로 다시 녹화한다.
// 한 프레임마다 시계를 33ms씩 돌리고 한 장을 찍으므로 컴퓨터가 느려도 끊기지 않는다.
// 실행: node 발표자료/발표영상/record.mjs [장면 이름 ...]   결과: 발표자료/발표영상/녹화/*.mp4
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(HERE, '..', '..', 'HTML', '랜딩_v2');
const OUT = path.join(HERE, '녹화');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FPS = 30;
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- 사이트를 여는 작은 서버 ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const f = path.join(SITE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(SITE) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const BASE = `http://127.0.0.1:${server.address().port}/`;

// ---------- Chrome ----------
const dir = path.join(os.tmpdir(), 'ssg_record_profile');
fs.rmSync(dir, { recursive: true, force: true });
const proc = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
const portFile = path.join(dir, 'DevToolsActivePort');
for (let i = 0; !fs.existsSync(portFile); i++) { if (i > 100) throw new Error('Chrome 이 열리지 않음'); await sleep(100); }
await sleep(300);
const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await once(ws, 'open');
let id = 0; const wait = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, m => m.error ? no(new Error(method + ': ' + m.error.message)) : ok(m.result)); ws.send(JSON.stringify({ id, method, params })); });
const run = async expression => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || '') + '\n' + expression);
  return r.result.value;
};

// 페이지가 열릴 때마다 넣는 것: 손으로 돌리는 시계, 자막·표시·커서
const INJECT = `(() => {
  let now = 0, seq = 0; const q = new Map();
  window.setTimeout = (fn, ms = 0, ...a) => { q.set(++seq, { at: now + ms, fn, a }); return seq; };
  window.setInterval = (fn, ms = 0, ...a) => { q.set(++seq, { at: now + ms, fn, a, every: Math.max(ms, 1) }); return seq; };
  window.clearTimeout = window.clearInterval = i => q.delete(i);
  Element.prototype.scrollIntoView = function () {};            // 스크롤은 녹화 쪽에서 부드럽게 한다
  const born = new WeakMap();
  window.__tick = ms => {
    now += ms;
    for (let guard = 0; guard < 200; guard++) {
      const due = [...q].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [i, t] = due; if (t.every) t.at += t.every; else q.delete(i);
      t.fn(...t.a);
    }
    for (const an of document.getAnimations()) { const t = (born.get(an) || 0) + ms; born.set(an, t); an.pause(); an.currentTime = t; }
  };
  const ui = () => {
    if (document.getElementById('__ui')) return;
    const s = document.createElement('style');
    s.textContent = '.demo-bar{display:none!important}html{scroll-behavior:auto!important}*{caret-color:#00d2ff}' +
      '#__ui div{position:fixed;z-index:99999;pointer-events:none;font-family:"Noto Sans KR","Malgun Gothic",sans-serif;white-space:nowrap}' +
      '#__sub{left:50%;bottom:14px;transform:translateX(-50%);background:rgba(8,10,14,.92);color:#fff;border-radius:11px;padding:5px 20px 8px;font-size:27px;font-weight:700}' +
      '#__badge{right:24px;top:70px;background:#2fd6f5;color:#04121a;border-radius:30px;padding:4px 16px 6px;font-size:15px;font-weight:900}' +
      '#__cur{width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(0,210,255,.35);border:2px solid #fff}' +
      '#__ring{border-radius:50%;border:3px solid #2fd6f5}';
    document.head.appendChild(s);
    const u = document.createElement('div'); u.id = '__ui';
    u.innerHTML = '<div id="__sub" hidden></div><div id="__badge" hidden></div><div id="__ring" hidden></div><div id="__cur" hidden></div>';
    document.body.appendChild(u);
  };
  window.__overlay = o => {
    ui();
    const set = (i, t) => { const e = document.getElementById(i); e.hidden = !t; e.textContent = t || ''; };
    set('__sub', o.sub); set('__badge', o.badge);
    const c = document.getElementById('__cur'), r = document.getElementById('__ring');
    c.hidden = !o.cur; if (o.cur) { c.style.left = o.cur[0] + 'px'; c.style.top = o.cur[1] + 'px'; }
    r.hidden = !o.ring; if (o.ring) { const [x, y, k] = o.ring, d = 22 + 44 * k; r.style.cssText = 'left:' + (x - d / 2) + 'px;top:' + (y - d / 2) + 'px;width:' + d + 'px;height:' + d + 'px;opacity:' + (1 - k); }
  };
})();`;
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: INJECT });

// ---------- 촬영 도구 ----------
const ease = k => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
let enc, shot, total, subs, badgeText, cursor = [900, 560], ring = null;

const overlay = () => {
  const t = shot / FPS, line = subs.find(([a, b]) => t >= a && t < b);
  return { sub: line?.[2], badge: badgeText, cur: cursor, ring };
};
async function frame() {
  if (shot >= total) return;                       // 정해진 길이를 넘는 동작은 화면에 담지 않는다
  await run(`__tick(${1000 / FPS}); __overlay(${JSON.stringify(overlay())}); new Promise(r => requestAnimationFrame(() => r(1)))`);
  const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
  if (!enc.stdin.write(Buffer.from(data, 'base64'))) await once(enc.stdin, 'drain');
  shot++;
}
const hold = async sec => { for (let i = 0; i < Math.round(sec * FPS); i++) await frame(); };
const until = async sec => { while (shot < Math.round(sec * FPS) && shot < total) await frame(); };
async function open(page) {
  await send('Page.navigate', { url: BASE + page });
  await sleep(350);
  for (let i = 0; i < 50 && !(await run(`document.readyState === 'complete' && !!window.__tick`)); i++) await sleep(100);
  await run('document.fonts.ready.then(() => 1)');
  await run('window.scrollTo(0, 0)');
}
const box = sel => run(`(() => { const e = ${sel}; if (!e) throw new Error('없음'); const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, scrollY] })()`);
const $ = css => `document.querySelector(${JSON.stringify(css)})`;
const byText = (tag, text) => `[...document.querySelectorAll('${tag}')].find(e => e.textContent.trim().startsWith(${JSON.stringify(text)}))`;
async function scroll(y, sec) {
  const from = await run('scrollY');
  const to = Math.min(y, await run('document.documentElement.scrollHeight - innerHeight'));
  const n = Math.max(1, Math.round(sec * FPS));
  for (let i = 1; i <= n; i++) { await run(`window.scrollTo(0, ${from + (to - from) * ease(i / n)})`); await frame(); }
}
const scrollEl = async (sel, sec, top = 90) => { const [, y, , , sy] = await box(sel); await scroll(Math.max(0, y + sy - top), sec); };
async function move(sel, sec) {
  let [x, y, w, h] = await box(sel);
  if (y < 70 || y + h > 650) { await scrollEl(sel, 0.3, 330); [x, y, w, h] = await box(sel); }
  const from = cursor || [900, 560], to = [x + Math.min(w / 2, 90), y + h / 2];
  const n = Math.max(1, Math.round(sec * FPS));
  for (let i = 1; i <= n; i++) { cursor = [from[0] + (to[0] - from[0]) * ease(i / n), from[1] + (to[1] - from[1]) * ease(i / n)]; await frame(); }
}
async function click(sel, sec = 0.35) {
  await move(sel, sec);
  for (let i = 1; i <= 4; i++) { ring = [...cursor, i / 5]; await frame(); }
  ring = null;
  await run(`${sel}.click()`);
  await frame();
}
async function type(css, text, sec) {
  await move($(css), 0.15);
  await run(`${$(css)}.focus()`);
  const n = Math.max(1, Math.round(sec * FPS));
  for (let i = 1; i <= n; i++) {
    await run(`(() => { const e = ${$(css)}; e.value = ${JSON.stringify(text)}.slice(0, ${Math.ceil(text.length * i / n)}); e.dispatchEvent(new Event('input', { bubbles: true })) })()`);
    await frame();
  }
}

// ---------- 장면 ----------
const PAY = '시연용 테스트 결제 · 실제로 돈이 나가지 않습니다';
const MEMBER = { member: { name: '김민수', store: '청년국밥', gu: '동구', dong: '충장동', industry: '백반/한정식' } };
// 장면을 하나만 다시 찍어도 같은 상태에서 시작하도록 회원·플랜을 넣어 준다
async function as(plan) {
  await open('index.html');
  await run(plan === null ? 'localStorage.clear()' : `(() => { localStorage.clear(); localStorage.setItem('ssg_demo_v1', ${JSON.stringify(JSON.stringify({ ...MEMBER, plan }))}) })()`);
}
const SCENES = {
  signup: { frames: 390, subs: [[0.46, 8.0, '가입할 때 내 가게의 동과 업종을 한 번만 적습니다.'], [9.46, 12.6, '무료 플랜으로 시작합니다.']], async play() {
    await as(null); await open('signup.html'); await hold(0.2);
    await type('#name', '김민수', 0.3); await type('#age', '52', 0.2); await type('#email', 'demo@example.com', 0.6);
    await type('#phone', '010-0000-0000', 0.4); await type('#pw', 'demo-pass-1234', 0.25);
    await click($('#step1 button[type=submit]'));
    await type('#store', '청년국밥', 0.35);
    await move($('#gu'), 0.2); await run(`${$('#gu')}.value = '동구'`); await hold(0.2);
    await type('#dong', '충장동', 0.35);
    await click($('#agree'), 0.35);
    await click($('#step2 button[type=submit]'), 0.35);
    await until(7.7);
    await click(byText('a', '확인 완료'), 0.35);
    await open('app.html'); cursor = null;
    await until(10.4); await scroll(330, 1.6); await until(13);
  } },
  report: { frames: 300, subs: [[0.46, 4.1, '상권 보고서는 무료로 봅니다.'], [4.46, 9.7, '상세 분석은 라이트 플랜부터 열립니다.']], async play() {
    await as('free'); await open('report.html'); cursor = null;
    await until(1.6); await scrollEl(byText('h2', '내 업종 한 줄'), 2.0, 420);
    await until(4.4); await scrollEl(`[...document.querySelectorAll('#detail-wrap *')].find(e => !e.children.length && e.textContent.includes('볼 수 있어요'))`, 1.8, 300); await until(10);
  } },
  upgrade: { frames: 340, subs: [[0.15, 5.5, '월 4,900원 라이트로 올리면 바로 적용됩니다.'], [5.9, 11.1, '경쟁 강도까지 상세 보고서가 열립니다.']], async play() {
    await as('free'); await open('plans.html'); badgeText = PAY; cursor = [900, 560];
    await hold(0.5); await click($('[data-go=lite]'), 0.6);
    await scrollEl($('#pay'), 0.8, 90);
    await click($('#agree'), 0.4); await click($('#pay-go'), 0.5);
    await scrollEl($('#done'), 0.4, 200); await until(5.6);
    badgeText = null; cursor = null;
    await open('report.html'); await scrollEl($('#detail-wrap'), 0.01, 100);
    await until(7.2);
    const [, y, , h, sy] = await box($('#detail-wrap'));
    await scroll(y + sy + h - 640, 3.6); await until(11.4);
  } },
  pick: { frames: 179, subs: [[0.4, 5.9, '요즘 뜨는 릴스 형식을 고르고,']], async play() {
    await as('lite'); await open('reels.html'); cursor = [900, 560];
    await hold(0.7); await scrollEl($('.rank'), 1.0, 90);
    await click($('.rank li[data-i="3"]'), 0.7); await hold(0.4);
    await scrollEl($('#next'), 0.6, 560); await click($('#next'), 0.4);
    await run('window.scrollTo(0, 0)'); cursor = null; await until(6);
  } },
  autoedit: { frames: 120, badge: '올린 영상은 예시 클립 · 편집 초안은 시안 화면', subs: [[0.15, 4, '세로 영상 초안으로 자동 편집합니다.']], async play() {
    await as('lite'); await open('reels.html'); cursor = null;
    await run(`${$('.rank li[data-i="3"]')}.click(); ${$('#next')}.click(); ${$('#next')}.click(); window.scrollTo(0, 0)`);
    await scrollEl($('#bar'), 0.01, 80);
    await hold(0.2);
    for (let i = 0; i < 3; i++) {
      await run(`(() => { const inp = document.querySelector('input[type=file][data-i="${i}"]'), dt = new DataTransfer(); dt.items.add(new File(['x'], 'clip${i + 1}.mp4', { type: 'video/mp4' })); inp.files = dt.files; inp.dispatchEvent(new Event('change')) })()`);
      await hold(0.3);
    }
    cursor = [900, 560];
    await hold(0.45);   // 늦게 눌러야 마지막 문구(무료 음원)가 나오기 전에 장면이 끝난다
    await click($('#next'), 0.4); cursor = null;
    await until(4);
  } },
  weekly: { frames: 405, badge: '가상 가게 숫자 · 손님 증가를 약속하지 않습니다', subs: [[0.46, 6.9, '남은 재료로 이번 주 서비스 시안을 내고,'], [7.46, 13.2, '손해와 본전까지 함께 보여 줍니다.']], async play() {
    await as('lite'); await open('weekly.html'); cursor = null;
    await until(1.4);
    const anchor = `[...document.querySelectorAll('h2,h3,h4,div')].find(e => e.firstChild && e.firstChild.nodeType === 3 && e.firstChild.textContent.trim().startsWith('서비스 시안'))`;
    await scrollEl(anchor, 2.2, 80); await until(5.0);
    const y = await run('scrollY');
    await scroll(y + 420, 2.0); await until(7.8);
    await scroll(y + 1100, 4.6); await until(13.5);
  } },
};

const wanted = process.argv.slice(2);
for (const [name, s] of Object.entries(SCENES)) {
  if (wanted.length && !wanted.includes(name)) continue;
  shot = 0; total = s.frames; subs = s.subs; badgeText = s.badge || null; ring = null; cursor = null;
  const file = path.join(OUT, name + '.mp4');
  enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'ignore', 'inherit'] });
  // 상태를 준비하는 동안(첫 화면을 열기 전)에는 찍지 않는다
  await s.play();
  while (shot < total) await frame();
  enc.stdin.end();
  const [code] = await once(enc, 'close');
  if (code) throw new Error('ffmpeg 실패: ' + name);
  console.log('녹화', name, (total / FPS).toFixed(2) + 's');
}
ws.close(); proc.kill(); server.close();
process.exit(0);
