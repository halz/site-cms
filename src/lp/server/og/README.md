# シェア用の画像に使う書体

自動で作るシェア用の画像(`/site-assets/og/<URL 名>`)の文字を描くための、日本語の書体です。実行時に外から取らず、このファイルを読みます。

- ファイル: `NotoSansJP-Bold-subset.woff`(3,023,856 バイト。約 2.9MB。目安の 6MB 以内)
- 元の書体: Noto Sans JP(Google Fonts の `ofl/notosansjp/NotoSansJP[wght].ttf`)の太さ 700 だけを取り出した(WOFF。次の項の字を全部)
- 入っている字: 元の書体にある字を全部(16,732 字)。ラテン文字(Latin-1 補助・Latin 拡張 A のうち元の書体にある字。é・ü・ñ など)、ギリシャ・キリル、一般の句読点・記号(’ “ ” – • ™ © ® € ♪ ★ など)、ひらがな・カタカナ、半角全角形、CJK 統合漢字・拡張 A・拡張 B・互換漢字(𠮷・髙・﨑 を含む)。制御文字(U+0000〜001F・007F〜009F)は入れていない
- 作り方: `build-subset.py.txt`(手元で 1 回実行する。出来た書体の字の一覧を `src/lp/core/seo-og-coverage.ts` にも書き出す)
- ライセンス: SIL Open Font License 1.1(`OFL.txt` に全文)。再配布・加工(サブセット化)してよい。書体の名前は変えていない(予約名は "Source" で、使っていない)
- sha256: `687e51fd876195eb836b2fef4430d89f75629bda81321da97964e1adb30fbee8`
- 「描ける字」の判定(`src/lp/core/seo-og.ts` の `ogCovered`)は、書体の字の一覧(`seo-og-coverage.ts`)と同じで、`src/lp/server/__tests__/og-font.test.ts` が書体の cmap を読んで U+0000〜10FFFF の 1 字ずつ一致することを確かめる。書体を作り直したら、この README の大きさ・sha256・字の数も、そのテストが合っているか確かめる
- 画像に入れない字: 絵文字と、目に見えない制御用の字(異体字セレクタ・ゼロ幅の字など)だけを除く。店名に、書体に無いそれ以外の字が 1 つでもあれば画像を作らない(`seo-og.ts`)
- 描くのは `next/og`(Node.js の実行環境。Edge ではない。Edge の 500KB の上限は当たらない)。行の割り方は `src/lp/core/seo-og.ts` の `layoutOg`。字の幅はこの書体の hmtx(`font.ts` が読む)
