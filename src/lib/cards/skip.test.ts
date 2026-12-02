import { describe, expect, it } from "vitest";
import { cardSkipLabel, cardSkipState } from "./skip";

describe("카드 대조 안내 미루기(D-324)", () => {
  it("없으면 안 미룸, 이번 달 안 보기는 계속, 날짜 미루기는 그날부터 다시", () => {
    expect(cardSkipState(null, "2026-12-03")).toEqual({ active: false, until: null });
    expect(cardSkipState({ until: null }, "2026-12-31").active).toBe(true);
    expect(cardSkipState({ until: "2026-12-10" }, "2026-12-09").active).toBe(true);
    expect(cardSkipState({ until: "2026-12-10" }, "2026-12-10").active).toBe(false);
  });
  it("문구", () => {
    expect(cardSkipLabel({ active: true, until: null })).toContain("이번 달은");
    expect(cardSkipLabel({ active: true, until: "2026-12-10" })).toBe("12/10까지 미뤘어요");
    expect(cardSkipLabel({ active: false, until: "2026-12-01" })).toBe("");
  });
});
