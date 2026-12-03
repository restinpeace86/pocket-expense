import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushToOfficeMembers } from "@/lib/push/server";

// 자료 제출 링크로 새 회사가 가입(D-332·D-333) → 그 사무소 관리자들에게 앱 알림. 연결 동의 여부도 알려 준다(개인정보 없음: 회사 이름만)
export async function notifyOfficeReferral(officeId: string, companyName: string, connected: boolean): Promise<void> {
  const admin = createAdminClient();
  if (!admin) return;
  const { data } = await admin.from("tax_office_members").select("id").eq("office_id", officeId).eq("role", "admin").eq("status", "active");
  const ids = (data ?? []).map((m) => m.id);
  if (!ids.length) return;
  await pushToOfficeMembers(ids, {
    title: "자료 제출 링크로 새 고객사가 가입했어요",
    body: connected ? `${companyName} — 우리 사무소와 연결됐어요. 고객사 현황에서 담당 세무사를 배정해 주세요.` : `${companyName} — 연결은 하지 않았어요. 필요하면 고객사에 연결을 요청해 주세요.`,
    url: "/tax-office",
    tag: `referral-${officeId}`,
  });
}
