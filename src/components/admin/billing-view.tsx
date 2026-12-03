import { BRAND } from "@/lib/brand";
import { Check, Lock } from "lucide-react";
import { SectionHeading } from "@/components/ui/help";
import type { BillingAddon, BillingPlan, CreditStatus } from "@/lib/admin/billing";
import { checkoutPrice } from "@/lib/billing/checkout";
import { planBenefits, PRICING_RULES } from "@/lib/billing/plan-benefits";
import { FEATURE_GROUPS } from "@/lib/landing/features";
import { formatWon } from "@/lib/format";
import { todayKst } from "@/lib/dates";
import { PlanChoice, PlanStorage, PlanSummary, StorageAddonPicker, StorageRequestButton } from "@/components/billing/plan-storage";
import { StorageStatusCard } from "@/components/billing/storage-status";
import type { StorageAddon, StorageStatus } from "@/lib/billing/storage";
import type { DocConvertQuota } from "@/lib/billing/doc-quota";
import { BillingResult, SubscriptionCard } from "@/components/billing/subscription-card";
import { addDays, isSubscribed, type BillingState } from "@/lib/billing/state";
import { EventBonusBanner } from "./event-bonus-banner";
import { SurveyButton } from "./survey-dialog";

// 화면 A-05 요금제 (spec/screens/admin-billing.md). 결제는 무료 제공 기간이라 전부 비활성(D-046), 카드 정보는 받지 않는다.
const DISABLED_TIP = "무료 제공 기간에는 결제할 수 없습니다";

