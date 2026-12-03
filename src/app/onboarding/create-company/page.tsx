import { Suspense } from "react";
import { CreateCompanyForm } from "@/components/onboarding/create-company-form";
import { Card, PageShell } from "@/components/ui/page-shell";
import { requireNoMembership } from "@/lib/auth/guards";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { cleanReferralCode, OFFICE_REF_COOKIE } from "@/lib/tax-office/referral";
import { BRAND } from "@/lib/brand";

export const metadata = { title: `회사 등록 · ${BRAND.name}` };

// 회사 생성 위저드 (spec/screens/admin-onboarding.md). 로그인(Step 1)은 /login에서, 여기는 Step 2~3.
export default function CreateCompanyPage() {
  return (
    <PageShell>
      <div className="pt-6">
        <p className="text-sm font-medium text-blue-600">회사 등록</p>
        <h1 className="text-2xl font-bold tracking-tight">우리 회사 정보를 입력해 주세요</h1>
        <p className="mt-1 text-sm text-zinc-600">등록하면 첫 월말 마감까지(세무사무소 소개면 3번까지) 무료로 모든 기능을 쓸 수 있어요. 결제는 필요 없습니다.</p>
      </div>
      <Card>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-zinc-100" />}>
          <Guarded />
        </Suspense>
      </Card>
    </PageShell>
  );
}

async function Guarded() {
  await requireNoMembership("/onboarding/create-company");
  // 세무사무소 소개 링크로 왔으면(D-332) 사무소 이름을 확인해 혜택·연결 체크를 보여 준다
  const code = cleanReferralCode((await cookies()).get(OFFICE_REF_COOKIE)?.value);
  const { data: officeName } = code ? await (await createClient()).rpc("office_referral_info", { p_code: code }) : { data: null };
  return <CreateCompanyForm referral={code && officeName ? { code, officeName } : null} />;
}
