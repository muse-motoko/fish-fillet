// SLICE（切り分け）と PLATE（盛り付け）の純ロジック（描画・DOM なし。ブラウザ・Node 両対応）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Plate = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const W = 960, H = 640;
  const STAGES = ['SLICE', 'PLATE', 'DONE'];
  const BLOCK = { left: 180, right: 780, top: 210, bottom: 370, lean: 18 };
  const MIN_W = 28;          // 1切れの最小幅
  const MIN_PIECES = 5;      // 切り終えるのに必要な切れ数
  const PLATE = { cx: 480, cy: 300, rx: 340, ry: 165 };
  const TRAY_Y = 500;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ---- SLICE ----
  // ストロークがブロック中央の高さをまたぐとき、そのときの x を返す（またがなければ null）
  function strokeCutX(p0, p1, midY = (BLOCK.top + BLOCK.bottom) / 2) {
    if (!p0 || !p1) return null;
    const dy = p1.y - p0.y;
    if (Math.abs(dy) < 60) return null;
    if ((p0.y - midY) * (p1.y - midY) > 0) return null;
    if (Math.abs(p1.x - p0.x) > Math.abs(dy)) return null; // 横向きすぎる
    const t = (midY - p0.y) / dy;
    return p0.x + (p1.x - p0.x) * t;
  }

  // 切れ目（昇順）から各切れの幅を返す
  function pieceWidths(cuts, left = BLOCK.left, right = BLOCK.right) {
    const edges = [left, ...[...cuts].sort((a, b) => a - b), right];
    const out = [];
    for (let i = 0; i < edges.length - 1; i++) out.push(edges[i + 1] - edges[i]);
    return out;
  }

  // 切れ目を追加。幅が MIN_W 未満になる位置は拒否（null）
  function addCut(cuts, x, left = BLOCK.left, right = BLOCK.right) {
    if (!Number.isFinite(x)) return null;
    const edges = [left, ...cuts, right];
    if (x <= left || x >= right) return null;
    for (let i = 0; i < edges.length - 1; i++) {
      if (x > edges[i] && x < edges[i + 1]) {
        if (x - edges[i] < MIN_W || edges[i + 1] - x < MIN_W) return null;
        return [...cuts, x].sort((a, b) => a - b);
      }
    }
    return null;
  }

  // 等分の切れ目（おまかせ切り）
  function autoCuts(n = 8, left = BLOCK.left, right = BLOCK.right) {
    const k = clamp(Math.floor(n), 2, 16);
    const step = (right - left) / k;
    return Array.from({ length: k - 1 }, (_, i) => left + step * (i + 1));
  }

  function canFinishSlice(cuts) { return cuts.length + 1 >= MIN_PIECES; }

  // 幅のそろい具合 0..1（1 = 完全にそろっている）
  function evenness(widths) {
    if (widths.length < 2) return 0;
    const m = widths.reduce((s, v) => s + v, 0) / widths.length;
    const sd = Math.sqrt(widths.reduce((s, v) => s + (v - m) ** 2, 0) / widths.length);
    return clamp(1 - (sd / m) * 2, 0, 1);
  }

  // ---- PLATE ----
  const SMALL_TYPES = ['sashimi', 'tsuma', 'ooba', 'lemon'];

  function onPlate(x, y, shrink = 0.88) {
    const dx = (x - PLATE.cx) / (PLATE.rx * shrink), dy = (y - PLATE.cy) / (PLATE.ry * shrink);
    return dx * dx + dy * dy <= 1;
  }

  // 皿の内側へ収める（外にはみ出した点を縁へ寄せる）
  function clampToPlate(x, y, shrink = 0.88) {
    const dx = (x - PLATE.cx) / (PLATE.rx * shrink), dy = (y - PLATE.cy) / (PLATE.ry * shrink);
    const d = Math.hypot(dx, dy);
    if (d <= 1) return { x, y };
    return { x: PLATE.cx + (dx / d) * PLATE.rx * shrink, y: PLATE.cy + (dy / d) * PLATE.ry * shrink };
  }

  // 盛り付け用の部品を作る
  function makeItems(widths) {
    const items = widths.map((w, i) => ({ id: 's' + i, type: 'sashimi', w: Math.round(w), placed: false, x: 0, y: 0, rot: 0 }));
    items.push({ id: 'tsuma', type: 'tsuma', w: 120, placed: false, x: 0, y: 0, rot: 0 });
    items.push({ id: 'ooba1', type: 'ooba', w: 90, placed: false, x: 0, y: 0, rot: 0 });
    items.push({ id: 'ooba2', type: 'ooba', w: 90, placed: false, x: 0, y: 0, rot: 0 });
    items.push({ id: 'lemon', type: 'lemon', w: 80, placed: false, x: 0, y: 0, rot: 0 });
    return items;
  }

  // 皿に置けたか
  function placedCount(items, type) { return items.filter(i => i.placed && (!type || i.type === type)).length; }

  function canFinishPlate(items) {
    const s = items.filter(i => i.type === 'sashimi');
    return s.length > 0 && s.every(i => i.placed) &&
      placedCount(items, 'tsuma') >= 1 && placedCount(items, 'ooba') >= 1 && placedCount(items, 'lemon') >= 1;
  }

  // 盛り付けの点数 0..100
  function platingScore(items, evenScore = 1) {
    const sas = items.filter(i => i.type === 'sashimi' && i.placed);
    const total = items.filter(i => i.type === 'sashimi').length;
    if (!total) return 0;
    let s = 0;
    s += 30 * (sas.length / total);                                  // 全部のせた
    s += 15 * clamp(evenScore, 0, 1);                                // 厚みがそろう
    const tsuma = items.find(i => i.type === 'tsuma' && i.placed);
    if (tsuma && tsuma.y < PLATE.cy - PLATE.ry * 0.15) s += 15;      // ツマは奥
    const ooba = items.filter(i => i.type === 'ooba' && i.placed);
    if (ooba.length && sas.length) {
      const avgY = sas.reduce((a, i) => a + i.y, 0) / sas.length;
      s += 10 * Math.min(1, ooba.filter(o => o.y <= avgY).length / 1) ; // 大葉は刺身の後ろ
    }
    const lemon = items.find(i => i.type === 'lemon' && i.placed);
    if (lemon) {
      const d = Math.hypot((lemon.x - PLATE.cx) / PLATE.rx, (lemon.y - PLATE.cy) / PLATE.ry);
      s += d > 0.5 ? 10 : 4;                                         // レモンは端
    }
    if (sas.length >= 2) {                                           // 刺身が寄り添う（重なる）
      let sum = 0;
      for (const a of sas) {
        let best = Infinity;
        for (const b of sas) if (a !== b) best = Math.min(best, Math.hypot(a.x - b.x, (a.y - b.y) * 2));
        sum += best;
      }
      const avgGap = sum / sas.length;
      s += 20 * clamp(1 - (avgGap - 30) / 120, 0, 1);
    }
    return Math.round(clamp(s, 0, 100));
  }

  function grade(score) {
    if (score >= 85) return { rank: 'S', text: '料亭の一皿' };
    if (score >= 70) return { rank: 'A', text: 'お見事な盛り付け' };
    if (score >= 50) return { rank: 'B', text: 'おいしそうです' };
    return { rank: 'C', text: 'まずは一皿、できました' };
  }

  // 皿の下の置き場（トレイ）の並べ方。未配置の部品の x,y を返す
  function trayLayout(items, width = W, y0 = TRAY_Y) {
    const out = new Map();
    let x = 40, y = y0 + 30;
    for (const it of items) {
      if (it.placed) continue;
      const w = it.type === 'sashimi' ? it.w * 0.8 + 10 : 70;
      if (x + w > width - 40) { x = 40; y += 56; }
      out.set(it.id, { x: x + w / 2, y });
      x += w + 8;
    }
    return out;
  }

  function hitItem(items, x, y) {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      const w = (it.type === 'sashimi' ? it.w * 0.8 : 60) / 2 + 8, h = it.type === 'sashimi' ? 34 : 36;
      if (Math.abs(x - it.x) <= w && Math.abs(y - it.y) <= h) return it;
    }
    return null;
  }

  function captureFilename(date = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `sashimi-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}.png`;
  }
  return { W, H, STAGES, BLOCK, MIN_W, MIN_PIECES, PLATE, TRAY_Y, strokeCutX, pieceWidths, addCut, autoCuts, canFinishSlice, evenness, SMALL_TYPES, onPlate, clampToPlate, makeItems, placedCount, canFinishPlate, platingScore, grade, trayLayout, hitItem, captureFilename };
});
