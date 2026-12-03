import { describe, expect, it } from "vitest";
import { cleanReferralCode, referralLink, referralMessage } from "./referral";

describe("세무사무소 자료 제출 링크(D-332·D-333)", () => {
  it("코드 정리", () => {
    expect(cleanReferralCode("abcd2345")).toBe("ABCD2345");
    expect(cleanReferralCode(" AB-CD 2345 ")).toBe("ABCD2345");
    expect(cleanReferralCode("ABCD1234")).toBe(null); // 1은 쓰지 않음 → 7자
    expect(cleanReferralCode("")).toBe(null);
    expect(cleanReferralCode(undefined)).toBe(null);
  });
  it("링크·문구: 자료 주는 방법 안내 — 가입 권유·무료 홍보 없음", () => {
    expect(referralLink("https://damo-on.com/", "ABCD2345")).toBe("https://damo-on.com/with/ABCD2345");
    const m = referralMessage("https://damo-on.com/with/ABCD2345", "다모온");
    expect(m).toContain("저희 사무소로 바로 들어와요");
    expect(m).toContain("다모온에 회사를 등록");
    expect(m).not.toMatch(/무료|소개/);
    expect(m.endsWith("https://damo-on.com/with/ABCD2345")).toBe(true);
  });
});
