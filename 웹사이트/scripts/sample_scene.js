/* 완성본 시안 장면. window.drawSample(set, t)가 t초 시점의 1080x1920 SVG 조각을 돌려준다(시간 값만으로 정해진다).
   set: gukbap(꾹 누르면 국밥) / cafe(지나가는 손님 붙잡기) / gogi(손님 앞에선 안 아픈 척)
   자막·대사는 가이드(data/guides)의 편집 구성과 같다. */
(function () {
  'use strict';
  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function ease(v) { v = clamp(v); return v * v * (3 - 2 * v); }
  function lerp(a, b, p) { return a + (b - a) * p; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }                 // a~b초 구간의 진행 0~1
  function pop(t, a) {                                                          // a초에 튀어 나오는 크기(스프링)
    var p = t - a; if (p < 0) return 0; if (p > 0.6) return 1;
    return 1 + Math.sin(p / 0.6 * Math.PI * 2.2) * Math.exp(-p * 7) * 0.22 * (p < 0.12 ? p / 0.12 : 1) - Math.exp(-p * 14);
  }
  function tag(n, a, inner) {
    var s = '<' + n;
    for (var k in a) if (a[k] != null) s += ' ' + k + '="' + a[k] + '"';
    return inner == null ? s + '/>' : s + '>' + inner + '</' + n + '>';
  }
  function R(x, y, w, h, fill, r, extra) { return tag('rect', Object.assign({ x: x, y: y, width: w, height: h, rx: r || 0, fill: fill }, extra || {})); }
  function C(x, y, r, fill, extra) { return tag('circle', Object.assign({ cx: x, cy: y, r: r, fill: fill }, extra || {})); }
  function E(x, y, rx, ry, fill, extra) { return tag('ellipse', Object.assign({ cx: x, cy: y, rx: rx, ry: ry, fill: fill }, extra || {})); }
  function P(d, fill, extra) { return tag('path', Object.assign({ d: d, fill: fill }, extra || {})); }
  function L(d, color, w, extra) { return P(d, 'none', Object.assign({ stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, extra || {})); }
  function G(tr, inner, extra) { return tag('g', Object.assign({ transform: tr }, extra || {}), inner); }
  var FONT = "'Noto Sans KR','Malgun Gothic',sans-serif";
  function T(x, y, s, size, fill, stroke, extra) {
    return tag('text', Object.assign({ x: x, y: y, 'text-anchor': 'middle', 'font-size': size, 'font-weight': 800, 'font-family': FONT, fill: fill,
      stroke: stroke || 'none', 'stroke-width': stroke ? size * 0.16 : 0, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, extra || {}), s);
  }
  /* 자막: 편집 구성의 line(흰 글씨)·answer(노란 큰 글씨)·top(위 제목) */
  function cap(text, kind, scale) {
    var s = scale == null ? 1 : scale;
    if (kind === 'answer') return G('translate(540 1260) scale(' + s + ')', T(0, 0, text, 104, '#FFE469', '#000'));
    if (kind === 'top') return T(540, 300, text, 76, '#fff', '#000');
    return T(540, 1380, text, Math.min(72, Math.floor(960 / (text.length * 1.0))), '#fff', '#000');
  }
  function bubble(x, y, text, t0, t1, t, tailLeft) {            // 말풍선
    if (t < t0 || t > t1) return '';
    var s = pop(t, t0), w = Math.max(240, text.length * 56 + 70), h = 130;
    return G('translate(' + x + ' ' + y + ') scale(' + s + ')',
      R(-w / 2, -h, w, h, '#fff', 36, { stroke: '#222', 'stroke-width': 8 }) +
      P('M' + (tailLeft ? -50 : 20) + ' -2 L' + (tailLeft ? -80 : 70) + ' 48 L' + (tailLeft ? -5 : -10) + ' -2 Z', '#fff', { stroke: '#222', 'stroke-width': 8, 'stroke-linejoin': 'round' }) +
      R(-w / 2 + 6, -h + 6, w - 12, h - 12, '#fff', 30) +
      T(0, -h / 2 + 24, text, 56, '#111'));
  }

  /* ------------------------------------------------------------ 사람 */
  var SKIN = '#f3c9a5';
  function fig(x, gy, o) {
    o = Object.assign({ s: 1, walk: 0, lean: 0, shirt: '#3a3a42', apron: '#8a5a3a', hair: '#2a1d16', cap: false, face: 'neutral', hl: [-95, 190], hr: [95, 190],
      hold: null, squash: 0, flip: 1 }, o || {});
    var s = o.s, sw = Math.sin(o.walk * Math.PI * 2) * 38;
    var hipY = -200, shY = -400;
    var legs = L('M-28 ' + hipY + ' L' + (-28 + sw) + ' -8', '#262a33', 40) + L('M28 ' + hipY + ' L' + (28 - sw) + ' -8', '#262a33', 40) +
      E(-28 + sw, -4, 34, 15, '#f5f5f5') + E(28 - sw, -4, 34, 15, '#f5f5f5');
    var body = R(-68, shY, 136, 230, o.shirt, 34) + (o.apron ? R(-52, shY + 70, 104, 160, o.apron, 14) + L('M-52 ' + (shY + 78) + ' L-26 ' + shY + 'M52 ' + (shY + 78) + ' L26 ' + shY, o.apron, 10) : '');
    function arm(sx, h) {                                               // 어깨에서 손까지(상대 좌표)
      var hx = sx + h[0] * 0.0 + h[0] * (sx < 0 ? 1 : 1) * 0.0, hy;
      var tx = (sx < 0 ? -1 : 1) * 0 + h[0], ty = shY + 22 + h[1];
      var ex = sx + (tx - sx) * 0.45 + (sx < 0 ? -18 : 18), ey = shY + 22 + (ty - shY - 22) * 0.5 + 12;
      return L('M' + sx + ' ' + (shY + 24) + ' Q' + ex + ' ' + ey + ' ' + tx + ' ' + ty, o.shirt, 38) + C(tx, ty, 24, SKIN);
    }
    var arms = arm(-72, o.hl) + arm(72, o.hr);
    var headY = shY - 82, hf = o.face;
    var eyes = hf === 'pain' ? L('M-40 ' + (headY - 6) + ' L-18 ' + (headY + 6) + ' L-40 ' + (headY + 18) + 'M40 ' + (headY - 6) + ' L18 ' + (headY + 6) + ' L40 ' + (headY + 18), '#2a1d16', 8)
      : hf === 'shock' ? C(-28, headY, 13, '#fff', { stroke: '#2a1d16', 'stroke-width': 5 }) + C(28, headY, 13, '#fff', { stroke: '#2a1d16', 'stroke-width': 5 }) + C(-28, headY, 5, '#2a1d16') + C(28, headY, 5, '#2a1d16')
      : hf === 'smile' ? L('M-42 ' + (headY + 6) + ' Q-28 ' + (headY - 14) + ' -14 ' + (headY + 6) + 'M14 ' + (headY + 6) + ' Q28 ' + (headY - 14) + ' 42 ' + (headY + 6), '#2a1d16', 8)
      : hf === 'closed' ? L('M-42 ' + headY + ' L-16 ' + headY + 'M16 ' + headY + ' L42 ' + headY, '#2a1d16', 8)
      : C(-28, headY, 8, '#2a1d16') + C(28, headY, 8, '#2a1d16');
    var mouth = hf === 'pain' ? L('M-22 ' + (headY + 46) + ' Q0 ' + (headY + 30) + ' 22 ' + (headY + 46), '#2a1d16', 8)
      : hf === 'shock' ? E(0, headY + 44, 14, 20, '#7a2a2a')
      : hf === 'smile' ? P('M-28 ' + (headY + 34) + ' Q0 ' + (headY + 74) + ' 28 ' + (headY + 34) + ' Z', '#7a2a2a')
      : L('M-16 ' + (headY + 42) + ' L16 ' + (headY + 42), '#2a1d16', 7);
    var head = C(0, headY, 74, SKIN) + P('M-74 ' + (headY - 8) + ' Q-70 ' + (headY - 88) + ' 0 ' + (headY - 84) + ' Q70 ' + (headY - 88) + ' 74 ' + (headY - 8) + ' Q40 ' + (headY - 46) + ' 0 ' + (headY - 46) + ' Q-40 ' + (headY - 46) + ' -74 ' + (headY - 8) + 'Z', o.hair) +
      (o.cap ? R(-80, headY - 90, 160, 34, o.cap, 16) + R(-46, headY - 112, 92, 34, o.cap, 18) : '') +
      eyes + mouth + (hf === 'smile' ? E(-52, headY + 30, 14, 8, '#f4a3a3') + E(52, headY + 30, 14, 8, '#f4a3a3') : '');
    var hold = '';
    if (o.hold === 'phone') hold = G('translate(' + o.hr[0] + ' ' + (shY + 22 + o.hr[1]) + ') rotate(-15)', R(-18, -42, 36, 70, '#222', 8) + R(-14, -36, 28, 58, '#7fb4e8', 4));
    return G('translate(' + x + ' ' + gy + ') scale(' + (s * o.flip) + ' ' + s + ') rotate(' + o.lean + ' 0 -200)', legs + body + arms + head + hold);
  }
  function terminal(x, y, ok) {
    return G('translate(' + x + ' ' + y + ')', R(-48, -70, 96, 140, '#f2f2f2', 14, { stroke: '#555', 'stroke-width': 6 }) + R(-34, -56, 68, 40, ok ? '#58c27d' : '#2a3a4a', 6) +
      (ok ? L('M-16 -36 L-4 -24 L18 -50', '#fff', 8) : '') + R(-34, -6, 68, 56, '#d9d9d9', 6));
  }
  function cup(x, y, s) {
    return G('translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')', P('M-34 -80 L34 -80 L26 60 L-26 60 Z', 'rgba(255,255,255,.55)', { stroke: '#e8e8e8', 'stroke-width': 5 }) +
      P('M-31 -30 L31 -30 L25 56 L-25 56 Z', '#c89a6b') + R(-24, -50, 48, 22, '#f5ead8', 8) + L('M8 -80 L22 -140', '#e85a5a', 8));
  }
  function pouch(x, y) {
    return G('translate(' + x + ' ' + y + ')', P('M-46 -50 L46 -50 L40 50 L-40 50 Z', '#e8d3a9', { stroke: '#a98a52', 'stroke-width': 5 }) + P('M-46 -50 L46 -50 L46 -38 L-46 -38 Z', '#c9a96a') + E(0, 4, 26, 18, '#b3763a'));
  }

  /* ============================================================ 국밥: 꾹 누르면 국밥 (위에서 본 테이블) */
  function woodTable() {
    var s = R(0, 0, 1080, 1920, '#b88650');
    for (var i = 0; i < 9; i++) s += R(0, i * 215, 1080, 6, '#9a6c3b') + R(0, i * 215 + 110, 1080, 3, 'rgba(120,80,40,.35)');
    return s + tag('rect', { x: 0, y: 0, width: 1080, height: 1920, fill: 'url(#vg)' });
  }
  var DEFS = '<defs><radialGradient id="vg" cx="50%" cy="45%" r="75%"><stop offset="55%" stop-color="rgba(0,0,0,0)"/><stop offset="100%" stop-color="rgba(0,0,0,.45)"/></radialGradient></defs>';
  function steam(cx, cy, t) {
    var s = '';
    for (var i = 0; i < 4; i++) {
      var ph = (t * 0.7 + i * 0.25) % 1, x = cx - 120 + i * 80 + Math.sin(ph * 6 + i) * 18;
      s += L('M' + x + ' ' + (cy - 20 - ph * 140) + ' q-22 -34 0 -68 q22 -34 0 -68', 'rgba(255,255,255,' + (0.6 * (1 - ph)).toFixed(2) + ')', 14);
    }
    return s;
  }
  function slicesRing(cx, cy, n, r, color, dot, size) {
    var s = '';
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2 - Math.PI / 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      s += E(x, y, size, size * 0.78, color, { transform: 'rotate(' + (a * 57.3 + 90) + ' ' + x + ' ' + y + ')' });
      if (dot) s += C(x - size * 0.2, y - size * 0.1, size * 0.14, dot) + C(x + size * 0.25, y + size * 0.15, size * 0.12, dot);
    }
    return s;
  }
  var KIND = [
    { plate: ['#3a2420', '#6b3a2a'], bowl: '#b87136', name: '순대' },       // 순대 / 순대국밥
    { plate: ['#c98a74', '#f0c9b4'], bowl: '#e3cfa6', name: '머리고기' },    // 머리고기 / 머리국밥
    { plate: ['#f1b8a6', '#fff0e6'], bowl: '#f1e8d4', name: '돼지고기' }     // 돼지고기 / 돼지국밥
  ];
  function plateScene(k, t) {                                    // t: 이 컷 안에서의 초(0~2)
    var K = KIND[k], cx = 540, cy = 900;
    var press = seg(t, 1.15, 1.35), rel = seg(t, 1.35, 1.7), sq = 1 - 0.05 * Math.sin(press * Math.PI) * (1 - rel);
    var plate = G('translate(' + cx + ' ' + cy + ') scale(' + sq + ')', C(0, 18, 330, 'rgba(0,0,0,.25)') + C(0, 0, 320, '#f7f4ee') + C(0, 0, 262, '#ebe6dc') +
      slicesRing(0, 0, 9, 150, K.plate[0], K.plate[1], 78) + slicesRing(0, 0, 5, 56, K.plate[0], K.plate[1], 70));
    var fy = lerp(-420, cy - 430, ease(seg(t, 0.35, 1.15))) - 30 * ease(seg(t, 1.5, 2)) * (rel > 0 ? 1 : 0);
    var finger = G('translate(' + (cx + 20) + ' ' + fy + ')', R(-60, -520, 120, 620, SKIN, 60, { stroke: '#c99870', 'stroke-width': 6 }) + R(-34, 70, 68, 22, '#f7d9c4', 11));
    var ring = press > 0 && rel < 1 ? C(cx + 20, cy - 330 + 430, 40 + 150 * rel, 'none', { stroke: 'rgba(255,255,255,' + (0.8 * (1 - rel)).toFixed(2) + ')', 'stroke-width': 10 }) : '';
    return woodTable() + plate + finger + ring + (press > 0 ? T(cx + 190, cy - 270, '꾹!', 96, '#ffe469', '#000', { transform: 'rotate(-10 ' + (cx + 190) + ' ' + (cy - 270) + ')' }) : '');
  }
  function bowlScene(k, t, last) {
    var K = KIND[k], cx = 540, cy = 900, s = pop(t, 0.02);
    var bowl = G('translate(' + cx + ' ' + cy + ') scale(' + s + ')', C(0, 24, 380, 'rgba(0,0,0,.28)') + C(0, 0, 360, '#1b1b21') + C(0, 0, 342, '#34343c') + C(0, 0, 300, '#202026') +
      C(0, 0, 286, K.bowl) + C(0, 0, 286, 'none', { stroke: 'rgba(255,255,255,.18)', 'stroke-width': 10 }) +
      slicesRing(0, 0, 7, 120, k === 0 ? '#4a2c24' : k === 1 ? '#c58b6d' : '#f4c1ad', k === 0 ? '#7a4a38' : 'rgba(255,255,255,.35)', 56) +
      (k === 2 ? E(0, 0, 70, 54, '#fff7e8', { stroke: '#e8d3b0', 'stroke-width': 6 }) : '') +
      (function () { var q = ''; for (var i = 0; i < 16; i++) { var a = i * 2.4, rr = 60 + (i * 37 % 190); q += C(Math.cos(a) * rr, Math.sin(a) * rr, 11, '#4a9a4a'); } return q; })() +
      steam(0, -280, t));
    var spark = '';
    if (t < 0.6) for (var i = 0; i < 8; i++) { var a = i * 0.785, d = 420 + 200 * seg(t, 0, 0.5); spark += L('M' + (540 + Math.cos(a) * d) + ' ' + (900 + Math.sin(a) * d) + ' l' + Math.cos(a) * 40 + ' ' + Math.sin(a) * 40, '#ffe469', 12); }
    var name = last ? G('translate(540 410) scale(' + pop(t, 1.0) + ')', R(-250, -62, 500, 124, '#c0392b', 28, { stroke: '#fff', 'stroke-width': 8 }) + T(0, 24, '청년국밥', 84, '#fff')) : '';
    return woodTable() + bowl + spark + name;
  }
  var GUK_LINES = [['순대를 꾹 누르면?', 'line'], ['순대국밥!', 'answer'], ['머리고기를 꾹 누르면?', 'line'], ['머리국밥!', 'answer'], ['돼지고기를 꾹 누르면?', 'line'], ['청년국밥 돼지국밥!', 'answer']];
  function gukbap(t) {
    var i = Math.min(5, Math.floor(t / 2)), k = Math.floor(i / 2), isBowl = i % 2 === 1, local = t - i * 2;
    var body = isBowl ? bowlScene(k, local, k === 2) : plateScene(k, local);
    return DEFS + body + cap(GUK_LINES[i][0], GUK_LINES[i][1], isBowl ? pop(local, 0.05) : 1);
  }

  /* ============================================================ 카페: 지나가는 손님 붙잡기 */
  function street() {
    var s = tag('rect', { x: 0, y: 0, width: 1080, height: 1920, fill: 'url(#sky)' });
    s += '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe0ff"/><stop offset="0.7" stop-color="#fdf3e3"/></linearGradient></defs>';
    s += R(0, 1330, 1080, 590, '#cfc6b8') + R(0, 1330, 1080, 14, '#b3a994') + R(0, 1560, 1080, 8, 'rgba(0,0,0,.08)');
    // 가게 (오른쪽)
    s += R(560, 560, 560, 780, '#f6e9d6') + R(560, 560, 560, 70, '#c0392b') + R(560, 560, 560, 14, '#962d22');
    for (var i = 0; i < 7; i++) s += P('M' + (560 + i * 80) + ' 630 l40 40 l40 -40 Z', '#e8574a');
    s += R(640, 700, 150, 120, '#9fd0e6', 8, { stroke: '#7a5a3a', 'stroke-width': 10 }) + R(900, 740, 170, 600, '#7a5232', 8) + R(924, 770, 122, 250, '#9fd0e6', 6) + C(1030, 1080, 10, '#f3d38a');
    s += R(640, 880, 220, 100, '#5a3d28', 14) + T(750, 946, '동명동 카페', 44, '#fff');
    s += R(620, 1250, 110, 90, '#6aa86a', 40) + R(650, 1300, 50, 40, '#8a5a3a', 6);
    return s;
  }
  function cafe(t) {
    var s = street();
    var passX, passWalk = 0, face = 'neutral', staffX = 800, hl = [-95, 190], hr = [95, 190], extra = '', pHold = 'phone', pl = [-95, 190], pr = [95, 190];
    // 행인
    if (t < 2.1) { passX = lerp(-140, 300, ease(seg(t, 0, 2.1)) * 0.35 + seg(t, 0, 2.1) * 0.65); passWalk = t * 1.4; pr = [70, 70]; }
    else if (t < 6.4) { passX = 330 + (t > 5.2 ? -(t - 5.2) * 60 : 0); passWalk = t > 5.2 ? t * 1.2 : 0; pHold = t < 3 ? 'phone' : null; pr = t < 3 ? [70, 70] : [120, 120]; pl = t > 3.8 ? [-130, 130] : [-95, 190]; face = t < 3 ? 'shock' : t < 5 ? 'shock' : 'smile'; }
    else { passX = 330 - 1.2 * 60 - (t - 6.4) * 260; passWalk = t * 1.6; pHold = null; pr = [120, 120]; pl = [-130, 130]; face = 'smile'; }
    var gift = (t >= 5.4 && t < 8.6) ? cup(passX + 125, 1250, 1.0) + pouch(passX - 130, 1300) : '';
    var passer = (t < 8.6) ? fig(passX, 1500, { s: 1.0, shirt: '#4a6fa5', hair: '#2a1d16', face: face, walk: passWalk, hold: pHold, hl: pl, hr: pr }) : '';
    // 직원
    var lunge = ease(seg(t, 2.0, 2.5)) * (1 - ease(seg(t, 5.4, 6.2)));
    staffX = lerp(800, 560, lunge);
    var sh = t < 2.0 ? [[-95, 190], [95, 190]] : t < 3.6 ? [[-100, 120], [-260 + 0, 60]] : [[-100, 120], [-190, 90]];
    var arms = t < 2.0 ? { hl: [-80, 170], hr: [80, 170] } : t < 3.5 ? { hl: [-110, 150], hr: [-230, 60] } : t < 5.4 ? { hl: [-210, 90], hr: [-190, 120] } : { hl: [-80, 170], hr: [80, 170] };
    var staff = (t < 6.4) ? fig(staffX, 1500, { s: 1.0, shirt: '#2f2f36', apron: '#8a5a3a', cap: '#d9c7a3', face: t < 2.0 ? 'neutral' : 'smile', hl: arms.hl, hr: arms.hr, flip: -1 }) : '';
    if (t >= 2.0 && t < 5.4) extra += terminal(staffX - 270 + (t > 3.4 ? 20 : 0), 1250, t > 3.5 && t < 5.4);
    if (t >= 3.9 && t < 5.4) extra += cup(staffX - 230, 1290, 1.2) + pouch(staffX - 120, 1330);
    if (t >= 3.5 && t < 4.2) extra += T(330, 960, '띠링!', 90, '#fff', '#2a8a4a');
    if (t >= 2.4 && t < 3.4) extra += G('translate(' + (passX + 40) + ' 960) scale(' + pop(t, 2.4) + ')', T(0, 0, '!?', 150, '#ffe469', '#000'));
    // 마지막: 직원 셋 나란히 인사
    var line = '';
    if (t >= 6.4) {
      var wave = t < 7.8 ? Math.sin(t * 14) * 25 : 0, bow = t >= 7.9 ? Math.sin(seg(t, 7.9, 9) * Math.PI) * 16 : 0;
      var colors = [['#2f2f36', '#8a5a3a'], ['#2f2f36', '#5a7a5a'], ['#2f2f36', '#a05a5a']];
      for (var i = 0; i < 3; i++) {
        var appear = ease(seg(t, 6.3 + i * 0.12, 6.7 + i * 0.12));
        line += fig(300 + i * 240, 1560 + (1 - appear) * 300, { s: 1.05, shirt: colors[i][0], apron: colors[i][1], cap: '#d9c7a3', face: 'smile', lean: bow, hl: [-110 - wave, 90 - Math.abs(wave)], hr: [110 + wave * (i % 2 ? 1 : -1), 90] });
      }
    }
    return street() + passer + gift + staff + extra + line + cap('카페 매출 올리는 법', 'top');
  }

  /* ============================================================ 돼지갈비: 손님 앞에선 안 아픈 척 */
  function hall() {
    var s = R(0, 0, 1080, 1920, '#2a2320') + R(0, 0, 1080, 980, '#3b2e28') + R(0, 980, 1080, 940, '#6a4a30');
    for (var i = 0; i < 12; i++) s += R(0, 980 + i * 80, 1080, 4, 'rgba(0,0,0,.25)');
    s += R(120, 520, 360, 220, '#f2e6cf', 10, { stroke: '#7a5232', 'stroke-width': 12 }) + T(300, 650, '양념갈비', 84, '#8a2a1a') + T(300, 710, '상무동 돼지갈비', 36, '#6a4a30');
    s += R(640, 480, 300, 300, '#4a3a30', 10) + C(790, 630, 100, '#c9a96a') + C(790, 630, 76, '#4a3a30');
    return s;
  }
  function kitchen() {
    var s = R(0, 0, 1080, 1920, '#dfe7ea');
    for (var x = 0; x < 1080; x += 120) s += R(x, 0, 3, 1100, 'rgba(0,0,0,.12)');
    for (var y = 0; y < 1100; y += 120) s += R(0, y, 1080, 3, 'rgba(0,0,0,.12)');
    s += R(0, 1100, 1080, 820, '#8a949a') + R(0, 1100, 1080, 14, '#6a747a');
    s += R(60, 760, 520, 150, '#c3ccd0', 8, { stroke: '#9aa6ab', 'stroke-width': 8 }) + R(80, 920, 480, 180, '#b0bbc0', 8);
    s += G('translate(820 640)', R(-100, -60, 200, 260, '#9aa6ab', 10) + C(0, 40, 70, '#7a858a') + L('M-60 -60 L-60 -120 M60 -60 L60 -120', '#7a858a', 12));
    return s;
  }
  function plate4(x, y, sc) {
    return G('translate(' + x + ' ' + y + ') scale(' + (sc || 1) + ')', E(0, 8, 130, 44, 'rgba(0,0,0,.3)') + E(0, 0, 120, 38, '#f7f4ee') + E(0, -6, 90, 26, '#ebe6dc') +
      E(-50, -14, 34, 22, '#8a3a1a') + E(0, -22, 38, 24, '#a2481f') + E(48, -14, 34, 22, '#8a3a1a') + E(-8, -34, 30, 18, '#b4581f'));
  }
  function gogi(t) {
    var s, who = '', extra = '', bottom = '';
    if (t < 7) {
      s = hall();
      // 테이블과 손님
      var cust = fig(840, 1280, { s: 0.95, shirt: '#6a8f6a', hair: '#1d1d1d', face: t > 1.3 && t < 3.3 ? 'shock' : 'neutral', hl: [-70, 120], hr: [70, 120], flip: -1 });
      s += cust;
      s += R(560, 1210, 520, 40, '#7a5232', 8) + R(600, 1250, 40, 330, '#5a3a22') + R(1000, 1250, 40, 330, '#5a3a22') + E(800, 1196, 110, 26, '#2a2a2a') + E(800, 1190, 80, 18, '#c0402a');
      // 직원: 배를 움켜쥐고 걸어와 허리를 폄
      var x = lerp(-120, 430, ease(seg(t, 0, 3.4))), walk = t < 3.4 ? t * 1.3 : 0, pain = t < 3.5;
      var straight = ease(seg(t, 3.4, 3.9));
      var lean = pain ? 12 : lerp(12, 0, straight);
      var hand = pain ? { hl: [-20, 170], hr: [30, 150] } : { hl: [-90, 190], hr: [100, 120] };
      var bowAt = seg(t, 6.2, 6.9);
      s += fig(x, 1540, { s: 1.05, shirt: '#2f2f36', apron: '#7a2a2a', cap: false, face: pain ? 'pain' : 'smile', walk: walk, lean: lean + Math.sin(bowAt * Math.PI) * 26, hl: hand.hl, hr: t > 5.4 ? [140, 110] : hand.hr });
      if (t >= 5.4) s += plate4(lerp(x + 190, 700, ease(seg(t, 5.4, 6.2))), lerp(1330, 1250, ease(seg(t, 5.4, 6.2))), 1);
      extra += bubble(780, 1000, '괜찮으세요?', 1.5, 3.3, t, true) + bubble(380, 900, '아이, 괜찮아요~', 3.5, 5.7, t, false);
      bottom = cap('괜찮아요~', 'line');
    } else {
      var u = t - 7;
      s = kitchen();
      var down = ease(seg(u, 0.7, 2.0)), sx = 300, gyS = lerp(1500, 1690, down), lean2 = lerp(0, 0, down);
      var rise = ease(seg(u, 4.0, 4.3));
      s += fig(sx, lerp(gyS, 1500, rise), { s: 1.05, shirt: '#2f2f36', apron: '#7a2a2a', face: u < 0.6 ? 'pain' : u < 4.0 ? 'closed' : 'shock', lean: lerp(0, -8, down) * (1 - rise),
        hl: [-60, lerp(170, 60, down)], hr: [60, lerp(170, 60, down)] });
      var cw = lerp(1250, 620, ease(seg(u, 1.0, 1.7))), shake = u > 1.8 && u < 4.0 ? Math.sin(u * 22) * 10 : 0;
      if (u >= 1.0 && u < 5.5) s += fig(cw + shake, 1500, { s: 1.05, shirt: '#e8e8e8', apron: '#444', cap: '#e8e8e8', face: 'shock', walk: u < 1.7 ? u * 3 : 0, flip: -1, hl: [-120, 60], hr: [-170, 90 + shake] });
      if (u < 5.2) s += plate4(900, 1100, 1.1);
      if (u >= 5.2) { var px = lerp(sx + 120, 1300, ease(seg(u, 5.2, 7))); s += fig(lerp(sx, 1250, ease(seg(u, 5.2, 7))), 1500, { s: 1.05, shirt: '#2f2f36', apron: '#7a2a2a', face: 'smile', walk: u * 3, hl: [-90, 190], hr: [150, 90] }) + plate4(lerp(sx + 150, 1400, ease(seg(u, 5.2, 7))), 1330, 1); }
      extra += bubble(sx + 100, 1000, '나갑니다!', 11, 12.8, t, false);
      bottom = cap('정신 차려! 3번 테이블 갈비 나왔어?', 'line');
    }
    return s + extra + cap('손님 앞에선 안 아픈 척', 'top') + bottom;
  }

  window.drawSample = function (set, t) {
    if (set === 'gukbap') return gukbap(t);
    if (set === 'cafe') return cafe(t);
    if (set === 'gogi') return gogi(t);
    return '';
  };
})();
