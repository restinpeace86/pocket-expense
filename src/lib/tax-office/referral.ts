// 세무사무소 소개 링크(D-332): /with/코드 → 쿠키에 코드를 담아 로그인·회사 등록까지 가져간다
export const OFFICE_REF_COOKIE = "office_ref";
export const OFFICE_REF_MAX_AGE = 60 * 60 * 24 * 30; // 30일

// 코드 모양만 정리(8자, 헷갈리는 글자 없는 대문자·숫자). 맞지 않으면 null
export function cleanReferralCode(raw: string | null | undefined): string | null {
  const v = (raw ?? "").toUpperCase().replace(/[^A-Z2-9]/g, "");
  return /^[A-Z2-9]{8}$/.test(v) ? v : null;
}

export const referralLink = (origin: string, code: string) => `${origin.replace(/\/$/, "")}/with/${code}`;

// 고객사에 보낼 안내 문구(사무소 화면 [안내 문구 복사], D-333): 세무사가 하는 말 = 자료 주는 방법 안내. 가입 권유·무료 홍보는 넣지 않는다
export function referralMessage(link: string, brandName: string): string {
  return [
    `영수증을 따로 모아 보내시기 번거로우면, 아래 링크에서 ${brandName}에 회사를 등록해 쓰셔도 돼요.`,
    "직원분들이 휴대폰으로 찍어 올린 영수증과 마감한 장부가 매달 저희 사무소로 바로 들어와요.",
    link,
  ].join("\n");
}
