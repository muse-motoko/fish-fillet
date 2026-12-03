// 捌き工程の状態機械（ブラウザ・Node 両対応）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cut.js'));
  else root.State = factory(root.Cut);
})(typeof self !== 'undefined' ? self : this, function (Cut) {
  // ガイド線は 0〜1 の正規化座標（Canvas の幅・高さに対する比率）
  var STAGES = [
    { id: 'SCALE',  name: 'うろこ引き',   guide: [[0.85, 0.5], [0.15, 0.5]], hint: '包丁を右から左へドラッグして、うろこを取る' },
    { id: 'HEAD',   name: '頭を落とす',   guide: [[0.28, 0.2], [0.22, 0.8]], bones: [0.5], hint: 'エラの後ろを、上から下へドラッグして頭を落とす' }, // 背骨の位置で「カチッ」
    { id: 'GUT',    name: '腹・内臓',     guide: [[0.3, 0.6], [0.85, 0.6]], bones: [0.12], hint: 'お腹の線に沿って、左から右へドラッグして開く' }, // 胸の骨
    { id: 'FILLET', name: '三枚おろし',   guide: [[0.28, 0.5], [0.9, 0.5]], hint: '背骨の線に沿って、左から右へゆっくりドラッグ' },
    { id: 'SKIN',   name: '皮引き',       guide: [[0.15, 0.5], [0.85, 0.5]], hint: '皮と身の間を、左から右へドラッグして皮を引く' },
    { id: 'SLICE',  name: '切り分け',     guide: [[0.2, 0.3], [0.2, 0.7]], hint: '柵を上から下へドラッグして切る' },
    { id: 'PLATE',  name: '盛り付け',     guide: [[0.2, 0.7], [0.5, 0.4], [0.8, 0.7]], hint: '刺身などを皿へドラッグしてのせる' }
  ];

  var BONE_STALL_MS = 160; // 骨に当たって包丁が止まる時間

  function createMachine(stages) {
    stages = stages || STAGES;
    var m = { stages: stages, index: 0, progress: 0, bonesHit: [], stallUntil: 0, boneCount: 0 };
    m.current = function () { return m.index < stages.length ? stages[m.index] : null; };
    m.id = function () { var s = m.current(); return s ? s.id : 'DONE'; };
    m.name = function () { var s = m.current(); return s ? s.name : '完成'; };
    m.hint = function () { var s = m.current(); return s ? s.hint : ''; };
    m.guide = function () { var s = m.current(); return s ? s.guide : null; };
    m.done = function () { return m.index >= stages.length; };
    m.indexOf = function (id) { for (var i = 0; i < stages.length; i++) if (stages[i].id === id) return i; return -1; };
    // 工程 id の進捗（完了済みは 1、未着手は 0）
    m.progressOf = function (id) {
      var i = m.indexOf(id);
      return i < 0 || i > m.index ? 0 : (i < m.index ? 1 : m.progress);
    };
    // 骨に当たって止まっている間は true（now はミリ秒）
    m.stalled = function (now) { return now != null && now < m.stallUntil; };
    // 正規化座標の点を入力。工程が完了して次へ進んだら true。now(ms) を渡すと骨で一瞬止まる
    m.input = function (p, now) {
      var s = m.current();
      if (!s) return false;
      if (m.stalled(now)) return false;
      var prev = m.progress, np = Cut.advance(s.guide, prev, p), bones = s.bones || [];
      for (var i = 0; i < bones.length; i++) {
        if (m.bonesHit.indexOf(i) < 0 && prev < bones[i] && np >= bones[i]) {
          np = bones[i]; m.bonesHit.push(i); m.boneCount++;
          if (now != null) m.stallUntil = now + BONE_STALL_MS;
          break;
        }
      }
      m.progress = np;
      if (Cut.isComplete(m.progress)) { m.index++; m.progress = 0; m.bonesHit = []; return true; }
      return false;
    };
    // ストローク（ポインタを離す・新たに置く）の区切り。進捗は保持する
    return m;
  }

  return { STAGES: STAGES, BONE_STALL_MS: BONE_STALL_MS, createMachine: createMachine };
});
