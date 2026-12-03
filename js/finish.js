// 仕上がり評価（骨に残った身の面積）と、魚が跳ねる間隔（ブラウザ・Node 両対応）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cut.js'));
  else root.Finish = factory(root.Cut);
})(typeof self !== 'undefined' ? self : this, function (Cut) {
  var BASE_PCT = 2;      // どんなに上手でも骨に残る分
  var MAX_PCT = 30;      // 表示の上限
  var JUMP_MIN = 10, JUMP_MAX = 25; // 跳ねる間隔（秒）
  var JUMP_DUR = 0.28;   // 跳ねている時間（秒）

  // 三枚おろしの包丁が、骨（ガイド線）から離れて身の側を通った面積を数える。
  // 進んだ長さ × ガイドからの距離 を足し、許容帯の面積に対する比で割合にする。
  function createTracker(guide) {
    var len = Cut.polylineLength(guide);
    var tr = { guide: guide, area: 0, covered: 0 };
    // prev/next は進捗(0〜1)。進んだ分だけ面積に加える
    tr.add = function (p, prev, next) {
      var d = next - prev;
      if (!(d > 0)) return;
      tr.area += Cut.project(guide, p).dist * d * len;
      tr.covered += d;
    };
    tr.percent = function () {
      var band = Cut.TOLERANCE * len; // 許容帯を全長通ったときの面積
      var ratio = tr.covered > 0 ? Math.min(1, tr.area / (band * tr.covered)) : 0;
      return Math.round(Math.min(MAX_PCT, BASE_PCT + (MAX_PCT - BASE_PCT) * ratio));
    };
    return tr;
  }

  function leftoverText(pct) { return '骨に残った身 ' + pct + '%'; }

  // 次に跳ねるまでの秒数。rand は 0〜1
  function nextJumpDelay(rand) {
    var r = Math.max(0, Math.min(1, rand));
    return JUMP_MIN + (JUMP_MAX - JUMP_MIN) * r;
  }
  // 跳ねの高さ（0〜1）。age は跳ね始めからの秒数
  function jumpHeight(age) {
    if (age < 0 || age > JUMP_DUR) return 0;
    return Math.sin(Math.PI * age / JUMP_DUR);
  }
  // 新鮮な間＝三枚おろしで身を切り離す前
  function isFresh(stageId) { return stageId === 'SCALE' || stageId === 'HEAD' || stageId === 'GUT' || stageId === 'FILLET'; }

  return { BASE_PCT: BASE_PCT, MAX_PCT: MAX_PCT, JUMP_MIN: JUMP_MIN, JUMP_MAX: JUMP_MAX, JUMP_DUR: JUMP_DUR,
    createTracker: createTracker, leftoverText: leftoverText, nextJumpDelay: nextJumpDelay, jumpHeight: jumpHeight, isFresh: isFresh };
});
