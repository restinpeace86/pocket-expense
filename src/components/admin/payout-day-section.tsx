"use client";

import { Banknote, Loader2 } from "lucide-react";
import { useState, useTransition } from "react";
import { setPayoutDayAction as setPayoutDayActionRaw } from "@/app/workspace/[id]/admin/settings/actions";
import { guarded } from "@/lib/action-guard";
import { claimCutoff, mdDayLabel, monthLabel, payoutDate } from "@/lib/expense/deadline";

const setPayoutDayAction = guarded(setPayoutDayActionRaw);
const DAYS = Array.from({ length: 28 }, (_, i) => i + 1);
const nextMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
};

// 정산 지급일(D-330): 회사가 정하는 매월 N일. 정하면 직원 [정산 내역]·상신 창에 지급 예정일이 보인다.
// 마감 일정(고정 규칙) 아래에 두고, 고른 날로 '이번 달 사용분은 언제 받는지'를 바로 보여 준다
export function PayoutDaySection({ initial, month, holidays }: { initial: number | null; month: string; holidays: string[] }) {
  const [day, setDay] = useState<number | null>(initial);
  const [saved, setSaved] = useState<number | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const dirty = day !== (saved === undefined ? initial : saved);
  const cutoff = claimCutoff(month, holidays);
  const m = monthLabel(month);

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm" aria-label="정산 지급일" data-payout-day-section>
      <h2 className="flex items-center gap-1.5 text-lg font-semibold">
        <Banknote className="size-5 text-zinc-500" aria-hidden />
        정산 지급일 <span className="text-xs font-normal text-zinc-500">[회사가 정해요 · 선택]</span>
      </h2>
      <p className="mt-1 break-keep text-sm text-zinc-600">
        직원이 사비로 쓴 돈을 돌려주는 날이에요. 정하면 직원의 [정산 내역]과 결의서 상신 창에 &ldquo;지급 예정일&rdquo;이 보여요. 이체는 지금처럼 회사 은행에서 직접 해요.
      </p>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex flex-col gap-1 text-sm font-medium sm:w-56">
          매월
          <select
            name="payoutDay"
            value={day ?? ""}
            onChange={(e) => {
              setDay(e.target.value ? Number(e.target.value) : null);
              setError(null);
            }}
            className="min-h-11 rounded-xl border border-zinc-300 bg-white px-3 text-base"
          >
            <option value="">정하지 않음</option>
            {DAYS.map((d) => (
              <option key={d} value={d}>
                {d}일
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={pending || !dirty}
          onClick={() =>
            start(async () => {
              const r = await setPayoutDayAction(day);
              if (r.error) setError(r.error);
              else setSaved(day);
            })
          }
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {pending && <Loader2 className="size-4 animate-spin" />}저장
        </button>
      </div>
      <p className="mt-2 break-keep text-xs text-zinc-500">세무 마감(5일)까지 승인이 끝나니 6일 이후를 권해요. 주말·공휴일이면 앞 영업일로 당겨요.</p>
      {day !== null && (
        <div className="mt-3 rounded-lg bg-zinc-50 px-3 py-2.5 text-sm text-zinc-700" data-payout-example>
          <p className="font-medium text-zinc-900">이렇게 지급돼요</p>
          <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-5">
            <li className="break-keep">
              {m}에 쓰고 {mdDayLabel(cutoff)}까지 상신 → <b>{mdDayLabel(payoutDate(month, day, holidays))}</b> 지급
            </li>
            <li className="break-keep">
              {mdDayLabel(cutoff)}이 지나 상신(늦은 청구) → 한 달 뒤 <b>{mdDayLabel(payoutDate(nextMonth(month), day, holidays))}</b> 지급
            </li>
          </ul>
        </div>
      )}
      {saved !== undefined && !dirty && !error && (
        <p className="mt-2 text-sm text-green-700" role="status">
          {saved === null ? "정산 지급일을 정하지 않음으로 저장했어요." : `매월 ${saved}일로 저장했어요. 변경 이력에도 남아요.`}
        </p>
      )}
      {error && (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
