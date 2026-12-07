'use strict';
// Android / iOS アプリ（Capacitor）との連携。Web 版では Capacitor がないので何もしない

const Native = (() => {
  const cap = window.Capacitor;
  const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  const plugin = name => (native && cap.Plugins ? cap.Plugins[name] : null);
  const $ = id => document.getElementById(id);

  // アプリではキー名ではなくボタン名で案内する
  if (native) {
    document.body.classList.add('native');
    $('titleHelp').dataset.i18n = 'title.helpTouch';
  }
  I18N.apply();

  // タイトル画面にビルド番号を出す
  if (window.APP_VERSION && window.APP_VERSION !== 'dev') $('buildInfo').textContent = window.APP_VERSION;

  // 「広告の設定」はアプリでは地域に関係なく常に出す（地域で表示が変わらないように）。
  // 同意が必要な地域（EU など）では Google の設定画面を開き、それ以外では変更できる設定がないことを短く表示する
  if (Ads.available) $('adPrivacy').classList.remove('hidden');
  $('adPrivacy').addEventListener('click', async e => {
    e.preventDefault();
    await Ads.initDone;
    if (Ads.privacyOptionsRequired) { Ads.showPrivacyOptions(); return; }
    const a = $('adPrivacy');
    a.textContent = I18N.ui('legal.adSettingsNone');
    setTimeout(() => { a.textContent = I18N.ui('legal.adSettings'); }, 3000);
  });

  // 別アプリに切り替えたら音を止め、その時点の状態をセーブしておく（裏で終了されても続きから遊べるように）
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      Sound.suspend();
      if (typeof G !== 'undefined' && G && G.scene === 'field') save();
    } else if (!Ads.showing) {
      Sound.resume();
    }
  });

  // 戻るボタン（Android）：タイトル画面ではアプリを終了、それ以外は B ボタン（メニュー・キャンセル）。iOS では呼ばれない
  const App = plugin('App');
  if (App) {
    App.addListener('backButton', () => {
      if (Ads.showing) return;
      if (!$('title').classList.contains('hidden')) App.exitApp();
      else Input.press('b');
    });
  }

  // 結果のシェア：アプリでは端末の共有メニュー、Web では共有 API かクリップボード
  async function share(text) {
    const nativeShare = plugin('Share');
    if (nativeShare) {
      try { await nativeShare.share({ title: I18N.ui('doc.title'), text, dialogTitle: tr('結果をシェア') }); } catch (e) { /* キャンセル */ }
      return 'shared';
    }
    if (navigator.share) {
      try { await navigator.share({ title: I18N.ui('doc.title'), text }); } catch (e) { /* キャンセル */ }
      return 'shared';
    }
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch (e) {
      return 'failed';
    }
  }

  return { native, share };
})();
