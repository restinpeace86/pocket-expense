// 법인카드 카드사·카드 종류(D-323) — 카드 등록 때 고르고, 카드 내역 대조 화면이 카드사에 맞춘 사이트 링크·메뉴 경로를 보여 준다.
// 메뉴 경로 출처: 개인사업자(사업용 카드)는 세무법인 공개 안내(세이브택스 '부가세 카드 사용 내역 다운로드 받는 방법'),
// 법인카드는 카드사 공지·법인카드 관리 서비스 공개 안내에서 확인된 로그인 방식까지만 적고 나머지는 공통 순서로 둔다.
// 카드사 사이트는 개편 때 메뉴 이름이 바뀔 수 있어 화면에도 그렇게 알린다. 실제 화면으로 확인한 카드사는 verified 표시.

export const CARD_ISSUERS = ["shinhan", "kb", "samsung", "hyundai", "hana", "woori", "lotte", "bc", "nh", "other"] as const;
export type CardIssuer = (typeof CARD_ISSUERS)[number];
export const CARD_KINDS = ["corporate", "business"] as const;
export type CardKind = (typeof CARD_KINDS)[number];

export const CARD_KIND_LABEL: Record<CardKind, string> = {
  corporate: "법인 명의 법인카드",
  business: "대표자 명의 사업용 카드(개인사업자)",
};

type Guide = { url: string; login: string; steps: string[] };
type IssuerInfo = { name: string; corporate: Guide; business: Guide | null };

// 법인카드 공통 순서(카드사마다 메뉴 이름이 조금씩 다름)
const corpSteps = (first: string): string[] => [first, "이용내역(승인내역) 조회 메뉴로 가요", "기간을 그 달 1일~말일로, 카드는 회사 카드 전체로 골라 [조회]", "[엑셀 저장](다운로드)으로 받아요"];

export const ISSUER_INFO: Record<Exclude<CardIssuer, "other">, IssuerInfo> = {
  shinhan: {
    name: "신한카드",
    corporate: { url: "https://www.shinhancard.com", login: "위쪽 메뉴에서 '법인'을 고른 뒤 총괄관리자(또는 담당자) 아이디로 로그인", steps: corpSteps("법인 홈페이지에 로그인해요") },
    business: { url: "https://www.shinhancard.com", login: "개인 회원(대표자)으로 로그인", steps: ["마이페이지 › 국내이용내역", "'개인사업자'에서 매출내역을 골라요", "카드와 조회 기간을 정하고 [조회]", "[다운로드]"] },
  },
  kb: {
    name: "KB국민카드",
    corporate: { url: "https://card.kbcard.com", login: "기업 홈페이지에서 기업카드 담당자 아이디로 로그인", steps: corpSteps("오른쪽 위 전체 메뉴를 열어요") },
    business: { url: "https://card.kbcard.com", login: "공동인증서로 로그인(대표자)", steps: ["My KB › 개인사업자", "'이용내역'을 골라요", "기간을 정하고 [조회]", "[인쇄 및 저장하기]에서 엑셀로 저장"] },
  },
  samsung: {
    name: "삼성카드",
    corporate: { url: "https://www.samsungcard.com", login: "법인회원으로 로그인", steps: corpSteps("법인 메뉴로 들어가요") },
    business: { url: "https://www.samsungcard.com", login: "공동인증서로 로그인(대표자)", steps: ["마이 › 이용내역", "'세금 신고용 이용내역'을 골라요", "카드와 기간을 정하고 [조회]", "[엑셀 저장]"] },
  },
  hyundai: {
    name: "현대카드",
    corporate: { url: "https://www.hyundaicard.com", login: "법인회원으로 로그인", steps: corpSteps("법인 메뉴로 들어가요") },
    business: { url: "https://www.hyundaicard.com", login: "공동인증서로 로그인(대표자) — 앱에서는 내려받기가 안 돼요", steps: ["My Account › 소득공제 및 서류발급", "'개인사업자 이용내역'을 골라요", "날짜를 고르고 [조회하기]", "[저장](오른쪽 위 파일 모양)"] },
  },
  hana: {
    name: "하나카드",
    corporate: { url: "https://www.hanacard.co.kr", login: "기업회원(기업카드 관리자)으로 로그인", steps: corpSteps("기업 메뉴로 들어가요") },
    business: null,
  },
  woori: {
    name: "우리카드",
    corporate: { url: "https://pc.wooricard.com", login: "법인회원으로 로그인(경비 관리 서비스를 쓰면 wooricard.bizplay.co.kr)", steps: corpSteps("법인 메뉴로 들어가요") },
    business: { url: "https://pc.wooricard.com", login: "공동인증서로 로그인(대표자)", steps: ["고객센터 › 증명서발급", "'종합소득세/부가세카드내역'을 골라요", "기간을 정하고 [조회]", "[다운로드]"] },
  },
  lotte: {
    name: "롯데카드",
    corporate: { url: "https://www.lottecard.co.kr", login: "법인 홈페이지에서 '법인관리자' 탭을 골라 로그인", steps: corpSteps("위쪽 'MY' › 법인카드 사용 관리로 가요") },
    business: { url: "https://www.lottecard.co.kr", login: "공동인증서로 로그인(대표자)", steps: ["MY › 이용내역", "'세금 신고용 이용내역'을 골라요", "기간을 정하고 [조회]", "[다운로드]"] },
  },
  bc: {
    name: "BC카드",
    corporate: { url: "https://wisebiz.bccard.com", login: "BC 기업카드 홈페이지에 회계 담당자 아이디로 로그인", steps: corpSteps("이용내역 메뉴를 찾아요") },
    business: { url: "https://www.bccard.com", login: "공동인증서로 로그인(대표자)", steps: ["마이BC › 한눈에보기 › 카드이용조회", "'개인사업자이용내역'을 골라요", "대상 기간을 정하고 [생성신청]", "[요청결과]에서 [엑셀저장]"] },
  },
  nh: {
    name: "NH농협카드",
    corporate: { url: "https://card.nonghyup.com", login: "법인(기업) 회원으로 로그인 — NH기업뱅킹에서도 승인 내역을 볼 수 있어요", steps: corpSteps("법인 메뉴로 들어가요") },
    business: null,
  },
};

