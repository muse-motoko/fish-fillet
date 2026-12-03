// 切断の描画：頭落とし（切り口・離れる頭）と腹開き（開口・内臓）。ブラウザ・Node 両対応
// ガイドは 0〜1 の正規化座標。layout = { L, cx, cy }（drawFish に渡した値）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geom.js'), require('./fish-data.js'));
  else root.RenderCut = factory(root.Geom, root.FishData);
})(typeof self !== 'undefined' ? self : this, function (Geom, FishData) {
  var lerp = Geom.lerp, topY = FishData.topY, bottomY = FishData.bottomY;
  var TILT = -0.025; // drawFish と同じ傾き

  function guidePoint(guide, t) {
    var total = 0, i, segs = [];
    for (i = 1; i < guide.length; i++) { var l = Math.hypot(guide[i][0] - guide[i - 1][0], guide[i][1] - guide[i - 1][1]); segs.push(l); total += l; }
    var want = Math.max(0, Math.min(1, t)) * total;
    for (i = 1; i < guide.length; i++) {
      var L = segs[i - 1];
      if (want <= L || i === guide.length - 1) { var u = L === 0 ? 0 : Math.min(1, want / L); return [lerp(guide[i - 1][0], guide[i][0], u), lerp(guide[i - 1][1], guide[i][1], u)]; }
      want -= L;
    }
    return guide[0];
  }

  // キャンバス座標(px)の点 → 魚の単位空間（体長=1）
  function toFish(layout, px, py) {
    var x = px - (layout.cx - layout.L * 0.5), y = py - layout.cy;
    var c = Math.cos(-TILT), s = Math.sin(-TILT);
    return [(x * c - y * s) / layout.L, (x * s + y * c) / layout.L];
  }
  function insideBody(spec, layout, px, py) {
    var f = toFish(layout, px, py);
    if (f[0] < 0 || f[0] > spec.tailX) return false;
    return f[1] > topY(spec, f[0]) && f[1] < bottomY(spec, f[0]);
  }

  // 頭側/胴側の領域（ガイドを画面の上下まで延長した多角形）。px 座標
  function regions(guide, w, h) {
    var pts = guide.map(function (p) { return [p[0] * w, p[1] * h]; });
    var a = pts[0], b = pts[pts.length - 1];
    var line = [[a[0], 0]].concat(pts, [[b[0], h]]);
    return {
      head: [[0, 0]].concat(line, [[0, h]]),
      body: [[w, 0]].concat(line, [[w, h]])
    };
  }
  function clipPoly(ctx, poly) {
    ctx.beginPath();
    poly.forEach(function (p, i) { ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); });
    ctx.closePath(); ctx.clip();
  }

  // ガイド上で魚体の内側にある点列（px）。t0〜t1 の範囲
  function insidePoints(guide, spec, layout, w, h, t0, t1, n) {
    var out = [];
    n = n || 60;
    for (var i = 0; i <= n; i++) {
      var t = lerp(t0, t1, i / n), g = guidePoint(guide, t), px = g[0] * w, py = g[1] * h;
      if (insideBody(spec, layout, px, py)) out.push([px, py, t]);
    }
    return out;
  }

  // 切り口（肉の断面と背骨）。side: 'body' | 'head'
  function drawCutFace(ctx, guide, spec, layout, w, h, side) {
    var pts = insidePoints(guide, spec, layout, w, h, 0, 1, 80);
    if (pts.length < 2) return pts.length;
    var flesh = spec.flesh[0], dx = 0; // 頭側は呼び出し側で平行移動する
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function stroke(color, width) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      pts.forEach(function (p, i) { ctx[i ? 'lineTo' : 'moveTo'](p[0] + dx, p[1]); });
      ctx.stroke();
    }
    stroke('rgba(60,15,15,0.55)', layout.L * 0.034); // 縁
    stroke(flesh, layout.L * 0.026);                  // 肉
    stroke('rgba(255,255,255,0.22)', layout.L * 0.008);
    // 背骨（断面の中心の白い丸と血合いの赤）
    var mid = pts[Math.floor(pts.length / 2)], r = layout.L * 0.011;
    ctx.fillStyle = 'rgba(150,20,30,0.75)'; ctx.beginPath(); ctx.arc(mid[0], mid[1], r * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4efe4'; ctx.beginPath(); ctx.arc(mid[0], mid[1], r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return pts.length;
  }

  // 切りかけの刃跡（進捗の分だけ暗い筋）
  function drawSlit(ctx, guide, spec, layout, w, h, progress) {
    var pts = insidePoints(guide, spec, layout, w, h, 0, progress, 60);
    if (pts.length < 2) return 0;
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(50,10,10,0.8)'; ctx.lineWidth = layout.L * 0.007; ctx.beginPath();
    pts.forEach(function (p, i) { ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); });
    ctx.stroke();
    ctx.strokeStyle = spec.flesh[0]; ctx.lineWidth = layout.L * 0.0025; ctx.stroke();
    ctx.restore();
    return pts.length;
  }

  // 頭を落とす。drawBody(ctx) は魚全体を描く関数。progress: HEAD 進捗(0〜1)、anim: 完了からの秒数
  // 完了前は魚をそのまま描き、完了後は胴と頭に分けて頭を離す
  function drawHeadStage(ctx, guide, spec, layout, w, h, progress, anim, drawFishFn, still) {
    if (progress < 1) {
      drawFishFn(ctx);
      return drawSlit(ctx, guide, spec, layout, w, h, progress);
    }
    var k = still ? 1 : Math.min(1, anim / 0.35), e = 1 - Math.pow(1 - k, 3);
    var reg = regions(guide, w, h);
    ctx.save(); clipPoly(ctx, reg.body); drawFishFn(ctx); ctx.restore();
    drawCutFace(ctx, guide, spec, layout, w, h, 'body');
    ctx.save();
    var a = guide[0], ox = -e * w * 0.04, oy = e * h * 0.03;
    ctx.translate(ox, oy); ctx.translate(a[0] * w, 0.5 * h); ctx.rotate(-e * 0.12); ctx.translate(-a[0] * w, -0.5 * h);
    ctx.save(); clipPoly(ctx, reg.head); drawFishFn(ctx); ctx.restore();
    drawCutFace(ctx, guide, spec, layout, w, h, 'head');
    ctx.restore();
    return 1;
  }

  // 腹の開口の中心線（魚体の腹側に沿う）。t0〜t1 は進捗
  function bellyLine(guide, spec, layout, w, h, t0, t1) {
    var n = 40, out = [];
    for (var i = 0; i <= n; i++) {
      var t = lerp(t0, t1, i / n), g = guidePoint(guide, t);
      var fx = toFish(layout, g[0] * w, g[1] * h)[0];
      if (fx < 0 || fx > spec.tailX) continue;
      var fy = bottomY(spec, fx) * 0.78, c = Math.cos(TILT), s = Math.sin(TILT);
      out.push([layout.cx - layout.L * 0.5 + (fx * c - fy * s) * layout.L, layout.cy + (fx * s + fy * c) * layout.L, fx]);
    }
    return out;
  }

  // 腹を開く。魚を描いた後に呼ぶ。progress: GUT 進捗、anim: 完了からの秒数
  function drawGutStage(ctx, guide, spec, layout, w, h, progress, anim, still) {
    if (progress <= 0) return 0;
    var line = bellyLine(guide, spec, layout, w, h, 0, Math.min(1, progress));
    if (line.length < 2) return 0;
    var L = layout.L;
    var done = progress >= 1, k = done ? (still ? 1 : Math.min(1, anim / 0.5)) : 0, e = 1 - Math.pow(1 - k, 3);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    function path(offY) { ctx.beginPath(); line.forEach(function (p, i) { ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1] + offY); }); }
    // 開口：暗い腹腔＋縁の肉
    var gap = L * (done ? 0.03 : 0.016);
    path(0); ctx.strokeStyle = spec.flesh[0]; ctx.lineWidth = gap + L * 0.01; ctx.stroke();
    path(0); ctx.strokeStyle = 'rgba(70,15,20,0.95)'; ctx.lineWidth = gap; ctx.stroke();
    path(0); ctx.strokeStyle = 'rgba(255,200,190,0.35)'; ctx.lineWidth = L * 0.0025; ctx.stroke();
    // 内臓：完了すると腹の下へ出てくる
    if (e > 0) {
      var rnd = Geom.seededRandom(7), n = 9, x0 = line[Math.floor(line.length * 0.1)][0], x1 = line[Math.floor(line.length * 0.6)][0];
      var by = line[Math.floor(line.length / 3)][1];
      for (var i = 0; i < n; i++) {
        var u = i / (n - 1), x = lerp(x0, x1, u) + (rnd() - 0.5) * L * 0.02;
        var y = by + e * (L * 0.05 + rnd() * L * 0.03) + L * 0.012 * Math.sin(u * 6);
        var hue = i % 3 === 0 ? [120, 25, 35] : (i % 3 === 1 ? [170, 80, 85] : [90, 40, 70]);
        ctx.fillStyle = 'rgba(' + hue.join(',') + ',' + (0.55 + 0.4 * e) + ')';
        ctx.beginPath(); ctx.ellipse(x, y, L * (0.022 + rnd() * 0.012) * e, L * (0.014 + rnd() * 0.008) * e, rnd() - 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,' + 0.25 * e + ')';
        ctx.beginPath(); ctx.ellipse(x - L * 0.005, y - L * 0.004, L * 0.006 * e, L * 0.003 * e, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    return line.length;
  }

  return { guidePoint: guidePoint, toFish: toFish, insideBody: insideBody, regions: regions, insidePoints: insidePoints,
    bellyLine: bellyLine, drawCutFace: drawCutFace, drawSlit: drawSlit, drawHeadStage: drawHeadStage, drawGutStage: drawGutStage };
});
