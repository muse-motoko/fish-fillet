const assert = require('assert');
const Cut = require('./js/cut.js');
const State = require('./js/state.js');

const g = [[0, 0.5], [1, 0.5]];

// 射影
assert.strictEqual(Cut.project(g, [0.5, 0.5]).t, 0.5);
assert.ok(Math.abs(Cut.project(g, [0.5, 0.6]).dist - 0.1) < 1e-9);

// 順走で進む
let p = 0;
for (let x = 0.05; x <= 0.5; x += 0.05) p = Cut.advance(g, p, [x, 0.5]);
assert.ok(Math.abs(p - 0.5) < 1e-9);

// 逆走では進まない・減らない
assert.strictEqual(Cut.advance(g, 0.5, [0.3, 0.5]), 0.5);

// 大きな逸脱では進まない
assert.strictEqual(Cut.advance(g, 0.5, [0.6, 0.9]), 0.5);

// 飛び越しでは進まない
assert.strictEqual(Cut.advance(g, 0.1, [0.9, 0.5]), 0.1);

// 完了条件 約92%
assert.strictEqual(Cut.isComplete(0.919), false);
assert.strictEqual(Cut.isComplete(0.92), true);

// 状態機械：順序
const m = State.createMachine();
assert.deepStrictEqual(m.stages.map(s => s.id),
  ['SCALE', 'HEAD', 'GUT', 'FILLET', 'SKIN', 'SLICE', 'PLATE']);
assert.strictEqual(m.id(), 'SCALE');
assert.strictEqual(m.done(), false);

// 全工程をガイドに沿ってなぞると DONE まで進む
const seen = [];
for (const s of m.stages) {
  assert.strictEqual(m.id(), s.id);
  assert.ok(s.guide.length >= 2);
  const total = Cut.polylineLength(s.guide);
  const steps = Math.ceil(total / 0.05) + 1;
  let completed = false;
  for (let i = 0; i <= steps && !completed; i++) {
    const t = i / steps;
    // ガイド上の弧長 t の点
    let want = t * total, pt = s.guide[s.guide.length - 1];
    for (let k = 1; k < s.guide.length; k++) {
      const a = s.guide[k - 1], b = s.guide[k];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (want <= L) { pt = [a[0] + (b[0] - a[0]) * want / L, a[1] + (b[1] - a[1]) * want / L]; break; }
      want -= L;
    }
    completed = m.input(pt);
  }
  assert.ok(completed, s.id + ' が完了しない');
  seen.push(s.id);
}
assert.strictEqual(m.id(), 'DONE');
assert.strictEqual(m.done(), true);
assert.strictEqual(m.input([0.5, 0.5]), false);
assert.strictEqual(seen.length, 7);

// 逸脱入力では工程が進まない
const m2 = State.createMachine();
for (let i = 0; i < 50; i++) m2.input([0.5, 0.05]);
assert.strictEqual(m2.id(), 'SCALE');
assert.strictEqual(m2.progress, 0);

// 包丁の物理
const Knife = require('./js/knife.js');
{
  // 遅れて付いてくる（1フレーム後はまだ目標に届かない）が、やがて収束する
  const k = Knife.create(0.05, 0.05);
  k.step(1 / 60, [0.95, 0.05]);
  assert.ok(k.x > 0.05 && k.x < 0.5);
  for (let i = 0; i < 600; i++) k.step(1 / 60, [0.95, 0.05]);
  assert.ok(Math.abs(k.x - 0.95) < 0.01);

  // 身に入っている間は質量・抵抗が増えて、より遅れる
  const air = Knife.create(0.05, 0.05), fl = Knife.create(0.3, 0.5);
  assert.strictEqual(air.isInFlesh(0.05, 0.05), false);
  assert.strictEqual(fl.isInFlesh(0.3, 0.5), true);
  for (let i = 0; i < 10; i++) { air.step(1 / 60, [0.05 + 0.5, 0.05]); fl.step(1 / 60, [0.8, 0.5]); }
  assert.ok(fl.mass > air.mass);
  assert.ok((fl.x - 0.3) < (air.x - 0.05));

  // ガイドから外れると抵抗が上がる
  const on = Knife.create(0.5, 0.5), off = Knife.create(0.5, 0.58);
  const guide = [[0.85, 0.5], [0.15, 0.5]];
  on.step(1 / 60, [0.4, 0.5], guide); off.step(1 / 60, [0.4, 0.58], guide);
  assert.strictEqual(on.offGuide, false);
  assert.strictEqual(off.offGuide, true);
  assert.ok(off.damping > on.damping);

  // 追従する包丁でガイドをなぞると SCALE が完了する
  const mm = State.createMachine(), kn = Knife.create(0.85, 0.5), sg = mm.guide();
  let done = false;
  for (let i = 0; i < 3000 && !done; i++) {
    const t = Math.min(1, i / 600);
    kn.step(1 / 60, [0.85 - 0.7 * t, 0.5], sg);
    done = mm.input(kn.pos());
  }
  assert.ok(done, '包丁でなぞって SCALE が完了しない');
  assert.strictEqual(mm.id(), 'HEAD');
}

