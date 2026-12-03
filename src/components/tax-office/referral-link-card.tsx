"use client";

import { Check, Copy, Send } from "lucide-react";
import { useState } from "react";

// 사무소 화면 [고객사 자료 제출 링크](D-332·D-333): 고객사가 이 링크로 가입하며 동의하면 우리 사무소와 바로 연결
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
    <section className="flex flex-col gap-3 rounded-xl border border-brand-200 bg-brand-50 p-4" aria-label="고객사 자료 제출 링크" data-referral-card>
      <div className="flex items-start gap-2">
        <Send className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-semibold text-zinc-900">고객사 자료 제출 링크</h2>
          <p className="break-keep text-sm text-zinc-700">
            고객사가 이 링크로 회사를 등록하면 우리 사무소와 바로 연결돼, 직원이 올린 영수증과 마감한 장부가 자동으로 들어와요. [안내 문구 복사]로 카톡·메일에 붙여 보내세요.
          </p>
          <p className="mt-1 break-keep text-xs text-zinc-500">참고: 세무사무소와 연결된 회사는 가입일부터 3달 무료예요.</p>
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
