#!/usr/bin/env python3
"""DotGothic16 にない文字の言語用に、使う文字だけに絞った Noto フォント（woff2）を作る。

  pip install fonttools brotli
  python3 scripts/subset-fonts.py

js/lang/<言語>.js の文言を変えたら実行し直す（新しい文字が入っていないと、その文字だけ別のフォントになる）。
元のフォントは Google Fonts から落とし、作ったフォントは css/fonts/ に置く（どれも SIL OFL 1.1）。
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request

from fontTools import subset

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'css', 'fonts')
CACHE = os.path.join(tempfile.gettempdir(), 'kenchiji-fonts')

# 出力名 → (Google Fonts のファミリー名, 文字を集める言語)
# ロシア語は DotGothic16 のキリル文字が全角幅で読みにくいので、Noto Sans を使う
FONTS = {
    'NotoSansKR-sub.woff2': ('Noto Sans KR', ['ko']),
    'NotoSansTC-sub.woff2': ('Noto Sans TC', ['zh-TW']),
    'NotoSansThai-sub.woff2': ('Noto Sans Thai', ['th']),
    'NotoSansArabic-sub.woff2': ('Noto Sans Arabic', ['ar']),
    'NotoSans-sub.woff2': ('Noto Sans', ['vi', 'tr', 'ru', 'th', 'ar']),
}
# どのフォントにも入れる文字（英数字・記号）
BASE = ''.join(chr(c) for c in range(0x20, 0x7f)) + '…‥・、。「」『』（）！？：／〜ー―—–«»“”‘’¥€%‰×÷±·•▶◀▼▲■□★☆♪●○◆◇←→↑↓'


def lang_text(code):
    """js/lang/<code>.js の、表示に使う文字列（名前・画面の文言・訳）を全部つなげて返す"""
    src = os.path.join(ROOT, 'js', 'lang', code + '.js')
    js = ("const fs=require('fs'),vm=require('vm');const w={};vm.runInNewContext(fs.readFileSync(%s,'utf8'),{window:w});"
          "const L=w.LANGS[%s];process.stdout.write(JSON.stringify([L.name,...Object.values(L.ui),...Object.values(L.dict)]))" % (json.dumps(src), json.dumps(code)))
    out = subprocess.run(['node', '-e', js], capture_output=True, check=True).stdout
    return ''.join(json.loads(out))


def source_font(family):
    """Google Fonts から太さ 500 の TTF を落とす（落としたものは使い回す）"""
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, family.replace(' ', '') + '-500.ttf')
    if not os.path.exists(path):
        css_url = 'https://fonts.googleapis.com/css2?family=%s:wght@500' % family.replace(' ', '+')
        req = urllib.request.Request(css_url, headers={'User-Agent': 'Wget/1.0'})  # この UA だと TTF の URL が返る
        css = urllib.request.urlopen(req).read().decode()
        url = re.search(r'url\((https://[^)]+)\)', css).group(1)
        urllib.request.urlretrieve(url, path)
    return path


def main():
    for name, (family, langs) in FONTS.items():
        chars = set(BASE)
        for l in langs:
            text = lang_text(l)
            if name == 'NotoSans-sub.woff2':
                text = ''.join(c for c in text if ord(c) < 0x2000)  # ラテン文字の言語の分だけ（記号は BASE で入れる）
            chars |= set(text)
        chars = {c for c in chars if c not in '\n\r\t'}
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['*']  # タイ語・アラビア語の文字の形の切り替えに要る
        font = subset.load_font(source_font(family), opts)
        sub = subset.Subsetter(opts)
        sub.populate(text=''.join(sorted(chars)))
        sub.subset(font)
        dest = os.path.join(OUT, name)
        subset.save_font(font, dest, opts)
        print('%-26s %5d chars %7d bytes' % (name, len(chars), os.path.getsize(dest)))


if __name__ == '__main__':
    sys.exit(main())
