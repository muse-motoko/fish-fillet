// 切断進捗の計算（ブラウザ・Node 両対応）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Cut = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var COMPLETE_RATIO = 0.92; // 進捗がこの値以上で完了
  var TOLERANCE = 0.06;      // ガイドからの許容距離（正規化座標）
  var MAX_JUMP = 0.2;        // 1回の入力で進める最大量（飛び越し防止）

  function polylineLength(pts) {
    var len = 0;
    for (var i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return len;
  }

  // 点をガイドに射影し、{ t: 進捗 0〜1, dist: ガイドまでの距離 } を返す
  function project(guide, p) {
    var total = polylineLength(guide);
    var best = { t: 0, dist: Infinity };
    var acc = 0;
    for (var i = 1; i < guide.length; i++) {
      var ax = guide[i - 1][0], ay = guide[i - 1][1];
      var dx = guide[i][0] - ax, dy = guide[i][1] - ay;
      var segLen = Math.hypot(dx, dy);
      var u = segLen === 0 ? 0 : ((p[0] - ax) * dx + (p[1] - ay) * dy) / (segLen * segLen);
      u = Math.max(0, Math.min(1, u));
      var d = Math.hypot(p[0] - (ax + dx * u), p[1] - (ay + dy * u));
      if (d < best.dist) best = { t: total === 0 ? 0 : (acc + segLen * u) / total, dist: d };
      acc += segLen;
    }
    return best;
  }

  // 進捗を更新して新しい進捗を返す。逆走・大きな逸脱・飛び越しでは進まない。進捗は減らない。
  function advance(guide, progress, p, opts) {
    opts = opts || {};
    var tol = opts.tolerance == null ? TOLERANCE : opts.tolerance;
    var maxJump = opts.maxJump == null ? MAX_JUMP : opts.maxJump;
    var r = project(guide, p);
    if (r.dist > tol) return progress;
    if (r.t <= progress) return progress;
    if (r.t - progress > maxJump) return progress;
    return r.t;
  }

  function isComplete(progress) { return progress >= COMPLETE_RATIO; }

  return { COMPLETE_RATIO: COMPLETE_RATIO, TOLERANCE: TOLERANCE, MAX_JUMP: MAX_JUMP,
    polylineLength: polylineLength, project: project, advance: advance, isComplete: isComplete };
});
