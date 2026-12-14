// 電話の文字の出し方(公開ページと編集画面で同じ)。情報の表・「面」の大きな電話・アクセスのカードが使う。view.tsx ではないので、ここは描くだけ(状態なし)
import type { ReactNode } from "react";
import { splitPhone } from "@/lp/core/phone";

/** 番号の塊 = 半角の数字・「+」・かっこ・ハイフンだけで、5〜14 文字(上の限りは、長い数字の並びが折れない箱になって、狭い幅(320)の情報の表ではみ出すのを防ぐ。15 文字以上の塊は包まず、今までと同じ HTML のまま) */
const NUMBER_CHUNK = /^[+\d()-]{5,14}$/;
/** 数字・「+」・かっこ・ハイフンだけの塊(長さは問わない) */
const NUMBERISH = /^[+\d()-]+$/;

/** 全角の数字(０〜９)を 1 つでも含む */
const FULLWIDTH_DIGIT = /[０-９]/;

/** かっこでない補足つきの電話(「TEL 03-1234-5678 平日のみ」「03-1234-5678 / 090-1234-5678」)。空白で区切り、番号の塊だけ途中で折り返さない(ハイフンの途中で折れない)。
 *  番号の塊があり、かつ、番号ではない字を含む塊(補足)もあるときだけ。それ以外(番号だけ・全角・空白のない並び・変わった横線)は、今までどおり文字のまま(HTML は変えない) */
function noteText(v: string): ReactNode {
  const parts = v.split(/(\s+)/);
  let chunk = false;
  let other = false;
  for (let i = 0; i < parts.length; i += 2) {
    const p = parts[i];
    if (!p) continue;
    if (NUMBER_CHUNK.test(p)) chunk = true;
    if (!NUMBERISH.test(p)) other = true;
  }
  if (!chunk || !other) return v;
  return <span>{parts.map((p, i) => (i % 2 || !NUMBER_CHUNK.test(p) ? p : <span key={i} className="whitespace-nowrap">{p}</span>))}</span>;
}

/** 電話番号に補足(「(受付は…)」など)が続くとき、番号の部分だけ途中で折り返さず、補足は番号のうしろに文として流す。補足がなければ文字のまま(HTML は変えない)。
 *  リンクは横並びの箱(44px の押せる範囲)になることがあるので、番号と補足は 1 つの箱にまとめて入れる(そのままだと、番号と補足が 2 列に並んで補足が細く折れる) */
export function phoneText(v: string): ReactNode {
  const sp = splitPhone(v);
  if (!sp) return noteText(v);
  return (
    <span>
      {/* 番号は、空白で区切った一つ一つを途中で折り返さない(「+81 (0)3-1234-5678」は、幅が足りなければ空白のところで折れる。ハイフンの途中では折れない)。
          ただし、全角の数字(０〜９)を含む塊は箱に入れず、文字のまま出す(全角の数字は幅が約 2 倍で、11 字の塊が幅 320 の情報の表の値の列より広くなり、右へはみ出すため) */}
      {sp.head.split(/(\s+)/).map((part, i) => (i % 2 || !part || FULLWIDTH_DIGIT.test(part) ? part : <span key={i} className="whitespace-nowrap">{part}</span>))}
      {(/^\s/.test(sp.rest) ? "" : " ") + sp.rest}
    </span>
  );
}
