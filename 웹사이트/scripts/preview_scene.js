/* 가이드 애니메이션의 장면. drawScene({shot, step, p, t})는 같은 값이면 항상 같은 그림을 만든다.
   좌표는 카메라에 보이는 9:16 화면(1080x1920). step 0은 시작 자세, p는 그 동작의 진행(0~1), t는 초. */
(function () {
  'use strict';
  var INK = '#1b1b1f', SKIN = '#f2c29b', SKIN_D = '#dca57c', BLACK = '#23242a', APRON = '#6b4a35';
  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function ease(v) { v = clamp(v); return v * v * (3 - 2 * v); }
  function mix(a, b, p) { return a + (b - a) * p; }
  function tag(name, attrs, inner) {
    var s = '<' + name;
    for (var k in attrs) s += ' ' + k + '="' + attrs[k] + '"';
    return s + (inner == null ? '/>' : '>' + inner + '</' + name + '>');
  }
  function circle(cx, cy, r, fill, extra) { return tag('circle', Object.assign({ cx: cx, cy: cy, r: r, fill: fill }, extra || {})); }
  function oval(cx, cy, rx, ry, fill, extra) { return tag('ellipse', Object.assign({ cx: cx, cy: cy, rx: rx, ry: ry, fill: fill }, extra || {})); }
  function rect(x, y, w, h, fill, r, extra) { return tag('rect', Object.assign({ x: x, y: y, width: w, height: h, rx: r || 0, fill: fill }, extra || {})); }
  function path(d, fill, extra) { return tag('path', Object.assign({ d: d, fill: fill }, extra || {})); }
  function line(d, color, width, extra) { return path(d, 'none', Object.assign({ stroke: color, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, extra || {})); }
  function group(transform, inner, extra) { return tag('g', Object.assign({ transform: transform }, extra || {}), inner); }

  function steam(cx, cy, w, t, strength) {
    var out = '';
    for (var i = 0; i < 4; i++) {
      var phase = (t * 0.45 + i * 0.27) % 1, x = cx - w / 2 + (i + 0.5) * w / 4, y = cy - phase * 260;
      var sway = Math.sin(t * 2 + i * 1.7) * 26;
      out += line('M' + x + ' ' + y + 'c' + (-40 + sway) + ' -40 ' + (40 + sway) + ' -80 ' + sway + ' -130', '#ffffff', 22,
        { opacity: (Math.sin(phase * Math.PI) * 0.55 * strength).toFixed(2) });
    }
    return out;
  }

  /* ---------- 사람 ---------- */
  function face(cx, cy, o) {
    var blink = (o.t % 3.4) < 0.14, look = o.look || [0, 0], out = '';
    out += rect(cx - 55, cy + 110, 110, 110, SKIN_D, 40);
    out += oval(cx - 150, cy + 10, 28, 44, SKIN) + oval(cx + 150, cy + 10, 28, 44, SKIN);
    out += oval(cx, cy, 148, 170, SKIN);
    [-58, 58].forEach(function (dx) {
      var ex = cx + dx + look[0], ey = cy - 4 + look[1];
      out += blink ? line('M' + (ex - 22) + ' ' + ey + 'h44', INK, 9) : oval(ex, ey, 15, 19, INK) + circle(ex + 5, ey - 7, 5, '#fff');
      out += line('M' + (cx + dx - 34) + ' ' + (cy - 50) + 'q34 -16 68 0', INK, 11);
    });
    out += line('M' + (cx + look[0] * 0.5) + ' ' + (cy + 20) + 'l-10 40h22', SKIN_D, 8);
    if (o.mouth === 'talk') out += oval(cx, cy + 100, 34, 8 + Math.abs(Math.sin(o.t * 9)) * 24, '#8a2f2f');
    else if (o.mouth === 'smile') out += path('M' + (cx - 55) + ' ' + (cy + 84) + 'q55 70 110 0z', '#8a2f2f') + rect(cx - 40, cy + 86, 80, 12, '#fff', 4);
    else out += line('M' + (cx - 38) + ' ' + (cy + 98) + 'q38 16 76 0', '#8a4a3a', 10);
    /* 검정 챙 모자 */
    out += path('M' + (cx - 158) + ' ' + (cy - 70) + 'c0 -180 316 -180 316 0z', BLACK);
    out += path('M' + (cx - 170) + ' ' + (cy - 78) + 'q170 -46 340 0q-30 44 -170 40t-170 -40z', '#15161a');
    out += circle(cx, cy - 150, 30, '#e8e8ee');
    return group('rotate(' + (o.tilt || 0) + ' ' + cx + ' ' + (cy + 150) + ')', out);
  }
  function torso(cx, top, bottom) {
    return path('M' + (cx - 250) + ' ' + (top + 90) + 'q10 -110 150 -118h200q140 8 150 118l40 ' + (bottom - top - 90) + 'h-580z', BLACK) +
      path('M' + (cx - 150) + ' ' + (top + 190) + 'h300l50 ' + (bottom - top - 190) + 'h-400z', APRON) +
      line('M' + (cx - 150) + ' ' + (top + 190) + 'L' + (cx - 70) + ' ' + (top - 20) + 'M' + (cx + 150) + ' ' + (top + 190) + 'L' + (cx + 70) + ' ' + (top - 20), APRON, 24);
  }
  /* 어깨 -> 팔꿈치 -> 손목. 위팔은 소매, 아래팔은 걷어붙인 살색, 손은 검정 위생장갑 */
  function arm(sx, sy, hx, hy, side) {
    var ex = (sx + hx) / 2 + side * 90, ey = (sy + hy) / 2 + 30;
    return line('M' + sx + ' ' + sy + 'L' + ex + ' ' + ey, BLACK, 112) + line('M' + ex + ' ' + ey + 'L' + hx + ' ' + hy, SKIN, 82) +
      circle(hx, hy, 58, '#141519') + oval(hx - side * 38, hy - 18, 26, 42, '#141519', { transform: 'rotate(' + (side * 35) + ' ' + (hx - side * 38) + ' ' + (hy - 18) + ')' });
  }

  /* ---------- 그릇 ---------- */
  function ttukbaegi(cx, cy, s, t) {
    var out = path('M-200 -40C-190 110 -110 150 0 150S190 110 200 -40z', '#4a2f22') + oval(0, 150, 96, 18, '#35211a');
    out += rect(-238, -52, 52, 30, '#4a2f22', 14) + rect(186, -52, 52, 30, '#4a2f22', 14);
    out += oval(0, -40, 204, 70, '#5b3a29') + oval(0, -40, 178, 56, '#d9b98a');
    [[-85, -50, -18], [10, -30, 10], [90, -52, 24]].forEach(function (m) {
      out += rect(m[0] - 46, m[1] - 18, 92, 36, '#a9684a', 16, { transform: 'rotate(' + m[2] + ' ' + m[0] + ' ' + m[1] + ')' }) +
        line('M' + (m[0] - 30) + ' ' + m[1] + 'q30 -12 60 0', '#f0d3c0', 7);
    });
    [[-30, -62], [45, -58], [-55, -22], [35, -14], [110, -26], [-120, -34]].forEach(function (g) { out += rect(g[0], g[1], 24, 11, '#4f9a3c', 5); });
    return group('translate(' + cx + ' ' + cy + ') scale(' + s + ')', out) + steam(cx, cy - 90 * s, 280 * s, t, 1);
  }
  function tray(cx, cy, s, t) {
    var out = path('M-300 100L-255 175H255L300 100Z', '#7a4a24') + path('M-300 100L-258 40H258L300 100Z', '#a8703c') + line('M-250 58H250', '#8a5a30', 8);
    return group('translate(' + cx + ' ' + cy + ') scale(' + s + ')', out) + ttukbaegi(cx, cy - 55 * s, s, t);
  }
  function arrow(x1, y1, x2, y2, label, t) {
    var a = Math.atan2(y2 - y1, x2 - x1), bob = Math.sin(t * 4) * 12;
    var dx = Math.cos(a) * bob, dy = Math.sin(a) * bob, ex = x2 + dx, ey = y2 + dy;
    var head = 'M' + (ex - 46 * Math.cos(a - 0.6)) + ' ' + (ey - 46 * Math.sin(a - 0.6)) + 'L' + ex + ' ' + ey + 'L' + (ex - 46 * Math.cos(a + 0.6)) + ' ' + (ey - 46 * Math.sin(a + 0.6));
    var out = line('M' + (x1 + dx) + ' ' + (y1 + dy) + 'L' + ex + ' ' + ey + head, '#FFD400', 22);
    if (label) out += tag('text', { x: x1, y: y1 - 36, 'text-anchor': 'middle', 'font-size': 54, 'font-weight': 800, fill: '#FFD400', stroke: '#000', 'stroke-width': 10, 'paint-order': 'stroke' }, label);
    return out;
  }
  function bubble(x, y, text) {
    return rect(x - 230, y - 70, 460, 130, '#fff', 40) + path('M' + (x - 90) + ' ' + (y + 55) + 'l-20 66l80 -62z', '#fff') +
      tag('text', { x: x, y: y + 15, 'text-anchor': 'middle', 'font-size': 60, 'font-weight': 800, fill: INK }, text);
  }

  /* ---------- 컷 1: 배식대에서 내려놓고 내밀기 ---------- */
  function sceneC1(o) {
    var out = rect(0, 0, 1080, 1920, '#5a4535');
    for (var y = 40; y < 1330; y += 190) out += rect(0, y, 1080, 168, '#6d543f') + line('M0 ' + (y + 90) + 'h1080', '#634b38', 5);
    var move = ease(o.p), cy = 1080, s = 0.86;
    if (o.step === 1) cy = mix(1080, 1330, move);
    if (o.step === 2) { cy = mix(1330, 1510, move); s = mix(0.86, 1.3, move); }
    if (o.step >= 3) { cy = 1510; s = 1.3; }
    var lean = (s - 0.86) * 90;
    out += torso(540, 660 + lean * 0.5, 1500);
    out += face(540, 450 + lean, { t: o.t, mouth: o.step === 3 ? 'smile' : o.step === 4 ? 'talk' : 'calm', tilt: o.step === 3 ? 4 * move : 0, look: o.step <= 1 ? [0, 14] : [0, 0] });
    out += rect(0, 1380, 1080, 540, '#c58a4e') + rect(0, 1380, 1080, 26, '#e0a868') + rect(0, 1760, 1080, 160, '#8e5e33');
    out += tray(540, cy, s, o.t);
    out += arm(325, 740 + lean, 540 - 292 * s, cy + 96 * s, -1) + arm(755, 740 + lean, 540 + 292 * s, cy + 96 * s, 1);
    if (o.step === 1 && o.p < 0.95) out += arrow(930, 1000, 930, 1280, '내려놓기', o.t);
    if (o.step === 2 && o.p < 0.95) out += arrow(960, 1200, 960, 1560, '앞으로', o.t);
    if (o.step === 4) out += bubble(760, 220, '맛있게 드세요');
    return out;
  }

  /* ---------- 컷 2: 국솥에서 젓고 뜨기 ---------- */
  function sceneC2(o) {
    var out = rect(0, 0, 1080, 1920, '#cfd6d8');
    for (var x = 0; x < 1080; x += 180) out += line('M' + x + ' 0v1300', '#b9c2c5', 6);
    for (var y = 0; y < 1300; y += 180) out += line('M0 ' + y + 'h1080', '#b9c2c5', 6);
    var looking = o.step === 2 && o.p > 0.25 && o.p < 0.85;
    var lift = o.step === 1 ? ease((o.p - 0.62) / 0.3) : 0;
    var angle = o.step === 0 ? -0.6 : (o.step === 1 ? clamp(o.p / 0.62) * 4 * Math.PI : o.t * 3.6);
    var lx = mix(470 + Math.cos(angle) * 160, 430, lift), ly = mix(1330 + Math.sin(angle) * 44, 1010, lift);
    var hx = mix(700 + Math.cos(angle) * 60, 690, lift), hy = mix(1010 + Math.sin(angle) * 20, 820, lift);
    out += torso(660, 640, 1500);
    out += face(660, 430, { t: o.t, look: looking ? [0, 0] : [-26, 22], tilt: looking ? 0 : -8, mouth: looking ? 'smile' : 'calm' });
    out += rect(0, 1560, 1080, 360, '#4c5257') + rect(0, 1560, 1080, 24, '#767d83');
    out += path('M130 1330v250q0 110 340 110t340 -110v-250z', '#8f979d') + rect(70, 1390, 80, 50, '#6d757b', 20) + rect(790, 1390, 80, 50, '#6d757b', 20);
    out += oval(470, 1330, 340, 100, '#aab2b8') + oval(470, 1332, 300, 80, '#cdaa7c');
    out += oval(390, 1315, 34, 12, '#e6cfa8') + oval(560, 1356, 26, 10, '#e6cfa8') + oval(500, 1300, 18, 8, '#e6cfa8');
    out += line('M' + hx + ' ' + hy + 'L' + lx + ' ' + ly, '#6f767c', 30);
    out += path('M' + (lx - 82) + ' ' + ly + 'q0 96 82 96t82 -96z', '#9aa2a8') + oval(lx, ly, 82, 24, lift > 0.05 ? '#d9b98a' : '#848c92');
    if (lift > 0.5) out += line('M' + (lx - 70) + ' ' + (ly + 20) + 'q-14 120 0 ' + (230 * lift), '#d9b98a', 14, { opacity: 0.8 });
    out += arm(445, 730, 190, 1270, -1);
    out += arm(880, 730, hx, hy, 1);
    out += steam(470, 1250, 520, o.t, 1);
    if (o.step === 1 && o.p < 0.6) out += line('M260 1180q210 -120 430 0', '#FFD400', 20) + line('M690 1180l-62 -6m62 6l-14 -60', '#FFD400', 20) + tag('text', { x: 470, y: 1060, 'text-anchor': 'middle', 'font-size': 56, 'font-weight': 800, fill: '#FFD400', stroke: '#000', 'stroke-width': 10, 'paint-order': 'stroke' }, '두 번 젓기');
    if (o.step === 1 && o.p >= 0.65) out += arrow(200, 1260, 200, 960, '뜨기', o.t);
    if (looking) out += arrow(190, 430, 450, 430, '카메라 보기', o.t);
    return out;
  }

  /* ---------- 컷 3: 위에서 고기 담고 국물 붓기 ---------- */
  function smallBowl(cx, cy) { return circle(cx, cy, 132, '#4a2f22') + circle(cx, cy, 102, '#2f1f17') + circle(cx, cy, 84, '#efe7d6'); }
  function slices(cx, cy) {
    var out = '';
    [[-60, -30, -25], [-10, -48, 8], [42, -28, 30]].forEach(function (m) {
      out += rect(cx + m[0] - 70, cy + m[1] - 36, 140, 72, '#b0705a', 30, { transform: 'rotate(' + m[2] + ' ' + (cx + m[0]) + ' ' + (cy + m[1]) + ')' }) +
        line('M' + (cx + m[0] - 44) + ' ' + (cy + m[1]) + 'q44 -22 88 0', '#f2d6c6', 10);
    });
    return out;
  }
  function gloveHand(x, y, angle) {
    return group('translate(' + x + ' ' + y + ') rotate(' + angle + ')', line('M0 70L0 520', BLACK, 150) + line('M0 40L0 190', SKIN, 112) +
      oval(0, 0, 76, 92, '#141519') + oval(-70, 22, 30, 58, '#141519', { transform: 'rotate(-32 -70 22)' }));
  }
  function sceneC3(o) {
    var out = rect(0, 0, 1080, 1920, '#a97345');
    for (var x = 0; x < 1080; x += 216) out += rect(x + 6, 0, 204, 1920, '#b57e4c') + line('M' + (x + 60) + ' 0q40 960 -10 1920', '#a56f42', 6);
    out += smallBowl(230, 560) + smallBowl(520, 420) + smallBowl(815, 285);
    var bx = 510, by = 1240;
    out += circle(bx, by, 390, '#4a2f22') + rect(bx - 440, by - 50, 70, 100, '#4a2f22', 30) + rect(bx + 370, by - 50, 70, 100, '#4a2f22', 30);
    out += circle(bx, by, 322, '#2f1f17') + circle(bx, by, 292, '#efe7d6');
    var cycle = o.step === 1 ? o.p * 3 : 0, placed = o.step === 0 ? 0 : o.step === 1 ? Math.min(3, Math.floor(cycle + 0.5)) : 3;
    var spots = [[-80, -60], [90, 20], [-40, 110]];
    var broth = o.step < 2 ? 0 : o.step === 2 ? ease(o.p) : 1;
    for (var i = 0; i < placed; i++) out += slices(bx + spots[i][0], by + spots[i][1]);
    if (broth > 0) out += circle(bx, by, 80 + 212 * broth, '#d9b98a', { opacity: 0.72 });
    if (broth >= 1) [[-130, -140], [60, -170], [170, -60], [-190, 40], [120, 150], [10, -10], [-90, 190]].forEach(function (g) { out += rect(bx + g[0], by + g[1], 44, 18, '#4f9a3c', 8, { transform: 'rotate(' + (g[0] % 40) + ' ' + (bx + g[0]) + ' ' + (by + g[1]) + ')' }); });

    if (o.step === 1) {
      var k = Math.min(2, Math.floor(cycle)), q = cycle >= 3 ? 1 : cycle - k;
      var go = q < 0.5 ? ease(q / 0.5) : 1 - ease((q - 0.5) / 0.5);
      var tx = bx + spots[k][0], ty = by + spots[k][1];
      var gx = mix(1010, tx + 190, go), gy = mix(1820, ty + 190, go);
      out += line('M' + gx + ' ' + gy + 'L' + (gx - 190) + ' ' + (gy - 200), '#c9ced2', 20) + line('M' + (gx + 20) + ' ' + (gy - 24) + 'L' + (gx - 160) + ' ' + (gy - 228), '#c9ced2', 20);
      if (q < 0.5) out += slices(gx - 180, gy - 210);
      out += gloveHand(gx + 20, gy + 10, -42);
      out += gloveHand(150, 1580, 48);
      out += tag('text', { x: 540, y: 760, 'text-anchor': 'middle', 'font-size': 90, 'font-weight': 800, fill: '#FFD400', stroke: '#000', 'stroke-width': 14, 'paint-order': 'stroke' }, Math.min(3, k + 1) + ' / 3');
    }
    if (o.step === 2) {
      var pour = (o.p * 2) % 1, which = Math.min(2, Math.floor(o.p * 2) + 1);
      var tilt = ease(pour / 0.25) * (1 - ease((pour - 0.8) / 0.2));
      var lx = 700, ly = mix(860, 930, tilt);
      if (tilt > 0.5) out += line('M' + (lx - 80) + ' ' + (ly + 10) + 'Q' + (lx - 170) + ' ' + (ly + 90) + ' ' + (lx - 170) + ' ' + (by - 20), '#e2c493', 38, { opacity: 0.95 }) + oval(lx - 170, by - 10, 60 + Math.sin(o.t * 14) * 8, 34, '#e2c493');
      var ladle = line('M40 -20L330 -250', '#8f969c', 34) + path('M-100 0q0 110 100 110t100 -110z', '#aeb6bc') + oval(0, 0, 100, 34, '#d9b98a');
      /* 손은 손잡이 끝(300,-227)을 국자와 같은 각도로 돌린 자리에 둔다 */
      var a = -30 * tilt * Math.PI / 180, hx = lx + 300 * Math.cos(a) + 227 * Math.sin(a), hy = ly + 300 * Math.sin(a) - 227 * Math.cos(a);
      out += group('translate(' + lx + ' ' + ly + ') rotate(' + (-30 * tilt) + ')', ladle) + gloveHand(hx, hy, -128);
      out += tag('text', { x: 300, y: 760, 'text-anchor': 'middle', 'font-size': 90, 'font-weight': 800, fill: '#FFD400', stroke: '#000', 'stroke-width': 14, 'paint-order': 'stroke' }, which + ' / 2');
    }
    if (o.step === 3 && o.p < 0.6) out += gloveHand(mix(900, 1350, ease(o.p / 0.6)), mix(1650, 2100, ease(o.p / 0.6)), -42) + gloveHand(mix(160, -300, ease(o.p / 0.6)), mix(1600, 2100, ease(o.p / 0.6)), 48);
    if (broth > 0) out += steam(bx, by - 40, 480, o.t, broth);
    return out;
  }

  /* ---------- 카메라 놓는 법 (옆에서 본 그림) ---------- */
  function label(x, y, text, color, size) { return tag('text', { x: x, y: y, 'text-anchor': 'middle', 'font-size': size || 54, 'font-weight': 800, fill: color || '#fff' }, text); }
  function phone(x, y, angle) { return group('translate(' + x + ' ' + y + ') rotate(' + angle + ')', rect(-34, -90, 68, 180, '#0d0e12', 18, { stroke: '#A4F4FD', 'stroke-width': 10 }) + circle(18, -62, 9, '#A4F4FD')); }
  function dim(x1, y1, x2, y2) { return line('M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2, '#FFD400', 8, { 'stroke-dasharray': '22 18' }) + circle(x1, y1, 12, '#FFD400') + circle(x2, y2, 12, '#FFD400'); }
  function sidePerson(x, floor) {
    return circle(x, floor - 760, 82, SKIN) + path('M' + (x - 90) + ' ' + (floor - 790) + 'c0 -100 180 -100 180 0z', BLACK) + line('M' + (x - 100) + ' ' + (floor - 784) + 'h90', '#15161a', 24) +
      line('M' + x + ' ' + (floor - 640) + 'V' + (floor - 330), BLACK, 170) + line('M' + (x - 10) + ' ' + (floor - 590) + 'L' + (x - 210) + ' ' + (floor - 440), BLACK, 70) +
      line('M' + (x - 30) + ' ' + (floor - 300) + 'V' + floor + 'M' + (x + 40) + ' ' + (floor - 300) + 'V' + floor, '#3a3d46', 80);
  }
  function setupScene(shot) {
    var floor = 1560, out = rect(0, 0, 1080, 1920, '#141821') + line('M40 ' + floor + 'H1040', '#555c6b', 10);
    if (shot === 'C3') {
      out += rect(150, 1250, 780, 50, '#c58a4e', 16) + line('M220 1300V' + floor + 'M860 1300V' + floor, '#8e5e33', 36);
      out += path('M360 1170q10 80 180 80t180 -80z', '#4a2f22') + oval(540, 1170, 180, 34, '#d9b98a');
      out += phone(540, 640, 90) + line('M540 640H190V' + floor, '#8a93a5', 20);
      out += path('M520 690L370 1150H710L560 690Z', '#A4F4FD', { opacity: 0.12 });
      out += dim(800, 660, 800, 1170) + label(920, 930, '약 60cm', '#FFD400');
      out += label(540, 500, '휴대폰은 바닥을 보게', '#A4F4FD') + label(540, 1720, '조리대 바로 위', '#fff');
      return out;
    }
    var phoneY = shot === 'C1' ? 760 : 900;
    out += sidePerson(850, floor);
    if (shot === 'C1') {
      out += rect(520, 1130, 330, 44, '#c58a4e', 14) + line('M560 1174V' + floor + 'M810 1174V' + floor, '#8e5e33', 30);
      out += path('M590 1060q6 66 80 66t80 -66z', '#4a2f22') + oval(670, 1060, 80, 18, '#d9b98a');
    } else {
      out += path('M540 1060v170q0 40 110 40t110 -40v-170z', '#8f979d') + oval(650, 1060, 110, 28, '#cdaa7c') + rect(520, 1260, 260, 300, '#4c5257', 10);
    }
    out += line('M190 ' + (phoneY + 90) + 'V' + (floor - 220) + 'L90 ' + floor + 'M190 ' + (floor - 220) + 'L290 ' + floor + 'M190 ' + (floor - 220) + 'V' + floor, '#8a93a5', 20);
    out += phone(190, phoneY, shot === 'C1' ? 20 : 10);
    out += path('M230 ' + phoneY + 'L760 ' + (phoneY - 110) + 'V' + (phoneY + 470) + 'Z', '#A4F4FD', { opacity: 0.12 });
    out += dim(190, 1650, shot === 'C1' ? 670 : 800, 1650) + label(450, 1740, shot === 'C1' ? '약 90cm' : '약 1.2m', '#FFD400');
    out += label(540, 330, shot === 'C1' ? '뚝배기보다 40cm 위' : '가슴 높이', '#A4F4FD') + label(540, 420, shot === 'C1' ? '살짝 내려다보기' : '솥 앞 비스듬히 45도', '#A4F4FD');
    return out;
  }

  /* ---------- 옷가게 룩북: 같은 자리에서 옷 4벌 ---------- */
  var OUTFITS = {
    C1: { top: '#d8c7a3', pants: '#3b3d46', stripe: '#b7a47e' },
    C2: { top: '#b3242f', pants: '#1f2026', stripe: '#8e1a24' },
    C3: { top: '#4f7a5a', pants: '#9db7cf', stripe: '#3d6247' },
    C4: { top: '#8a5a36', pants: '#5d7594', stripe: '#6e4528' }
  };
  function room() {
    var out = rect(0, 0, 1080, 1920, '#cdc8c0') + rect(0, 1500, 1080, 420, '#7d776f') + line('M0 1500h1080', '#a49d93', 10);
    out += line('M40 520h250M60 520v980M270 520v980', '#2b2d33', 18);
    [['#6b7f8f', 80], ['#b9896a', 130], ['#4b4f5c', 180], ['#d6cdbd', 225]].forEach(function (h) {
      out += line('M' + (h[1] + 14) + ' 520v40', '#2b2d33', 7) + path('M' + h[1] + ' 600l14-40h2l26 40v330h-54z', h[0]);
    });
    out += line('M980 760v740M930 1500h100', '#3a3c44', 16) + path('M920 760h120l-20-100h-80z', '#f1e3b4');
    return out;
  }
  function model(o, look, pose) {
    var cx = 540 + pose.dx, narrow = (1 - pose.turn) * (1 - 0.42 * pose.side), sw = 165 * narrow, out = '';
    var leg = pose.step_legs, hairW = 150;
    out += oval(cx, 1655, 220, 28, '#00000033');
    /* 다리와 신발 */
    out += path('M' + (cx - sw * 0.82) + ' 950h' + (sw * 1.64) + 'l' + (18 + leg) + ' 660h-' + (sw * 0.7) + 'l-' + (sw * 0.18) + '-520l-' + (sw * 0.18) + ' 520h-' + (sw * 0.7) + 'l' + (18 - leg) + '-660z', look.pants);
    /* 옆으로 서면 신발이 옆을 향한다 */
    out += oval(cx - sw * 0.62 - leg + 52 * pose.side, 1625, 70 + 14 * pose.side, 34, '#f4f4f2') + oval(cx + sw * 0.62 + leg + 40 * pose.side, 1625, 70 + 14 * pose.side, 34, '#f4f4f2');
    /* 머리카락(뒤) */
    out += path('M' + (cx - hairW / 2 - 20) + ' 330q0-140 ' + (hairW / 2 + 20) + '-140t' + (hairW / 2 + 20) + ' 140l' + (10 + 20 * pose.side) + ' 300h-' + (hairW + 70) + 'z', '#201a18');
    /* 상의 */
    out += rect(cx - 34, 440, 68, 80, SKIN_D, 24);
    out += path('M' + (cx - sw) + ' 560q6-66 ' + (sw * 0.6) + '-76h' + (sw * 0.8) + 'q' + (sw * 0.54) + ' 10 ' + (sw * 0.6) + ' 76l-' + (sw * 0.08) + ' 420h-' + (sw * 1.84) + 'z', look.top);
    out += line('M' + (cx - sw * 0.86) + ' 700h' + (sw * 1.72) + 'M' + (cx - sw * 0.9) + ' 800h' + (sw * 1.8), look.stripe, 14, { opacity: 0.7 });
    /* 팔: 어깨 -> 팔꿈치 -> 손. 주머니에 넣는 손은 허리로 모인다 */
    var lx = cx - sw - 52, ly = 960;
    var rx = mix(cx + sw + 52, cx + sw * 0.62, pose.pocket), ry = mix(960, 970, pose.pocket);
    if (pose.side < 0.5) out += line('M' + (cx - sw + 6) + ' 570L' + (cx - sw - 52) + ' 770L' + lx + ' ' + ly, look.top, 64 * Math.max(0.7, narrow));
    out += line('M' + (cx + sw - 6) + ' 570L' + (cx + sw + 58 + 20 * pose.pocket) + ' 770L' + rx + ' ' + ry, look.top, 64 * Math.max(0.7, narrow));
    out += (pose.side < 0.5 ? circle(lx, ly + 24, 30, SKIN) : '') + (pose.pocket < 0.85 ? circle(rx, ry + 24, 30, SKIN) : rect(rx - 40, ry - 6, 84, 24, look.stripe, 10));
    /* 얼굴: 옆으로 서면 얼굴이 옆을 보고, 돌아보면 정면 */
    var away = pose.side * (1 - pose.look), fx = cx + away * 38, blink = (o.t % 3.4) < 0.14;
    var head = oval(fx, 330, 100 - away * 20, 125, SKIN) + path('M' + (fx - 108) + ' 320q10-150 108-150t108 150q-60-80-118-78t-98 78z', '#201a18');
    var eyes = away > 0.6 ? [34] : [-36, 36];
    eyes.forEach(function (dx) {
      head += blink ? line('M' + (fx + dx - 15) + ' 338h30', INK, 7) : oval(fx + dx + away * 14, 338, 11, 14, INK);
      head += line('M' + (fx + dx - 24 + away * 14) + ' 308q24-12 48 0', INK, 7);
    });
    if (away > 0.6) head += line('M' + (fx + 80) + ' 350l18 30l-20 8', SKIN_D, 8);
    head += line('M' + (fx - 24 + away * 30) + ' 402q24 8 48 0', '#8a4a3a', 8);
    out += group('rotate(' + pose.tilt + ' ' + cx + ' 460)', head);
    /* 가방: 바닥에서 들어 어깨에 멘다 */
    if (pose.bag > 0) {
      var bx = mix(cx - 340, cx - sw - 70, pose.bag), by = mix(1440, 900, pose.bag);
      out += line('M' + (cx - sw * 0.6) + ' 530L' + (bx + 55) + ' ' + by, '#15161a', 18, { opacity: pose.bag }) + rect(bx, by, 120, 170, '#22232a', 28);
    }
    return out;
  }
  function sceneLook(o) {
    var n = o.shot, s = o.step, p = ease(o.p), pose = { dx: 0, turn: 0, side: 0, look: 0, pocket: 0, tilt: 0, bag: 0, step_legs: 0 };
    if (n === 'C1') { pose.pocket = s === 2 ? p : s > 2 ? 1 : 0; pose.tilt = s === 3 ? 11 * p : 0; }
    if (n === 'C2') { pose.bag = s === 1 ? p : s > 1 || s === 0 ? (s === 0 ? 0 : 1) : 0; pose.turn = s === 2 ? 0.2 * p : s === 3 ? 0.2 * (1 - p) : 0; }
    if (n === 'C3') { pose.dx = s === 2 ? 150 * p : s === 3 ? 150 * (1 - p) : 0; pose.step_legs = (s === 2 || s === 3) && o.p < 0.95 ? Math.sin(o.p * Math.PI * 3) * 26 : 0; }
    if (n === 'C4') { pose.side = s === 1 ? p : s > 1 ? 1 : 0; pose.look = s === 2 ? p : s > 2 ? 1 : 0; }
    var out = room() + model(o, OUTFITS[n], pose);
    if (n === 'C2' && s === 1 && o.p < 0.9) out += arrow(190, 1400, 300, 1000, '어깨에', o.t);
    if (n === 'C3' && s === 2 && o.p < 0.9) out += arrow(560, 1780, 900, 1780, '한 걸음', o.t);
    if (n === 'C3' && s === 3 && o.p < 0.9) out += arrow(900, 1780, 560, 1780, '제자리', o.t);
    if (n === 'C4' && s === 2 && o.p < 0.9) out += arrow(900, 300, 700, 330, '고개만', o.t);
    if (n === 'C4' && s === 3) out += tag('text', { x: 840, y: 340, 'text-anchor': 'middle', 'font-size': 100, 'font-weight': 800, fill: '#FFD400', stroke: '#000', 'stroke-width': 14, 'paint-order': 'stroke' }, '2초');
    return out;
  }
  function setupLook() {
    var floor = 1560, out = rect(0, 0, 1080, 1920, '#141821') + line('M40 ' + floor + 'H1040', '#555c6b', 10);
    out += sidePerson(830, floor);
    out += line('M200 1130V' + floor + 'M200 1300L100 ' + floor + 'M200 1300L300 ' + floor, '#8a93a5', 20) + phone(200, 1040, 0);
    out += path('M240 1040L800 ' + (floor - 880) + 'V' + (floor + 10) + 'Z', '#A4F4FD', { opacity: 0.12 });
    out += dim(200, 1650, 830, 1650) + label(510, 1740, '약 2.5~3m', '#FFD400');
    out += label(540, 330, '허리 높이, 정면', '#A4F4FD') + label(540, 420, '머리부터 발끝까지 보이게', '#A4F4FD') + label(540, 510, '4컷 동안 옮기지 않기', '#fff', 46);
    return out;
  }

  /* =====================================================================
     새 영상 3개(카페 · 고깃집 · 국밥)의 장면. set: cafe / gogi / gukbap2
     ===================================================================== */
  function txt(x, y, s, fill, size) {
    return tag('text', { x: x, y: y, 'text-anchor': 'middle', 'font-size': size || 72, 'font-weight': 800, fill: fill || '#FFD400', stroke: '#000', 'stroke-width': 12, 'paint-order': 'stroke' }, s);
  }
  var ICE = [[-0.25, 0.80, -8], [0.2, 0.84, 12], [-0.05, 0.62, 6], [0.28, 0.58, -14], [-0.3, 0.48, 14], [0.05, 0.4, -6], [-0.12, 0.25, 10], [0.24, 0.22, -10]];
  /* 투명 컵. cx 가운데, by 바닥, level 0~1, ice 개수 */
  function glass(cx, by, w, h, level, color, ice) {
    var bw = w * 0.78, top = by - h, out = '';
    function hw(y) { return (bw + (w - bw) * ((by - y) / h)) / 2; }
    if (level > 0.01) { var ly = by - h * level; out += path('M' + (cx - hw(ly)) + ' ' + ly + 'L' + (cx - bw / 2) + ' ' + by + 'L' + (cx + bw / 2) + ' ' + by + 'L' + (cx + hw(ly)) + ' ' + ly + 'z', color, { opacity: 0.92 }); }
    for (var i = 0; i < (ice || 0) && i < ICE.length; i++) {
      var c = ICE[i], s = w * 0.22;
      out += rect(cx + c[0] * w - s / 2, by - h * c[1] * 0.9 - s / 2, s, s, '#e9f4f8', 8, { opacity: 0.88, transform: 'rotate(' + c[2] + ' ' + (cx + c[0] * w) + ' ' + (by - h * c[1] * 0.9) + ')' });
    }
    return out + path('M' + (cx - w / 2) + ' ' + top + 'L' + (cx - bw / 2) + ' ' + by + 'L' + (cx + bw / 2) + ' ' + by + 'L' + (cx + w / 2) + ' ' + top, 'rgba(255,255,255,0.10)', { stroke: '#d8e6ee', 'stroke-width': 8, 'stroke-linejoin': 'round' });
  }
  function pitcherDraw(x, y, rot, level) {
    var body = path('M-70 -120H70L58 130H-58z', 'rgba(255,255,255,0.14)', { stroke: '#d8e6ee', 'stroke-width': 8 });
    if (level > 0) body = path('M' + (-62 + (1 - level) * 4) + ' ' + (130 - 250 * level) + 'H' + (62 - (1 - level) * 4) + 'L58 130H-58z', '#2e1a10', { opacity: 0.92 }) + body;
    body += line('M70 -80C130 -90 132 20 62 30', '#d8e6ee', 14) + line('M-70 -120L-92 -108', '#d8e6ee', 8);
    return group('translate(' + x + ' ' + y + ') rotate(' + rot + ')', body);
  }
  function strainerDraw(x, y, ice) {
    var out = line('M110 -6L260 20', '#aeb6bc', 18) + path('M-150 0C-140 60 -70 90 0 90S140 60 150 0z', 'rgba(210,215,220,0.35)', { stroke: '#aeb6bc', 'stroke-width': 10 });
    for (var i = 0; i < (ice || 0); i++) out += rect(-90 + i * 48, -26 - (i % 2) * 14, 56, 56, '#e9f4f8', 10, { opacity: 0.9, transform: 'rotate(' + (i * 17 - 20) + ' ' + (-62 + i * 48) + ' 0)' });
    out += oval(0, 0, 150, 30, 'rgba(174,182,188,0.9)');
    return group('translate(' + x + ' ' + y + ')', out);
  }
  function handAt(x, y, a) { return gloveHand(x, y, a); }

  /* ---------- 카페 ---------- */
  function sceneCafe(o) {
    var n = o.shot, s = o.step, p = ease(o.p), out = rect(0, 0, 1080, 1920, '#2c3039') + rect(0, 520, 1080, 70, '#d9bf2c') + rect(0, 1180, 1080, 740, '#8d8f95') + rect(0, 1180, 1080, 16, '#b1b3b9');
    out += torso(540, 120, 1180);
    var coffee = '#2e1a10';
    if (n === 'C1') {
      var level = s < 2 ? 0 : s === 2 ? 0.9 * p : 0.9, px = 940, py = 1000, rot = 0, pour = 0;
      if (s === 1) { px = mix(940, 760, p); py = mix(1000, 700, p); }
      if (s === 2) { px = 760; py = 700; rot = -mix(0, 52, ease(Math.min(1, p * 5))); pour = p > 0.15 && p < 0.97 ? 1 : 0; }
      if (s === 3) { px = mix(760, 940, p); py = mix(700, 1000, p); }
      out += glass(330, 1170, 250, 380, 0, coffee, 0) + glass(760, 1170, 250, 380, level, coffee, 8);
      var plevel = s === 0 || s === 1 ? 0.8 : s === 2 ? 0.8 * (1 - 0.8 * p) : 0.16;
      out += pitcherDraw(px, py, rot, plevel);
      if (pour) out += line('M690 ' + (py + 40) + 'L690 ' + (1170 - 380 * Math.max(0.1, level)), coffee, 26);
      out += handAt(px + 110, py + 40, 8);
      if (s === 2 && p < 0.9) out += arrow(960, 500, 840, 760, '천천히 붓기', o.t);
    } else {
      var empty = 400, up = s >= 1, rl = s < 3 ? 0 : s === 3 ? 0.4 * p : 0.4;
      var sx = 900, sy = 880;
      if (s >= 1) { sx = mix(900, empty, s === 1 ? p : 1); sy = mix(880, 1170 - 380 - 6, s === 1 ? p : 1); }
      var cupx = 760, cupy = 1170, crot = 0, cl = 0.9;
      if (s === 2) { cupx = mix(760, 470, p); cupy = mix(1170, 520, p); }
      if (s === 3) { cupx = 470; cupy = 520; crot = -mix(0, 66, ease(Math.min(1, p * 4))); cl = 0.9 - 0.75 * p; }
      if (s === 4) { cupx = mix(470, 820, p); cupy = mix(520, 1170, p); cl = 0.15; }
      out += glass(empty, 1170, 250, 380, rl, coffee, 0);
      out += strainerDraw(sx, sy, s >= 3 ? 5 : 0);
      out += group('rotate(' + crot + ' ' + cupx + ' ' + cupy + ')', glass(cupx, cupy, 250, 380, cl, coffee, s >= 3 ? 2 + Math.round(5 * (1 - p)) * 0 + (s === 3 ? Math.round(6 * (1 - p)) : 0) : 8));
      if (s === 3 && p > 0.12 && p < 0.97) out += line('M' + (empty) + ' ' + 560 + 'L' + empty + ' ' + (1170 - 380 * Math.max(0.05, rl)), coffee, 24);
      out += handAt(cupx + 150, cupy - 20, 10);
      if (s === 3 && p < 0.9) out += arrow(980, 460, 700, 560, '얼음은 체에 남기기', o.t);
    }
    return out;
  }

  /* ---------- 고깃집 ---------- */
  function meatBlock(color, w, h) {
    return rect(-w / 2, -h / 2, w, h, color, 50) + line('M' + (-w / 2 + 30) + ' ' + (-h * 0.18) + 'H' + (w / 2 - 30), '#f4e3d5', 12) + line('M' + (-w / 2 + 30) + ' ' + (h * 0.12) + 'H' + (w / 2 - 30), '#f4e3d5', 12);
  }
  function sceneGogi(o) {
    var n = o.shot, s = o.step, p = ease(o.p), t = o.t, out;
    if (n === 'C1') {
      out = rect(0, 0, 1080, 1920, '#d9d4c6') + rect(0, 1300, 1080, 620, '#b5a58c');
      out += torso(540, 700, 1500) + face(540, 500, { t: t, mouth: s === 1 ? 'talk' : 'calm', look: s === 2 ? [0, 22] : [0, 0] });
      out += arm(325, 780, 250, 1000, -1) + group('translate(250 1010) rotate(-20)', oval(0, 0, 150, 150, '#2a2a2e') + oval(0, 0, 118, 118, '#3b3c42') + line('M130 0L330 -40', '#2a2a2e', 36));
      out += rect(100, 1400, 880, 330, '#c89a63', 36) + group('translate(540 1560)', meatBlock('#e8a79a', 560, 170));
      if (s === 1) out += bubble(790, 240, '질문 말하기');
      if (s === 2) { out += gloveHand(820, 1330, 205); out += arrow(900, 1180, 740, 1470, '가리키기', t); }
      return out;
    }
    if (n === 'C2') {
      out = rect(0, 0, 1080, 1920, '#2a2a2e') + rect(120, 1560, 840, 160, '#6a6c74', 30);
      var cx = 540, cy = 960, color = s <= 1 ? '#e8a79a' : s === 2 ? '#d98f6f' : s === 3 ? '#c27a4a' : '#b8693a';
      out += circle(cx, cy, 430, '#b7bdc3') + circle(cx, cy, 380, '#8f979d') + circle(cx, cy, 350, '#caa24a');
      var mx = cx, my = cy, mrot = 0, ms = 1;
      if (s === 1) { my = mix(520, 960, p); }
      if (s === 5) { my = mix(960, 760, p); ms = mix(1, 1.25, p); mrot = 6 * p; }
      if (s === 4) { mrot = 180 * p; }
      if (s >= 1) out += group('translate(' + mx + ' ' + my + ') rotate(' + mrot + ') scale(' + ms + ')', meatBlock(s === 4 ? mix(0, 1, p) > 0.5 ? '#b8693a' : '#c27a4a' : color, 440, 220));
      if (s >= 2 && s !== 3) out += steam(cx, cy - 100, 460, t, 0.8);
      var lid = 0;
      if (s === 3) lid = p; if (s === 4) lid = 1 - Math.min(1, p * 3);
      if (lid > 0.01) out += circle(cx, mix(380, cy, lid), 440, 'rgba(210,225,235,' + (0.55 * lid).toFixed(2) + ')', { stroke: '#d8e6ee', 'stroke-width': 10 }) + circle(cx, mix(380, cy, lid), 34, '#aeb6bc');
      out += line('M' + (mx + 30) + ' ' + (my - 20) + 'L900 1500', '#aeb6bc', 26) + gloveHand(900, 1480, 160);
      if (s === 1 && p < 0.9) out += arrow(900, 360, 700, 560, '집게로 넣기', t);
      if (s === 3) out += txt(540, 300, '뚜껑 덮기', '#FFD400');
      return out;
    }
    /* C3: 도마 위 */
    out = rect(0, 0, 1080, 1920, '#6d543f') + rect(60, 500, 960, 940, '#c89a63', 50);
    var cut = s === 1 ? p : s >= 2 ? 1 : 0, gap = s === 1 ? 26 * p : 26;
    var sections = s >= 2;
    for (var i = 0; i < 4; i++) {
      var sx2 = 250 + i * (140 + gap), sl = rect(sx2, 760, 130, 260, sections ? '#f3d9c7' : '#9b5a2d', 24);
      if (sections) sl += rect(sx2 + 10, 790, 110, 36, '#fff', 8) + rect(sx2 + 10, 850, 110, 52, '#e9b9a4', 8) + rect(sx2 + 10, 925, 110, 36, '#fff', 8);
      else sl += rect(sx2, 760, 130, 70, '#d8a56a', 24);
      if (s === 3 && i === 3) out += group('translate(0 ' + (-320 * p) + ') scale(1)', sl + rect(sx2 - 10, 740, 150, 90, '#c43c2a', 24) + line('M' + (sx2 + 10) + ' 770h110', '#e56b52', 12));
      else out += sl;
    }
    if (s === 1) { var kx = mix(200, 880, p); out += group('translate(' + kx + ' 800) rotate(14)', rect(-20, -310, 40, 330, '#cfd5da', 6) + rect(-24, -310, 48, 120, '#4a2f22', 10)); }
    if (s === 3) out += rect(600, 1230, 360, 140, '#c43c2a', 30) + txt(780, 1330, '김치', '#fff', 64);
    if (s === 1 && p < 0.8) out += arrow(200, 460, 560, 460, '한 번에 썰기', o.t);
    if (s === 2 && p < 0.9) out += txt(540, 460, '단면이 보이게', '#FFD400');
    return out;
  }

  /* ---------- 국밥 (간판 → 메뉴판 → 밥 → 국물 → 먹는 얼굴) ---------- */
  function sceneGukbap2(o) {
    var n = o.shot, s = o.step, p = ease(o.p), t = o.t, out;
    if (n === 'C1') {
      out = rect(0, 0, 1080, 1920, '#3a3030') + rect(60, 160, 960, 330, '#b3262e', 24) + txt(540, 370, '가게 간판', '#fff', 120);
      out += rect(300, 600, 480, 920, '#5a4a4a', 14) + rect(340, 640, 400, 840, '#8fb8c9', 10);
      if (s === 2) out += path('M340 640L' + mix(340, 180, p) + ' ' + mix(660, 600, p) + 'V' + mix(1460, 1520, p) + 'L340 1480z', 'rgba(143,184,201,0.8)');
      out += rect(0, 1520, 1080, 400, '#6d6d70');
      var px = s === 0 ? 120 : s === 1 ? mix(120, 540, p) : 540, fade = s === 2 ? 1 - p * 0.9 : 1, sc = s === 2 ? mix(1, 0.82, p) : 1;
      out += group('translate(' + px + ' 1500) scale(' + sc + ')', circle(0, -560, 80, '#1d1e23', { opacity: fade }) + rect(-110, -480, 220, 360, '#23242a', 60, { opacity: fade }) + rect(-90, -130, 70, 280, '#33343c', 20, { opacity: fade }) + rect(20, -130, 70, 280, '#33343c', 20, { opacity: fade }));
      if (s === 1 && p < 0.9) out += arrow(700, 1620, 900, 1620, '', t);
      return out;
    }
    if (n === 'C2') {
      out = rect(0, 0, 1080, 1920, '#6b5a47') + rect(90, 260, 900, 1200, '#2b2f2b', 20, { stroke: '#8a6a42', 'stroke-width': 24 });
      for (var r = 0; r < 6; r++) out += rect(170, 400 + r * 160, r % 2 ? 360 : 440, 40, '#e8e4d8', 12) + rect(780, 400 + r * 160, 120, 40, '#e8e4d8', 12);
      var hx = s === 0 ? 1300 : s === 1 ? mix(1300, 640, p) : mix(640, 1300, p), hy = s === 0 ? 1500 : s === 1 ? mix(1500, 1010, p) : mix(1010, 1500, p);
      if (s === 1 && p > 0.7) out += rect(150, 880, 780, 140, 'rgba(255,212,0,0.25)', 20);
      out += gloveHand(hx, hy, 200);
      if (s === 1 && p < 0.9) out += arrow(160, 1620, 400, 1480, '대표 메뉴', t);
      return out;
    }
    if (n === 'C3') {
      out = rect(0, 0, 1080, 1920, '#9a8a74') + rect(40, 360, 1000, 1240, '#c9bba3', 40);
      out += circle(540, 960, 340, '#2a2a2e') + circle(540, 960, 296, '#15161a');
      var rr = s === 0 ? 20 : s === 1 ? mix(30, 250, p) : 250;
      out += circle(540, 960, rr, '#f4f1ea') + circle(540, 960, rr * 0.7, '#fff', { opacity: 0.5 });
      if (s === 1) out += gloveHand(mix(1150, 880, p), mix(1700, 1250, p), 150) + oval(mix(1010, 760, p), mix(1500, 1050, p), 90, 60, '#e8e4d8');
      if (s === 3) { out += group('translate(540 940) scale(1.5)', slices(0, 0)) + line('M' + mix(1000, 700, p) + ' ' + mix(1300, 1100, p) + 'L' + mix(1000, 760, p) + ' ' + mix(1300, 1000, p), '#aeb6bc', 24) + gloveHand(mix(1060, 800, p), mix(1650, 1320, p), 160); }
      if (s === 1 && p < 0.8) out += arrow(980, 560, 760, 760, '소복하게', t);
      return out;
    }
    if (n === 'C4') {
      out = rect(0, 0, 1080, 1920, '#cfd6d8') + rect(0, 1400, 1080, 520, '#8e5e33');
      var broth = s === 0 ? 0 : s === 1 ? p : 1, pour = s === 1 && p > 0.1 && p < 0.97, cx = 540, cy = 1240;
      var body = path('M-300 -60C-290 160 -170 220 0 220S290 160 300 -60z', '#4a2f22') + oval(0, 220, 150, 24, '#35211a') + oval(0, -60, 306, 100, '#5b3a29') + oval(0, -60, 268, 80, broth > 0 ? '#e3c78e' : '#efe7d6');
      body += group('translate(0 -60)', slices(0, 0));
      out += group('translate(' + cx + ' ' + cy + ')', body);
      if (s === 2) [[-130, -140], [60, -170], [170, -60], [-190, 40], [120, 70]].forEach(function (g) { out += rect(cx + g[0] - 20, cy + g[1] - 80, 44, 18, '#4f9a3c', 8, { transform: 'rotate(' + (g[0] % 40) + ' ' + (cx + g[0]) + ' ' + (cy + g[1] - 80) + ')' }); });
      var lx = 700, ly = s === 1 ? mix(700, 760, ease(Math.min(1, p * 4))) : s === 2 ? 640 : 640, tilt = s === 1 ? 30 * ease(Math.min(1, p * 4)) : 0;
      if (s < 2) {
        if (pour) out += line('M' + (lx - 150) + ' ' + (ly + 50) + 'Q' + (lx - 200) + ' ' + (ly + 200) + ' ' + (lx - 200) + ' ' + (cy - 100), '#e2c493', 34);
        var ladle = line('M40 -20L330 -250', '#8f969c', 34) + path('M-100 0q0 110 100 110t100 -110z', '#aeb6bc') + oval(0, 0, 100, 34, '#d9b98a');
        out += group('translate(' + lx + ' ' + ly + ') rotate(' + (-tilt) + ')', ladle) + gloveHand(lx + 300, ly - 227, -128);
      }
      if (s >= 1 && broth > 0.3) out += steam(cx, cy - 130, 460, t, broth);
      if (s === 2 && p < 0.8) out += txt(540, 760, '부추 올리기', '#FFD400', 72);
      return out;
    }
    /* C5: 한 입 먹고 표정 */
    out = rect(0, 0, 1080, 1920, '#d8cdb8') + rect(0, 1300, 1080, 620, '#a77a4d');
    var nod = s === 2 ? Math.sin(p * Math.PI * 2) * 22 : 0;
    out += torso(540, 760, 1500) + face(540, 520 + nod, { t: t, mouth: s === 2 ? 'smile' : 'calm', look: [0, s === 1 ? 14 : 0] });
    out += ttukbaegi(540, 1450, 0.9, t);
    if (s === 1) { var sy = mix(1380, 760, p), sx = mix(560, 540, p); out += line('M' + sx + ' ' + sy + 'L' + (sx + 200) + ' ' + (sy + 340), '#aeb6bc', 28) + oval(sx, sy, 50, 34, '#d9b98a') + gloveHand(sx + 210, sy + 350, 160); }
    if (s === 2 && p < 0.9) out += arrow(900, 700, 700, 560, '끄덕', t);
    return out;
  }

  /* ---------- 카메라 놓는 법(옆에서 본 그림) ---------- */
  var SETUPS = {
    cafe: {
      C1: { kind: 'level', prop: 'cup', phoneY: 1130, dist: '약 70cm', l1: '컵 높이', l2: '카운터 위 약 25cm, 수평으로', ox: 600 },
      C2: { kind: 'level', prop: 'cup', phoneY: 1130, dist: '약 70cm', l1: '촬영 1과 같은 자리', l2: '컵 높이, 수평으로', ox: 600 }
    },
    gogi: {
      C1: { kind: 'level', prop: 'slab', phoneY: 900, dist: '약 1.2m', l1: '가슴 높이', l2: '사장님 정면', ox: 640 },
      C2: { kind: 'down', prop: 'pot', angle: 45, dist: '약 50cm', l1: '냄비 위 40cm', l2: '45도로 내려다보기' },
      C3: { kind: 'down', prop: 'board', angle: 90, dist: '약 40cm', l1: '도마 위 40cm', l2: '바닥을 보게' }
    },
    gukbap2: {
      C1: { kind: 'level', prop: 'door', phoneY: 1000, dist: '약 3m', l1: '가슴 높이', l2: '간판 글자가 모두 보이게', ox: 560 },
      C2: { kind: 'level', prop: 'menu', phoneY: 1000, dist: '약 1m', l1: '메뉴판 가운데 높이', l2: '정면으로', ox: 640 },
      C3: { kind: 'down', prop: 'bowl', angle: 90, dist: '약 50cm', l1: '그릇 위 50cm', l2: '바닥을 보게' },
      C4: { kind: 'down', prop: 'bowl', angle: 60, dist: '약 50cm', l1: '뚝배기 위 50cm', l2: '30도로 내려다보기' },
      C5: { kind: 'level', prop: 'face', phoneY: 900, dist: '약 70cm', l1: '눈높이', l2: '테이블 정면', ox: 640 }
    }
  };
  function propDraw(kind, x, y) {
    if (kind === 'cup') return glass(x, y, 150, 230, 0.8, '#6b3f22', 5);
    if (kind === 'slab') return group('translate(' + x + ' ' + (y - 60) + ')', meatBlock('#e8a79a', 320, 110));
    if (kind === 'pot') return rect(x - 130, y - 150, 260, 150, '#b7bdc3', 20) + oval(x, y - 150, 130, 30, '#8f979d') + rect(x - 130, y + 6, 260, 26, '#6a6c74', 8);
    if (kind === 'board') return rect(x - 190, y - 30, 380, 30, '#c89a63', 10) + rect(x - 110, y - 90, 220, 60, '#9b5a2d', 24);
    if (kind === 'door') return rect(x - 120, y - 520, 240, 520, '#8fb8c9', 10) + rect(x - 150, y - 600, 300, 80, '#b3262e', 8);
    if (kind === 'menu') return rect(x - 110, y - 560, 220, 420, '#2b2f2b', 10, { stroke: '#8a6a42', 'stroke-width': 10 }) + rect(x - 70, y - 480, 140, 14, '#e8e4d8', 6) + rect(x - 70, y - 420, 140, 14, '#e8e4d8', 6) + rect(x - 70, y - 360, 140, 14, '#e8e4d8', 6);
    if (kind === 'bowl') return path('M' + (x - 120) + ' ' + (y - 80) + 'C' + (x - 110) + ' ' + y + ' ' + (x + 110) + ' ' + y + ' ' + (x + 120) + ' ' + (y - 80) + 'z', '#4a2f22') + oval(x, y - 80, 124, 36, '#e3c78e');
    return circle(x, y - 330, 80, SKIN) + rect(x - 100, y - 240, 200, 200, BLACK, 50) + rect(x - 130, y - 40, 260, 40, '#8e5e33', 10);
  }
  function setupGen(c) {
    var floor = 1560, out = rect(0, 0, 1080, 1920, '#141821') + line('M40 ' + floor + 'H1040', '#555c6b', 10);
    if (c.kind === 'down') {
      out += rect(150, 1250, 780, 50, '#c58a4e', 16) + line('M220 1300V' + floor + 'M860 1300V' + floor, '#8e5e33', 36);
      out += propDraw(c.prop, 540, 1250);
      out += phone(540, 640, c.angle) + line('M540 640H190V' + floor, '#8a93a5', 20);
      out += path('M520 690L370 1150H710L560 690Z', '#A4F4FD', { opacity: 0.12 });
      out += dim(800, 660, 800, 1170) + label(920, 930, c.dist, '#FFD400');
      out += label(540, 500, c.l2, '#A4F4FD') + label(540, 1720, c.l1, '#fff');
      return out;
    }
    out += sidePerson(850, floor);
    if (c.prop === 'cup' || c.prop === 'slab') out += rect(c.ox - 170, 1130, 340, 44, '#c58a4e', 14) + line('M' + (c.ox - 130) + ' 1174V' + floor + 'M' + (c.ox + 130) + ' 1174V' + floor, '#8e5e33', 30) + propDraw(c.prop, c.ox, 1130);
    else out += propDraw(c.prop, c.ox, floor);
    out += line('M190 ' + (c.phoneY + 90) + 'V' + (floor - 220) + 'L90 ' + floor + 'M190 ' + (floor - 220) + 'L290 ' + floor + 'M190 ' + (floor - 220) + 'V' + floor, '#8a93a5', 20) + phone(190, c.phoneY, 0);
    out += path('M230 ' + c.phoneY + 'L' + (c.ox + 160) + ' ' + (c.phoneY - 150) + 'V' + (c.phoneY + 430) + 'Z', '#A4F4FD', { opacity: 0.12 });
    out += dim(190, 1650, c.ox, 1650) + label((190 + c.ox) / 2, 1740, c.dist, '#FFD400');
    out += label(540, 330, c.l1, '#A4F4FD') + label(540, 420, c.l2, '#A4F4FD');
    return out;
  }

  window.drawScene = function (o) {
    if (o.set === 'look') return o.setup ? setupLook() : sceneLook(o);
    if (o.set === 'cafe') return o.setup ? setupGen(SETUPS.cafe[o.shot]) : sceneCafe(o);
    if (o.set === 'gogi') return o.setup ? setupGen(SETUPS.gogi[o.shot]) : sceneGogi(o);
    if (o.set === 'gukbap2') return o.setup ? setupGen(SETUPS.gukbap2[o.shot]) : sceneGukbap2(o);
    if (o.setup) return setupScene(o.shot);
    return { C1: sceneC1, C2: sceneC2, C3: sceneC3 }[o.shot](o);
  };
})();
