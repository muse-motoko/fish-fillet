(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geom.js'), require('./fish-data.js'), require('./render-scale.js'), require('./render-fin.js'));
  else root.RenderFish = factory(root.Geom, root.FishData, root.RenderScale, root.RenderFin);
})(typeof self !== 'undefined' ? self : this, function (Geom, FishData, RenderScale, RenderFin) {
  var { smoothThrough, seededRandom, lerp } = Geom;
  var { topY, bottomY, halfExtent } = FishData;
  var { getScaleLayer } = RenderScale;
  var { drawDorsalLike, drawFan, drawTail } = RenderFin;
// 魚体の描画。ctx は「体長 1 = L px」の単位空間へ変換して使う。

function bodyPath(ctx, spec) {
  const t = spec.top, b = spec.bottom;
  ctx.beginPath(); ctx.moveTo(t[0][0], t[0][1]);
  smoothThrough(ctx, t);
  ctx.lineTo(b[b.length - 1][0], b[b.length - 1][1]);
  smoothThrough(ctx, [...b].reverse());
  ctx.closePath();
}

const lateralY = (spec, x) => lerp(topY(spec, x), bottomY(spec, x), 0.4);

function drawPattern(ctx, spec) {
  const end = spec.tailX, rnd = seededRandom(spec.id.length * 31 + 7);
  if (spec.pattern === 'waves') {
    for (let k = 0; k < 11; k++) {
      ctx.strokeStyle = `rgba(8,35,50,${0.62 - k * 0.04})`; ctx.lineWidth = 0.0042 - k * 0.0001;
      ctx.beginPath();
      for (let x = 0.1; x <= end; x += 0.006) {
        const y = lerp(topY(spec, x), lateralY(spec, x), 0.05 + k * 0.085) + Math.sin(x * 62 + k * 1.1) * 0.0055;
        x === 0.1 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (spec.pattern === 'bluespots') {
    for (let i = 0; i < 90; i++) {
      const x = 0.15 + rnd() * (end - 0.2), y = lerp(topY(spec, x), lateralY(spec, x), rnd() * 0.9);
      ctx.fillStyle = `rgba(70,150,230,${0.35 + rnd() * 0.3})`;
      ctx.beginPath(); ctx.arc(x, y, 0.0028 + rnd() * 0.002, 0, Math.PI * 2); ctx.fill();
    }
  } else if (spec.pattern === 'spots') {
    for (let i = 0; i < 40; i++) {
      const x = 0.2 + rnd() * (end - 0.25), y = lerp(topY(spec, x), lateralY(spec, x), rnd() * 0.8), s = 0.003 + rnd() * 0.002;
      ctx.strokeStyle = 'rgba(25,30,38,0.7)'; ctx.lineWidth = 0.0013;
      ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke();
    }
  } else if (spec.pattern === 'scutes') {
    // 側線にそった黄味の帯とゼイゴ
    const g = ctx.createLinearGradient(0.2, 0, end, 0);
    g.addColorStop(0, 'rgba(235,205,110,0)'); g.addColorStop(0.4, 'rgba(235,205,110,0.45)'); g.addColorStop(1, 'rgba(235,205,110,0.2)');
    ctx.strokeStyle = g; ctx.lineWidth = 0.012; ctx.beginPath();
    for (let x = 0.2; x <= end; x += 0.01) { const y = lateralY(spec, x); x === 0.2 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
    for (let x = 0.4; x < end - 0.005; x += 0.0125) {
      const y = lateralY(spec, x), s = 0.0085 * (0.8 + (x - 0.4) * 0.6);
      ctx.fillStyle = 'rgba(150,125,70,0.95)'; ctx.strokeStyle = 'rgba(60,45,20,0.8)'; ctx.lineWidth = 0.0009;
      ctx.beginPath(); ctx.moveTo(x - 0.006, y - s); ctx.quadraticCurveTo(x + 0.008, y - s * 0.8, x + 0.009, y); ctx.quadraticCurveTo(x + 0.008, y + s * 0.8, x - 0.006, y + s); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
  }
  // 側線
  ctx.strokeStyle = 'rgba(30,40,50,0.35)'; ctx.lineWidth = 0.0012; ctx.beginPath();
  for (let x = 0.2; x <= end; x += 0.01) { const y = lateralY(spec, x); x === 0.2 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
  ctx.stroke();
}

function drawEye(ctx, spec) {
  const { x, y, r, iris } = spec.eye;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x + r * 0.1, y + r * 0.15, r * 1.35, 0, Math.PI * 2); ctx.fill();
  let g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.2);
  g.addColorStop(0, '#f4f1e2'); g.addColorStop(1, '#8f8d80');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.2, 0, Math.PI * 2); ctx.fill();
  g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r);
  g.addColorStop(0, iris); g.addColorStop(0.7, '#3b3321'); g.addColorStop(1, '#14100a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#050505'; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.4, r * 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.3, r * 0.12, 0, Math.PI * 2); ctx.fill();
}

function drawHead(ctx, spec) {
  const gx = spec.gillX, t = topY(spec, gx), b = bottomY(spec, gx);
  // 鰓蓋
  ctx.strokeStyle = 'rgba(20,20,25,0.45)'; ctx.lineWidth = 0.0022;
  ctx.beginPath(); ctx.moveTo(gx - 0.015, t + 0.004); ctx.bezierCurveTo(gx + 0.02, lerp(t, b, 0.25), gx + 0.02, lerp(t, b, 0.7), gx - 0.03, b - 0.002); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 0.0012;
  ctx.beginPath(); ctx.moveTo(gx - 0.012, t + 0.008); ctx.bezierCurveTo(gx + 0.022, lerp(t, b, 0.27), gx + 0.022, lerp(t, b, 0.7), gx - 0.027, b - 0.0); ctx.stroke();
  if (spec.id === 'aji') { ctx.fillStyle = 'rgba(10,10,10,0.7)'; ctx.beginPath(); ctx.ellipse(gx - 0.005, lerp(t, b, 0.28), 0.009, 0.013, 0.2, 0, Math.PI * 2); ctx.fill(); }
  // 口
  const m = spec.mouth, my = bottomY(spec, 0.0) - 0.004;
  ctx.strokeStyle = 'rgba(30,15,15,0.8)'; ctx.lineWidth = 0.0022; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0.001, my - 0.004); ctx.quadraticCurveTo(m.len * 0.5, my + m.drop * 0.2, m.len, my + m.drop); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0.012, my - 0.012, 0.004, 0.0022, 0, 0, Math.PI * 2); ctx.fill();
  drawEye(ctx, spec);
}

// 魚を描く。t は秒、fadeIn は 0..1
function drawFish(ctx, spec, { L, cx, cy, t = 0, alpha = 1, createCanvas, still = false }) {
  const fins = spec.fins, hh = halfExtent(spec) + 0.01;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx - L * 0.5, cy); ctx.rotate(-0.025);
  ctx.scale(L, L);
  // 落ち影
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = L * 0.025; ctx.shadowOffsetY = L * 0.03; ctx.shadowOffsetX = L * 0.008;
  ctx.fillStyle = '#000'; bodyPath(ctx, spec); ctx.fill(); ctx.restore();
  // 背びれ・尾びれ・尻びれ（体の後ろ）
  drawTail(ctx, spec);
  for (const f of fins.dorsals) drawDorsalLike(ctx, spec, 'top', f);
  for (const f of fins.anals) drawDorsalLike(ctx, spec, 'bottom', f);
  // 体
  bodyPath(ctx, spec);
  const g = ctx.createLinearGradient(0, -hh, 0, hh);
  for (const [p, c] of spec.skin) g.addColorStop(p, c);
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); bodyPath(ctx, spec); ctx.clip();
  drawPattern(ctx, spec);
  // うろこ（screen 合成）
  const layer = getScaleLayer(createCanvas, spec, spec.tailX * L, hh * 2 * L);
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = alpha * spec.scale.mix;
  ctx.drawImage(layer, 0, -hh, spec.tailX, hh * 2); ctx.restore();
  // 陰影
  const sh = ctx.createLinearGradient(0, -hh, 0, hh);
  sh.addColorStop(0, 'rgba(0,0,0,0.3)'); sh.addColorStop(0.4, 'rgba(0,0,0,0)'); sh.addColorStop(0.8, 'rgba(0,0,30,0.08)'); sh.addColorStop(1, 'rgba(0,0,30,0.28)');
  ctx.fillStyle = sh; ctx.fillRect(0, -hh, 1, hh * 2);
  // 濡れたツヤ：固定の上面グロス＋時間で動く帯
  const gl = ctx.createLinearGradient(0, topY(spec, 0.3), 0, lerp(topY(spec, 0.3), bottomY(spec, 0.3), 0.45));
  gl.addColorStop(0, 'rgba(255,255,255,0.32)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = gl; ctx.fillRect(0, -hh, 1, hh * 2);
  const pos = still ? 0.45 : ((t * 0.09) % 1.5) - 0.25;
  const hl = ctx.createLinearGradient((pos - 0.14) , -hh, (pos + 0.04), hh);
  hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, 'rgba(255,255,255,0.42)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl; ctx.fillRect(0, -hh, 1, hh * 2);
  ctx.globalCompositeOperation = 'source-over';
  // 輪郭の内側の暗がり
  bodyPath(ctx, spec); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.007; ctx.stroke();
  ctx.restore();
  bodyPath(ctx, spec); ctx.strokeStyle = 'rgba(20,20,25,0.55)'; ctx.lineWidth = 0.0018; ctx.stroke();
  drawHead(ctx, spec);
  // 胸びれ・腹びれ（体の手前）
  const pc = fins.pectoral; drawFan(ctx, spec, pc.x, pc.y - 0.01, pc.len, -0.1, 0.75);
  const pv = fins.pelvic, by = bottomY(spec, pv.x); drawFan(ctx, spec, pv.x, by - 0.004, pv.len, 0.3, 1.1);
  ctx.restore();
}
  return { bodyPath, drawFish };
});
