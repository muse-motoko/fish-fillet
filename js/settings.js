// 設定（音・振動・水音）を localStorage に保存する。
(function (root) {
  'use strict';
  var KEY = 'fish-fillet:settings';
  var DEFAULTS = { sound: true, haptics: true, water: false };

  function load(storage) {
    var s = Object.assign({}, DEFAULTS);
    try {
      var raw = storage && storage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        Object.keys(DEFAULTS).forEach(function (k) {
          if (typeof o[k] === 'boolean') s[k] = o[k];
        });
      }
    } catch (e) { /* 壊れた値は既定に戻す */ }
    return s;
  }
  function save(storage, s) {
    try { if (storage) storage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 保存不可でも動作継続 */ }
  }
  // 最後に選んだ魚種（設定とは別キー）
  var FISH_KEY = 'fish-fillet:fish';
  function loadFish(storage) {
    try { var v = storage && storage.getItem(FISH_KEY); return typeof v === 'string' && /^[a-z]{1,16}$/.test(v) ? v : null; } catch (e) { return null; }
  }
  function saveFish(storage, id) { try { if (storage) storage.setItem(FISH_KEY, id); } catch (e) { /* 保存不可でも動作継続 */ } }
  var api = { KEY: KEY, FISH_KEY: FISH_KEY, loadFish: loadFish, saveFish: saveFish, DEFAULTS: DEFAULTS, load: load, save: save };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FishSettings = api;
})(typeof window !== 'undefined' ? window : this);
