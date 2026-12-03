(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geom.js'));
  else root.RenderScale = factory(root.Geom);
})(typeof self !== 'undefined' ? self : this, function (Geom) {
  var { seededRandom, hsla } = Geom;
// うろこ：楕円弧の重なりをオフスクリーン Canvas に生成。虹色は hsl の色相をうろこごとにずらす。

// 純粋関数：うろこの配置と色相を返す（w,h は層の px サイズ）
function scaleCells(scale, w, h, seed = 1) {
  const rnd = seededRandom(seed);
  const size = Math.max(5, scale.size * w / 0.86);
  const rx = size * 0.62, ry = size * 0.5, dx = size * 0.62, dy = ry * 0.9;
  const cells = [];
  let row = 0;
  for (let y = ry * 0.5; y < h + ry; y += dy, row++) {
    for (let x = -rx + (row % 2) * dx / 2; x < w + rx; x += dx) {
      cells.push({ x, y, rx, ry, hue: scale.hueBase + (rnd() - 0.5) * scale.hueSpread + (x / w) * scale.hueDrift, a: scale.alpha * (0.6 + rnd() * 0.4) });
    }
  }
  return cells;
}

const cache = new Map();
function getScaleLayer(createCanvas, spec, w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const key = `${spec.id}:${w}x${h}`;
  if (cache.has(key)) return cache.get(key);
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  const s = spec.scale;
  ctx.globalCompositeOperation = 'screen';
  ctx.lineWidth = Math.max(0.7, w / 1100);
  for (const k of scaleCells(s, w, h, spec.id.length * 7919)) {
    ctx.fillStyle = hsla(k.hue, s.sat, s.light * 0.45, k.a * 0.35);
    ctx.beginPath(); ctx.ellipse(k.x, k.y, k.rx, k.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hsla(k.hue, s.sat, s.light, k.a);
    ctx.beginPath(); ctx.ellipse(k.x, k.y, k.rx, k.ry, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  }
  if (cache.size > 12) cache.clear();
  cache.set(key, c);
  return c;
}
  return { scaleCells, getScaleLayer };
});
