import { describe, expect, it } from "vitest";
import { availableStarts, canCancel, checkSlot, dayStatus, handsBusy, isBookableDate, needsPhoneConfirm, type BookingRules } from "../booking";

const color = { durationMin: 90, processStartMin: 30, processMin: 30 };
const cut = { durationMin: 60 };

const rules: BookingRules = {
  openMin: 600,
  closeMin: 1140,
  closedWeekdays: [2],
  slotStepMin: 30,
  maxParallel: 2,
  leadMin: 180,
  horizonDays: 30,
};

describe("handsBusy", () => {
  it("放置時間を手の空く時間として除く", () => {
    expect(handsBusy(600, 690, [color])).toEqual([
      { startMin: 600, endMin: 630 },
      { startMin: 660, endMin: 690 },
    ]);
  });
  it("メニューを続けて行い、2 つ目の放置時間もずらして考える", () => {
    expect(handsBusy(600, 750, [cut, color])).toEqual([
      { startMin: 600, endMin: 690 },
      { startMin: 720, endMin: 750 },
    ]);
  });
  it("放置時間が無い・不正なら全部埋まる", () => {
    expect(handsBusy(600, 660, [{ durationMin: 60, processStartMin: 50, processMin: 30 }])).toEqual([{ startMin: 600, endMin: 660 }]);
  });
  it("予約の長さを縮めた時は終了で切る", () => {
    expect(handsBusy(600, 640, [color])).toEqual([{ startMin: 600, endMin: 630 }]);
  });
});

describe("checkSlot", () => {
  const colorAt10 = { id: 1, startMin: 600, endMin: 690, busy: handsBusy(600, 690, [color]) };
  const opts = { maxParallel: 2, openMin: 600, closeMin: 1140 };
  it("カラーの放置中に前髪カット(15分)は入る", () => {
    const c = { startMin: 630, endMin: 645, busy: [{ startMin: 630, endMin: 645 }] };
    expect(checkSlot(c, [colorAt10], opts)).toBeNull();
  });
  it("放置時間を超える手作業は入らない", () => {
    const c = { startMin: 630, endMin: 690, busy: [{ startMin: 630, endMin: 690 }] };
    expect(checkSlot(c, [colorAt10], opts)).toBe("hands");
  });
  it("席の上限を超えると入らない", () => {
    const c = { startMin: 630, endMin: 645, busy: [{ startMin: 630, endMin: 645 }] };
    expect(checkSlot(c, [colorAt10], { ...opts, maxParallel: 1 })).toBe("seats");
  });
  it("予約不可の時間帯・営業時間外", () => {
    const c = { startMin: 720, endMin: 780, busy: [{ startMin: 720, endMin: 780 }] };
    expect(checkSlot(c, [], { ...opts, blocks: [{ startMin: 750, endMin: 800 }] })).toBe("blocked");
    expect(checkSlot({ ...c, endMin: 1200 }, [], opts)).toBe("hours");
  });
  it("自分自身(編集中の予約)は除外する", () => {
    expect(checkSlot({ ...colorAt10 }, [colorAt10], { ...opts, excludeId: 1 })).toBeNull();
  });
});

describe("availableStarts", () => {
  const today = "2026-10-08"; // 木
  it("当日は受付締切(3時間前)より後だけ、既存予約の手作業と重ならない時刻だけ", () => {
    const existing = [{ id: 1, startMin: 840, endMin: 930, busy: handsBusy(840, 930, [color]) }];
    const starts = availableStarts({ date: today, steps: [cut], existing, blocks: [], rules, today, nowMin: 600 });
    // 13:00 以降(10:00 + 3h)。14:00〜14:30・15:00〜15:30 は手が埋まっている
    expect(starts).toEqual([780, 930, 960, 990, 1020, 1050, 1080]);
  });
  it("定休日・受付期間外は空き無し", () => {
    expect(isBookableDate("2026-10-13", today, rules)).toBe(false); // 火曜
    expect(isBookableDate("2026-12-01", today, rules)).toBe(false);
    expect(availableStarts({ date: "2026-10-07", steps: [cut], existing: [], blocks: [], rules, today, nowMin: 0 })).toEqual([]);
  });
});

describe("canCancel", () => {
  it("開始の 24 時間前まで", () => {
    expect(canCancel("2026-10-09", 600, "2026-10-08", 600, 1440)).toBe(true);
    expect(canCancel("2026-10-09", 600, "2026-10-08", 601, 1440)).toBe(false);
  });
});

describe("dayStatus", () => {
  // 2026-10-16 は金曜。定休日は火曜(closedWeekdays: [2])
  const today = "2026-10-16";
  const base = { today, rules, blocks: [], starts: [600] };
  it("定休日は空きの有無にかかわらず closed", () => {
    expect(dayStatus({ ...base, date: "2026-10-20" })).toBe("closed");
  });
  it("営業時間を覆う予約不可は holiday(臨時休業)", () => {
    expect(dayStatus({ ...base, date: "2026-10-17", blocks: [{ startMin: 0, endMin: 1440 }] })).toBe("holiday");
    expect(dayStatus({ ...base, date: "2026-10-17", blocks: [{ startMin: 600, endMin: 720 }] })).toBe("open");
  });
  it("過去・受付期間より先・空きなし・空きあり", () => {
    expect(dayStatus({ ...base, date: "2026-10-15" })).toBe("past");
    expect(dayStatus({ ...base, date: "2026-11-16" })).toBe("beyond");
    expect(dayStatus({ ...base, date: "2026-10-17", starts: [] })).toBe("full");
    expect(dayStatus({ ...base, date: "2026-10-17" })).toBe("open");
  });
});

describe("needsPhoneConfirm", () => {
  it("設定がオンで当日のときだけ電話確認", () => {
    expect(needsPhoneConfirm("2026-10-16", "2026-10-16", true)).toBe(true);
    expect(needsPhoneConfirm("2026-10-17", "2026-10-16", true)).toBe(false);
    expect(needsPhoneConfirm("2026-10-16", "2026-10-16", false)).toBe(false);
  });
});
