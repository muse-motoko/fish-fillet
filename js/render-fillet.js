// 三枚おろし（FILLET）・皮引き（SKIN）の描画。ブラウザ・Node 両対応
// 切り離れた上身が、バネ物理（Fillet）の制御点に沿ってゆっくり開き、断面（Section の色帯）が見える。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./fish-data.js'), require('./render-cut.js'), require('./section.js'), require('./fillet.js'));
  else root.RenderFillet = factory(root.FishData, root.RenderCut, root.Section, root.Fillet);
})(typeof self !== 'undefined' ? self : this, function (FishData, RenderCut, Section, Fillet) {
  var TILT = -0.025;
  function fromFish(layout, fx, fy) {
    var c = Math.cos(TILT), s = Math.sin(TILT);
    return [layout.cx - layout.L * 0.5 + (fx * c - fy * s) * layout.L, layout.cy + (fx * s + fy * c) * layout.L];
  }
  // 制御点の値 y[] を、根元 0 から先端までの位置 s(0〜1) で補間
  function sampleY(y, s) {
    var n = y.length, p = Math.max(0, Math.min(1, s)) * n; // 制御点 i は s=(i+1)/n
    if (p <= 1) return y[0] * p;
    var i = Math.min(n - 2, Math.floor(p) - 1), k = p - 1 - i;
    return y[i] + (y[i + 1] - y[i]) * Math.min(1, k);
  }

  // 身の範囲（魚の単位空間 x）。ガイドの両端から決める
  function span(guide, spec, layout) {
    var a = RenderCut.toFish(layout, guide[0][0] * layout.w, guide[0][1] * layout.h)[0];
    var b = RenderCut.toFish(layout, guide[guide.length - 1][0] * layout.w, guide[guide.length - 1][1] * layout.h)[0];
    return [Math.max(0.02, Math.min(a, b)), Math.min(spec.tailX * 0.94, Math.max(a, b))];
  }

  // 上身の断面を、細い縦セルで色帯どおりに塗る。lift: 制御点で持ち上がる量（px）
  function drawFlap(ctx, id, spec, layout, f0, f1, fillet, skinP) {
    var L = layout.L, N = 56, seed = 11, cols = [];
    for (var i = 0; i <= N; i++) {
      var s = i / N, fx = f0 + (f1 - f0) * s;
      var top = FishData.topY(spec, fx), bot = FishData.bottomY(spec, fx), mid = (top + bot) / 2;
      var o = sampleY(fillet.y, s);
      var thick = (mid - top) * 0.9;
      var lift = o * L * 0.17, swing = o * L * 0.02 * (1 - s);
      var cut = fromFish(layout, fx, mid);
      // 切り口（骨側）は持ち上がり、背（皮側）は少し遅れて付いてくる
      cols.push({ x: cut[0] + swing, yCut: cut[1] - lift, yBack: cut[1] - lift - thick * L * Math.max(0.35, 1 - o * 0.5), s: s });
    }
    var cell = Math.max(2, Math.round(L / 170));
    for (var c = 0; c < N; c++) {
      var a = cols[c], b = cols[c + 1], w = b.x - a.x + 1;
      var steps = Math.max(2, Math.ceil(Math.abs(a.yCut - a.yBack) / cell));
      for (var j = 0; j < steps; j++) {
        var u = (j + 0.5) / steps; // 0=皮側(背) → 1=骨側(切り口)
        var col = Section.colorAt(id, a.s, u, seed);
        ctx.fillStyle = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')';
        var y0 = a.yBack + (a.yCut - a.yBack) * (j / steps), y1 = a.yBack + (a.yCut - a.yBack) * ((j + 1) / steps);
        ctx.fillRect(a.x, y0, w, y1 - y0 + 1);
      }
    }
    // 皮：背側の縁。皮引きの進捗で端から剥がれる
    var sp = Section.SPECIES[id] || Section.SPECIES.tai, peeled = Fillet.skinPeeled(skinP), start = Math.round(peeled * N);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgb(' + sp.skin.join(',') + ')'; ctx.lineWidth = Math.max(2, L * 0.012);
    if (start < N) {
      ctx.beginPath();
      for (var k = start; k <= N; k++) ctx[k === start ? 'moveTo' : 'lineTo'](cols[k].x, cols[k].yBack);
      ctx.stroke();
    }
    if (peeled > 0) { // 剥がれた皮が根元でくるりと巻く
      var p0 = cols[Math.min(start, N)];
      ctx.strokeStyle = 'rgba(' + sp.skin.join(',') + ',0.9)'; ctx.lineWidth = Math.max(2, L * 0.012);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.yBack);
      ctx.bezierCurveTo(p0.x - L * 0.05, p0.yBack - L * 0.05 * peeled, p0.x - L * 0.09, p0.yBack + L * 0.01, cols[0].x - L * 0.02, cols[0].yBack + L * 0.03);
      ctx.stroke();
    }
    ctx.restore();
    return cols.length;
  }

  // 下身側（残る骨と中骨の筋）
  function drawBones(ctx, spec, layout, f0, f1) {
    var L = layout.L, n = 24;
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(244,239,228,0.95)'; ctx.lineWidth = L * 0.008; ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var fx = f0 + (f1 - f0) * i / n, mid = (FishData.topY(spec, fx) + FishData.bottomY(spec, fx)) / 2, p = fromFish(layout, fx, mid);
      ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1]);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244,239,228,0.7)'; ctx.lineWidth = L * 0.003;
    for (var r = 1; r < n; r += 2) {
      var x = f0 + (f1 - f0) * r / n, m = (FishData.topY(spec, x) + FishData.bottomY(spec, x)) / 2, h = (FishData.bottomY(spec, x) - m) * 0.55;
      var q = fromFish(layout, x, m), q2 = fromFish(layout, x + 0.012, m + h);
      ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(q2[0], q2[1]); ctx.stroke();
    }
    ctx.restore();
    return n;
  }

  // layout = { L, cx, cy, w, h }。filletProgress: FILLET 進捗、skinProgress: SKIN 進捗、fillet: Fillet.create() の状態
  function drawFilletStage(ctx, guide, spec, layout, filletProgress, skinProgress, fillet) {
    if (filletProgress <= 0) return 0;
    if (filletProgress < 1 && !fillet.isOpen()) return RenderCut.drawSlit(ctx, guide, spec, layout, layout.w, layout.h, filletProgress);
    var sp = span(guide, spec, layout);
    drawBones(ctx, spec, layout, sp[0], sp[1]);
    return drawFlap(ctx, spec.id, spec, layout, sp[0], sp[1], fillet, skinProgress);
  }

  return { fromFish: fromFish, sampleY: sampleY, span: span, drawFlap: drawFlap, drawBones: drawBones, drawFilletStage: drawFilletStage };
});