export function issuerName(issuer: string | null | undefined): string | null {
  if (!issuer) return null;
  if (issuer === "other") return "기타 카드사";
  return ISSUER_INFO[issuer as Exclude<CardIssuer, "other">]?.name ?? null;
}

export const ISSUER_OPTIONS: { value: CardIssuer; label: string }[] = [
  ...(Object.keys(ISSUER_INFO) as Exclude<CardIssuer, "other">[]).map((k) => ({ value: k, label: ISSUER_INFO[k].name })),
  { value: "other", label: "기타" },
];

export function isIssuer(v: unknown): v is CardIssuer {
  return typeof v === "string" && (CARD_ISSUERS as readonly string[]).includes(v);
}
export function isCardKind(v: unknown): v is CardKind {
  return typeof v === "string" && (CARD_KINDS as readonly string[]).includes(v);
}

// 대조 화면 안내: 카드를 (카드사, 종류)로 묶는다. 개인사업자 경로가 없는 카드사는 법인 순서로 안내한다
export type GuideGroup = { key: string; issuer: CardIssuer | null; kind: CardKind | null; title: string; url: string | null; login: string | null; steps: string[]; cards: string[]; kindFallback: boolean };

const GENERIC_STEPS = ["카드사 홈페이지에 로그인해요(법인카드는 법인·기업 회원, 대표자 명의 카드는 개인 회원)", "이용내역(승인내역) 조회 메뉴로 가요", "기간을 그 달 1일~말일로, 카드는 전체로 골라 [조회]", "[엑셀 저장](다운로드)으로 받아요"];

export function guideGroups(cards: { nickname: string; last4: string; issuer: string | null; card_kind: string | null }[]): GuideGroup[] {
  const map = new Map<string, GuideGroup>();
  for (const c of cards) {
    const issuer = isIssuer(c.issuer) ? c.issuer : null;
    const kind = isCardKind(c.card_kind) ? c.card_kind : null;
    const key = `${issuer ?? "-"}:${kind ?? "-"}`;
    let g = map.get(key);
    if (!g) {
      const info = issuer && issuer !== "other" ? ISSUER_INFO[issuer] : null;
      const guide = info ? (kind === "business" ? (info.business ?? info.corporate) : info.corporate) : null;
      g = {
        key,
        issuer,
        kind,
        title: `${info?.name ?? (issuer === "other" ? "기타 카드사" : "카드사 미입력")}${kind ? ` · ${kind === "business" ? "사업용 카드(대표자 명의)" : "법인카드"}` : ""}`,
        url: guide?.url ?? null,
        login: guide?.login ?? null,
        steps: guide?.steps ?? GENERIC_STEPS,
        cards: [],
        kindFallback: !!info && kind === "business" && !info.business,
      };
      map.set(key, g);
    }
    g.cards.push(`${c.nickname} ${c.last4}`);
  }
  // 카드사를 고른 묶음 먼저
  return [...map.values()].sort((a, b) => Number(!a.issuer) - Number(!b.issuer));
}
