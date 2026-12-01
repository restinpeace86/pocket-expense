"use client";

import { ClipboardList, Printer } from "lucide-react";
import type { SetupPrep } from "@/lib/admin/setup-wizard";

// 시작 전에 챙기면 빨라요(9-51): 최초 1회 설정 화면 위 — 처음엔 펼쳐 두고, 시작한 뒤엔 접어 둠. [인쇄하기] = 목록만 새 창으로 인쇄
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

export function SetupPrepList({ prep, open, brand }: { prep: SetupPrep[]; open: boolean; brand: string }) {
  const print = () => {
    const w = window.open("", "_blank", "width=720,height=900");
    if (!w) return;
    const rows = prep.map((p) => `<li><b>${esc(p.label)}</b> — ${p.items.map(esc).join(" · ")}<span class="box"></span></li>`).join("");
    w.document.write(
      `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(brand)} 설정 준비물</title><style>body{font-family:"Malgun Gothic",sans-serif;padding:32px;color:#18181b;word-break:keep-all}h1{font-size:20px;margin:0 0 4px}p{color:#52525b;font-size:13px;margin:0 0 16px}ol{padding-left:20px;margin:0}li{font-size:14px;line-height:1.5;padding:8px 0;border-bottom:1px solid #e4e4e7;position:relative;padding-right:32px}.box{position:absolute;right:0;top:10px;width:16px;height:16px;border:1.5px solid #71717a;border-radius:3px}</style></head><body><h1>${esc(brand)} 최초 1회 설정 — 미리 챙길 것</h1><p>모아 두면 설정이 10~20분이면 끝나요. 없는 건 건너뛰고 나중에 넣어도 돼요.</p><ol>${rows}</ol></body></html>`,
    );
    w.document.close();
    w.focus();
    w.print();
  };
  return (
    <details open={open} className="group rounded-xl border border-zinc-200 bg-white shadow-sm" data-setup-prep>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <ClipboardList className="size-4 shrink-0 text-brand-600" aria-hidden />
        <span className="min-w-0 flex-1">시작 전에 챙기면 빨라요</span>
        <span className="text-xs font-normal text-zinc-500 group-open:hidden">펼치기</span>
      </summary>
      <div className="flex flex-col gap-3 border-t border-zinc-100 px-4 pb-4 pt-3">
        <p className="break-keep text-[13px] text-zinc-600">설정은 입력보다 정보를 찾는 데 시간이 더 걸려요. 아래를 미리 모아 두면 10~20분이면 끝나요. 없는 건 건너뛰고 나중에 넣어도 돼요.</p>
        <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {prep.map((p) => (
            <li key={p.step} className="break-keep text-sm leading-relaxed text-zinc-700" data-setup-prep-item={p.step}>
              <b className="text-zinc-900">{p.label}</b> · {p.items.join(" · ")}
            </li>
          ))}
        </ul>
        <button type="button" onClick={print} className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-lg border border-zinc-200 bg-white px-4 text-sm font-medium hover:bg-zinc-50" data-setup-prep-print>
          <Printer className="size-4" aria-hidden />
          인쇄하기
        </button>
      </div>
    </details>
  );
}
