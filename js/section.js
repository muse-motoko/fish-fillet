// 断面の色帯（ブラウザ・Node 両対応）
// 魚種ごとのプリセット。厚み方向 u（0=皮側 → 1=骨側）に 身→脂→血合い→骨 を並べ、ノイズで揺らして描く。
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Section = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // stops: [u, [r,g,b]]。間は線形補間（グラデーション）
  var SPECIES = {
    tai: { name: '鯛', skin: [214, 96, 88], stops: [
      [0.00, [244, 238, 232]], [0.30, [250, 246, 242]], [0.52, [246, 218, 214]],
      [0.70, [236, 190, 190]], [0.82, [214, 150, 150]], [0.92, [240, 232, 222]], [1.00, [226, 218, 204]]] },
    saba: { name: 'サバ', skin: [60, 90, 120], stops: [
      [0.00, [168, 186, 202]], [0.07, [226, 232, 236]], [0.22, [214, 132, 124]], [0.48, [196, 100, 98]],
      [0.66, [244, 226, 214]], [0.80, [150, 52, 56]], [0.92, [220, 206, 190]], [1.00, [212, 200, 184]]] },
    salmon: { name: 'サーモン', skin: [150, 160, 170], stops: [
      [0.00, [248, 148, 92]], [0.24, [252, 236, 222]], [0.34, [244, 128, 76]], [0.55, [252, 230, 214]],
      [0.66, [240, 118, 70]], [0.82, [198, 74, 56]], [0.93, [240, 226, 212]], [1.00, [230, 216, 202]]] },
    aji: { name: 'アジ', skin: [110, 140, 150], stops: [
      [0.00, [226, 196, 190]], [0.22, [232, 170, 168]], [0.45, [240, 214, 204]], [0.64, [220, 138, 138]],
      [0.80, [172, 70, 74]], [0.92, [236, 224, 210]], [1.00, [224, 212, 198]]] }
  };
  var IDS = Object.keys(SPECIES);

  function hash(x, y, seed) {
    var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((seed | 0) + 1, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // 値ノイズ（0〜1、滑らか）
  function noise(x, y, seed) {
    var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    var a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed);
    return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
  }

  function lookup(stops, u) {
    u = Math.max(0, Math.min(1, u));
    for (var i = 1; i < stops.length; i++) {
      if (u <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i], k = (u - a[0]) / (b[0] - a[0] || 1);
        return [0, 1, 2].map(function (j) { return a[1][j] + (b[1][j] - a[1][j]) * k; });
      }
    }
    return stops[stops.length - 1][1].slice();
  }

  // 断面の1点の色。x: 身の長さ方向 0〜1、u: 厚み方向 0〜1。戻り値は整数 [r,g,b]
  function colorAt(id, x, u, seed) {
    var sp = SPECIES[id] || SPECIES.tai;
    seed = seed || 0;
    // 帯の境目を長さ方向にうねらせる（ノイズでuを揺らす）
    var warp = (noise(x * 5, u * 3, seed) - 0.5) * 0.12;
    var c = lookup(sp.stops, u + warp);
    // 細かい筋・粒のムラ（明るさ）
    var shade = 1 + (noise(x * 28, u * 9, seed + 7) - 0.5) * 0.10 + (noise(x * 90, u * 40, seed + 3) - 0.5) * 0.04;
    return c.map(function (v) { return Math.max(0, Math.min(255, Math.round(v * shade))); });
  }

  // 断面を Canvas 2D に描く（rect の中を細いセルで塗る）
  function paint(ctx, id, rx, ry, rw, rh, seed, cell) {
    cell = cell || 3;
    for (var yy = 0; yy < rh; yy += cell) {
      for (var xx = 0; xx < rw; xx += cell) {
        var c = colorAt(id, xx / rw, yy / rh, seed);
        ctx.fillStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
        ctx.fillRect(rx + xx, ry + yy, cell, cell);
      }
    }
  }

  return { SPECIES: SPECIES, IDS: IDS, noise: noise, colorAt: colorAt, paint: paint };
});
