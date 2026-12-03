(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./geom.js'));
  else root.FishData = factory(root.Geom);
})(typeof self !== 'undefined' ? self : this, function (Geom) {
  var { profileY } = Geom;
// 魚種ごとの体型・色の定義。座標は「体長 = 1」の単位。頭が左（x=0）、尾びれの先が x=1。y は体軸が 0、上が負。

const FISH = {
  aji: {
    id: 'aji', name: 'アジ', desc: '細身の体。側線にそってゼイゴ（硬い鱗）が並ぶ。身は淡い赤身。',
    top:    [[0, 0.005], [0.025, -0.02], [0.1, -0.058], [0.26, -0.082], [0.45, -0.078], [0.65, -0.05], [0.8, -0.022], [0.86, -0.016]],
    bottom: [[0, 0.012], [0.03, 0.028], [0.12, 0.058], [0.3, 0.075], [0.48, 0.068], [0.66, 0.044], [0.8, 0.022], [0.86, 0.016]],
    tailX: 0.86,
    skin: [[0, '#3f5f6e'], [0.3, '#6f93a0'], [0.5, '#b9c9c4'], [0.62, '#d8ddcf'], [1, '#f3f1e6']],
    scale: { size: 0.012, hueBase: 190, hueSpread: 70, hueDrift: 40, sat: 70, light: 72, alpha: 0.5, mix: 0.55 },
    eye: { x: 0.07, y: -0.012, r: 0.017, iris: '#d9c98a' },
    mouth: { len: 0.05, drop: 0.012 },
    gillX: 0.19,
    pattern: 'scutes',
    fins: {
      dorsals: [{ x0: 0.3, x1: 0.46, h: 0.052, sweep: 0.04 }, { x0: 0.56, x1: 0.74, h: 0.03, sweep: 0.02 }],
      anals: [{ x0: 0.54, x1: 0.73, h: 0.032, sweep: 0.02 }],
      pelvic: { x: 0.27, len: 0.05 }, pectoral: { x: 0.2, y: 0.02, len: 0.075 },
      tail: { span: 0.09, fork: 0.045 },
      color: [200, 190, 150], alpha: 0.7,
    },
    flesh: ['#f1b9a8', '#e8a393', '#f4c9bb'],
    visH: 0.26,
  },
  saba: {
    id: 'saba', name: 'サバ', desc: '紡錘形の体。背に青緑の波模様、銀の腹。身は赤みの強い青魚の色。',
    top:    [[0, 0.0], [0.03, -0.022], [0.12, -0.062], [0.28, -0.088], [0.42, -0.092], [0.6, -0.068], [0.78, -0.03], [0.86, -0.016]],
    bottom: [[0, 0.012], [0.04, 0.03], [0.14, 0.06], [0.3, 0.088], [0.44, 0.09], [0.6, 0.066], [0.78, 0.03], [0.86, 0.016]],
    tailX: 0.86,
    skin: [[0, '#1f4b5c'], [0.28, '#2f7a86'], [0.45, '#8fb7b8'], [0.58, '#d6dcd8'], [1, '#f7f6ee']],
    scale: { size: 0.0075, hueBase: 170, hueSpread: 90, hueDrift: 60, sat: 80, light: 70, alpha: 0.4, mix: 0.5 },
    eye: { x: 0.075, y: -0.01, r: 0.0125, iris: '#e0d9b0' },
    mouth: { len: 0.055, drop: 0.014 },
    gillX: 0.2,
    pattern: 'waves',
    fins: {
      dorsals: [{ x0: 0.27, x1: 0.4, h: 0.05, sweep: 0.04 }, { x0: 0.52, x1: 0.62, h: 0.03, sweep: 0.02 }],
      anals: [{ x0: 0.55, x1: 0.66, h: 0.03, sweep: 0.02 }],
      pelvic: { x: 0.27, len: 0.045 }, pectoral: { x: 0.21, y: 0.025, len: 0.065 },
      tail: { span: 0.1, fork: 0.05 },
      color: [90, 140, 150], alpha: 0.7,
    },
    flesh: ['#c9565a', '#b84850', '#d6767a'],
    visH: 0.27,
  },
  tai: {
    id: 'tai', name: '鯛', desc: '背が高く、まるみのある体。全体に赤く、青い小斑点が散る。身は白〜淡ピンク。',
    top:    [[0, 0.02], [0.03, -0.02], [0.08, -0.075], [0.18, -0.145], [0.3, -0.17], [0.46, -0.15], [0.64, -0.095], [0.78, -0.045], [0.84, -0.03]],
    bottom: [[0, 0.035], [0.04, 0.06], [0.12, 0.105], [0.26, 0.14], [0.4, 0.14], [0.56, 0.11], [0.72, 0.065], [0.84, 0.032]],
    tailX: 0.84,
    skin: [[0, '#b42a33'], [0.35, '#d9525a'], [0.6, '#eb8d88'], [0.85, '#f6c7be'], [1, '#fbe8e0']],
    scale: { size: 0.03, hueBase: 340, hueSpread: 80, hueDrift: 50, sat: 75, light: 74, alpha: 0.55, mix: 0.6 },
    eye: { x: 0.088, y: -0.03, r: 0.013, iris: '#e8d27a' },
    mouth: { len: 0.045, drop: 0.014 },
    gillX: 0.22,
    pattern: 'bluespots',
    fins: {
      dorsals: [{ x0: 0.2, x1: 0.62, h: 0.075, sweep: 0.12 }],
      anals: [{ x0: 0.5, x1: 0.68, h: 0.05, sweep: 0.04 }],
      pelvic: { x: 0.27, len: 0.08 }, pectoral: { x: 0.22, y: 0.04, len: 0.11 },
      tail: { span: 0.15, fork: 0.045 },
      color: [220, 70, 80], alpha: 0.75,
    },
    flesh: ['#fbefe9', '#f6d9d2', '#fdf6f1'],
    visH: 0.4,
  },
  salmon: {
    id: 'salmon', name: 'サーモン', desc: '長い楕円の体で、銀色の皮。身は鮮やかな橙に、白い脂の筋が走る。',
    top:    [[0, 0.0], [0.03, -0.03], [0.12, -0.075], [0.3, -0.098], [0.5, -0.098], [0.7, -0.065], [0.86, -0.03], [0.9, -0.022]],
    bottom: [[0, 0.015], [0.04, 0.04], [0.14, 0.075], [0.32, 0.1], [0.52, 0.098], [0.72, 0.066], [0.86, 0.032], [0.9, 0.022]],
    tailX: 0.9,
    skin: [[0, '#3c4f5e'], [0.3, '#8c9dab'], [0.5, '#d2d9de'], [0.7, '#e9edef'], [1, '#fafafa']],
    scale: { size: 0.014, hueBase: 200, hueSpread: 120, hueDrift: 30, sat: 60, light: 78, alpha: 0.5, mix: 0.65 },
    eye: { x: 0.07, y: -0.02, r: 0.011, iris: '#cfd2c0' },
    mouth: { len: 0.06, drop: 0.016 },
    gillX: 0.19,
    pattern: 'spots',
    fins: {
      dorsals: [{ x0: 0.38, x1: 0.5, h: 0.05, sweep: 0.03 }, { x0: 0.73, x1: 0.77, h: 0.016, sweep: 0.008 }],
      anals: [{ x0: 0.62, x1: 0.73, h: 0.036, sweep: 0.02 }],
      pelvic: { x: 0.5, len: 0.05 }, pectoral: { x: 0.21, y: 0.03, len: 0.07 },
      tail: { span: 0.1, fork: 0.02 },
      color: [120, 130, 140], alpha: 0.7,
    },
    flesh: ['#f77f3c', '#fcefe6', '#f2692a', '#fcefe6', '#f77f3c'],
    visH: 0.26,
  },
};

const FISH_ORDER = ['aji', 'saba', 'tai', 'salmon'];

const topY = (spec, x) => profileY(spec.top, x);
const bottomY = (spec, x) => profileY(spec.bottom, x);
const bodyHeightAt = (spec, x) => bottomY(spec, x) - topY(spec, x);
const maxBodyHeight = (spec) => { let m = 0; for (let x = 0; x <= spec.tailX; x += 0.01) m = Math.max(m, bodyHeightAt(spec, x)); return m; };
// 輪郭を含めた描画範囲の半高さ
const halfExtent = (spec) => Math.max(...spec.top.map(p => -p[1]), ...spec.bottom.map(p => p[1])) ;

// 切り身見本の CSS グラデーション
function fleshCss(spec) {
  const n = spec.flesh.length;
  const stops = spec.flesh.map((c, i) => `${c} ${Math.round(i / (n - 1) * 100)}%`).join(', ');
  return `linear-gradient(100deg, ${stops})`;
}
  return { FISH, FISH_ORDER, topY, bottomY, bodyHeightAt, maxBodyHeight, halfExtent, fleshCss };
});
