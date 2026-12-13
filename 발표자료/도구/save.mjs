// 저장 상태 아이콘을 지켜본다: node save.mjs [최대 초]
const l = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const p = l.find(t => t.type === 'page' && t.url.includes('4eedd3f6'));
const ws = new WebSocket(p.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; ws.onmessage = e => { const m = JSON.parse(e.data); if (pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => { if (pend[i]) { delete pend[i]; r({}); } }, 10000); });
const icon = async () => (await send('Runtime.evaluate', { expression: `(function(){var e=document.elementFromPoint(359,31);e=e&&(e.closest('[data-state]')||e);return e?Array.from(e.querySelectorAll('path,circle')).map(function(x){return (x.getAttribute('d')||'c').slice(0,60)}).join(';'):''})()`, returnByValue: true })).result?.result?.value;
const max = +(process.argv[2] || 5); let prev = '';
for (let i = 0; i <= max; i += 3) { const s = await icon(); if (s !== prev) { console.log(i + 's', s); prev = s; } if (i + 3 <= max) await new Promise(r => setTimeout(r, 3000)); }
ws.close(); process.exit(0);
