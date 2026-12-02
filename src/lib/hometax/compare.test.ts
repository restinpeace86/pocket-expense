import { describe, expect, it } from "vitest";
import { detectColumns } from "@/lib/cards/statement";
import { compareHometax, detectHometaxColumns, itemRequestBody, missingRequestBodies, type CompareLedger } from "./compare";

const item = (o: Partial<CompareLedger>): CompareLedger => ({
  id: "i1",
  claimId: "c1",
  claimTitle: "",
  claimStatus: "approved",
  memberName: "김직원",
  date: "2026-11-05",
  amount: 12500,
  merchant: "스타벅스",
  paymentMethod: "corporate_card",
  last4: "1234",
  bizNo: null,
  evidenceType: "card_slip",
  ...o,
});

// 홈택스 사업용 신용카드 매입 내역 모양(제목 줄 + 공급가액·세액·합계)
const cardTable = [
  ["사업용 신용카드 매입내역 조회"],
  [],
  ["승인일자", "카드번호", "가맹점사업자번호", "가맹점명", "공급가액", "세액", "봉사료", "합계", "공제여부"],
  ["2026-11-05", "9410-****-****-1234", "123-45-67890", "스타벅스", 11364, 1136, 0, 12500, "공제"],
  ["2026-11-07", "9410-****-****-1234", "222-33-44444", "쿠팡", 30000, 3000, 0, 33000, "공제"],
  ["2026-11-09", "9410-****-****-1234", "333-44-55555", "이마트", 9091, 909, 0, 10000, "공제"],
  ["2026-10-31", "9410-****-****-1234", "333-44-55555", "이마트", 9091, 909, 0, 5000, "공제"],
  ["합계", "", "", "", 50455, 5045, 0, 60500, ""],
];

describe("홈택스 대조 (D-327)", () => {
  it("홈택스 머리글: 합계 열을 금액으로, 공급가액·세액은 건너뜀", () => {
    const d = detectHometaxColumns(cardTable)!;
    expect(d.headerRow).toBe(2);
    expect(d.headers[d.map.amount]).toBe("합계");
    expect(d.headers[d.map.date]).toBe("승인일자");
    expect(d.headers[d.map.merchant]).toBe("가맹점명");
    expect(d.headers[d.map.bizNo!]).toBe("가맹점사업자번호");
    expect(d.headers[d.map.card!]).toBe("카드번호");
  });

  it("카드사 대조 머리글 규칙은 그대로(기본 keys)", () => {
    const d = detectColumns([["이용일자", "가맹점명", "이용금액", "카드번호"], ["2026-11-05", "a", "1000", "1234"]])!;
    expect(d.map).toMatchObject({ date: 0, merchant: 1, amount: 2, card: 3 });
  });

  it("사업용 카드: 짝 맞음 / 회사 자료에 없음 / 사비 청구 / 홈택스에 없음 / 다른 달", () => {
    const d = detectHometaxColumns(cardTable)!;
    const ledger = [
      item({ id: "a" }),
      item({ id: "b", date: "2026-11-07", amount: 33000, merchant: "쿠팡", paymentMethod: "personal_card", last4: null }),
      item({ id: "c", date: "2026-11-20", amount: 7000, merchant: "다이소" }),
    ];
    const r = compareHometax("business_card", cardTable, d.headerRow, d.map, "2026-11", ledger);
    expect(r.matched).toBe(1);
    expect(r.personal.map((p) => p.item.id)).toEqual(["b"]);
    expect(r.missing.map((m) => m.merchant)).toEqual(["이마트"]);
    expect(r.extra.map((e) => e.id)).toEqual(["c"]);
    expect(r.otherMonth).toBe(1);
  });

  it("세금계산서: 작성일자 ±7일, 증빙이 세금계산서인 것만 '홈택스에 없음'", () => {
    const t = [
      ["작성일자", "승인번호", "발급일자", "공급자사업자등록번호", "상호", "공급받는자사업자등록번호", "합계금액", "공급가액", "세액"],
      ["2026-11-30", "x", "2026-12-02", "1234567890", "가비아", "5482302343", "110000", "100000", "10000"],
    ];
    const d = detectHometaxColumns(t)!;
    expect(d.headers[d.map.date]).toBe("작성일자");
    expect(d.headers[d.map.bizNo!]).toBe("공급자사업자등록번호");
    const ledger = [
      item({ id: "x", date: "2026-11-25", amount: 110000, merchant: "가비아", bizNo: "1234567890", evidenceType: "tax_invoice", paymentMethod: "personal_card" }),
      item({ id: "y", date: "2026-11-10", amount: 55000, merchant: "인쇄소", evidenceType: "tax_invoice" }),
      item({ id: "z", date: "2026-11-11", amount: 3000, evidenceType: "card_slip" }),
    ];
    const r = compareHometax("tax_invoice", t, d.headerRow, d.map, "2026-11", ledger);
    expect(r.matched).toBe(1);
    expect(r.personal).toEqual([]);
    expect(r.missing).toEqual([]);
    expect(r.extra.map((e) => e.id)).toEqual(["y"]);
  });

  it("확인 요청 문장은 500자 안으로 나눠 보냄", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ line: i, date: "2026-11-05", merchant: `가맹점이름이꽤긴곳${i}`, amount: 12345, last4: "1234", cancelled: false }));
    const bodies = missingRequestBodies("business_card", rows);
    expect(bodies.length).toBeGreaterThan(1);
    expect(bodies.every((b) => b.length <= 500 && b.startsWith("홈택스 사업용 카드"))).toBe(true);
    expect(bodies.join("\n").match(/· /g)?.length).toBe(30);
    expect(itemRequestBody("cash_receipt", "extra")).toContain("지출 증빙용");
  });
});
