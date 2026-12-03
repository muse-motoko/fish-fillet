// WebAudio 合成のみ（外部ファイルなし）。AudioContext は最初のタップで init() する。
(function (root) {
  'use strict';
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // speed: 0..1 に正規化した速度。速いほど高音・大音量。
  function scaleParams(speed) {
    var s = clamp(+speed || 0, 0, 1);
    return { freq: 3000 + s * 4000, gain: 0.05 + s * 0.25 };
  }
  // amount: 0..1（移動距離の正規化）
  function cutParams(amount) {
    var a = clamp(+amount || 0, 0, 1);
    return { gain: 0.15 + a * 0.35, sine: 110 - a * 30, dur: 0.08 + a * 0.1 };
  }

  function create(opts) {
    opts = opts || {};
    var Ctor = opts.AudioContext || (root.AudioContext || root.webkitAudioContext);
    var ctx = null, master = null, noiseBuf = null;
    var state = { sound: opts.sound !== false, water: !!opts.water };
    var waterNodes = null;

    function init() {
      if (ctx) { if (ctx.state === 'suspended' && ctx.resume) ctx.resume(); return true; }
      if (!Ctor) return false;
      try {
        ctx = new Ctor();
        master = ctx.createGain();
        master.gain.value = 0.8;
        master.connect(ctx.destination);
        var len = ctx.sampleRate;
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        if (ctx.resume) ctx.resume();
        syncWater();
        return true;
      } catch (e) { ctx = null; return false; }
    }
    function ready() { return !!ctx && state.sound; }
    function noiseSrc(loop) {
      var n = ctx.createBufferSource();
      n.buffer = noiseBuf; n.loop = !!loop;
      return n;
    }
    function env(g, t, peak, dur) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }

    // うろこ：ハイパスノイズの短いバースト
    function scale(speed) {
      if (!ready()) return false;
      var p = scaleParams(speed), t = ctx.currentTime;
      var n = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'highpass'; f.frequency.value = p.freq;
      env(g, t, p.gain, 0.05);
      n.connect(f); f.connect(g); g.connect(master);
      n.start(t, Math.random() * 0.5); n.stop(t + 0.06);
      return true;
    }
    // 身：ノイズ＋低音サインの「ザクッ」
    function cut(amount) {
      if (!ready()) return false;
      var p = cutParams(amount), t = ctx.currentTime;
      var n = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 1200; f.Q.value = 0.8;
      env(g, t, p.gain, p.dur);
      n.connect(f); f.connect(g); g.connect(master);
      n.start(t, Math.random() * 0.5); n.stop(t + p.dur + 0.02);
      var o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(p.sine * 1.6, t);
      o.frequency.exponentialRampToValueAtTime(p.sine, t + p.dur);
      env(og, t, p.gain * 1.2, p.dur + 0.04);
      o.connect(og); og.connect(master);
      o.start(t); o.stop(t + p.dur + 0.06);
      return true;
    }
    // 骨：短い共鳴フィルタの「カチッ」
    function bone() {
      if (!ready()) return false;
      var t = ctx.currentTime;
      var n = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 18;
      env(g, t, 0.6, 0.06);
      n.connect(f); f.connect(g); g.connect(master);
      n.start(t, Math.random() * 0.5); n.stop(t + 0.08);
      return true;
    }

    // ぷるっ：低めのサインが揺れながら下がる短い音
    function puru() {
      if (!ready()) return false;
      var t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.35);
      lfo.frequency.value = 22; lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency);
      env(g, t, 0.35, 0.38);
      o.connect(g); g.connect(master);
      o.start(t); lfo.start(t); o.stop(t + 0.4); lfo.stop(t + 0.4);
      return true;
    }

    // 盛り付けの音（S7）。短いサイン／矩形波のトーンと軽いノイズ
    function tone(freq, dur, peak, type, delay) {
      if (!ready()) return false;
      var t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      env(g, t, peak, dur); o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.03);
      return true;
    }
    function pick() { return tone(660, 0.05, 0.12); }
    function reject() { return tone(180, 0.15, 0.2, 'square'); }
    function place() {
      if (!tone(220, 0.1, 0.3)) return false;
      var t = ctx.currentTime, n = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1;
      env(g, t, 0.15, 0.05); n.connect(f); f.connect(g); g.connect(master);
      n.start(t, Math.random() * 0.5); n.stop(t + 0.07);
      return true;
    }
    function done() { return [660, 830, 990, 1320].map(function (f, i) { return tone(f, 0.5, 0.25, 'sine', i * 0.11); })[0]; }

    // 水音：ローパスノイズをゆっくり揺らす（既定OFF）
    function startWater() {
      if (waterNodes || !ctx) return;
      var n = noiseSrc(true), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0.08;
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 0.3; lg.gain.value = 250;
      lfo.connect(lg); lg.connect(f.frequency);
      n.connect(f); f.connect(g); g.connect(master);
      n.start(); lfo.start();
      waterNodes = { n: n, lfo: lfo, g: g };
    }
    function stopWater() {
      if (!waterNodes) return;
      try { waterNodes.n.stop(); waterNodes.lfo.stop(); } catch (e) {}
      waterNodes = null;
    }
    function syncWater() { if (ctx && state.sound && state.water) startWater(); else stopWater(); }

    function setSound(on) { state.sound = !!on; syncWater(); }
    function setWater(on) { state.water = !!on; syncWater(); }

    return {
      init: init, scale: scale, cut: cut, bone: bone, puru: puru,
      pick: pick, reject: reject, place: place, done: done,
      setSound: setSound, setWater: setWater,
      get state() { return state; },
      get ctx() { return ctx; }
    };
  }

  var api = { create: create, scaleParams: scaleParams, cutParams: cutParams };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FishAudio = api;
})(typeof window !== 'undefined' ? window : this);
