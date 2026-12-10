# シェア用の画像に使う書体

自動で作るシェア用の画像(`/site-assets/og/<URL 名>`)の文字を描くための、日本語の書体です。実行時に外から取らず、このファイルを読みます。

- ファイル: `NotoSansJP-Bold-subset.woff`(約 1.4MB)。Noto Sans JP(Google Fonts の `ofl/notosansjp/NotoSansJP[wght].ttf`)の太さ 700 だけを取り出し、
  英数字・JIS X 0208 の全字(ひらがな・カタカナ・第 1・第 2 水準の漢字)・NEC/IBM 拡張の記号・半角カナ・数個の記号に絞った(7,491 字)。`build-subset.py.txt` が、そのときの手順
- ライセンス: SIL Open Font License 1.1(`OFL.txt` に全文)。再配布・加工(サブセット化)してよい。書体の名前は変えていない(予約名は "Source" で、使っていない)
- sha256: `741f77e68d13012da313cbbf41aa322ed04179c031fbc0a516a1321dc2f55bca`
- 書体にない字(絵文字・ごくまれな字・「≒」)は、□ にならないよう画像から文字ごと除く(`src/lp/core/seo-og.ts`)
- 描くのは `next/og`(Node.js の実行環境。Edge ではない。Edge の 500KB の上限は当たらない)