// 무료 이용(D-201): 장수가 아니라 기간 — 가입한 달 + 다음 달 세무 마감일까지(첫 월말 마감을 해 보게). 장수는 안전 상한
const md = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
function UsageCard({ s, preview, today, taxOfficeHref }: { s: CreditStatus; preview: boolean; today: string; taxOfficeHref?: string }) {
  const left = Math.max(s.granted - s.used, 0);
  const empty = left === 0 && !s.eventEnabled;
  const low = !empty && left <= 20;
  const ended = !!s.trialEndsOn && s.trialEndsOn < today;
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
      <p className="text-sm text-zinc-600">무료 이용 중</p>
      <p className="mt-1 text-2xl font-bold">
        {s.trialEndsOn ? (ended ? "무료 기간이 끝났어요" : `${md(s.trialEndsOn)}까지 무료`) : "무료 이용 중"}
      </p>
      <p className="mt-1 break-keep text-sm text-zinc-600">
        {ended
          ? "지금은 결제 준비 중이라 그대로 계속 무료로 쓸 수 있어요. 결제가 열리면 미리 알려 드릴게요."
          : `${s.referred ? "세무사무소가 연결돼 가입일부터 3달 무료예요." : "첫 월말 마감(세무사무소 전달)까지 무료예요."} 모든 기능을 써 보세요. 결제 정보는 필요 없어요.`}
      </p>
      {!ended && s.officeTrialOpen && (
        <p className="mt-2 break-keep rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900" data-office-trial-hint>
          무료 기간 중에 <b>세무사무소를 연결하면 가입일부터 3달 무료</b>예요.
          {taxOfficeHref && !preview && (
            <a href={taxOfficeHref} className="ml-1 font-semibold underline underline-offset-2">
              세무사무소 연결 →
            </a>
          )}
        </p>
      )}
      <p className="mt-3 text-sm text-zinc-700">
        쓴 크레딧(영수증·서류 변환) <b className="tabular-nums">{s.used.toLocaleString("ko-KR")}</b>
        <span className="text-zinc-500">{s.trialStarter ? ` · 이번 달 ${left.toLocaleString("ko-KR")}장 남음(무료 기간 매월 ${s.starterReceipts}장, 1일에 새로)` : ` · 무료 기간 안전 상한 ${s.granted.toLocaleString("ko-KR")}장`}</span>
      </p>
      {empty ? (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{s.trialStarter ? `이번 달 무료 장수를 모두 썼어요. 다음 달 1일에 ${s.starterReceipts}장이 새로 채워져요. 그 전까지 영수증 업로드가 멈춰요.` : "무료 기간 안전 상한을 모두 사용했습니다. 영수증 업로드가 중지되었습니다."}</p>
      ) : low ? (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {s.trialStarter ? `이번 달 ${left}장 남았어요.` : `안전 상한까지 ${left}장 남았습니다.`}{s.eventEnabled && ` 다 쓰면 이벤트로 ${s.eventAmount}장이 추가 지급됩니다.`}
        </p>
      ) : null}
      {/* 후기 = 첫 결제 50% 할인 쿠폰(D-201). 무료 기간이 3일 안으로 남았거나 끝났으면 눈에 띄게 */}
      <div className="mt-4 border-t border-zinc-100 pt-4">
        <SurveyButton done={s.surveyDone} emphasize={ended || (!!s.trialEndsOn && daysBetween(today, s.trialEndsOn) <= 3)} preview={preview} />
      </div>
    </section>
  );
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// 이번 달 서류 → 엑셀 변환 무료 횟수(D-265) — 관리자만. 넘으면 크레딧으로 계속, 매월 1일 다시 채워짐
function DocConvertQuotaCard({ q, today }: { q: DocConvertQuota; today: string }) {
  const pct = q.unlimited ? 0 : q.limit ? Math.min(100, Math.round((q.used / q.limit) * 100)) : 100;
  const over = !q.unlimited && q.used >= q.limit;
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  const next = m === 12 ? `${y + 1}년 1월 1일` : `${m + 1}월 1일`;
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm" data-doc-quota={q.used}>
      <p className="flex items-baseline justify-between gap-2 text-sm">
        <b className="text-zinc-900">이번 달 서류 → 엑셀 변환</b>
        <span className="tabular-nums text-zinc-700" data-doc-quota-text>
          {q.used.toLocaleString("ko-KR")} / {q.unlimited ? "무제한" : `${q.limit.toLocaleString("ko-KR")}건`}
        </span>
      </p>
      {!q.unlimited && (
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-zinc-100" aria-hidden>
          <div className={`h-full rounded-full ${over ? "bg-amber-500" : "bg-sky-600"}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      <p className="mt-2 break-keep text-xs text-zinc-600">
        {q.plan} 기준 · {next}에 다시 채워져요. {over ? "이번 달 무료 횟수를 다 써서 지금은 크레딧으로 변환돼요(1쪽 1크레딧)." : "넘으면 크레딧으로 계속 변환돼요. 직원 화면에는 횟수가 보이지 않아요."}
      </p>
    </section>
  );
}

// 후기 쿠폰(D-201)이 있으면 정가에 줄을 긋고 50% 할인가·부가세 포함 결제 금액을 보여 준다(월간만). 없으면 정가 + 쿠폰 안내
// D-262 → D-270: 저장 공간 추가는 카드 밖 한 영역에서 고름 → 카드의 매월 결제 금액 = 요금제 + 추가 공간, 결제는 준비 중
// D-272: 카드 하나 고르기(카드 가격은 그대로) → 아래 [선택한 구성]에 합계 + 결제 버튼(결제 준비 중)
function PlanCard({ plan, coupon }: { plan: BillingPlan; coupon: boolean }) {
  const c = checkoutPrice(plan.monthly_price, coupon);
  return (
    <PlanChoice
      code={plan.code}
      name={plan.name}
      className={`relative flex flex-col rounded-xl border-2 bg-white p-5 ${plan.is_featured ? "border-brand-300" : "border-zinc-200"}`}
      selectedClass="!border-brand-600 ring-2 ring-brand-600/20"
    >
      {plan.is_featured && <span className="absolute -top-3 left-5 rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-semibold text-white">추천</span>}
      <span className="text-xs text-zinc-500">{plan.recommended_size}</span>
      <h3 className="mt-1 text-lg font-semibold">{plan.name}</h3>
      {c.coupon ? (
        <>
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-600">후기 쿠폰 · 첫 결제 50% 할인</span>
            <s className="text-sm text-zinc-400 tabular-nums">{formatWon(c.list)}</s>
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            <span className="whitespace-nowrap">{formatWon(c.supply)}</span>
            <span className="text-sm font-normal text-zinc-500"> / 첫 달</span>
            <span className="ml-1 text-xs font-normal text-zinc-400">(VAT 별도)</span>
          </p>
          <p className="text-xs text-zinc-500">
            <span className="whitespace-nowrap">첫 달 결제 {formatWon(c.total)}(VAT 포함)</span> · <span className="whitespace-nowrap">다음 달부터 월 {formatWon(c.list)}</span>
          </p>
        </>
      ) : (
        <p className="mt-3 text-2xl font-bold tabular-nums">
          <span className="whitespace-nowrap">{formatWon(plan.monthly_price)}</span>
          <span className="text-sm font-normal text-zinc-500"> / 월</span>
          <span className="ml-1 text-xs font-normal text-zinc-400">(VAT 별도)</span>
        </p>
      )}
      {!c.coupon && <p className="mt-1 break-keep text-xs text-rose-600">후기를 남기면 첫 결제 50% 할인 쿠폰을 드려요</p>}
      {/* 이 가격에 포함(D-198): 직원 수·AI 영수증 읽기·모든 기능 */}
      <p className="mt-4 text-xs font-medium text-zinc-500">이 가격에 포함</p>
      <ul className="mt-1.5 flex flex-col gap-2">
        {planBenefits(plan).map((b) => (
          <li key={b.label} className="flex gap-2 text-sm">
            <Check className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
            <span className="min-w-0">
              <span className="block break-keep text-zinc-900">{b.label}</span>
              {b.sub && <span className="block break-keep text-xs text-zinc-500">{b.sub}</span>}
            </span>
          </li>
        ))}
      </ul>
    </PlanChoice>
  );
}

// 추가 크레딧(애드온, D-133): 기본 장수를 다 썼을 때만 나타난다. 결제 연동 전이라 버튼은 비활성
function AddonCard({ addons }: { addons: BillingAddon[] }) {
  if (!addons.length) return null;
  return (
    <section className="rounded-xl border border-brand-200 bg-brand-50 p-5" aria-labelledby="addon-title">
      <h2 id="addon-title" className="font-semibold text-zinc-900">
        추가 크레딧 충전
      </h2>
      <p className="mt-1 text-sm text-zinc-700">남은 영수증을 모두 썼어요. 다음 달까지 기다리지 않고 필요한 만큼 더 쓸 수 있어요.</p>
      <ul className="mt-3 flex flex-col gap-2">
        {addons.map((a) => (
          <li key={a.code} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3">
            <p>
              <b>영수증 {a.receipts.toLocaleString("ko-KR")}장</b>
              <span className="ml-2 whitespace-nowrap tabular-nums">{formatWon(a.price)}</span>
              <span className="ml-1 text-xs text-zinc-400">(VAT 별도)</span>
            </p>
            <span title={DISABLED_TIP}>
              <button type="button" disabled className="min-h-11 cursor-not-allowed rounded-xl bg-zinc-200 px-4 text-sm font-semibold text-zinc-500">
                충전하기 (결제 준비 중)
              </button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PaymentForm() {
  const input = "min-h-11 w-full cursor-not-allowed rounded-xl border border-zinc-200 bg-zinc-100 px-3 text-base text-zinc-400 placeholder:text-zinc-400";
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5" title={DISABLED_TIP}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">결제 수단</h2>
        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-600">
          <Lock className="size-3.5" />
          결제 준비 중
        </span>
      </div>
      {/* U-17(D-307): 모양은 Spec §4대로 두고, 입력해야 하는지 헷갈리지 않게 한 줄 */}
      <p className="mt-1 break-keep text-sm text-zinc-600" data-payment-note>
        지금은 아무것도 입력하지 않아도 돼요. 결제가 열리면 미리 알려 드리고, 그때 여기서 카드를 등록해요.
      </p>
      {/* 입력 모양만 보여 준다. disabled라 입력·전송이 되지 않고, 이름(name)이 없어 어떤 값도 서버로 가지 않는다 */}
      <fieldset disabled className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm text-zinc-500 sm:col-span-2">
          카드번호
          <input className={input} placeholder="0000-0000-0000-0000" autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-zinc-500">
          유효기간
          <input className={input} placeholder="MM / YY" autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-zinc-500">
          결제 주기
          <select className={input}>
            <option>월간 자동결제</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-zinc-500 sm:col-span-2">
          <input type="checkbox" className="size-4" />
          유료 서비스 이용약관 및 자동결제에 동의합니다
        </label>
      </fieldset>
    </section>
  );
}

// 운영사 결제 면제(D-294): 무료 기간·결제 대신 이 카드 하나
function ExemptCard({ plan }: { plan?: BillingPlan }) {
  return (
    <section className="rounded-xl border border-brand-200 bg-brand-50 p-5" data-billing-exempt>
      <p className="text-sm font-semibold text-brand-800">운영사 계정</p>
      <p className="mt-1 text-2xl font-bold">결제 없이 이용</p>
      <p className="mt-2 break-keep text-sm text-zinc-700">
        이 회사는 {BRAND.name} 운영사 계정이라 결제하지 않아요. 무료 기간 끝도 없고, {plan ? `${plan.name} 플랜` : "가장 높은 플랜"} 기준(저장 공간·양식 칸·서류 변환)으로 모든 기능을 써요.
      </p>
    </section>
  );
}

export function BillingView({
  status,
  plans,
  addons = [],
  storage = null,
  storageAddons = [],
  docQuota = null,
  preview = false,
  today = todayKst(),
  billing = null,
  result,
  taxOfficeHref,
}: {
  taxOfficeHref?: string; // 세무사무소 연결 화면(3달 무료 안내, D-333)
  status: CreditStatus;
  plans: BillingPlan[];
  addons?: BillingAddon[];
  storage?: StorageStatus | null;
  storageAddons?: StorageAddon[];
  docQuota?: DocConvertQuota | null;
  preview?: boolean;
  today?: string;
  billing?: BillingState | null; // 정기결제(D-298) — 결제가 열린 회사만 open
  result?: { kind?: string; msg?: string };
}) {
  const exhausted = status.granted - status.used <= 0;
  const open = !!billing?.open && !status.exempt;
  const sub = open ? billing!.subscription : null;
  const subscribed = isSubscribed(sub);
  // 무료 기간이 남았고 결제한 적 없으면 첫 결제 = 무료 기간 끝난 다음 날
  const firstOn = !status.purchased && status.trialEndsOn && status.trialEndsOn >= today ? addDays(status.trialEndsOn, 1) : null;
  const payMode = !open ? undefined : subscribed ? { mode: "subscribed" as const, plan: sub!.plan_code, gb: sub!.storage_gb, scheduled: sub!.status === "scheduled" } : { mode: "open" as const, coupon: status.coupon, firstOn };
  if (status.exempt) {
    return (
      <>
        <SectionHeading as="h1" title="요금제" summary="운영사 계정이라 결제 없이 모든 기능을 써요." />
        <ExemptCard plan={plans.find((p) => p.code === "pro")} />
        {docQuota && <DocConvertQuotaCard q={docQuota} today={today} />}
        {storage && <StorageStatusCard status={storage} exempt />}
      </>
    );
  }
  return (
    <>
      {status.showEventBanner && <EventBonusBanner amount={status.eventAmount} count={status.eventCount} total={status.eventTotal} preview={preview} />}
      <SectionHeading
        as="h1"
        title="요금제"
        summary="모든 기능이 포함된 월 구독이에요. 인원 제한은 없고, AI 영수증 읽기 장수·저장 공간으로 플랜을 골라요. 지금은 첫 월말 마감까지 무료 이용 기간이라 결제하지 않고 쓰실 수 있어요."
        helpId="billing"
        help={
          <>
            <p>영수증 사진·파일 1장을 올릴 때마다 1장이 빠집니다. 같은 항목의 사진 교체·영수증 없는 항목은 빠지지 않고, 지워도 돌려받지 않습니다.</p>
            <p>가격은 공급가액이며 결제 시 부가세 10%가 더해지고 세금계산서가 발행됩니다. 예: 프로 49,000원 + 부가세 4,900원 = 53,900원.</p>
            <p>매월 제공되는 기본 장수 중 남은 장수는 다음 달로 넘어가지 않아요. 다 쓰면 그때만 추가 크레딧(50장 8,000원)을 살 수 있어요.</p>
          </>
        }
      />
      {open && <BillingResult kind={result?.kind} msg={result?.msg} />}
      {open && billing && <SubscriptionCard billing={billing} plans={plans} storageAddons={storageAddons} creditsLeft={Math.max(status.granted - status.used, 0)} />}
      {!(sub && (sub.status === "active" || sub.status === "past_due")) && <UsageCard s={status} preview={preview} today={today} taxOfficeHref={taxOfficeHref} />}
      {docQuota && <DocConvertQuotaCard q={docQuota} today={today} />}
      {storage && <StorageStatusCard status={storage} />}
      {exhausted && <AddonCard addons={addons} />}
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">정식 플랜</h2>
        <p className="-mt-1 break-keep text-sm text-zinc-600">모든 기능은 모든 플랜에 같고 인원 제한은 없어요. AI 영수증 읽기 장수·저장 공간으로 팀 규모에 맞춰 고르세요.</p>
        <PlanStorage
          addons={storageAddons}
          plans={plans.map((p) => ({ code: p.code, name: p.name, price: p.monthly_price }))}
          initialPlan={sub && subscribed ? (sub.pending_plan_code ?? sub.plan_code) : ((plans.find((p) => p.is_featured) ?? plans[0])?.code ?? "")}
          initial={sub && subscribed ? (sub.pending_storage_gb ?? sub.storage_gb) : (storage?.extra_gb ?? 0)}
        >
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label="플랜 고르기">
            {plans.map((p) => (
              <PlanCard key={p.code} plan={p} coupon={status.coupon} />
            ))}
          </ul>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <StorageAddonPicker note="모든 플랜에 같은 가격으로 더할 수 있어요. 체크하면 [선택한 구성] 합계에 더해져요. 다시 누르면 해제돼요." />
            <PlanSummary payTip={DISABLED_TIP} pay={payMode}>{storage && !subscribed && !open && <StorageRequestButton current={storage.extra_gb} pending={!!storage.pending} />}</PlanSummary>
          </div>
        </PlanStorage>
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-sm font-semibold">모든 플랜 기본 기능</p>
          {/* D-273: 랜딩과 같은 목록(구역별) */}
          <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {FEATURE_GROUPS.map((g) => (
              <div key={g.key}>
                <p className="text-sm font-semibold text-zinc-900">{g.title}</p>
                <ul className="mt-1 flex flex-col gap-1">
                  {g.items.map((t) => (
                    <li key={t} className="flex gap-1.5 text-[13px] text-zinc-700">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-brand-600" aria-hidden />
                      <span className="break-keep">{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        {/* 요금 기준(D-199) */}
        <div>
          <p className="text-sm font-semibold">요금 기준</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {PRICING_RULES.map((r) => (
              <li key={r} className="break-keep text-sm text-zinc-600">
                · {r}
              </li>
            ))}
          </ul>
        </div>
      </section>
      {!open && <PaymentForm />}
    </>
  );
}
