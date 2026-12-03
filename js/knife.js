// 包丁の物理（ブラウザ・Node 両対応）
// 包丁はバネ・ダンパで目標点（ポインタ）を追う。座標は 0〜1 の正規化座標。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cut.js'));
  else root.Knife = factory(root.Cut);
})(typeof self !== 'undefined' ? self : this, function (Cut) {
  var P = {
    stiffness: 60,     // バネ定数
    damping: 9,        // ダンパ（空中）
    mass: 1,           // 質量（空中）
    fleshMass: 3.2,    // 刃が身に入っている間の質量
    fleshDamping: 20,  // 身に入っている間のダンパ
    offGuideDamping: 2.2, // ガイドから外れたときのダンパ倍率
    maxDt: 1 / 30
  };

  function create(x, y) {
    var k = { x: x || 0.5, y: y || 0.5, vx: 0, vy: 0, inFlesh: false, offGuide: false, mass: P.mass, damping: P.damping };

    // 身（魚）の内側か。楕円判定（描画の魚と同じ寸法）
    k.isInFlesh = function (px, py) {
      var dx = (px - 0.5) / 0.38, dy = (py - 0.5) / 0.2;
      return dx * dx + dy * dy <= 1;
    };

    // dt 秒進める。target: ポインタ位置、guide: ガイド線（省略可）
    k.step = function (dt, target, guide) {
      dt = Math.min(dt, P.maxDt);
      k.inFlesh = k.isInFlesh(k.x, k.y);
      k.offGuide = !!guide && k.inFlesh && Cut.project(guide, [k.x, k.y]).dist > Cut.TOLERANCE;
      var m = k.inFlesh ? P.fleshMass : P.mass;
      var c = k.inFlesh ? P.fleshDamping : P.damping;
      if (k.offGuide) c *= P.offGuideDamping;
      k.mass = m; k.damping = c;
      var ax = (P.stiffness * (target[0] - k.x) - c * k.vx) / m;
      var ay = (P.stiffness * (target[1] - k.y) - c * k.vy) / m;
      k.vx += ax * dt; k.vy += ay * dt;
      k.x += k.vx * dt; k.y += k.vy * dt;
      return [k.x, k.y];
    };
    k.pos = function () { return [k.x, k.y]; };
    k.speed = function () { return Math.hypot(k.vx, k.vy); };
    return k;
  }

  return { PARAMS: P, create: create };
});
