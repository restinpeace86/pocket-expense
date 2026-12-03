import { Suspense } from "react";
import { PayoutsView } from "@/components/claims/payouts-view";
import { SectionHeading } from "@/components/ui/help";
import { requireWorkspace } from "@/lib/auth/guards";
import { getPayoutGroups } from "@/lib/claims/payouts";
import Link from "next/link";
import { currentMonthKst } from "@/lib/dates";
import { mdDayLabel, upcomingPayout } from "@/lib/expense/deadline";
import { getHolidays } from "@/lib/expense/holidays";
import { todayKst } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { BRAND } from "@/lib/brand";

export const metadata = { title: `정산 지급 관리 · ${BRAND.name}` };

// 화면 A-02 정산 지급 관리 (admin-payouts.md)
export default function PayoutsPage({ params, searchParams }: PageProps<"/workspace/[id]/admin/payouts">) {
  return (
    <>
      <SectionHeading
        as="h1"
        title="정산 지급 관리"
        summary="승인된 결의서 중 직원에게 돌려줄 사비(또는 받을 법인카드 개인 부담금)가 남은 건이에요. 회사 은행에서 이체한 뒤 지급 완료로 처리해 주세요."
      />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-zinc-100" />}>
        <Payouts params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Payouts({ params, searchParams }: Pick<PageProps<"/workspace/[id]/admin/payouts">, "params" | "searchParams">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const membership = await requireWorkspace(id, { admin: true });
  const tab = sp.tab === "paid" ? "paid" : "waiting";
  const supabase = await createClient();
  const [groups, { data: co }, holidays] = await Promise.all([getPayoutGroups(membership.company_id, tab), supabase.from("companies").select("payout_day").eq("id", membership.company_id).single(), getHolidays()]);
  const day = co?.payout_day ?? null;
  // 정산 지급일(D-330): 다음 지급일 = 지난달 정산분의 지급일(지났으면 그다음)
  const [y, m] = currentMonthKst().split("-").map(Number);
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const next = day ? upcomingPayout(prev, day, holidays, todayKst()).date : null;
  return (
    <div className="flex flex-col gap-4">
      <p className="break-keep rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-700" data-payout-day-note>
        {day ? (
          <>
            정산 지급일 <b>매월 {day}일</b> · 다음 지급일 <b>{mdDayLabel(next!)}</b>. 직원 [정산 내역]에도 지급 예정일로 보여요.{" "}
          </>
        ) : (
          <>정산 지급일을 정하면 직원이 언제 받는지 화면에서 알 수 있어요. </>
        )}
        <Link href={`/workspace/${id}/admin/settings/closing`} className="font-semibold text-brand-700 underline underline-offset-2">
          {day ? "바꾸기" : "정산 지급일 정하기"}
        </Link>
      </p>
      <PayoutsView key={tab} groups={groups} tab={tab} base={`/workspace/${id}/admin/payouts`} claimsBase={`/workspace/${id}/admin/claims`} />
    </div>
  );
}
