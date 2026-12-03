import { describe, expect, it } from "vitest";
import { bankChanged, holderMismatch, maskAccount } from "./bank";

const a = { bank_name: "국민은행", account_number: "123-456-7890", account_holder: "최직원" };

describe("정산 계좌 확인(D-329)", () => {
  it("바뀜 판정: 띄어쓰기·- 차이는 같음", () => {
    expect(bankChanged(a, { ...a, account_number: "1234567890" })).toBe(false);
    expect(bankChanged(a, { ...a, bank_name: "국민 은행" })).toBe(false);
    expect(bankChanged(a, { ...a, account_number: "1234567891" })).toBe(true);
    expect(bankChanged(a, { ...a, account_holder: "최아내" })).toBe(true);
    expect(bankChanged(a, null)).toBe(true);
    expect(bankChanged(null, a)).toBe(true);
    expect(bankChanged(null, null)).toBe(false);
  });
  it("예금주 ≠ 직원 이름", () => {
    expect(holderMismatch("최직원", "최 직원")).toBe(false);
    expect(holderMismatch("최아내", "최직원")).toBe(true);
    expect(holderMismatch("", "최직원")).toBe(false);
  });
  it("끝 4자리만", () => {
    expect(maskAccount("123-456-7890")).toBe("****7890");
    expect(maskAccount("12")).toBe("****");
  });
});
