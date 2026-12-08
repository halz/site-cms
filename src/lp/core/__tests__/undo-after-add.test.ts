// 項目を足した直後の ⌘Z(editor/direct-edit.tsx の justAdded)の土台: 足した直後の doc は「足す前の履歴 1 手」で、
// 足してから何も変えていない間は同じ doc のまま(同一性で「未入力」を判定する)。1 文字でも入力する・ほかを変える・別の操作をすると、別の doc になる。
import { describe, expect, it } from "vitest";
import { type LpDoc, type LpSection, newSection, starterDoc } from "../doc";
import { addListItem, commit, getSectionProp, initHistory, redo, setSectionProp, undo } from "../edit";

const docOf = (): LpDoc => ({ ...starterDoc(), sections: [newSection("flow", "f") as LpSection] });
const count = (d: LpDoc) => (getSectionProp(d.sections[0], "steps") as unknown[]).length;

describe("項目を足した直後の元に戻す", () => {
  it("足した直後に履歴を 1 つ戻すと、足す前の内容に戻る(1 手)。やり直すと足した内容に戻る", () => {
    let h = initHistory(docOf());
    const before = h.present;
    const n = count(before);
    const added = addListItem(h.present, "f", "steps", n);
    h = commit(h, added, null, 1);
    expect(count(h.present)).toBe(n + 1);
    expect(h.present).toBe(added); // 足した直後は、足した doc そのもの(画面側は、この同一性で「何も変えていない」と見る)
    const back = undo(h);
    expect(back.present).toBe(before);
    expect(redo(back).present).toBe(added);
  });

  it("足したあとに 1 文字でも入力する・ほかを変えると、doc は別のものになる(同一でなくなる = ⌘Z は欄の元に戻すに任せる)", () => {
    let h = initHistory(docOf());
    const n = count(h.present);
    const added = addListItem(h.present, "f", "steps", n);
    h = commit(h, added, null, 1);
    const typed = commit(h, setSectionProp(h.present, "f", `steps.${n}.title`, "あ"), "t", 2);
    expect(typed.present).not.toBe(added);
    const other = commit(h, setSectionProp(h.present, "f", "heading", "別の見出し"), "h", 2);
    expect(other.present).not.toBe(added);
    // 入力してから消して空に戻しても、同じ doc には戻らない(履歴が増えている)
    const erased = commit(typed, setSectionProp(typed.present, "f", `steps.${n}.title`, ""), "t", 3);
    expect(erased.present).not.toBe(added);
    // 何も変わらない操作は、履歴も doc も変えない
    expect(commit(h, h.present, null, 3)).toBe(h);
  });
});
