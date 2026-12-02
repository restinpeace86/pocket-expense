import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { guideGroups } from "@/lib/cards/issuers";

// 카드 내역 대조 — 등록된 법인카드의 카드사·종류에 맞춘 내려받기 안내(D-323). 카드사 사이트 링크는 카드사마다 다르게
export function CardDownloadGuide({ cards, month, settingsHref }: { cards: { nickname: string; last4: string; issuer: string | null; card_kind: string | null }[]; month: string; settingsHref: string }) {
  const m = Number(month.slice(5, 7));
  const groups = guideGroups(cards);
  const missing = groups.some((g) => !g.issuer || !g.kind);
  return (
    <section className="min-w-0 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5" aria-label="카드 내역 내려받는 방법" data-card-download-guide>
      <h2 className="font-semibold text-zinc-900">카드사에서 {m}월 사용 내역 받는 방법</h2>
      <p className="mt-1 break-keep text-sm text-zinc-600">등록한 카드의 카드사에 맞춰 안내해요. PC에서 하는 게 편해요(카드사 앱은 내려받기가 안 되는 곳이 많아요).</p>
      {groups.length === 0 ? (
        <p className="mt-3 break-keep text-sm text-zinc-600">
          등록된 법인카드가 없어요.{" "}
          <Link href={settingsHref} className="font-medium text-brand-700 underline underline-offset-2">
            법인카드 등록하기
          </Link>
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {groups.map((g) => (
            <li key={g.key} className="min-w-0 rounded-lg border border-zinc-200 bg-zinc-50 p-3" data-guide-issuer={g.issuer ?? "none"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="break-keep text-zinc-900">{g.title}</b>
                {g.url && (
                  <a href={g.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700" data-guide-link>
                    홈페이지 열기 <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
              </div>
              <p className="mt-0.5 break-all text-xs text-zinc-500">{g.cards.join(" · ")}</p>
              {g.login && <p className="mt-2 break-keep text-sm text-zinc-800">로그인: {g.login}</p>}
              <ol className="mt-1.5 flex list-decimal flex-col gap-0.5 pl-5 text-sm text-zinc-700">
                {g.steps.map((s) => (
                  <li key={s} className="break-keep">
                    {s}
                  </li>
                ))}
              </ol>
              {g.kindFallback && <p className="mt-1.5 break-keep text-xs text-zinc-500">이 카드사의 대표자 명의 카드 메뉴는 아직 확인하지 못해 법인카드 순서로 안내해요.</p>}
            </li>
          ))}
        </ul>
      )}
      {missing && (
        <p className="mt-3 break-keep rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          카드사·카드 종류를 넣지 않은 카드가 있어요.{" "}
          <Link href={settingsHref} className="font-medium underline underline-offset-2">
            법인카드 설정
          </Link>
          에서 [수정]으로 넣으면 그 카드사에 맞춰 안내해요.
        </p>
      )}
      <p className="mt-3 break-keep text-xs text-zinc-500">카드사 홈페이지 개편으로 메뉴 이름이 조금 다를 수 있어요. 엑셀의 칸 이름이 카드사마다 달라도 앱이 알아서 찾고, 못 찾으면 아래에서 직접 고를 수 있어요.</p>
    </section>
  );
}
