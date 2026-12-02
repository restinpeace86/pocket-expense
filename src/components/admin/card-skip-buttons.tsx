"use client";

import { useState, useTransition } from "react";
import { skipCardReconcileAction, unskipCardReconcileAction } from "@/app/workspace/[id]/admin/corporate-cards/reconcile/actions";
import { cardSkipLabel, type CardSkipState } from "@/lib/cards/skip";

// 카드 대조 안내: [1주일 뒤에 다시 보기] [이번 달은 안 할게요] / 미룬 뒤엔 [다시 보기] (D-324)
export function CardSkipButtons({ month, skip }: { month: string; skip: CardSkipState }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error: string | null }>) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (r.error) setError(r.error);
    });
  };
  const btn = "inline-flex min-h-10 items-center justify-center rounded-lg border px-3 text-sm font-medium disabled:opacity-50";
  return (
    <div className="flex flex-col gap-1.5" data-card-skip>
      {skip.active ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="break-keep text-sm text-zinc-600">{cardSkipLabel(skip)}</span>
          <button type="button" disabled={pending} onClick={() => run(() => unskipCardReconcileAction(month))} className={`${btn} border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50`} data-card-unskip>
            다시 보기
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} onClick={() => run(() => skipCardReconcileAction(month, 7))} className={`${btn} border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50`} data-card-snooze>
            1주일 뒤에 다시 보기
          </button>
          <button type="button" disabled={pending} onClick={() => run(() => skipCardReconcileAction(month, null))} className={`${btn} border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50`} data-card-skip-month>
            이번 달은 안 할게요
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
