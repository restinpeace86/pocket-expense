import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BillingView } from "@/components/admin/billing-view";
import { CreditUsageSection, type CreditUsage } from "@/components/admin/credit-usage";
import { getBillingAddons, getBillingPlans, getCreditStatus } from "@/lib/admin/billing";
import { requireWorkspace } from "@/lib/auth/guards";
import { todayKst } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { BRAND } from "@/lib/brand";
import type { StorageStatus } from "@/lib/billing/storage";
import type { DocConvertQuota } from "@/lib/billing/doc-quota";
import type { BillingState } from "@/lib/billing/state";
import { portoneReady } from "@/lib/billing/server";

export const metadata = { title: `요금제 · ${BRAND.name}` };

// 화면 A-05 요금제 (spec/screens/admin-billing.md) + 크레딧 사용 내역(8-104)
export default function BillingPage({ params, searchParams }: PageProps<"/workspace/[id]/admin/billing">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-100" />}>
      <Billing params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Billing({ params, searchParams }: Pick<PageProps<"/workspace/[id]/admin/billing">, "params" | "searchParams">) {
  const { id } = await params;
  const sp = await searchParams;
  const membership = await requireWorkspace(id, { admin: true });
  const thisMonth = todayKst().slice(0, 7);
  const q = typeof sp.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) && sp.month <= thisMonth ? sp.month : thisMonth;
  const supabase = await createClient();
  const [status, plans, addons, usage, storage, storageAddons, docQuota, billingRes] = await Promise.all([
    getCreditStatus(membership.company_id),
    getBillingPlans(),
    getBillingAddons(),
    supabase.rpc("credit_usage", { p_month: q }),
    supabase.rpc("storage_addon_status"),
    supabase.from("storage_addons").select("code, storage_gb, monthly_price").order("sort_order"),
    supabase.rpc("doc_convert_quota"),
    supabase.rpc("billing_state"),
  ]);
  if (!status) notFound();
  // 정기결제(D-298·D-312): 운영자가 연 회사 + 서버에 포트원 키가 있을 때만 결제 버튼
  const billingRaw = (billingRes.data as unknown as BillingState | null) ?? null;
  const billing = billingRaw ? { ...billingRaw, open: billingRaw.open && portoneReady() } : null;
  const str = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : undefined);
  return (
    <div className="flex flex-col gap-6">
      {/* 안드로이드 설치 앱(Play 결제 정책, D-314): 요금제·결제는 앱에서 다루지 않는다 */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm" data-store-only data-store-billing-note>
        <h1 className="text-xl font-bold tracking-tight">요금제</h1>
        <p className="mt-2 break-keep text-sm text-zinc-600">앱에서는 요금제·결제를 다루지 않아요. 아래에서 영수증 사용 내역은 볼 수 있어요.</p>
      </section>
      <div data-store-hide className="flex flex-col gap-6">
      <BillingView status={status} plans={plans} addons={addons} storage={(storage.data as unknown as StorageStatus) ?? null} storageAddons={storageAddons.data ?? []} docQuota={(docQuota.data as unknown as DocConvertQuota) ?? null} billing={billing} taxOfficeHref={`/workspace/${membership.company_id}/admin/tax-office`} result={{ kind: str(sp.billing), msg: str(sp.msg) ?? str(sp.message) }} />
      </div>
      <CreditUsageSection base={`/workspace/${id}/admin/billing`} month={q} thisMonth={thisMonth} data={(usage.data as unknown as CreditUsage) ?? null} unlimited={status.exempt} />
    </div>
  );
}
