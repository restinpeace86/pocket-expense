"use client";

import { ArrowLeftRight, Send } from "lucide-react";
import { useState, useTransition } from "react";
import { thrownActionMessage } from "@/lib/action-guard";
import type { ColumnMap } from "@/lib/cards/statement";
import { itemRequestBody, KIND_SHORT, missingRequestBodies } from "@/lib/hometax/compare";
import type { HometaxCompareResponse } from "@/app/tax-office/[companyId]/hometax-actions";

type Compare = (map: ColumnMap | null) => Promise<HometaxCompareResponse>;
type Ask = (itemId: string | null, body: string) => Promise<{ ok: true } | { ok: false; error: string }>;
type Done = Extract<HometaxCompareResponse, { ok: true }>;

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const FIELDS: { key: keyof ColumnMap; label: string; optional: boolean }[] = [
  { key: "date", label: "날짜", optional: false },
  { key: "amount", label: "금액(합계)", optional: false },
  { key: "merchant", label: "가맹점·상호", optional: true },
  { key: "bizNo", label: "사업자번호", optional: true },
  { key: "card", label: "카드번호", optional: true },
  { key: "status", label: "취소 표시", optional: true },
];

// 세무사무소: 올린 홈택스 파일 하나를 회사가 넘긴 지출과 대조 (D-327). 빠진 것·안 맞는 것을 골라 회사에 바로 확인 요청
export function HometaxCompare({ compare, ask }: { compare: Compare; ask: Ask }) {
  const [res, setRes] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (map: ColumnMap | null) =>
    start(async () => {
      setError(null);
      setNote(null);
      try {
        const r = await compare(map);
        if (!r.ok) return setError(r.error);
        setRes(r);
        setPicked(new Set(r.result.missing.map((m) => m.line)));
      } catch {
        setError(thrownActionMessage());
      }
    });

  const send = (key: string, list: { itemId: string | null; body: string }[]) =>
    start(async () => {
      setError(null);
      setNote(null);
      try {
        for (const q of list) {
          const r = await ask(q.itemId, q.body);
          if (!r.ok) return setError(r.error);
        }
        setSent((s) => new Set(s).add(key));
        setNote("회사에 확인 요청을 보냈어요. 위 [확인 요청] 목록에서 답을 볼 수 있어요.");
      } catch {
        setError(thrownActionMessage());
      }
    });

  if (!res)
    return (
      <div className="mt-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(null)}
          data-hometax-compare
          className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          <ArrowLeftRight className="size-4" aria-hidden />
          {pending ? "대조하는 중..." : "회사 자료와 대조하기"}
        </button>
        {error && (
          <p role="alert" className="mt-1 break-keep text-sm text-red-700">
            {error}
          </p>
        )}
      </div>
    );

  const { result: r, kind, headers, map, month } = res;
  const missingPicked = r.missing.filter((m) => picked.has(m.line));
  const ok = r.missing.length === 0 && r.personal.length === 0 && r.extra.length === 0;
  const short = KIND_SHORT[kind];

  return (
    <div className="mt-2 min-w-0 rounded-lg border border-brand-200 bg-brand-50/40 p-3" data-hometax-compare-result>
      <p className="flex flex-wrap gap-1.5 text-xs">
        <Chip tone="ok">짝 맞음 {r.matched}건</Chip>
        <Chip tone={r.missing.length ? "bad" : "ok"}>회사 자료에 없음 {r.missing.length}건</Chip>
        {kind === "business_card" && <Chip tone={r.personal.length ? "bad" : "ok"}>사비로 청구됨 {r.personal.length}건</Chip>}
        <Chip tone={r.extra.length ? "warn" : "ok"}>홈택스에 없음 {r.extra.length}건</Chip>
        {r.cancelled > 0 && <Chip tone="muted">취소 {r.cancelled}건 뺌</Chip>}
        {r.otherMonth > 0 && <Chip tone="muted">다른 달 {r.otherMonth}줄 뺌</Chip>}
      </p>
      {ok && <p className="mt-2 break-keep text-sm font-medium text-emerald-800">홈택스 {short} 자료와 회사 자료가 모두 맞아요.</p>}
      {res.excluded > 0 && <p className="mt-1 break-keep text-xs text-zinc-600">아직 승인 안 된 지출 {res.excluded}건은 대조에서 빠져 있어요 — ‘회사 자료에 없음’에 있으면 그 건일 수 있어요.</p>}

      {r.missing.length > 0 && (
        <section className="mt-3" data-compare-missing>
          <h4 className="break-keep text-sm font-semibold text-red-800">홈택스엔 있는데 회사 자료에 없어요 ({r.missing.length}건)</h4>
          <p className="break-keep text-xs text-zinc-600">회사가 영수증을 안 올렸거나 개인 용도일 수 있어요. 골라서 한 번에 물어보세요.</p>
          <ul className="mt-1 flex flex-col divide-y divide-red-100 rounded-lg border border-red-100 bg-white">
            {r.missing.map((m) => (
              <li key={m.line} className="flex min-w-0 items-start gap-2 px-2 py-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0"
                  checked={picked.has(m.line)}
                  aria-label={`${md(m.date)} ${m.merchant} 고르기`}
                  onChange={(e) => setPicked((s) => { const n = new Set(s); if (e.target.checked) n.add(m.line); else n.delete(m.line); return n; })}
                />
                <span className="w-12 shrink-0 tabular-nums text-zinc-500">{md(m.date)}</span>
                <span className="min-w-0 flex-1 break-all">{m.merchant || "가맹점 없음"}{m.last4 && <span className="text-xs text-zinc-500"> · 카드 {m.last4}</span>}</span>
                <span className="shrink-0 font-semibold tabular-nums">{won(m.amount)}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={pending || missingPicked.length === 0 || sent.has("missing")}
            onClick={() => send("missing", missingRequestBodies(kind, missingPicked).map((body) => ({ itemId: null, body })))}
            data-compare-ask-missing
            className="mt-2 inline-flex min-h-10 items-center gap-1 rounded-lg bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50"
          >
            <Send className="size-4" aria-hidden />
            {sent.has("missing") ? "확인 요청 보냄" : `고른 ${missingPicked.length}건 회사에 확인 요청`}
          </button>
        </section>
      )}

      {r.personal.length > 0 && (
        <section className="mt-3" data-compare-personal>
          <h4 className="break-keep text-sm font-semibold text-red-800">사업용 카드 결제인데 직원 사비로 청구됐어요 ({r.personal.length}건)</h4>
          <p className="break-keep text-xs text-zinc-600">회사가 같은 돈을 직원에게 또 돌려줬을 수 있어요(이중 지급).</p>
          <ItemList
            items={r.personal.map((p) => ({ id: p.item.id, date: p.item.date, merchant: p.item.merchant, amount: p.item.amount, who: p.item.memberName }))}
            sent={sent}
            pending={pending}
            onAsk={(id) => send(`p-${id}`, [{ itemId: id, body: itemRequestBody(kind, "personal") }])}
            keyPrefix="p-"
          />
        </section>
      )}

      {r.extra.length > 0 && (
        <section className="mt-3" data-compare-extra>
          <h4 className="break-keep text-sm font-semibold text-amber-900">회사 자료엔 있는데 홈택스 {short}에 없어요 ({r.extra.length}건)</h4>
          <p className="break-keep text-xs text-zinc-600">
            {kind === "business_card"
              ? "홈택스에 등록 안 된 카드이거나 취소된 결제일 수 있어요."
              : kind === "cash_receipt"
                ? "회사 사업자번호로 ‘지출 증빙용’ 발급을 안 받았을 수 있어요."
                : "세금계산서를 아직 안 받았거나 종이로 받았을 수 있어요."}
          </p>
          <ItemList
            items={r.extra.map((e) => ({ id: e.id, date: e.date, merchant: e.merchant, amount: e.amount, who: e.memberName }))}
            sent={sent}
            pending={pending}
            onAsk={(id) => send(`e-${id}`, [{ itemId: id, body: itemRequestBody(kind, "extra") }])}
            keyPrefix="e-"
          />
        </section>
      )}

      <details className="mt-3 text-sm">
        <summary className="cursor-pointer break-keep text-zinc-600">열이 잘못 잡혔나요? 직접 고르기</summary>
        <ColumnPicker headers={headers} map={map} disabled={pending} onApply={(m) => run(m)} />
      </details>
      <p className="mt-2 break-keep text-xs text-zinc-500">
        {month.slice(0, 4)}년 {Number(month.slice(5))}월 승인된 지출과 같은 금액·날짜{kind === "tax_invoice" ? "(±7일)" : "(±1일)"}·카드 끝 4자리·사업자번호로 맞춰 봤어요. 결과는 저장하지 않아요.
      </p>
      {note && <p role="status" className="mt-1 break-keep text-sm text-emerald-700">{note}</p>}
      {error && <p role="alert" className="mt-1 break-keep text-sm text-red-700">{error}</p>}
    </div>
  );
}

function Chip({ tone, children }: { tone: "ok" | "bad" | "warn" | "muted"; children: React.ReactNode }) {
  const cls = { ok: "bg-emerald-50 text-emerald-800", bad: "bg-red-100 text-red-800", warn: "bg-amber-100 text-amber-900", muted: "bg-zinc-100 text-zinc-600" }[tone];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 font-semibold ${cls}`}>{children}</span>;
}

function ItemList({
  items,
  sent,
  pending,
  onAsk,
  keyPrefix,
}: {
  items: { id: string; date: string; merchant: string; amount: number; who: string }[];
  sent: Set<string>;
  pending: boolean;
  onAsk: (id: string) => void;
  keyPrefix: string;
}) {
  return (
    <ul className="mt-1 flex flex-col divide-y divide-zinc-100 rounded-lg border border-zinc-200 bg-white">
      {items.map((it) => (
        <li key={it.id} className="flex min-w-0 flex-col gap-1.5 px-2 py-2 text-sm sm:flex-row sm:items-center sm:gap-2">
          <span className="flex min-w-0 flex-1 items-start gap-2">
            <span className="w-12 shrink-0 tabular-nums text-zinc-500">{md(it.date)}</span>
            <span className="min-w-0 flex-1 break-keep">
              {it.merchant || "가맹점 없음"}
              {it.who && <span className="text-xs text-zinc-500"> · {it.who}</span>}
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{won(it.amount)}</span>
          </span>
          <button
            type="button"
            disabled={pending || sent.has(keyPrefix + it.id)}
            onClick={() => onAsk(it.id)}
            className="inline-flex min-h-9 shrink-0 items-center gap-1 self-end rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-medium hover:bg-zinc-50 disabled:opacity-50 sm:self-auto"
          >
            <Send className="size-3.5" aria-hidden />
            {sent.has(keyPrefix + it.id) ? "보냄" : "회사에 확인 요청"}
          </button>
        </li>
      ))}
    </ul>
  );
}

function ColumnPicker({ headers, map, disabled, onApply }: { headers: string[]; map: ColumnMap; disabled: boolean; onApply: (m: ColumnMap) => void }) {
  const [m, setM] = useState<ColumnMap>(map);
  return (
    <div className="mt-2 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3">
      {FIELDS.map((f) => {
        const v = m[f.key];
        return (
          <label key={f.key} className="flex min-w-0 flex-col gap-1 text-xs">
            <span className="font-medium text-zinc-700">{f.label}</span>
            <select
              className="min-h-10 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2 text-sm"
              value={v == null ? "" : String(v)}
              onChange={(e) => {
                const n = e.target.value === "" ? (f.key === "merchant" ? -1 : null) : Number(e.target.value);
                setM((p) => ({ ...p, [f.key]: n }));
              }}
            >
              {f.optional && <option value={f.key === "merchant" ? "-1" : ""}>없음</option>}
              {headers.map((h, i) => (
                <option key={i} value={i}>
                  {h || `${i + 1}번째 열`}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <button type="button" disabled={disabled} onClick={() => onApply(m)} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-brand-300 bg-white px-3 text-sm font-medium text-brand-800 hover:bg-brand-50 disabled:opacity-50 sm:col-span-3 sm:justify-self-start">
        이 열로 다시 대조
      </button>
    </div>
  );
}
