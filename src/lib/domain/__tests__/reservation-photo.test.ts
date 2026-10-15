import { describe, expect, it } from "vitest";
import { MAX_PHOTOS_PER_RESERVATION, photoProblem } from "../reservation-photo";

describe("photoProblem", () => {
  const jpg = { type: "image/jpeg", size: 1000 };
  it("形式・サイズ・枚数を確認する", () => {
    expect(photoProblem(jpg, 0)).toBeNull();
    expect(photoProblem({ type: "image/gif", size: 10 }, 0)).toContain("JPEG");
    expect(photoProblem({ type: "image/jpeg", size: 0 }, 0)).toContain("空");
    expect(photoProblem({ type: "image/png", size: 5 * 1024 * 1024 }, 0)).toContain("4MB");
    expect(photoProblem(jpg, MAX_PHOTOS_PER_RESERVATION)).toContain("枚まで");
  });
});
