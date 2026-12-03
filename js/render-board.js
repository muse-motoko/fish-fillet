(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geom.js'));
  else root.RenderBoard = factory(root.Geom);
})(typeof self !== 'undefined' ? self : this, function (Geom) {
  var { seededRandom } = Geom;
// まな板：木目つきの板をオフスクリーンに一度だけ描き、使い回す。

let cache = null;
function getBoardLayer(createCanvas, w, h) {
  w = Math.round(w); h = Math.round(h);
  if (cache && cache.w === w && cache.h === h) return cache.c;
  const c = createCanvas(w, h), ctx = c.getContext('2d'), rnd = seededRandom(42);
  // 作業台
  let g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2d2724'); g.addColorStop(1, '#171311');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const bx = w * 0.04, by = h * 0.1, bw = w * 0.92, bh = h * 0.8, r = Math.min(w, h) * 0.03, th = h * 0.03;
  const rr = (x, y, ww, hh) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, ww, hh, r) : ctx.rect(x, y, ww, hh); };
  // 影と厚み
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = h * 0.05; ctx.shadowOffsetY = th;
  ctx.fillStyle = '#8c6236'; rr(bx, by + th, bw, bh); ctx.fill(); ctx.restore();
  // 天板
  g = ctx.createLinearGradient(bx, by, bx + bw * 0.3, by + bh);
  g.addColorStop(0, '#e2bd88'); g.addColorStop(0.5, '#d4a870'); g.addColorStop(1, '#c79b64');
  ctx.fillStyle = g; rr(bx, by, bw, bh); ctx.fill();
  ctx.save(); rr(bx, by, bw, bh); ctx.clip();
  // 木目
  for (let i = 0; i < 90; i++) {
    const y0 = by + rnd() * bh, amp = 2 + rnd() * 6, ph = rnd() * 6, fr = 0.002 + rnd() * 0.004;
    ctx.strokeStyle = rnd() < 0.5 ? `rgba(110,70,30,${0.05 + rnd() * 0.1})` : `rgba(255,235,200,${0.04 + rnd() * 0.08})`;
    ctx.lineWidth = 0.6 + rnd() * 1.6;
    ctx.beginPath();
    for (let x = bx; x <= bx + bw; x += 12) { const y = y0 + Math.sin(x * fr + ph) * amp; x === bx ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // 節
  for (let k = 0; k < 2; k++) {
    const kx = bx + bw * (0.2 + rnd() * 0.6), ky = by + bh * (0.15 + rnd() * 0.7);
    for (let i = 1; i <= 5; i++) { ctx.strokeStyle = `rgba(100,62,26,${0.18 - i * 0.025})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(kx, ky, i * 14, i * 5, 0, 0, Math.PI * 2); ctx.stroke(); }
  }
  // 使い込んだ包丁傷
  ctx.strokeStyle = 'rgba(90,55,25,0.22)'; ctx.lineWidth = 0.8;
  for (let i = 0; i < 40; i++) { const x = bx + rnd() * bw, y = by + rnd() * bh, a = (rnd() - 0.5) * 1.2, l = 20 + rnd() * 60; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
  // 水濡れ
  const wet = ctx.createRadialGradient(w / 2, h * 0.52, 0, w / 2, h * 0.52, w * 0.4);
  wet.addColorStop(0, 'rgba(255,255,255,0.12)'); wet.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = wet; ctx.fillRect(bx, by, bw, bh);
  // 板の縁のハイライト
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,240,210,0.5)'; ctx.lineWidth = 1.5; rr(bx + 0.75, by + 0.75, bw - 1.5, bh - 1.5); ctx.stroke();
  cache = { w, h, c };
  return c;
}
  return { getBoardLayer };
});
