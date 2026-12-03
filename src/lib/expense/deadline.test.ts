import { describe, expect, it } from "vitest";
import { claimCutoff, claimSettleMonth, deadlineDate, isOverdue, kstDate, mdDayLabel, payoutDate, prevWorkingDay, settlementMonth, taxCloseDue, upcomingPayout } from "./deadline";

// DB 테스트 056과 같은 날짜(D-161)
const holidays = ["2026-10-05", "2026-10-09", "2027-01-01"];
const p = { holidays };

describe("고정 청구 마감 (다음 달 2일 · 세무 마감 5일, 쉬는 날이면 앞 영업일)", () => {
  it("평일이면 그대로", () => {
    expect(claimCutoff("2026-09", holidays)).toBe("2026-10-02");
    expect(deadlineDate("2026-09-20", p)).toBe("2026-10-02");
  });
  it("주말·공휴일이면 앞 영업일", () => {
    expect(claimCutoff("2026-12", holidays)).toBe("2026-12-31"); // 1/2 토, 1/1 신정
    expect(taxCloseDue("2026-09", holidays)).toBe("2026-10-02"); // 10/5 대체공휴일, 10/3·4 주말
    expect(prevWorkingDay("2026-11-01", holidays)).toBe("2026-10-30");
  });
  it("마감 당일 상신은 제때, 다음 날부터 늦은 청구", () => {
    expect(isOverdue("2026-09-20", p, "2026-10-02")).toBe(false);
    expect(isOverdue("2026-09-20", p, "2026-10-03")).toBe(true);
    expect(deadlineDate(null, p)).toBeNull();
  });
  it("늦은 청구는 상신한 달 정산", () => {
    expect(settlementMonth("2026-09-20", p, "2026-10-02")).toBe("2026-09");
    expect(settlementMonth("2026-09-20", p, "2026-10-05")).toBe("2026-10");
    expect(settlementMonth("2026-09-20", p, "2026-11-10")).toBe("2026-11");
  });
  it("상신 시각은 한국 날짜로", () => {
    expect(kstDate("2026-10-05T16:30:00Z")).toBe("2026-10-06");
  });
});

describe("정산 지급일(D-330)", () => {
  const p = { holidays: [] as string[] };
  it("정산 달의 다음 달 N일, 쉬는 날이면 앞 영업일", () => {
    expect(payoutDate("2026-11", 10, [])).toBe("2026-12-10"); // 목
    expect(payoutDate("2026-12", 10, [])).toBe("2027-01-08"); // 1/10 일요일 → 금
    expect(mdDayLabel("2026-12-10")).toBe("12/10(목)");
  });
  it("결의서 정산 달 = 가장 늦은 달(늦게 올린 영수증이 있으면 상신한 달)", () => {
    expect(claimSettleMonth(["2026-11-05", "2026-11-20"], p, "2026-11-25")).toBe("2026-11");
    expect(claimSettleMonth(["2026-10-28", "2026-11-03"], p, "2026-11-05")).toBe("2026-11");
    expect(claimSettleMonth(["2026-10-28"], p, "2026-11-02")).toBe("2026-10");
    expect(claimSettleMonth([null], p, "2026-11-02")).toBe(null);
  });
  it("지급일이 지났으면 다음 지급일", () => {
    expect(upcomingPayout("2026-11", 10, [], "2026-12-03")).toEqual({ settleMonth: "2026-11", date: "2026-12-10" });
    expect(upcomingPayout("2026-10", 1, [], "2026-11-02")).toEqual({ settleMonth: "2026-11", date: "2026-12-01" });
  });
});
