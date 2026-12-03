// 振動（navigator.vibrate）と canvas の微振動（translate）。
// iOS Safari は vibrate 非対応のため、画面の微振動だけが働く。
(function (root) {
  'use strict';
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // dist: 移動距離(px)。maxDist で 1 に正規化。
  function norm(dist, maxDist) { return clamp((+dist || 0) / (maxDist || 100), 0, 1); }
  function vibrateMs(dist, maxDist) { return Math.round(5 + norm(dist, maxDist) * 25); }   // 5〜30ms
  function shakeAmp(dist, maxDist) { return +(0.5 + norm(dist, maxDist) * 3.5).toFixed(2); } // 0.5〜4px

  function create(opts) {
    opts = opts || {};
    var nav = opts.navigator || (typeof navigator !== 'undefined' ? navigator : null);
    var maxDist = opts.maxDist || 100;
    var state = { haptics: opts.haptics !== false };
    var shake = { t: 0, dur: 0, amp: 0 };

    function canVibrate() { return !!(nav && typeof nav.vibrate === 'function'); }

    // 進むたびに呼ぶ。戻り値は発生させた内容（テスト・確認用）。
    function pulse(dist) {
      if (!state.haptics) return null;
      var ms = vibrateMs(dist, maxDist), amp = shakeAmp(dist, maxDist);
      var vibrated = false;
      if (canVibrate()) { try { vibrated = !!nav.vibrate(ms); } catch (e) {} }
      shake.amp = Math.max(shake.amp * 0.5, amp); shake.dur = 120; shake.t = 0;
      return { ms: ms, amp: amp, vibrated: vibrated };
    }
    // フレームごとに dt(ms) を渡す。描画前に ctx.translate(o.x, o.y) する。
    function update(dt) {
      if (!state.haptics || shake.t >= shake.dur) { shake.amp = 0; return { x: 0, y: 0 }; }
      shake.t += dt;
      if (shake.t >= shake.dur) { shake.amp = 0; return { x: 0, y: 0 }; }
      var k = 1 - clamp(shake.t / shake.dur, 0, 1), a = shake.amp * k;
      return { x: (Math.random() * 2 - 1) * a, y: (Math.random() * 2 - 1) * a };
    }
    function apply(ctx2d, dt) {
      var o = update(dt);
      if (o.x || o.y) ctx2d.translate(o.x, o.y);
      return o;
    }
    function setEnabled(on) { state.haptics = !!on; if (!on) { shake.amp = 0; shake.dur = 0; } }

    return {
      pulse: pulse, update: update, apply: apply, setEnabled: setEnabled,
      canVibrate: canVibrate,
      get state() { return state; }
    };
  }

  var api = { create: create, vibrateMs: vibrateMs, shakeAmp: shakeAmp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FishHaptics = api;
})(typeof window !== 'undefined' ? window : this);
