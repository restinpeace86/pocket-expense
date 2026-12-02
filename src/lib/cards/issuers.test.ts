import { describe, expect, it } from "vitest";
import { guideGroups, isCardKind, isIssuer, issuerName } from "./issuers";

describe("카드사별 내역 받기 안내(D-323)", () => {
  it("같은 카드사·종류는 한 묶음, 카드사를 고른 묶음이 먼저", () => {
    const g = guideGroups([
      { nickname: "예전", last4: "1111", issuer: null, card_kind: null },
      { nickname: "대표", last4: "2222", issuer: "shinhan", card_kind: "corporate" },
      { nickname: "영업", last4: "3333", issuer: "shinhan", card_kind: "corporate" },
    ]);
    expect(g.map((x) => x.title)).toEqual(["신한카드 · 법인카드", "카드사 미입력"]);
    expect(g[0].cards).toEqual(["대표 2222", "영업 3333"]);
    expect(g[0].url).toBe("https://www.shinhancard.com");
    expect(g[1].url).toBeNull();
  });
  it("대표자 명의 카드는 개인사업자 메뉴, 경로가 없는 카드사는 법인 순서로", () => {
    const [s] = guideGroups([{ nickname: "a", last4: "1", issuer: "samsung", card_kind: "business" }]);
    expect(s.steps[1]).toContain("세금 신고용 이용내역");
    expect(s.kindFallback).toBe(false);
    const [h] = guideGroups([{ nickname: "a", last4: "1", issuer: "hana", card_kind: "business" }]);
    expect(h.kindFallback).toBe(true);
    expect(h.url).toBe("https://www.hanacard.co.kr");
    const [bc] = guideGroups([{ nickname: "a", last4: "1", issuer: "bc", card_kind: "corporate" }]);
    expect(bc.url).toBe("https://wisebiz.bccard.com");
  });
  it("정해진 값만", () => {
    expect(isIssuer("kb")).toBe(true);
    expect(isIssuer("visa")).toBe(false);
    expect(isCardKind("business")).toBe(true);
    expect(isCardKind("personal")).toBe(false);
    expect(issuerName("other")).toBe("기타 카드사");
    expect(issuerName(null)).toBeNull();
  });
});
