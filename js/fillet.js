// 身のバネ物理（ブラウザ・Node 両対応）
// 切り離れた身を、数点の制御点（バネ・ダンパ）で表す。
// 目標の開き量はゆっくり 0→1 に進み、点ごとに遅れて追従するので、開き終わりに「ぷるっ」と揺れる。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Fillet = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var P = {
    points: 6,
    openTime: 2.2,     // 開ききるまでの秒数（ゆっくり）
    stiffness: 42,
    damping: 2.6,      // 弱めの減衰 → 欠けずに揺れが残る
    couple: 28,        // 隣の点とのバネ
    jiggle: 3.2,       // 開き終わりに与える衝撃
    maxDt: 1 / 30
  };

  function create() {
    var n = P.points;
    var f = { open: 0, target: 0, state: 'closed', t: 0, y: [], v: [], peak: 0 };
    for (var i = 0; i < n; i++) { f.y.push(0); f.v.push(0); }

    f.cut = function () { if (f.state === 'closed') { f.state = 'opening'; f.t = 0; } };
    f.isOpen = function () { return f.state !== 'closed'; };

    f.step = function (dt) {
      dt = Math.min(dt, P.maxDt);
      if (f.state === 'closed') return;
      f.t += dt;
      var u = Math.min(1, f.t / P.openTime);
      f.open = u * u * (3 - 2 * u); // ゆっくり始まりゆっくり止まる
      f.target = f.open;
      if (f.state === 'opening' && u >= 1) {
        f.state = 'open';
        for (var j = 0; j < n; j++) f.v[j] += P.jiggle * (j + 1) / n; // ぷるっ（先端ほど大きく）
      }
      for (var i = 0; i < n; i++) {
        // 制御点は根元(0)から先端へ。先端ほど柔らかく遅れる
        var rest = f.target * (i + 1) / n;
        var a = P.stiffness * (rest - f.y[i]) - P.damping * f.v[i];
        if (i > 0) a += P.couple * ((f.y[i - 1] - f.target * i / n) - (f.y[i] - rest));
        if (i < n - 1) a += P.couple * ((f.y[i + 1] - f.target * (i + 2) / n) - (f.y[i] - rest));
        f.v[i] += a * dt;
      }
      for (var k = 0; k < n; k++) {
        f.y[k] += f.v[k] * dt;
        f.peak = Math.max(f.peak, Math.abs(f.v[k]));
      }
    };
    // 揺れの強さ（0〜）。開き終わりの安定判定に使う
    f.wobble = function () {
      var s = 0;
      for (var i = 0; i < n; i++) s += Math.abs(f.v[i]) + Math.abs(f.y[i] - f.target * (i + 1) / n);
      return s / n;
    };
    return f;
  }

  // 皮引き: 進捗 0〜1 に応じて皮が剥がれた割合（イージング）
  function skinPeeled(progress) {
    var p = Math.max(0, Math.min(1, progress));
    return p * p * (3 - 2 * p);
  }

  return { PARAMS: P, create: create, skinPeeled: skinPeeled };
});
