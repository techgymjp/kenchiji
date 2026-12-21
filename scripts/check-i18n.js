// 各言語の翻訳表（js/lang/<言語>.js）に入っていない日本語の文を探す
//   node scripts/check-i18n.js               … 全言語の、訳がない文の一覧（なければ OK）
//   node scripts/check-i18n.js --json [言語] … 訳がない文を JSON で出す（翻訳作業用。言語を省くと en）
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
// i18n.js と js/lang/ は対象外
const FILES = ['map.js', 'ui.js', 'native.js', 'events.js', 'election.js', 'engine.js'];
const JA = /[ぁ-ヺ㐀-鿿]/;
// 日本語でだけ使う文（英語では別の処理で表示する）
const JA_ONLY = new Set(['午前', '午後', '時', '分', '万', '万円', '看板:']);

// 文字列リテラルとテンプレートの文字部分を取り出す（${...} の中も調べる）
function scan(src, out) {
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 2; continue; }
    if (c === "'" || c === '"') {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') { s += src[j] + src[j + 1]; j += 2; continue; }
        s += src[j++];
      }
      out.push(vm.runInNewContext(c + s + c));
      i = j + 1;
      continue;
    }
    if (c === '`') {
      let j = i + 1, s = '';
      while (j < src.length && src[j] !== '`') {
        if (src[j] === '\\') { s += src[j] + src[j + 1]; j += 2; continue; }
        if (src[j] === '$' && src[j + 1] === '{') {
          out.push(s); s = '';
          let d = 0, k = j + 1;
          for (; k < src.length; k++) {
            if (src[k] === '{') d++;
            else if (src[k] === '}' && --d === 0) break;
            else if (src[k] === "'" || src[k] === '"' || src[k] === '`') {
              // 式の中の文字列は飛ばさずに後で調べる
              const q = src[k];
              let m = k + 1;
              while (m < src.length && src[m] !== q) { if (src[m] === '\\') m++; m++; }
              k = m;
            }
          }
          scan(src.slice(j + 2, k), out);
          j = k + 1;
          continue;
        }
        s += src[j++];
      }
      out.push(s);
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}

// 全言語の表を読む
const LANG_DIR = path.join(root, 'js', 'lang');
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const f of fs.readdirSync(LANG_DIR).filter(f => f.endsWith('.js')).sort()) {
  vm.runInContext(fs.readFileSync(path.join(LANG_DIR, f), 'utf8'), sandbox);
}
const LANGS = sandbox.window.LANGS;
const codes = Object.keys(LANGS).filter(l => l !== 'ja');

const seen = new Set();
const where = {};
for (const f of FILES) {
  for (const s of scan(fs.readFileSync(path.join(root, 'js', f), 'utf8'), [])) {
    if (!JA.test(s) || JA_ONLY.has(s) || seen.has(s)) continue;
    seen.add(s);
    where[s] = f;
  }
}
// 看板用の短い訳（'看板:…'）など、英語の表にだけある追加の項目も各言語で調べる
const extra = Object.keys(LANGS.en.dict).filter(k => !seen.has(k));
const keys = s => (s.match(/\{\w+\}/g) || []).sort().join(',');

const report = {};
for (const l of codes) {
  const d = LANGS[l].dict;
  const has = k => Object.prototype.hasOwnProperty.call(d, k);
  const missing = [...seen, ...extra].filter(s => !has(s));
  const bad = Object.entries(d).filter(([ja, t]) => keys(ja) !== keys(t));
  const uiMissing = Object.keys(LANGS.ja.ui).filter(k => k !== 'url.privacy' && !LANGS[l].ui[k]);
  report[l] = { missing, bad, uiMissing };
}

if (process.argv.includes('--json')) {
  const l = process.argv[process.argv.indexOf('--json') + 1] || 'en';
  console.log(JSON.stringify(report[l].missing, null, 1));
} else {
  let n = 0;
  for (const l of codes) {
    const r = report[l];
    r.missing.forEach(m => console.log(`[${l}] 訳なし ${where[m] || ''}: ${m.replace(/\n/g, '\\n')}`));
    r.bad.forEach(([ja, t]) => console.log(`[${l}] {} が一致しない: ${ja} → ${t}`));
    r.uiMissing.forEach(k => console.log(`[${l}] 画面の文言なし: ${k}`));
    n += r.missing.length + r.bad.length + r.uiMissing.length;
  }
  console.log(`日本語の文 ${seen.size} 件 / 言語 ${codes.length + 1}（${['ja', ...codes].join(', ')}）/ 問題 ${n} 件`);
  process.exitCode = n ? 1 : 0;
}
