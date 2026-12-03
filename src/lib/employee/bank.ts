// 정산 계좌 확인 규칙(D-329): 바뀌었는지 · 예금주가 직원 이름과 다른지 · 알림용 가린 번호
export type BankAccount = { bank_name: string; account_number: string; account_holder: string };

const squash = (s: string) => s.replace(/[\s-]/g, "");

// 은행·계좌번호·예금주 중 하나라도 다르면 바뀐 것(띄어쓰기·- 차이는 같은 것으로)
export function bankChanged(before: BankAccount | null, after: BankAccount | null): boolean {
  if (!before && !after) return false;
  if (!before || !after) return true;
  return squash(before.bank_name) !== squash(after.bank_name) || squash(before.account_number) !== squash(after.account_number) || squash(before.account_holder) !== squash(after.account_holder);
}

// 예금주가 직원 이름과 다름(띄어쓰기는 무시). 둘 중 하나가 비면 판단하지 않음
export function holderMismatch(holder: string | null | undefined, name: string | null | undefined): boolean {
  const h = squash(holder ?? "");
  const n = squash(name ?? "");
  return !!h && !!n && h !== n;
}

// 알림에는 끝 4자리만
export function maskAccount(num: string): string {
  const d = num.replace(/\D/g, "");
  return d.length <= 4 ? "****" : `****${d.slice(-4)}`;
}
