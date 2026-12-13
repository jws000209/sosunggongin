// usage: node cdp.mjs '<json array of steps>'
// steps: ["down",x,y] ["move",x,y] ["up",x,y] ["sleep",ms] ["shot",path] ["key",key,code,modifiers,keyCode] ["eval",expr]
import fs from 'node:fs';
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const page = list.find(t => t.type === 'page' && t.url.includes(process.env.TGT || 'miricanvas.com/v2'));
if (!page) { console.log('no page'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {};
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pend[i]) { delete pend[i]; r({ timeout: true }); } }, 15000); });
const steps = JSON.parse(process.argv[2]);
for (const s of steps) {
  const [op, a, b, c, d] = s;
  if (op === 'down') await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a, y: b, button: 'left', buttons: 1, clickCount: 1 });
  else if (op === 'move') await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a, y: b, button: 'left', buttons: 1 });
  else if (op === 'hover') await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a, y: b, button: 'none', buttons: 0 });
  else if (op === 'up') await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: a, y: b, button: 'left', buttons: 0, clickCount: 1 });
  else if (op === 'click') { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a, y: b }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a, y: b, button: 'left', buttons: 1, clickCount: b === undefined ? 1 : (c || 1) }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: a, y: b, button: 'left', buttons: 0, clickCount: c || 1 }); }
  else if (op === 'drag') { // ["drag",[x1,y1],[x2,y2],n]
    const [p, q, n] = [a, b, c || 25];
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0], y: p[1] });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p[0], y: p[1], button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= n; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p[0] + (q[0] - p[0]) * i / n, y: p[1] + (q[1] - p[1]) * i / n, button: 'left', buttons: 1 }); await new Promise(r => setTimeout(r, 30)); }
    await new Promise(r => setTimeout(r, 200));
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: q[0], y: q[1], button: 'left', buttons: 0, clickCount: 1 });
  }
  else if (op === 'dl') console.log(JSON.stringify(await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: a })));
  else if (op === 'front') await send('Page.bringToFront');
  else if (op === 'files') { await send('DOM.enable'); const doc = await send('DOM.getDocument', { depth: -1, pierce: true }); const q = await send('DOM.querySelector', { nodeId: doc.result.root.nodeId, selector: 'input[type=file]' }); console.log('input', q.result.nodeId); console.log(JSON.stringify(await send('DOM.setFileInputFiles', { nodeId: q.result.nodeId, files: a }))); }
  else if (op === 'rclick') { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a, y: b }); await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: a, y: b, button: 'right', buttons: 2, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: a, y: b, button: 'right', buttons: 0, clickCount: 1 }); }
  else if (op === 'reload') await send('Page.reload', { ignoreCache: false });
  else if (op === 'sleep') await new Promise(r => setTimeout(r, a));
  else if (op === 'type') await send('Input.insertText', { text: a });
  else if (op === 'typekeys') { for (const ch of a) { await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, unmodifiedText: ch, key: ch }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch }); await new Promise(r => setTimeout(r, 25)); } }
  else if (op === 'ime') { await send('Input.imeSetComposition', { text: a, selectionStart: a.length, selectionEnd: a.length }); await send('Input.insertText', { text: a }); }
  else if (op === 'key') { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: a, code: b, modifiers: c || 0, windowsVirtualKeyCode: d || 0 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: a, code: b, modifiers: c || 0, windowsVirtualKeyCode: d || 0 }); }
  else if (op === 'eval') { const r = await send('Runtime.evaluate', { expression: a, returnByValue: true }); console.log(JSON.stringify(r.result && r.result.result && r.result.result.value)); }
  else if (op === 'shot') { const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.result) fs.writeFileSync(a, Buffer.from(r.result.data, 'base64')); console.log('shot', !!r.result); }
}
ws.close(); process.exit(0);
