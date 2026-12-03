import { describe, expect, it } from "vitest";
import { cleanReferralCode, referralLink, referralMessage } from "./referral";

describe("세무사무소 소개 링크(D-332)", () => {
  it("코드 정리", () => {
    expect(cleanReferralCode("abcd2345")).toBe("ABCD2345");
    expect(cleanReferralCode(" AB-CD 2345 ")).toBe("ABCD2345");
    expect(cleanReferralCode("ABCD1234")).toBe(null); // 1은 쓰지 않음 → 7자
    expect(cleanReferralCode("")).toBe(null);
    expect(cleanReferralCode(undefined)).toBe(null);
  });
  it("링크·문구", () => {
    expect(referralLink("https://damo-on.com/", "ABCD2345")).toBe("https://damo-on.com/with/ABCD2345");
    const m = referralMessage("한빛세무사무소", "https://damo-on.com/with/ABCD2345", "다모온을");
    expect(m.startsWith("한빛세무사무소에서 다모온을 소개해 드려요.")).toBe(true);
    expect(m).toContain("한빛세무사무소");
    expect(m).toContain("월말 마감 3번까지 무료");
    expect(m.endsWith("https://damo-on.com/with/ABCD2345")).toBe(true);
  });
});
