(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geom.js'), require('./fish-data.js'));
  else root.RenderFin = factory(root.Geom, root.FishData);
})(typeof self !== 'undefined' ? self : this, function (Geom, FishData) {
  var { quadAt, lerp } = Geom;
  var { topY, bottomY } = FishData;
// ヒレ：半透明グラデーション＋細い放射状の筋。座標は魚の単位空間（ctx は変換済み）。

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// 背びれ・尻びれの形状（純粋関数）
function finShape(spec, side, f) {
  const dir = side === 'top' ? -1 : 1;
  const edge = side === 'top' ? topY : bottomY;
  const P0 = [f.x0, edge(spec, f.x0)], P1 = [f.x1, edge(spec, f.x1)];
  const A = [f.x0 + f.sweep, P0[1] + dir * f.h];
  const c1 = [lerp(P0[0], A[0], 0.2), P0[1] + dir * f.h * 0.7];
  const mid = [(A[0] + P1[0]) / 2, (A[1] + P1[1]) / 2];
  const c2 = [mid[0], mid[1] - dir * f.h * 0.3];
  return { P0, P1, A, c1, c2 };
}

function paintFin(ctx, color, alpha, from, to, rays) {
  const g = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
  g.addColorStop(0, rgba(color, Math.min(1, alpha * 1.25)));
  g.addColorStop(1, rgba(color, alpha * 0.55));
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = rgba(color, 0.8); ctx.lineWidth = 0.0014; ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 0.0007;
  ctx.beginPath();
  for (const [a, b] of rays) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.0005;
  ctx.beginPath();
  for (const [a, b] of rays) { ctx.moveTo(a[0] + 0.0012, a[1]); ctx.lineTo(b[0] + 0.0012, b[1]); }
  ctx.stroke();
  ctx.restore();
}

function drawDorsalLike(ctx, spec, side, f) {
  const { P0, P1, A, c1, c2 } = finShape(spec, side, f);
  ctx.beginPath(); ctx.moveTo(P0[0], P0[1]);
  ctx.quadraticCurveTo(c1[0], c1[1], A[0], A[1]);
  ctx.quadraticCurveTo(c2[0], c2[1], P1[0], P1[1]);
  ctx.closePath();
  const rays = [], n = Math.max(6, Math.round((f.x1 - f.x0) * 60));
  for (let i = 0; i <= n; i++) { const u = i / n; rays.push([[lerp(P0[0], P1[0], u), lerp(P0[1], P1[1], u)], quadAt(A, c2, P1, u)]); }
  paintFin(ctx, spec.fins.color, spec.fins.alpha, P0, A, rays);
}

// 扇形のヒレ（胸びれ・腹びれ）
function drawFan(ctx, spec, ox, oy, len, a0, a1) {
  const N = 9, pts = [];
  for (let i = 0; i <= N; i++) {
    const a = lerp(a0, a1, i / N), r = len * (0.85 + 0.15 * Math.sin(i / N * Math.PI));
    pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
  }
  ctx.beginPath(); ctx.moveTo(ox, oy);
  for (const p of pts) ctx.lineTo(p[0], p[1]);
  ctx.closePath();
  paintFin(ctx, spec.fins.color, spec.fins.alpha, [ox, oy], pts[Math.floor(N / 2)], pts.map(p => [[lerp(ox, p[0], 0.15), lerp(oy, p[1], 0.15)], p]));
}

function tailOutline(spec) {
  const t = spec.fins.tail, xb = spec.tailX;
  const w0 = -topY(spec, xb), w1 = bottomY(spec, xb);
  const P0 = [xb, -w0], P1 = [xb, w1], U = [1, -t.span], D = [1, t.span * 0.95], N = [1 - t.fork, 0];
  return [
    [P0, [(xb + 1) / 2 + 0.01, -w0 - (t.span - w0) * 0.2], U],
    [U, [1 - t.fork * 0.3, -t.span * 0.35], N],
    [N, [1 - t.fork * 0.3, t.span * 0.35], D],
    [D, [(xb + 1) / 2 + 0.01, w1 + (t.span - w1) * 0.2], P1],
  ];
}

function drawTail(ctx, spec) {
  const q = tailOutline(spec), xb = spec.tailX;
  ctx.beginPath(); ctx.moveTo(q[0][0][0], q[0][0][1]);
  for (const [, c, e] of q) ctx.quadraticCurveTo(c[0], c[1], e[0], e[1]);
  ctx.closePath();
  const rays = [], O = [xb, 0];
  for (const [a, c, e] of q) for (let i = 0; i < 6; i++) { const p = quadAt(a, c, e, i / 6); rays.push([[lerp(O[0], p[0], 0.2), lerp(O[1], p[1], 0.2)], p]); }
  paintFin(ctx, spec.fins.color, spec.fins.alpha, O, [1, 0], rays);
}
  return { finShape, drawDorsalLike, drawFan, tailOutline, drawTail };
});
