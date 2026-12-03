import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushToMembers } from "@/lib/push/server";
import { postNoticeCards } from "./card";
import { holderMismatch, maskAccount, type BankAccount } from "@/lib/employee/bank";

// 직원이 정산 계좌를 바꾸거나 지우면 회사 관리자(본인 제외)에게 앱 알림 + 채팅 [알림]방 카드(D-329).
// 계좌번호는 끝 4자리만. 실패해도 저장은 그대로(알림만 못 감)
export async function notifyBankChanged(p: { companyId: string; memberId: string; name: string; after: BankAccount | null }): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const { data: admins } = await admin.from("members").select("id").eq("company_id", p.companyId).eq("status", "approved").in("role", ["super_admin", "admin"]).neq("id", p.memberId);
  const ids = (admins ?? []).map((m) => m.id);
  if (!ids.length) return;
  const title = `${p.name}님 정산 계좌가 바뀌었어요`;
  const body = p.after
    ? `새 계좌: ${p.after.bank_name} ${maskAccount(p.after.account_number)} · 예금주 ${p.after.account_holder}${holderMismatch(p.after.account_holder, p.name) ? " (직원 이름과 달라요)" : ""}. 이체 전에 본인이 바꾼 게 맞는지 확인해 주세요.`
    : `${p.name}님이 정산 계좌를 지웠어요. 다시 등록할 때까지 정산 지급 화면에 '계좌 미등록'으로 보여요.`;
  const url = `/workspace/${p.companyId}/admin/payouts`;
  await pushToMembers(p.companyId, ids, { title, body, url, tag: `bank-${p.memberId}` }).catch(() => null);
  await postNoticeCards(admin, p.companyId, ids, { title, lines: [body], url }).catch(() => 0);
}
