"use client";

import { Check, Copy, Gift } from "lucide-react";
import { useState } from "react";

// 사무소 화면 [고객사 초대 링크](D-332): 이 링크로 가입한 회사 = 월말 마감 3번까지 무료 + (동의하면) 우리 사무소와 바로 연결
export function ReferralLinkCard({ link, message }: { link: string; message: string }) {
  const [copied, setCopied] = useState<"link" | "message" | null>(null);
  const copy = async (kind: "link" | "message") => {
    try {
      await navigator.clipboard.writeText(kind === "link" ? link : message);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopied(null);
    }
  };
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4" aria-label="고객사 초대 링크" data-referral-card>
      <div className="flex items-start gap-2">
        <Gift className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-semibold text-zinc-900">고객사 초대 링크</h2>
          <p className="break-keep text-sm text-zinc-700">
            이 링크로 가입한 회사는 <b>월말 마감 3번까지 무료</b>예요(일반 가입은 첫 마감까지). 가입할 때 동의하면 우리 사무소와 바로 연결돼 마감 자료가 자동으로 들어와요.
          </p>
        </div>
      </div>
      <p className="break-all rounded-lg bg-white px-3 py-2 font-mono text-sm text-zinc-800" data-referral-link>
        {link}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <button type="button" onClick={() => copy("link")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
          {copied === "link" ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied === "link" ? "복사했어요" : "링크 복사"}
        </button>
        <button type="button" onClick={() => copy("message")} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-brand-300 bg-white px-4 text-sm font-semibold text-brand-800 hover:bg-brand-100">
          {copied === "message" ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied === "message" ? "복사했어요" : "안내 문구 복사"}
        </button>
      </div>
    </section>
  );
}
