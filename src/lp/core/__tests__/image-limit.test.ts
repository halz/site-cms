// 写真の大きさ・形式・枚数の上限(lpImageProblem)。ブラウザで長辺 1920px に縮小したあとでも 2MB を超える写真の扱いを固定する
import { describe, expect, it } from "vitest";
import { LP_IMAGE_MAX_BYTES, LP_IMAGE_MAX_PER_PAGE, lpImageProblem } from "../doc";

/** JPEG の先頭(FF D8 FF)から始まる n バイト */
const jpeg = (n: number) => {
  const b = new Uint8Array(n);
  b.set([0xff, 0xd8, 0xff]);
  return b;
};

describe("lpImageProblem", () => {
  it("ちょうど 2MB までは保存できる。1 バイトでも超えたら「大きすぎます」", () => {
    expect(LP_IMAGE_MAX_BYTES).toBe(2 * 1024 * 1024);
    expect(lpImageProblem(jpeg(LP_IMAGE_MAX_BYTES), 0)).toBeNull();
    expect(lpImageProblem(jpeg(LP_IMAGE_MAX_BYTES + 1), 0)).toBe("写真が大きすぎます（2MB まで）");
  });

  it("大きさの確かめが先(形式が違っても、2MB を超えていれば大きさの理由)。空のファイル・形式・枚数の上限", () => {
    expect(lpImageProblem(new Uint8Array(LP_IMAGE_MAX_BYTES + 1), 0)).toBe("写真が大きすぎます（2MB まで）");
    expect(lpImageProblem(new Uint8Array(0), 0)).toBe("写真を選んでください");
    expect(lpImageProblem(new TextEncoder().encode("<svg></svg>"), 0)).toBe("JPEG・PNG・WebP の写真を選んでください");
    expect(lpImageProblem(jpeg(10), LP_IMAGE_MAX_PER_PAGE - 1)).toBeNull();
    expect(lpImageProblem(jpeg(10), LP_IMAGE_MAX_PER_PAGE)).toBe(`1 つの LP に保存できる写真は ${LP_IMAGE_MAX_PER_PAGE} 枚までです`);
  });
});