// ---- 魚の写実描画（S2）----
{
const { FISH, FISH_ORDER, topY, bottomY, maxBodyHeight, halfExtent, fleshCss } = require('./js/fish-data.js');
const { catmullToBezier, profileY, seededRandom, hsla } = require('./js/geom.js');
const { scaleCells } = require('./js/render-scale.js');
const { finShape, tailOutline } = require('./js/render-fin.js');
const { drawFish, bodyPath } = require('./js/render-fish.js');
let pass = 0;
function t(name, fn) { fn(); pass++; console.log('PASS', name); }
const specs = FISH_ORDER.map(id => FISH[id]);

// 何も描かず呼び出しだけ数える偽 ctx
function fakeCtx() {
  const calls = { n: 0 };
  const grad = { addColorStop() {} };
  return new Proxy({ calls }, {
    get(o, k) {
      if (k in o) return o[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      return () => { calls.n++; };
    },
    set() { return true; },
  });
}

t('4 魚種が定義されている', () => assert.deepStrictEqual(FISH_ORDER, ['aji', 'saba', 'tai', 'salmon']));
t('id と名前', () => { assert.deepStrictEqual(specs.map(s => s.name), ['アジ', 'サバ', '鯛', 'サーモン']); for (const s of specs) assert.strictEqual(FISH[s.id], s); });
t('輪郭の x が昇順で上は下より上にある', () => {
  for (const s of specs) {
    for (const edge of [s.top, s.bottom]) for (let i = 1; i < edge.length; i++) assert.ok(edge[i][0] > edge[i - 1][0], s.id);
    for (let x = 0.02; x <= s.tailX; x += 0.01) assert.ok(bottomY(s, x) > topY(s, x), `${s.id}@${x}`);
  }
});
t('体高：鯛 > サバ > アジ、サーモンも細長い', () => {
  const h = Object.fromEntries(specs.map(s => [s.id, maxBodyHeight(s)]));
  assert.ok(h.tai > h.saba && h.saba > h.aji, JSON.stringify(h));
  assert.ok(h.tai > h.salmon * 1.4);
});
t('魚種ごとに体型・色・うろこが異なる', () => {
  const uniq = f => new Set(specs.map(f)).size;
  assert.strictEqual(uniq(s => s.skin[0][1]), 4);
  assert.strictEqual(uniq(s => s.scale.size), 4);
  assert.strictEqual(uniq(s => s.flesh.join()), 4);
  assert.strictEqual(uniq(s => s.pattern), 4);
  assert.strictEqual(uniq(s => maxBodyHeight(s).toFixed(3)), 4);
});
t('色は有効な 16 進', () => { for (const s of specs) for (const c of [...s.skin.map(x => x[1]), ...s.flesh, s.eye.iris]) assert.match(c, /^#[0-9a-f]{6}$/i); });
t('skin のストップは 0〜1 の昇順で 0 と 1 を含む', () => { for (const s of specs) { assert.strictEqual(s.skin[0][0], 0); assert.strictEqual(s.skin.slice(-1)[0][0], 1); for (let i = 1; i < s.skin.length; i++) assert.ok(s.skin[i][0] > s.skin[i - 1][0]); } });
t('サーモンの身は橙＋白い筋、鯛は白〜淡ピンク', () => { assert.strictEqual(FISH.salmon.flesh.length, 5); assert.strictEqual(FISH.salmon.flesh[1], '#fcefe6'); assert.ok(FISH.tai.flesh[0] > '#f0'); });
t('fleshCss はグラデーション', () => assert.match(fleshCss(FISH.salmon), /^linear-gradient\(100deg, #f77f3c 0%/));
t('眼は体の内側にある', () => { for (const s of specs) { const e = s.eye; assert.ok(e.y - e.r > topY(s, e.x) && e.y + e.r < bottomY(s, e.x), s.id); } });
t('ヒレ：背びれ・尻びれの付け根は体の輪郭上', () => {
  for (const s of specs) {
    for (const f of s.fins.dorsals) { const sh = finShape(s, 'top', f); assert.ok(Math.abs(sh.P0[1] - topY(s, f.x0)) < 1e-9); assert.ok(sh.A[1] < sh.P0[1]); }
    for (const f of s.fins.anals) { const sh = finShape(s, 'bottom', f); assert.ok(sh.A[1] > sh.P0[1]); }
  }
});
t('尾びれ：4 本の曲線が閉じる', () => { for (const s of specs) { const q = tailOutline(s); assert.strictEqual(q.length, 4); assert.deepStrictEqual(q[0][0][0], s.tailX); assert.strictEqual(q.slice(-1)[0][2][0], s.tailX); } });
t('尾びれの広がりは鯛が最大', () => assert.strictEqual(Math.max(...specs.map(s => s.fins.tail.span)), FISH.tai.fins.tail.span));
t('catmullToBezier: 区間数と終点', () => { const p = [[0, 0], [1, 1], [2, 0], [3, 1]]; const b = catmullToBezier(p); assert.strictEqual(b.length, 3); assert.deepStrictEqual(b[2].to, [3, 1]); });
t('profileY: 補間と端の固定', () => { const p = [[0, 0], [1, 2]]; assert.strictEqual(profileY(p, 0.5), 1); assert.strictEqual(profileY(p, -1), 0); assert.strictEqual(profileY(p, 5), 2); });
t('seededRandom: 決定的で 0〜1 未満', () => { const a = seededRandom(3), b = seededRandom(3); for (let i = 0; i < 50; i++) { const v = a(); assert.strictEqual(v, b()); assert.ok(v >= 0 && v < 1); } });
t('hsla: 色相は 0〜360 に折り返す', () => assert.strictEqual(hsla(-10, 50, 50, 1), 'hsla(350,50%,50%,1)'));
t('scaleCells: 色相がうろこごとにばらつく', () => {
  for (const s of specs) { const c = scaleCells(s.scale, 800, 200, 1); assert.ok(c.length > 100); const hs = new Set(c.map(k => Math.round(k.hue))); assert.ok(hs.size > 10, s.id); }
});
t('scaleCells: 鯛は大粒でサバは細かい（個数）', () => {
  const n = id => scaleCells(FISH[id].scale, 800, 200, 1).length;
  assert.ok(n('saba') > n('aji') && n('aji') > n('salmon') && n('salmon') > n('tai'));
});
t('scaleCells: 同じ seed は同じ結果', () => assert.deepStrictEqual(scaleCells(FISH.aji.scale, 300, 80, 5), scaleCells(FISH.aji.scale, 300, 80, 5)));
t('halfExtent は輪郭の最大値', () => { for (const s of specs) assert.ok(halfExtent(s) >= maxBodyHeight(s) / 2 - 1e-9); });
t('bodyPath は閉じたパスを作る', () => { for (const s of specs) { const c = fakeCtx(); bodyPath(c, s); assert.ok(c.calls.n > 8); } });
t('drawFish は 4 魚種とも例外なく描ける', () => {
  const layer = { getContext: fakeCtx };
  for (const s of specs) { const c = fakeCtx(); drawFish(c, s, { L: 800, cx: 500, cy: 300, t: 1.5, createCanvas: () => layer }); assert.ok(c.calls.n > 300, `${s.id}:${c.calls.n}`); }
});

console.log(`fish render: ${pass} tests passed`);
}

// ---- S4: 音・振動・設定 ----
{
const Audio_ = require('./js/audio.js');
const Hap = require('./js/haptics.js');
const Settings = require('./js/settings.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok -', name); }

// ---- WebAudio モック ----
function mockCtor(log) {
  function param() { return { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }; }
  function node(kind) {
    return { kind, connect() {}, start() { log.push(kind + ':start'); }, stop() {},
      gain: param(), frequency: param(), Q: param(), type: '' };
  }
  return function () {
    this.sampleRate = 8000; this.currentTime = 0; this.state = 'running'; this.destination = {};
    this.resume = () => {};
    this.createGain = () => node('gain');
    this.createBiquadFilter = () => { const f = node('filter'); log.push('filter'); return f; };
    this.createOscillator = () => node('osc');
    this.createBufferSource = () => node('noise');
    this.createBuffer = (c, l) => ({ getChannelData: () => new Float32Array(l) });
  };
}

t('scaleParams: 速いほど高音・大音量', () => {
  const a = Audio_.scaleParams(0), b = Audio_.scaleParams(1);
  assert(b.freq > a.freq && b.gain > a.gain);
  assert.deepStrictEqual(Audio_.scaleParams(5), b);
});
t('cutParams: 距離が大きいほど大音量', () => {
  assert(Audio_.cutParams(1).gain > Audio_.cutParams(0).gain);
});
t('init 前は鳴らない（最初のタップで初期化）', () => {
  const log = [];
  const a = Audio_.create({ AudioContext: mockCtor(log) });
  assert.strictEqual(a.scale(0.5), false);
  assert.strictEqual(a.ctx, null);
  assert.strictEqual(a.init(), true);
  assert.strictEqual(a.scale(0.5), true);
  assert.strictEqual(a.cut(0.5), true);
  assert.strictEqual(a.bone(), true);
});
t('骨は共鳴（高Q）バンドパス、うろこはハイパス', () => {
  const log = [];
  const a = Audio_.create({ AudioContext: mockCtor(log) });
  a.init(); a.bone(); a.scale(0.3);
  assert(log.filter(x => x === 'filter').length >= 2);
});
t('音OFFで鳴らない', () => {
  const a = Audio_.create({ AudioContext: mockCtor([]), sound: false });
  a.init();
  assert.strictEqual(a.scale(1), false);
  assert.strictEqual(a.cut(1), false);
  assert.strictEqual(a.bone(), false);
  a.setSound(true);
  assert.strictEqual(a.cut(1), true);
});
t('水音は既定OFF、ONで開始・OFFで停止', () => {
  const log = [];
  const a = Audio_.create({ AudioContext: mockCtor(log) });
  a.init();
  assert.strictEqual(a.state.water, false);
  assert(!log.includes('osc:start'));
  a.setWater(true);
  assert(log.includes('osc:start'));
  a.setWater(false);
});
t('AudioContext 非対応でも落ちない', () => {
  const a = Audio_.create({ AudioContext: null });
  const saved = global.AudioContext; 
  assert.strictEqual(a.init(), false);
  assert.strictEqual(a.cut(1), false);
  global.AudioContext = saved;
});

t('振動量は移動距離に比例し上限あり', () => {
  assert(Hap.vibrateMs(80, 100) > Hap.vibrateMs(10, 100));
  assert(Hap.shakeAmp(80, 100) > Hap.shakeAmp(10, 100));
  assert.strictEqual(Hap.vibrateMs(9999, 100), 30);
});
t('haptics: vibrate と画面微振動が出る', () => {
  const calls = [];
  const h = Hap.create({ navigator: { vibrate: ms => (calls.push(ms), true) } });
  const r = h.pulse(50);
  assert.strictEqual(calls.length, 1);
  assert(r.vibrated && r.amp > 0);
  let moved = false;
  for (let i = 0; i < 20; i++) { const o = h.update(5); if (o.x || o.y) moved = true; }
  assert(moved);
  const o = h.update(1000); // 十分後は止まる
  assert.deepStrictEqual(o, { x: 0, y: 0 });
});
t('iOS 相当（vibrate なし）でも画面微振動だけ出る', () => {
  const h = Hap.create({ navigator: {} });
  assert.strictEqual(h.canVibrate(), false);
  const r = h.pulse(60);
  assert.strictEqual(r.vibrated, false);
  assert(r.amp > 0);
});
t('振動OFFで何も出ない', () => {
  const calls = [];
  const h = Hap.create({ navigator: { vibrate: ms => calls.push(ms) }, haptics: false });
  assert.strictEqual(h.pulse(80), null);
  assert.deepStrictEqual(h.update(5), { x: 0, y: 0 });
  assert.strictEqual(calls.length, 0);
});
t('apply は canvas translate を呼ぶ', () => {
  const h = Hap.create({ navigator: {} });
  h.pulse(100);
  let called = 0;
  for (let i = 0; i < 10; i++) h.apply({ translate() { called++; } }, 5);
  assert(called > 0);
});

t('設定: 既定値・保存・復元・破損対策', () => {
  const mem = {}, st = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
  assert.deepStrictEqual(Settings.load(st), { sound: true, haptics: true, water: false });
  Settings.save(st, { sound: false, haptics: true, water: true });
  assert.deepStrictEqual(Settings.load(st), { sound: false, haptics: true, water: true });
  mem[Settings.KEY] = '{broken';
  assert.deepStrictEqual(Settings.load(st), Settings.DEFAULTS);
  assert.deepStrictEqual(Settings.load(null), Settings.DEFAULTS);
});


console.log(`audio/haptics/settings: ${n} tests passed`);
}

// ---- 頭落とし・腹開き（S5）----
{
const { FISH, FISH_ORDER } = require('./js/fish-data.js');
const RC = require('./js/render-cut.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('PASS', name); }
const STG = id => State.STAGES.find(s => s.id === id);
// 工程 id まで進めた状態機械（now を渡して骨の停止も有効にする）
function advanceTo(id) {
  const mm = State.createMachine(); let now = 0;
  while (mm.id() !== id) { const g = mm.guide(); let c = false; for (let i = 0; i <= 60 && !c; i++) { now += 500; c = mm.input(RC.guidePoint(g, i / 60), now); } }
  return { mm, now };
}
// 現工程のガイドを now(ms) 刻みでなぞる。戻り値は { stalledSeen, done }
function trace(mm, now, dt) {
  const g = mm.guide(); let c = false;
  for (let i = 0; i <= 80 && !c; i++) { now += dt; c = mm.input(RC.guidePoint(g, i / 80), now); }
  return { done: c, now };
}

t('HEAD・GUT は骨の位置を持つ', () => { assert.deepStrictEqual(STG('HEAD').bones, [0.5]); assert.deepStrictEqual(STG('GUT').bones, [0.12]); });
t('HEAD: ガイドをなぞると完了し GUT へ進む', () => {
  const { mm } = advanceTo('HEAD'); assert.strictEqual(mm.progressOf('HEAD'), 0);
  const r = trace(mm, 10000, 200); assert.ok(r.done); assert.strictEqual(mm.id(), 'GUT'); assert.strictEqual(mm.progressOf('HEAD'), 1);
});
t('骨で進捗が止まり、停止時間を過ぎると再開する', () => {
  const { mm, now } = advanceTo('HEAD'); const g = mm.guide();
  mm.input(RC.guidePoint(g, 0.1), now + 1);
  let tt = now + 1, hit = false;
  for (let i = 1; i <= 40 && !hit; i++) { tt += 10; mm.input(RC.guidePoint(g, 0.1 + i * 0.02), tt); hit = mm.boneCount === 1; }
  assert.ok(hit); assert.strictEqual(mm.progress, 0.5); assert.ok(mm.stalled(tt + State.BONE_STALL_MS - 1));
  mm.input(RC.guidePoint(g, 0.6), tt + State.BONE_STALL_MS - 1); assert.strictEqual(mm.progress, 0.5);
  mm.input(RC.guidePoint(g, 0.6), tt + State.BONE_STALL_MS + 1); assert.ok(mm.progress > 0.5);
});
t('骨は一度だけ（工程内）', () => {
  const { mm, now } = advanceTo('GUT'); const c0 = mm.boneCount; trace(mm, now, 300); assert.strictEqual(mm.boneCount - c0, 1);
});
t('ガイドから外れると進まない（GUT）', () => {
  const { mm, now } = advanceTo('GUT'); const g = mm.guide();
  mm.input([g[0][0], g[0][1] + 0.2], now + 10); mm.input([0.6, g[0][1] + 0.2], now + 20); assert.strictEqual(mm.progress, 0);
});
t('一気にワープしても骨を飛ばさない', () => {
  const { mm, now } = advanceTo('GUT'); const g = mm.guide(); const c0 = mm.boneCount;
  mm.input(RC.guidePoint(g, 0.1), now + 1); mm.input(RC.guidePoint(g, 0.25), now + 2);
  assert.strictEqual(mm.boneCount - c0, 1); assert.ok(mm.progress <= 0.2);
});
t('戻っても進捗は減らない', () => {
  const { mm, now } = advanceTo('GUT'); const g = mm.guide();
  for (let i = 0; i <= 10; i++) mm.input(RC.guidePoint(g, 0.3 * i / 10), now + i * 400);
  const p = mm.progress; mm.input(RC.guidePoint(g, 0.05), now + 9000); assert.strictEqual(mm.progress, p);
});
t('now 省略時は停止しない（従来互換）', () => {
  const { mm } = advanceTo('HEAD'); const g = mm.guide();
  for (let i = 0; i <= 30; i++) mm.input(RC.guidePoint(g, i / 30)); assert.strictEqual(mm.stalled(0), false); assert.strictEqual(mm.id(), 'GUT');
});
t('HEAD → GUT → FILLET の順で進む', () => {
  const { mm, now } = advanceTo('HEAD'); const r = trace(mm, now, 200); assert.strictEqual(mm.id(), 'GUT');
  assert.ok(trace(mm, r.now, 200).done); assert.strictEqual(mm.id(), 'FILLET'); assert.strictEqual(mm.progressOf('GUT'), 1); assert.strictEqual(mm.progressOf('FILLET'), 0);
});
t('regions: 頭側と胴側に分かれる', () => {
  const r = RC.regions(STG('HEAD').guide, 640, 400);
  assert.ok(r.head.some(p => p[0] === 0) && r.body.some(p => p[0] === 640));
});
t('切り口は 4 魚種とも魚体の内側に出る', () => {
  const L = 512, layout = { L, cx: 320, cy: 200 };
  for (const id of FISH_ORDER) assert.ok(RC.insidePoints(STG('HEAD').guide, FISH[id], layout, 640, 400, 0, 1, 80).length > 4, id);
});
t('描画: 頭落とし・腹開きが 4 魚種とも例外なく描ける', () => {
  const layout = { L: 512, cx: 320, cy: 200 };
  for (const id of FISH_ORDER) for (const [hp, gp] of [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1]]) {
    const c = fakeCtx();
    RC.drawHeadStage(c, STG('HEAD').guide, FISH[id], layout, 640, 400, hp, 0.2, () => { c.calls.n++; }, false);
    RC.drawGutStage(c, STG('GUT').guide, FISH[id], layout, 640, 400, gp, 0.3, false);
    if (hp === 1) assert.ok(c.calls.n > 10, id);
  }
});
t('腹: 完了すると内臓が描かれる（描画量が増える）', () => {
  const layout = { L: 512, cx: 320, cy: 200 }, a = fakeCtx(), b = fakeCtx();
  RC.drawGutStage(a, STG('GUT').guide, FISH.aji, layout, 640, 400, 0.5, 0, false);
  RC.drawGutStage(b, STG('GUT').guide, FISH.aji, layout, 640, 400, 1, 1, false);
  assert.ok(b.calls.n > a.calls.n);
});
console.log(`cut(S5): ${n} tests passed`);
}

// ---- S6: 三枚おろし・皮引き ----
{
const Section = require('./js/section.js');
const Fillet = require('./js/fillet.js');
const RF = require('./js/render-fillet.js');
const { FISH, FISH_ORDER } = require('./js/fish-data.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('PASS', name); }

function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
t('断面: 4魚種すべてにプリセットがある', () => {
  assert.deepStrictEqual(Section.IDS.slice().sort(), ['aji', 'saba', 'salmon', 'tai']);
});
t('断面: 同じ入力なら同じ色（決定的）', () => {
  assert.deepStrictEqual(Section.colorAt('tai', 0.3, 0.4, 5), Section.colorAt('tai', 0.3, 0.4, 5));
});
Section.IDS.forEach(function (id) {
  t('断面: ' + id + ' は単色ベタ塗りではなくグラデーション（脂と血合いの差）', () => {
    var cols = [];
    for (var i = 0; i <= 20; i++) cols.push(Section.colorAt(id, 0.5, i / 20, 1));
    var maxD = 0, steps = 0;
    for (var a = 0; a < cols.length; a++) for (var b = a + 1; b < cols.length; b++) maxD = Math.max(maxD, dist(cols[a], cols[b]));
    assert(maxD > 60, id + ' の色差が小さい: ' + maxD);
    for (var k = 1; k < cols.length; k++) if (dist(cols[k], cols[k - 1]) > 2) steps++;
    assert(steps >= 12, id + ' の色変化が少ない');
    // ノイズで長さ方向にも揺れる
    var diff = 0;
    for (var x = 0; x < 20; x++) diff += dist(Section.colorAt(id, x / 20, 0.5, 1), Section.colorAt(id, (x + 1) / 20, 0.5, 1));
    assert(diff > 20, id + ' に長さ方向の揺らぎがない');
  });
});
t('断面: 魚種ごとに色味が違う（鯛は淡く、サバ・アジは赤身が濃い）', () => {
  function mean(id) { var s = [0, 0, 0], c = 0; for (var i = 0; i < 40; i++) { var q = Section.colorAt(id, i / 40, 0.5, 2); s[0] += q[0]; s[1] += q[1]; s[2] += q[2]; c++; } return s.map(function (v) { return v / c; }); }
  var tai = mean('tai'), saba = mean('saba'), sal = mean('salmon');
  assert(tai[1] > saba[1] + 20, '鯛はサバより白っぽい');
  assert(sal[0] - sal[2] > tai[0] - tai[2] + 30, 'サーモンは橙が強い');
  var chiai = Section.colorAt('saba', 0.5, 0.80, 2); // 血合い
  assert(chiai[0] > chiai[1] + 60, 'サバの血合いは赤い');
});
t('断面: 色は 0〜255 の整数', () => {
  Section.IDS.forEach(function (id) {
    for (var i = 0; i < 50; i++) Section.colorAt(id, Math.random(), Math.random(), i).forEach(function (v) { assert(Number.isInteger(v) && v >= 0 && v <= 255); });
  });
});
t('断面: paint が全セルを塗る', () => {
  var calls = 0, ctx = { fillRect() { calls++; }, set fillStyle(v) { assert(/^rgb\(/.test(v)); } };
  Section.paint(ctx, 'aji', 0, 0, 30, 12, 1, 3);
  assert.strictEqual(calls, 40);
});

// ---- S6: 身のバネ物理 ----
t('身: 切る前は動かない', () => {
  var f = Fillet.create(); f.step(0.1); assert.strictEqual(f.open, 0); assert(!f.isOpen());
});
t('身: ゆっくり開く（途中経過がある）', () => {
  var f = Fillet.create(); f.cut();
  for (var i = 0; i < 30; i++) f.step(1 / 60);
  assert(f.open > 0.02 && f.open < 0.5, '0.5秒時点の開き: ' + f.open);
  assert.strictEqual(f.state, 'opening');
});
t('身: 開き終わりにぷるっと揺れ、やがて収まる', () => {
  var f = Fillet.create(); f.cut();
  var t0 = 0;
  while (f.state !== 'open' && t0 < 600) { f.step(1 / 60); t0++; }
  assert.strictEqual(f.state, 'open');
  var w0 = f.wobble(), crossed = 0, prev = f.y[f.y.length - 1] - 1;
  assert(w0 > 0.3, '揺れが小さい: ' + w0);
  for (var i = 0; i < 90; i++) { f.step(1 / 60); var cur = f.y[f.y.length - 1] - 1; if (cur * prev < 0) crossed++; prev = cur; }
  assert(crossed >= 2, '往復して揺れていない: ' + crossed);
  for (var j = 0; j < 60 * 12; j++) f.step(1 / 60);
  assert(f.wobble() < 0.02, '揺れが収まらない: ' + f.wobble());
  assert(Math.abs(f.y[f.y.length - 1] - 1) < 0.02);
});
t('身: 数値が発散しない（大きな dt でも）', () => {
  var f = Fillet.create(); f.cut();
  for (var i = 0; i < 2000; i++) f.step(0.5);
  f.y.forEach(function (v) { assert(isFinite(v) && Math.abs(v) < 3); });
});
t('皮引き: 進捗に応じて皮が剥がれる（単調）', () => {
  assert.strictEqual(Fillet.skinPeeled(0), 0);
  assert.strictEqual(Fillet.skinPeeled(1), 1);
  assert(Fillet.skinPeeled(0.3) < Fillet.skinPeeled(0.6));
  assert.strictEqual(Fillet.skinPeeled(2), 1);
});

function fakeCtx6() {
  const calls = { n: 0 }, grad = { addColorStop() {} };
  return new Proxy({ calls }, { get(o, k) { if (k in o) return o[k]; if (k === 'createLinearGradient') return () => grad; return () => { calls.n++; }; }, set() { return true; } });
}
t('描画: 三枚おろし・皮引きが 4 魚種とも例外なく描け、開くと描画量が増える', () => {
  const layout = { L: 512, cx: 320, cy: 200, w: 640, h: 400 }, G = State.STAGES[3].guide;
  FISH_ORDER.forEach(id => {
    const f = Fillet.create(), a = fakeCtx6(), b = fakeCtx6(), c = fakeCtx6();
    RF.drawFilletStage(a, G, FISH[id], layout, 0.5, 0, f);
    f.cut(); for (let i = 0; i < 200; i++) f.step(1 / 60);
    RF.drawFilletStage(b, G, FISH[id], layout, 1, 0, f);
    RF.drawFilletStage(c, G, FISH[id], layout, 1, 0.5, f);
    assert.ok(b.calls.n > 100, id); assert.ok(c.calls.n > 100, id);
  });
});
t('音: puru がある', () => { assert.strictEqual(typeof require('./js/audio.js').create({}).puru, 'function'); });
console.log(`fillet(S6): ${n} tests passed`);
}

// ---- S7: 切り分け・盛り付け ----
{
const PL = require('./js/plate.js');
let n = 0;
function t(name, fn) { fn(); n++; console.log('PASS', name); }
const mid = (PL.BLOCK.top + PL.BLOCK.bottom) / 2;

t('strokeCutX: 縦に横切ると x を返す', () => assert.equal(PL.strokeCutX({ x: 300, y: 150 }, { x: 300, y: 420 }), 300));
t('strokeCutX: 斜めなら中央高さの x', () => assert.ok(Math.abs(PL.strokeCutX({ x: 280, y: mid - 100 }, { x: 320, y: mid + 100 }) - 300) < 1e-9));
t('strokeCutX: 短いストロークは null', () => assert.equal(PL.strokeCutX({ x: 300, y: 280 }, { x: 300, y: 300 }), null));
t('strokeCutX: 横切らなければ null', () => assert.equal(PL.strokeCutX({ x: 300, y: 100 }, { x: 300, y: 200 }), null));
t('strokeCutX: 横向きは null', () => assert.equal(PL.strokeCutX({ x: 100, y: 150 }, { x: 400, y: 300 }), null));
t('strokeCutX: 引数なしは null', () => assert.equal(PL.strokeCutX(null, null), null));
t('addCut: 追加して昇順', () => assert.deepEqual(PL.addCut(PL.addCut([], 400), 300), [300, 400]));
t('addCut: 端は拒否', () => assert.equal(PL.addCut([], PL.BLOCK.left + 5), null));
t('addCut: ブロック外は拒否', () => assert.equal(PL.addCut([], 900), null));
t('addCut: 近すぎる切れ目は拒否', () => assert.equal(PL.addCut([400], 410), null));
t('addCut: NaN は拒否', () => assert.equal(PL.addCut([], NaN), null));
t('pieceWidths: 合計はブロック幅', () => {
  const w = PL.pieceWidths([300, 450]);
  assert.equal(w.length, 3); assert.equal(w.reduce((a, b) => a + b), PL.BLOCK.right - PL.BLOCK.left);
});
t('autoCuts(8): 7本・8切れ・等幅', () => {
  const c = PL.autoCuts(8); assert.equal(c.length, 7);
  const w = PL.pieceWidths(c); assert.ok(w.every(v => Math.abs(v - 75) < 1e-9));
});
t('autoCuts: 範囲外は丸める', () => { assert.equal(PL.autoCuts(100).length, 15); assert.equal(PL.autoCuts(0).length, 1); });
t('canFinishSlice: 4切れでは不可、5切れで可', () => {
  assert.equal(PL.canFinishSlice(PL.autoCuts(4)), false); assert.equal(PL.canFinishSlice(PL.autoCuts(5)), true);
});
t('evenness: 等幅は 1', () => assert.equal(PL.evenness([50, 50, 50]), 1));
t('evenness: ばらつくと下がる', () => assert.ok(PL.evenness([20, 100, 40]) < 0.5));
t('evenness: 1切れは 0', () => assert.equal(PL.evenness([100]), 0));
t('Plate: W/H が export されている（キャンバスサイズ）', () => { assert.equal(PL.W, 960); assert.equal(PL.H, 640); });
t('onPlate: 中心は内、遠くは外', () => { assert.equal(PL.onPlate(480, 300), true); assert.equal(PL.onPlate(20, 20), false); });
t('clampToPlate: 外の点は皿の内側へ', () => {
  const p = PL.clampToPlate(900, 300); assert.ok(PL.onPlate(p.x, p.y, 0.89));
});
t('clampToPlate: 内側の点は変わらない', () => assert.deepEqual(PL.clampToPlate(480, 300), { x: 480, y: 300 }));
t('makeItems: 刺身＋ツマ1・大葉2・レモン1', () => {
  const it = PL.makeItems([60, 60, 60]);
  assert.equal(it.length, 7); assert.equal(it.filter(i => i.type === 'ooba').length, 2);
});
t('canFinishPlate: 全部のせるまで不可', () => {
  const it = PL.makeItems([60, 60, 60, 60, 60]); assert.equal(PL.canFinishPlate(it), false);
  it.forEach(i => { i.placed = true; }); assert.equal(PL.canFinishPlate(it), true);
  it.find(i => i.type === 'lemon').placed = false; assert.equal(PL.canFinishPlate(it), false);
});
function perfect() {
  const it = PL.makeItems([70, 70, 70, 70, 70, 70]);
  it.filter(i => i.type === 'sashimi').forEach((s, k) => { s.placed = true; s.x = 400 + k * 28; s.y = 320; });
  const ts = it.find(i => i.type === 'tsuma'); ts.placed = true; ts.x = 480; ts.y = 230;
  it.filter(i => i.type === 'ooba').forEach((o, k) => { o.placed = true; o.x = 420 + k * 120; o.y = 260; });
  const lm = it.find(i => i.type === 'lemon'); lm.placed = true; lm.x = 700; lm.y = 360;
  return it;
}
t('platingScore: 理想の盛り付けは高得点', () => assert.ok(PL.platingScore(perfect(), 1) >= 85));
t('platingScore: 何も置かなければ低い', () => assert.ok(PL.platingScore(PL.makeItems([60, 60, 60, 60, 60]), 1) < 20));
t('platingScore: 0..100 に収まる', () => { const s = PL.platingScore(perfect(), 5); assert.ok(s >= 0 && s <= 100); });
t('platingScore: 刺身なしは 0', () => assert.equal(PL.platingScore([], 1), 0));
t('platingScore: ツマが手前だと下がる', () => {
  const a = perfect(), b = perfect(); b.find(i => i.type === 'tsuma').y = 400;
  assert.ok(PL.platingScore(b, 1) < PL.platingScore(a, 1));
});
t('grade: 境界', () => {
  assert.equal(PL.grade(85).rank, 'S'); assert.equal(PL.grade(70).rank, 'A'); assert.equal(PL.grade(50).rank, 'B'); assert.equal(PL.grade(10).rank, 'C');
});
t('trayLayout: 未配置のみ・幅内に収まる', () => {
  const it = PL.makeItems(Array(10).fill(70)); it[0].placed = true;
  const m = PL.trayLayout(it); assert.equal(m.size, it.length - 1);
  for (const p of m.values()) assert.ok(p.x > 0 && p.x < PL.W);
});
t('hitItem: 手前（後ろの要素）を優先', () => {
  const it = PL.makeItems([60]); it[0].x = 100; it[0].y = 100; it[1].x = 100; it[1].y = 100;
  assert.equal(PL.hitItem(it, 100, 100).id, it[1].id); assert.equal(PL.hitItem(it, 800, 600), null);
});
t('captureFilename: 形式', () => assert.equal(PL.captureFilename(new Date(2026, 11, 3, 4, 5)), 'sashimi-20261203-0405.png'));

function fakeCtx7() {
  const calls = { n: 0 }, grad = { addColorStop() {} };
  return new Proxy({ calls }, { get(o, k) { if (k in o) return o[k]; if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad; return () => { calls.n++; }; }, set() { return true; } });
}

t('描画: 切り分け・盛り付け・完成が 4 魚種とも例外なく描ける', () => {
  const RP = require('./js/render-plate.js'), FD = require('./js/fish-data.js');
  FD.FISH_ORDER.forEach(id => {
    const spec = FD.FISH[id], cuts = PL.autoCuts(8), items = perfect();
    const a = fakeCtx7(), b = fakeCtx7(), c = fakeCtx7();
    RP.drawSliceStage(a, { cuts, spread: 1, stroke: { p0: { x: 300, y: 150 }, p1: { x: 300, y: 420 } }, spec });
    RP.drawPlateStage(b, { items, drag: null, spec });
    RP.drawResult(c, { items, spec, result: { score: 90, grade: PL.grade(90) }, k: 1, sparkle: true, time: 0 });
    assert.ok(a.calls.n > 50, id); assert.ok(b.calls.n > 50, id); assert.ok(c.calls.n > 50, id);
  });
});
t('音: 盛り付けの音（pick/reject/place/done）がある', () => {
  const a = require('./js/audio.js').create({});
  ['pick', 'reject', 'place', 'done'].forEach(k => assert.strictEqual(typeof a[k], 'function'));
});
t('状態機械: SLICE・PLATE は main の工程順どおり', () => {
  assert.deepStrictEqual(State.STAGES.slice(-2).map(s => s.id), ['SLICE', 'PLATE']);
});
console.log(`plate(S7): ${n} tests passed`);
}

{
const Finish = require('./js/finish.js');
const FS = require('./js/settings.js');
let n8 = 0;
const t8 = (name, f) => { f(); n8++; };
t8('finish: 骨沿いに切れば残りは少なく、外れるほど増える', () => {
  const guide = [[0.28, 0.5], [0.9, 0.5]];
  const a = Finish.createTracker(guide), b = Finish.createTracker(guide);
  for (let i = 1; i <= 10; i++) { a.add([0.28 + i * 0.06, 0.5], (i - 1) / 10, i / 10); b.add([0.28 + i * 0.06, 0.55], (i - 1) / 10, i / 10); }
  assert.strictEqual(a.percent(), Finish.BASE_PCT);
  assert.ok(b.percent() > a.percent() && b.percent() <= Finish.MAX_PCT);
  assert.strictEqual(Finish.createTracker(guide).percent(), Finish.BASE_PCT);
});
t8('finish: 表示は「骨に残った身 n%」で点数を含まない', () => {
  assert.strictEqual(Finish.leftoverText(7), '骨に残った身 7%');
  assert.ok(!/点|位/.test(Finish.leftoverText(7)));
});
t8('finish: 跳ねる間隔は10〜25秒、跳ねは一瞬', () => {
  assert.strictEqual(Finish.nextJumpDelay(0), 10); assert.strictEqual(Finish.nextJumpDelay(1), 25);
  assert.ok(Finish.nextJumpDelay(0.5) > 10 && Finish.nextJumpDelay(0.5) < 25);
  assert.strictEqual(Finish.jumpHeight(-1), 0); assert.strictEqual(Finish.jumpHeight(1), 0);
  assert.ok(Finish.jumpHeight(Finish.JUMP_DUR / 2) > 0.99);
  assert.ok(Finish.isFresh('SCALE') && !Finish.isFresh('SKIN') && !Finish.isFresh('PLATE'));
});
t8('settings: 最後に選んだ魚を保存・不正値は無視', () => {
  const mem = {}, st = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  assert.strictEqual(FS.loadFish(st), null);
  FS.saveFish(st, 'tai'); assert.strictEqual(FS.loadFish(st), 'tai');
  mem[FS.FISH_KEY] = '<x>'; assert.strictEqual(FS.loadFish(st), null);
  assert.strictEqual(FS.loadFish(null), null);
});
console.log(`finish(S8): ${n8} tests passed`);
}

console.log('all tests passed');
