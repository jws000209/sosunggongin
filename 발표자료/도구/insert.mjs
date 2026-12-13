// usage: node insert.mjs <앞 페이지 번호> <업로드 타일 x> <타일 y> <확인 캡처 경로>
import fs from 'node:fs';
const [n, tx, ty, out] = [+process.argv[2], +process.argv[3], +process.argv[4], process.argv[5]];
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find(t => t.type === 'page' && t.url.includes('4eedd3f6'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pend[i]) { delete pend[i]; r({ timeout: true }); } }, 20000); });
const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, returnByValue: true }); return r.result?.result?.value; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const click = async (x, y) => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); };
const key = async (k, code, mod, vk, text) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers: mod, windowsVirtualKeyCode: vk, ...(text ? { text, unmodifiedText: text } : {}) }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: mod, windowsVirtualKeyCode: vk }); };
const find = `(function(){var L=Array.from(document.querySelectorAll('*')).filter(function(e){var r=e.getBoundingClientRect();return e.children.length===0&&e.textContent.trim()==='${n}'&&r.y>840&&r.x>0});return L.length?L[L.length-1]:null})()`;
const maxPage = `Math.max.apply(null,Array.from(document.querySelectorAll('*')).filter(function(e){var r=e.getBoundingClientRect();return e.children.length===0&&/^[0-9]{1,2}$/.test(e.textContent.trim())&&r.y>870&&r.y<895}).map(function(e){return +e.textContent.trim()}))`;
await ev(`(function(){var e=${find};if(e)e.scrollIntoView({inline:'center',block:'nearest'})})()`);
await sleep(800);
const pos = await ev(`(function(){var e=${find};if(!e)return null;var r=e.getBoundingClientRect();return [r.x+r.width/2,r.y-45]})()`);
if (!pos) { console.log('label not found', n); process.exit(1); }
await click(pos[0], pos[1]); await sleep(2000);
await key('Enter', 'Enter', 8, 13); await sleep(3500);
await click(tx, ty); await sleep(5000);
await click(1160, 445); await sleep(1500);
await key('b', 'KeyB', 0, 66, 'b'); await sleep(5000);
const icon = `(function(){var e=document.elementFromPoint(359,31);e=e&&(e.closest('[data-state]')||e);return e?Array.from(e.querySelectorAll('path')).map(function(x){return x.getAttribute('d')||''}).join(';'):''})()`;
let saved = false;
for (let i = 0; i < 20; i++) { if (String(await ev(icon)).includes('M0 4.56455')) { saved = true; break; } await sleep(3000); }
console.log('saved', saved);
const shot = await send('Page.captureScreenshot', { format: 'png' });
if (shot.result) fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log('done, visible max page', await ev(maxPage), !!shot.result);
ws.close(); process.exit(0);
