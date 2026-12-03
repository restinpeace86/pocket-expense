import { Gift, Landmark, ReceiptText, Send, Wallet } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Card, PageShell } from "@/components/ui/page-shell";
import { createClient } from "@/lib/supabase/server";
import { cleanReferralCode } from "@/lib/tax-office/referral";
import { BRAND, BRAND_JOSA } from "@/lib/brand";

export const metadata = { title: `세무사무소 고객사 · ${BRAND.name}`, robots: { index: false, follow: false } };

const POINTS = [
  { icon: ReceiptText, title: "영수증은 찍기만", body: "직원이 휴대폰으로 찍어 올리면 AI가 지출결의서를 채워요." },
  { icon: Wallet, title: "결재·정산까지 한곳에서", body: "대표는 승인만, 사비로 쓴 돈은 월말에 한 번에 돌려줘요." },
  { icon: Send, title: "세무사무소에 자동 전달", body: "마감하면 승인된 장부·영수증 원본이 세무사무소로 바로 가요. 따로 메일로 보내지 않아도 돼요." },
];

// 세무사무소 자료 제출 링크(D-332·D-333): 로그인 전에도 사무소 이름과 혜택(연결하면 3달 무료)을 보여 주고,
// [회사로 시작하기] → /with/코드/start(쿠키에 코드) → 로그인 → 회사 등록에서 사무소 연결을 묻는다
type Params = { params: Promise<{ code: string }> };
export default function OfficeReferralPage({ params }: Params) {
  return (
    <Suspense fallback={<div className="m-6 h-96 animate-pulse rounded-xl bg-zinc-100" />}>
      <Referral params={params} />
    </Suspense>
  );
}

async function Referral({ params }: Params) {
  const code = cleanReferralCode((await params).code);
  const supabase = await createClient();
  const { data: officeName } = code ? await supabase.rpc("office_referral_info", { p_code: code }) : { data: null };
  return (
    <PageShell>
      <div className="flex flex-col gap-2 pt-8">
        <p className="flex items-center gap-1.5 text-sm font-medium text-brand-700">
          <Landmark className="size-4" aria-hidden />
          {officeName ? `${officeName} 고객사` : BRAND.name}
        </p>
        <h1 className="text-balance break-keep text-2xl font-bold tracking-tight">직원 경비, 세무사에게 넘기기까지 한 번에</h1>
        <p className="break-keep text-zinc-600">
          {officeName
            ? `회사를 등록할 때 ${officeName}와(과) 연결하면, 직원이 올린 영수증과 마감한 장부가 매달 이 사무소로 바로 넘어가요. 따로 모아 보내지 않아도 돼요.`
            : `${BRAND_JOSA.eun} 직원 영수증부터 결재·정산·세무사무소 전달까지 한곳에서 끝내는 경비 관리 서비스예요.`}
        </p>
        {officeName ? (
          <p className="flex items-start gap-2 break-keep rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900" data-referral-benefit>
            <Gift className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <b>세무사무소와 연결해 시작하면 가입일부터 3달 무료</b>예요. 결제 정보는 필요 없어요.
            </span>
          </p>
        ) : (
          <p role="alert" className="break-keep rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
            이 소개 링크는 맞지 않거나 바뀌었어요. 세무사무소에 새 링크를 요청하거나, 아래에서 그냥 시작할 수 있어요(첫 월말 마감까지 무료, 세무사무소를 연결하면 3달).
          </p>
        )}
      </div>
      <Card>
        <ul className="flex flex-col gap-4">
          {POINTS.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-zinc-900">{title}</span>
                <span className="block break-keep text-sm text-zinc-600">{body}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Link
        href={officeName ? `/with/${code}/start` : "/login?next=%2Fonboarding%2Fcreate-company"}
        prefetch={false}
        className="inline-flex min-h-12 items-center justify-center rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700"
        data-referral-start
      >
        회사로 시작하기
      </Link>
      <p className="text-center text-xs text-zinc-500">카카오 또는 Google 계정으로 로그인한 뒤 회사를 등록해요. 직원은 회사 관리자에게 받은 초대 링크로 가입해 주세요.</p>
    </PageShell>
  );
}
