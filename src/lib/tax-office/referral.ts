// 세무사무소 소개 링크(D-332): /with/코드 → 쿠키에 코드를 담아 로그인·회사 등록까지 가져간다
export const OFFICE_REF_COOKIE = "office_ref";
export const OFFICE_REF_MAX_AGE = 60 * 60 * 24 * 30; // 30일

// 코드 모양만 정리(8자, 헷갈리는 글자 없는 대문자·숫자). 맞지 않으면 null
export function cleanReferralCode(raw: string | null | undefined): string | null {
  const v = (raw ?? "").toUpperCase().replace(/[^A-Z2-9]/g, "");
  return /^[A-Z2-9]{8}$/.test(v) ? v : null;
}

export const referralLink = (origin: string, code: string) => `${origin.replace(/\/$/, "")}/with/${code}`;

// 고객사에 보낼 안내 문구(사무소 화면 [안내 문구 복사])
export function referralMessage(officeName: string, link: string, brandEul: string): string {
  return [
    `${officeName}에서 ${brandEul} 소개해 드려요.`,
    "직원 경비 영수증을 휴대폰으로 찍어 올리면 결재·정산부터 세무사무소 전달까지 한 번에 끝나요.",
    `아래 링크로 가입하면 월말 마감 3번까지 무료이고, 저희 사무소와 바로 연결돼 자료를 따로 보내지 않아도 돼요.`,
    link,
  ].join("\n");
}
