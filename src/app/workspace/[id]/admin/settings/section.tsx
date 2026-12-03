import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { CompanySettingsForm, type SettingsSection } from "@/components/admin/company-settings-form";
import { FixedClosingSection } from "@/components/admin/fixed-closing-section";
import { PayoutDaySection } from "@/components/admin/payout-day-section";
import { getCompanySettings, getPayoutDay } from "@/lib/admin/queries";
import { requireWorkspace } from "@/lib/auth/guards";
import { currentMonthKst } from "@/lib/dates";
import { claimCutoff, taxCloseDue } from "@/lib/expense/deadline";
import { getHolidays } from "@/lib/expense/holidays";

// 설정 탭(D-251) 공통: 회사정보·식대·유류비·일비는 같은 저장(update_company_settings)을 영역만 나눠 보여 준다
type Params = PageProps<"/workspace/[id]/admin/settings">["params"];

export function SettingsSectionPage({ title, params, show, extra }: { title: string; params: Params; show: SettingsSection[] | "closing"; extra?: ReactNode }) {
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-100" />}>
        <Content params={params} show={show} />
      </Suspense>
      {extra}
    </>
  );
}

async function Content({ params, show }: { params: Params; show: SettingsSection[] | "closing" }) {
  const { id } = await params;
  const membership = await requireWorkspace(id, { admin: true });
  if (show === "closing") {
    const holidays = await getHolidays();
    const month = currentMonthKst();
    const payoutDay = await getPayoutDay(membership.company_id);
    return (
      <div className="flex flex-col gap-4">
        <FixedClosingSection dates={{ month, claimCutoff: claimCutoff(month, holidays), taxDue: taxCloseDue(month, holidays) }} />
        {/* 정산 지급일(D-330): 회사가 정하는 값 — 고정 마감 일정 아래 */}
        <PayoutDaySection initial={payoutDay} month={month} holidays={holidays} />
      </div>
    );
  }
  const settings = await getCompanySettings(membership.company_id);
  if (!settings) notFound();
  return <CompanySettingsForm settings={settings} show={show} />;
}
