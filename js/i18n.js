'use strict';
// 表示言語（15 言語）。端末の言語で自動で選び、タイトル画面の「🌐」で切り替えもできる。
// ゲーム中の文章は日本語のまま書き、ほかの言語は js/lang/<言語>.js の翻訳表（日本語の文 → 訳）から引く。
// 数や名前が入る文は '{n}人' のように {名前} の形で書き、tr(文, { n: 3 }) で埋める（{N} はプレイヤー名）
// 訳が足りないかは node scripts/check-i18n.js で確かめる

// 選べる言語（タイトル画面の一覧の順）
const LANG_CODES = ['ja', 'en', 'es', 'pt', 'de', 'fr', 'it', 'ko', 'zh-TW', 'id', 'ru', 'vi', 'tr', 'th', 'ar'];
// 右から左に書く言語
const RTL_LANGS = ['ar'];

const I18N = (() => {
  const STORE_KEY = 'kenchiji_lang';
  const LANGS = window.LANGS || {};
  const ok = l => LANG_CODES.includes(l) && !!LANGS[l];

  // 端末の言語（ja-JP、pt-BR、zh-Hant-TW など）を、このゲームの言語に合わせる。合うものがなければ英語
  function fromDevice() {
    const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
    for (const raw of list) {
      const l = String(raw || '').toLowerCase();
      if (/^zh/.test(l)) return 'zh-TW';
      if (/^(in|id)\b/.test(l)) return 'id';
      const base = l.split(/[-_]/)[0];
      if (ok(base)) return base;
    }
    return 'en';
  }

  let saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch (e) { /* ignore */ }
  let lang = ok(saved) ? saved : fromDevice();

  function fill(s, p) {
    if (!p) return s;
    return s.replace(/\{(\w+)\}/g, (m, k) => (p[k] !== undefined ? p[k] : m));
  }

  // 日本語の文を表示言語に訳す（翻訳表にない文は英語、それもなければ日本語のまま）
  const has = (l, k) => !!LANGS[l] && Object.prototype.hasOwnProperty.call(LANGS[l].dict, k);
  function lookup(s) {
    if (lang === 'ja') return s;
    if (has(lang, s)) return LANGS[lang].dict[s];
    if (has('en', s)) return LANGS.en.dict[s];
    return s;
  }
  function tr(s, p) {
    if (s === null || s === undefined) return s;
    return fill(lookup(String(s)), p);
  }

  function ui(key) {
    const get = l => LANGS[l] && LANGS[l].ui[key];
    return get(lang) || get('en') || get('ja') || key;
  }

  function apply() {
    const de = document.documentElement;
    de.lang = lang;
    de.dir = RTL_LANGS.includes(lang) ? 'rtl' : 'ltr';
    document.title = ui('doc.title');
    document.querySelectorAll('[data-i18n]').forEach(el => { el.innerHTML = ui(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-href]').forEach(el => { el.href = ui(el.dataset.i18nHref); });
  }

  function set(l) {
    if (!ok(l) || l === lang) return;
    lang = l;
    try { localStorage.setItem(STORE_KEY, l); } catch (e) { /* ignore */ }
    apply();
  }

  // データ表の項目（地区名など）を、読むたびに表示言語へ訳すようにする。
  // prefix を付けると、同じ日本語でも '看板:商工会議所' のような別の訳を先に探す（屋根の看板用の短い訳など）
  function localize(obj, fields, prefix) {
    fields.forEach(f => {
      const ja = obj[f];
      const get = () => (prefix && lang !== 'ja' && (has(lang, prefix + ja) || has('en', prefix + ja)) ? lookup(prefix + ja) : tr(ja));
      Object.defineProperty(obj, f, { get, enumerable: true, configurable: true });
      Object.defineProperty(obj, f + 'Ja', { value: ja, enumerable: false });
    });
  }

  // 言語の名前（その言語での書き方）
  function name(l) { return (LANGS[l] && LANGS[l].name) || l; }

  return {
    get lang() { return lang; },
    get rtl() { return RTL_LANGS.includes(lang); },
    list: LANG_CODES.filter(l => LANGS[l]),
    tr, ui, apply, set, localize, name,
  };
})();

const tr = I18N.tr;

// 数の表示（言語ごとの桁区切り。数字はどの言語も 0〜9）
function fmtNum(n, opt) {
  const loc = I18N.lang === 'ar' ? 'en-US' : I18N.lang;
  try { return n.toLocaleString(loc, opt); } catch (e) { return n.toLocaleString('en-US', opt); }
}

// 資金（ゲーム内では万円単位）の表示。日本語以外は百万円単位（¥20M など）。short は状態ウィンドウ用の短い表記
function fmtMoney(m, short) {
  if (I18N.lang !== 'ja') return '¥' + fmtNum(m / 100, { maximumFractionDigits: 2 }) + 'M';
  return m.toLocaleString('ja-JP') + (short ? '万' : '万円');
}

// 名前などの並び（日本語・中国語は「、」、アラビア語は「،」、ほかは「, 」）
function listJoin(a) {
  const l = I18N.lang;
  return a.join(l === 'ja' || l === 'zh-TW' ? '、' : l === 'ar' ? '، ' : ', ');
}
