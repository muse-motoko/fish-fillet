// 切り分け・盛り付けの描画（ブラウザ・Node 両対応）。仮想キャンバスは 960x640。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plate.js'));
  else root.RenderPlate = factory(root.Plate);
})(typeof self !== 'undefined' ? self : this, function (Plate) {
  var W = Plate.W, H = Plate.H, BLOCK = Plate.BLOCK, PLATE = Plate.PLATE, TRAY_Y = Plate.TRAY_Y;

  function hex(c) { var n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }).join(',') + ')'; }
  // 魚種の身の色（FishData の flesh）から刺身の 3 色を作る。spec 無しは既定の赤身
  function palette(spec) {
    if (!spec || !spec.flesh || !spec.flesh.length) return { hi: '#ffb7a8', mid: '#f97f73', lo: '#e85c58', vein: 'rgba(255,240,235,.75)' };
    var f = spec.flesh, mid = hex(f[0]), lo = hex(f[f.length > 2 ? 2 : f.length - 1]);
    return { hi: mix(mid, [255, 255, 255], 0.35), mid: mix(mid, mid, 0), lo: mix(lo, [90, 30, 30], 0.18), vein: 'rgba(255,248,240,.75)' };
  }

  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }

  function background(g) {
    var bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2a211c'); bg.addColorStop(1, '#14110f');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
  }
  function board(g) {
    var gr = g.createLinearGradient(0, 120, 0, 520); gr.addColorStop(0, '#d9b27c'); gr.addColorStop(1, '#b98a52');
    g.save(); g.fillStyle = gr; g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 24; g.shadowOffsetY = 10;
    rr(g, 110, 130, 740, 350, 18); g.fill(); g.restore();
    g.strokeStyle = 'rgba(120,80,40,.25)'; g.lineWidth = 1;
    for (var i = 0; i < 14; i++) { g.beginPath(); g.moveTo(120, 150 + i * 24); g.bezierCurveTo(350, 144 + i * 24, 600, 160 + i * 24, 840, 150 + i * 24); g.stroke(); }
  }

  // 刺身 1 切れ（中心 x,y、幅 w、高さ h）。斜めに引いた切り口
  function slice(g, pal, x, y, w, h, rot, tone) {
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    var lean = Math.min(h * 0.3, w * 0.4);
    g.beginPath(); g.moveTo(-w / 2 + lean, -h / 2); g.lineTo(w / 2 + lean, -h / 2); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.closePath();
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    var gr = g.createLinearGradient(0, -h / 2, 0, h / 2);
    gr.addColorStop(0, pal.hi); gr.addColorStop(0.5, pal.mid); gr.addColorStop(1, pal.lo);
    g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
    g.save(); g.clip();
    g.strokeStyle = pal.vein; g.lineWidth = 1.6;
    for (var i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(-w / 2 + lean * 0.5, i * h * 0.17 + tone); g.quadraticCurveTo(0, i * h * 0.17 - 4, w / 2 + lean * 0.5, i * h * 0.17 + 3); g.stroke(); }
    var hl = g.createLinearGradient(0, -h / 2, 0, -h / 6); hl.addColorStop(0, 'rgba(255,255,255,.55)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl; g.fillRect(-w, -h / 2, w * 2 + lean, h / 2);
    g.restore(); g.restore();
  }
  function tsuma(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.shadowColor = 'rgba(0,0,0,.25)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
    for (var i = 0; i < 70; i++) {
      var a = (i * 2.399) % (Math.PI * 2), r = Math.sqrt(i / 70) * 36;
      var px = Math.cos(a) * r, py = Math.sin(a) * r * 0.55 - (i % 5) * 1.5;
      g.strokeStyle = i % 3 ? '#fffdf5' : '#eee9d6'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(px - 12, py + 12); g.quadraticCurveTo(px, py - 8 - (i % 4) * 3, px + 14, py - 14 + (i % 3) * 5); g.stroke();
    }
    g.restore();
  }
  function ooba(g, x, y, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
    g.beginPath(); g.moveTo(0, 34);
    g.bezierCurveTo(-46, 14, -42, -24, 0, -36); g.bezierCurveTo(42, -24, 46, 14, 0, 34); g.closePath();
    var gr = g.createLinearGradient(0, -36, 0, 34); gr.addColorStop(0, '#5fae4a'); gr.addColorStop(1, '#2f7a34');
    g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(210,255,190,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 34); g.lineTo(0, -30); g.stroke();
    for (var i = -2; i <= 2; i++) if (i) { g.beginPath(); g.moveTo(0, 8 - Math.abs(i) * 2); g.lineTo(i * 15, -6 - Math.abs(i) * 6); g.stroke(); }
    g.strokeStyle = 'rgba(30,80,30,.6)'; g.lineWidth = 1.6; g.stroke(); g.restore();
  }
  function lemon(g, x, y) {
    g.save(); g.translate(x, y); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    g.beginPath(); g.ellipse(0, 0, 30, 24, -0.2, 0, Math.PI * 2); g.fillStyle = '#f2d437'; g.fill(); g.shadowColor = 'transparent';
    g.beginPath(); g.ellipse(0, 0, 25, 19, -0.2, 0, Math.PI * 2); g.fillStyle = '#fff6b8'; g.fill();
    g.strokeStyle = '#f2d437'; g.lineWidth = 1.5;
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4 - 0.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 23, Math.sin(a) * 17); g.stroke(); }
    g.restore();
  }
  function item(g, pal, it, small) {
    if (it.type === 'sashimi') slice(g, pal, it.x, it.y, small ? it.w * 0.8 : it.w * 0.95, small ? 40 : 56, it.rot, it.w % 3);
    else if (it.type === 'tsuma') tsuma(g, it.x, it.y, small ? 0.8 : 1.2);
    else if (it.type === 'ooba') ooba(g, it.x, it.y, it.rot);
    else lemon(g, it.x, it.y);
  }

  // 柵を切る工程。opts: { cuts, spread, stroke, spec }
  function drawSliceStage(g, o) {
    background(g); board(g);
    var pal = palette(o.spec), L = BLOCK.left, R = BLOCK.right, top = BLOCK.top, bottom = BLOCK.bottom, lean = BLOCK.lean;
    var edges = [L].concat(o.cuts, [R]), sp = Math.min(1, o.spread || 0);
    for (var i = 0; i < edges.length - 1; i++) {
      var off = (i - (edges.length - 2) / 2) * 5 * sp, a = edges[i] + off, b = edges[i + 1] + off - 2;
      g.beginPath(); g.moveTo(a + lean, top); g.lineTo(b + lean, top); g.lineTo(b, bottom); g.lineTo(a, bottom); g.closePath();
      g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 10; g.shadowOffsetY = 5;
      var gr = g.createLinearGradient(0, top, 0, bottom); gr.addColorStop(0, pal.hi); gr.addColorStop(0.5, pal.mid); gr.addColorStop(1, pal.lo);
      g.fillStyle = gr; g.fill(); g.restore();
      g.save(); g.beginPath(); g.moveTo(a + lean, top); g.lineTo(b + lean, top); g.lineTo(b, bottom); g.lineTo(a, bottom); g.closePath(); g.clip();
      g.strokeStyle = pal.vein; g.lineWidth = 1.6;
      for (var k = 1; k < 5; k++) { g.beginPath(); g.moveTo(a, top + k * 32); g.quadraticCurveTo((a + b) / 2, top + k * 32 - 5, b + lean, top + k * 32 + 3); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(a, top, b - a + lean, 28); g.restore();
    }
    if (!o.cuts.length) { g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '14px serif'; g.textAlign = 'left'; var tx = '上から下へドラッグして切る', tw = g.measureText(tx).width, x0 = 480 - (tw + 22) / 2 + 22; g.fillText(tx, x0, 190); // 矢印は図形で描く（フォントの字形欠けを避ける）
      g.strokeStyle = g.fillStyle; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x0 - 12, 178); g.lineTo(x0 - 12, 192); g.moveTo(x0 - 17, 187); g.lineTo(x0 - 12, 193); g.lineTo(x0 - 7, 187); g.stroke(); }
    if (o.stroke) {
      g.strokeStyle = 'rgba(240,248,255,.9)'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(o.stroke.p0.x, o.stroke.p0.y); g.lineTo(o.stroke.p1.x, o.stroke.p1.y); g.stroke();
    }
  }

  function plate(g) {
    var cx = PLATE.cx, cy = PLATE.cy, rx = PLATE.rx, ry = PLATE.ry;
    g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 30; g.shadowOffsetY = 16;
    g.beginPath(); g.ellipse(cx, cy + 6, rx + 30, ry + 24, 0, 0, Math.PI * 2); g.fillStyle = '#1f2b3a'; g.fill(); g.restore();
    var gr = g.createLinearGradient(0, cy - ry, 0, cy + ry); gr.addColorStop(0, '#2c3e55'); gr.addColorStop(1, '#162133');
    g.beginPath(); g.ellipse(cx, cy, rx + 30, ry + 22, 0, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    gr = g.createRadialGradient(cx - 80, cy - 60, 20, cx, cy, rx); gr.addColorStop(0, '#fbf7ee'); gr.addColorStop(1, '#ddd5c4');
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(40,60,90,.35)'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, rx - 14, ry - 9, 0, 0, Math.PI * 2); g.stroke();
  }

  // 盛り付け工程。opts: { items, drag, spec, final }
  function drawPlateStage(g, o) {
    background(g); plate(g);
    var pal = palette(o.spec), drag = o.drag, items = o.items;
    var placed = items.filter(function (i) { return i.placed || (drag && drag.it === i && Plate.onPlate(i.x, i.y, 1)); });
    function layer(i) { return i.y + (i.type === 'ooba' ? -60 : i.type === 'tsuma' ? -40 : 0); }
    placed.slice().sort(function (a, b) { return layer(a) - layer(b); }).forEach(function (i) { item(g, pal, i, false); });
    if (o.final) return;
    g.fillStyle = 'rgba(255,255,255,.06)'; rr(g, 20, TRAY_Y, W - 40, H - TRAY_Y - 14, 14); g.fill();
    items.filter(function (i) { return !i.placed && !(drag && drag.it === i); }).forEach(function (i) { item(g, pal, i, true); });
    if (drag && !Plate.onPlate(drag.it.x, drag.it.y, 1)) item(g, pal, drag.it, true);
  }

  // 完成画面。opts: { items, spec, result, k(0..1 フェード), time(ms) }
  function drawResult(g, o) {
    drawPlateStage(g, { items: o.items, spec: o.spec, final: true });
    g.save(); g.globalAlpha = o.k; g.textAlign = 'center';
    g.fillStyle = '#f3e9d8'; g.font = 'bold 34px "Hiragino Mincho ProN","Yu Mincho",serif'; g.fillText((o.spec ? o.spec.name : '') + 'の刺身盛り', 480, 80);
    g.font = '20px serif'; g.fillText(o.note != null ? o.note : o.result.grade.rank + '　' + o.result.grade.text + '　' + o.result.score + '点', 480, 580);
    g.restore();
    if (o.sparkle) for (var i = 0; i < 6; i++) {
      var a = (o.time / 1200 + i / 6) * Math.PI * 2, x = 480 + Math.cos(a) * 300, y = 300 + Math.sin(a) * 140, s = 4 + 3 * Math.sin(a * 3);
      g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x, y, Math.abs(s), 0, Math.PI * 2); g.fill();
    }
  }

  return { palette: palette, drawSliceStage: drawSliceStage, drawPlateStage: drawPlateStage, drawResult: drawResult };
});
